import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SqlExecutor } from '../src/engine/executor';
import { exportCsv, loadSource, preview, runPipeline } from '../src/engine/run';
import { viewName } from '../src/engine/compile';
import { edge, graph, node } from './helpers';
import { createNodeExecutor } from './nodeExecutor';

const fixture = (name: string) => new Uint8Array(readFileSync(resolve(__dirname, 'fixtures', name)));
const text = (value: string) => new TextEncoder().encode(value);
const never = () => false;

let db: SqlExecutor;
let log: string[];
let orders: Uint8Array;
let customers: Uint8Array;
orders = fixture('orders.csv');
customers = fixture('customers.csv');

beforeAll(async () => {
  ({ db, log } = await createNodeExecutor());
});

async function pipeline(order: 'dmy' | 'mdy' = 'dmy', type: 'inner' | 'left' = 'inner') {
  const o = await loadSource(db, 'orders', orders);
  const c = await loadSource(db, 'customers', customers);
  return graph(
    [
      node('o', 'source', { fileId: 'orders', columns: o }),
      node('c', 'source', { fileId: 'customers', columns: c }),
      node('d', 'dedupe'),
      node('m', 'missing', { columns: ['email'] }),
      node('t', 'dates', { columns: ['order_date'], order }),
      node('j', 'join', { type, leftKey: 'customer_id', rightKey: 'customer_id' }),
      node('out', 'output'),
    ],
    [edge('o', 'd'), edge('d', 'm'), edge('m', 't'), edge('t', 'j', 0), edge('c', 'j', 1), edge('j', 'out')],
  );
}

describe('pipeline', () => {
  it('has the expected rows after every node', async () => {
    const results = (await runPipeline(db, await pipeline(), new Map(), never))!;
    const rows = Object.fromEntries([...results].map(([id, r]) => [id, r.rows]));
    expect(rows).toEqual({ o: 12, c: 4, d: 10, m: 8, t: 8, j: 6, out: 6 });
    expect(results.get('t')!.unparsed).toBe(1);
  });

  it('keeps every order in a left join', async () => {
    const results = (await runPipeline(db, await pipeline('dmy', 'left'), new Map(), never))!;
    expect(results.get('j')!.rows).toBe(8);
  });

  it.each([['dmy', '2024-04-03'], ['mdy', '2024-03-04']] as const)('reads 03/04/24 as %s', async (order, expected) => {
    await runPipeline(db, await pipeline(order), new Map(), never);
    const [row] = await db.query(`SELECT order_date FROM ${viewName('t')} WHERE order_id = 'O2'`);
    expect(row.order_date).toBe(expected);
  });

  it('parses each date style and rejects short years read as the year', async () => {
    const columns = await loadSource(db, 'styles', text('d\n5 Jan 24\n"Jan 5, 2024"\n03-04-24\n2024-01-05 10:30:00\n31/02/2024\n'));
    const g = graph([node('s', 'source', { fileId: 'styles', columns }), node('t', 'dates', { columns: ['d'] })], [edge('s', 't')]);
    await runPipeline(db, g, new Map(), never);
    const { rows } = await preview(db, viewName('t'), columns);
    expect(rows.map((r) => r[0])).toEqual(['2024-01-05', '2024-01-05', '2024-04-03', '2024-01-05', null]);
  });

  it('exports what the preview shows, without the row id', async () => {
    const results = (await runPipeline(db, await pipeline(), new Map(), never))!;
    const { columns } = results.get('out')!;
    const shown = await preview(db, viewName('out'), columns);
    const csv = new TextDecoder().decode(await exportCsv(db, viewName('out'), columns)).trimEnd().split('\n');
    expect(csv[0]).toBe(columns.join(','));
    expect(csv[0]).not.toContain('__rid');
    expect(csv).toHaveLength(7);
    expect(csv[1]).toBe(shown.rows[0].join(','));
    expect(shown.rows.map((r) => r[0])).toEqual(['O1', 'O2', 'O3', 'O6', 'O7', 'O9']);
    expect(shown.rows[2][2]).toBe('c@x.com');
  });

  it('counts nulls over the whole view', async () => {
    const columns = await loadSource(db, 'nulls', orders);
    await runPipeline(db, graph([node('n', 'source', { fileId: 'nulls', columns })]), new Map(), never);
    const shown = await preview(db, viewName('n'), columns, 2);
    expect(shown.rows).toHaveLength(2);
    expect(shown.nulls[2]).toBe(2);
  });

  it('marks a failing step and makes its child wait', async () => {
    const g = graph(
      [node('x', 'source', { fileId: 'nothing', columns: ['a'] }), node('y', 'dedupe')],
      [edge('x', 'y')],
    );
    const results = (await runPipeline(db, g, new Map(), never))!;
    expect(results.get('x')!.status).toBe('error');
    expect(results.get('x')!.message).toBeTruthy();
    expect(results.get('y')!.status).toBe('waiting');
  });

  it('abandons a stale run', async () => {
    expect(await runPipeline(db, await pipeline(), new Map(), () => true)).toBeNull();
  });

  it('does not recount unchanged nodes', async () => {
    const g = await pipeline();
    const first = (await runPipeline(db, g, new Map(), never))!;
    log.length = 0;
    await runPipeline(db, g, first, never);
    expect(log.filter((sql) => sql.includes('count('))).toEqual([]);
  });
});

describe('loading files', () => {
  it('keeps awkward headers, including the row id name', async () => {
    const columns = await loadSource(db, 'odd', text('"a ""b""",__RID\n1,keep\n1,keep\n'));
    expect(columns).toEqual(['a "b"', '__RID_1']);
    const g = graph(
      [node('s', 'source', { fileId: 'odd', columns }), node('d', 'dedupe'), node('m', 'missing', { mode: 'fill', fill: '0' })],
      [edge('s', 'd'), edge('d', 'm')],
    );
    const results = (await runPipeline(db, g, new Map(), never))!;
    expect(results.get('m')!.rows).toBe(1);
    const csv = new TextDecoder().decode(await exportCsv(db, viewName('m'), columns));
    expect(csv).toContain('keep');
  });

  it('accepts a header-only file as zero rows', async () => {
    const columns = await loadSource(db, 'bare', text('a,b\n'));
    expect(columns).toEqual(['a', 'b']);
    const [row] = await db.query('SELECT count(*)::INTEGER AS n FROM src_bare');
    expect(row.n).toBe(0);
  });

  it('rejects an empty file and non-UTF-8 bytes with a message', async () => {
    await expect(loadSource(db, 'void', new Uint8Array())).rejects.toThrow('The file is empty');
    await expect(loadSource(db, 'latin', new Uint8Array([97, 10, 0xff, 0xfe, 10]))).rejects.toThrow('The file is not valid UTF-8 text');
  });

  it('never silently drops rows that do not fit the header', async () => {
    const ragged = 'report 2024\n\na,b\n1,2\n3,4\n';
    const outcome = await loadSource(db, 'ragged', text(ragged)).then(
      async () => Number((await db.query('SELECT count(*)::INTEGER AS n FROM src_ragged'))[0].n),
      () => 'rejected' as const,
    );
    expect(outcome === 'rejected' || outcome >= 3).toBe(true);
  });
});
