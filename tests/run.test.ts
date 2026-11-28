import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SqlExecutor } from '../src/engine/executor';
import { exportCsv, exportStep, loadSource, preview, previewStep, runPipeline } from '../src/engine/run';
import { compile, viewName } from '../src/engine/compile';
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

  it('previews and exports the current settings after an abandoned run rebuilt the views', async () => {
    const columns = await loadSource(db, 'superseded', text('a,b\n1,x\n2,\n3,y\n'));
    const build = (mode: 'drop' | 'fill') =>
      graph([node('s', 'source', { fileId: 'superseded', columns }), node('m', 'missing', { mode, fill: 'none' })], [edge('s', 'm')]);
    await runPipeline(db, build('drop'), new Map(), never);
    let checks = 0;
    // Goes stale only after both views have been replaced.
    expect(await runPipeline(db, build('fill'), new Map(), () => ++checks > 2)).toBeNull();
    const steps = compile(build('drop'));
    expect((await previewStep(db, steps, 'm')).rows).toEqual([['1', 'x'], ['3', 'y']]);
    expect(new TextDecoder().decode(await exportStep(db, steps, 'm'))).toBe('a,b\n1,x\n3,y\n');
  });

  it.each([
    '2024-04-03T10:22:00', '2024-04-03T10:22:00Z', '2024-04-03 10:22', '2024-04-03T10:22:00.123+01:00', '2024/04/03 10:22:00',
  ])('reads the date-time %s', async (value) => {
    const columns = await loadSource(db, 'stamp', text(`d\n${value}\n`));
    await runPipeline(db, graph([node('s', 'source', { fileId: 'stamp', columns }), node('t', 'dates', { columns: ['d'] })], [edge('s', 't')]), new Map(), never);
    expect((await preview(db, viewName('t'), columns)).rows).toEqual([['2024-04-03']]);
  });

  it.each(['03/04/2024 10:22', '03.04.24 9:05:00', '3 April 2024 10:22'])('reads the day-first date-time %s', async (value) => {
    const columns = await loadSource(db, 'local', text(`d\n${value}\n`));
    await runPipeline(db, graph([node('s', 'source', { fileId: 'local', columns }), node('t', 'dates', { columns: ['d'] })], [edge('s', 't')]), new Map(), never);
    expect((await preview(db, viewName('t'), columns)).rows).toEqual([['2024-04-03']]);
  });

  it('does not accept text after a date', async () => {
    const columns = await loadSource(db, 'junk', text('d\n2024-04-03 soon\n'));
    await runPipeline(db, graph([node('s', 'source', { fileId: 'junk', columns }), node('t', 'dates', { columns: ['d'] })], [edge('s', 't')]), new Map(), never);
    expect((await preview(db, viewName('t'), columns)).rows).toEqual([[null]]);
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

  it.each([',', ';', '\t', '|'])('keeps the columns when a row is short (delimiter %j)', async (d) => {
    const body = [['a', 'b', 'c'], ['1', '2', '3'], ['4', '5', '6'], ['7', '8']].map((r) => r.join(d)).join('\n') + '\n';
    expect(await loadSource(db, 'short', text(body))).toEqual(['a', 'b', 'c']);
    const rows = await db.query('SELECT a, b, c FROM src_short ORDER BY __rid');
    expect(rows.at(-1)).toEqual({ a: '7', b: '8', c: null });
    expect(rows).toHaveLength(3);
  });

  it('handles a short row beside a quoted line break without losing either', async () => {
    const columns = await loadSource(db, 'multi', text('a,b,c\n1,"two\nlines",3\n4,5,6\n7,8\n'));
    expect(columns).toEqual(['a', 'b', 'c']);
    expect(await db.query('SELECT b FROM src_multi ORDER BY __rid')).toEqual([{ b: 'two\nlines' }, { b: '5' }, { b: '8' }]);
  });

  it('keeps a single column whose quoted header contains a comma', async () => {
    expect(await loadSource(db, 'one', text('"last, first"\n"Berg, Lars"\n'))).toEqual(['last, first']);
  });

  it('rejects title lines above the header instead of collapsing the columns', async () => {
    await expect(loadSource(db, 'ragged', text('report 2024\n\na,b\n1,2\n3,4\n'))).rejects.toThrow('Remove any lines above the header');
  });
});
