import { beforeAll, describe, expect, it } from 'vitest';
import { compile } from '../src/engine/compile';
import type { SqlExecutor } from '../src/engine/executor';
import { loadSource, runPipeline, type NodeResult } from '../src/engine/run';
import { tileData, unreadableThrough } from '../src/engine/tiles';
import type { Configs } from '../src/nodes/types';
import { registry } from '../src/nodes/registry';
import { edge, graph, node } from './helpers';
import { createNodeExecutor } from './nodeExecutor';

let db: SqlExecutor;
beforeAll(async () => {
  ({ db } = await createNodeExecutor());
});

let files = 0;
async function tile(csv: string, patch: Partial<Configs['tile']>) {
  const fileId = `t${++files}`;
  const columns = await loadSource(db, fileId, new TextEncoder().encode(csv));
  const config = { ...registry.tile.defaults, title: 'T', labelColumn: 'k', valueColumn: 'v', ...patch };
  const g = graph([node('s', 'source', { fileId, columns }), node('t', 'tile', config)], [edge('s', 't')]);
  await runPipeline(db, g, new Map(), () => false);
  return { data: await tileData(db, compile(g), 't', config), g, config };
}
const list = (n: number) => 'k,v\n' + Array.from({ length: n }, (_, i) => `r${i},${n - i}`).join('\n') + '\n';

describe('tile data', () => {
  it('reads one number and keeps all its digits', async () => {
    expect((await tile('k,v\na,"12,345,678,901,234.56"\n', {})).data).toEqual({
      chart: 'number', value: { label: 'a', value: 12345678901234.56, text: '12345678901234.56' },
    });
  });

  it('needs exactly one row for a number', async () => {
    expect((await tile(list(2), {})).data).toEqual({ chart: 'problem', message: 'Summarize to one row for a number tile' });
  });

  it.each(['number', 'bar', 'line', 'table'] as const)('says there is nothing to show in an empty %s', async (chart) => {
    expect((await tile('k,v\n', { chart })).data).toEqual({ chart: 'problem', message: 'Nothing to show' });
  });

  it('says there is nothing to show when no value can be read', async () => {
    expect((await tile('k,v\na,oops\n', { chart: 'bar' })).data).toEqual({ chart: 'problem', message: 'Nothing to show' });
  });

  it.each([['bar', 25, 20], ['line', 501, 500], ['table', 25, 20]] as const)('limits a %s and reports what it left out', async (chart, rows, shown) => {
    const { data } = await tile(list(rows), { chart });
    if (data.chart === 'bar' || data.chart === 'line') expect(data.points).toHaveLength(shown);
    else if (data.chart === 'table') expect(data.rows).toHaveLength(shown);
    expect(data).toMatchObject({ chart, omitted: rows - shown });
  });

  it('keeps the view order and labels empty values', async () => {
    const { data } = await tile('k,v\nz,1\n,oops\na,3\n', { chart: 'line' });
    expect(data).toMatchObject({ points: [{ label: 'z', value: 1 }, { label: 'empty', value: null, text: null }, { label: 'a', value: 3 }] });
  });

  it('reads comma decimals', async () => {
    expect((await tile('k;v\na;1,5\n', { decimal: 'comma' })).data).toMatchObject({ value: { value: 1.5, text: '1.5' } });
  });

  it('redefines stale views before reading', async () => {
    const { g, config } = await tile('k,v\na,7\n', {});
    await db.query("CREATE OR REPLACE VIEW n_t AS SELECT 1 AS __rid, 'x' AS k, '999' AS v");
    expect(await tileData(db, compile(g), 't', config)).toMatchObject({ value: { text: '7' } });
  });

  it('counts unreadable values on the tile', async () => {
    const { g } = await tile('k,v\na,1\nb,oops\n', { chart: 'bar' });
    expect((await runPipeline(db, g, new Map(), () => false))!.get('t')!.unparsed).toBe(1);
  });

  it.each([
    [{ title: ' ' }, 'Enter a title'],
    [{ valueColumn: '' }, 'Choose a value column'],
    [{ chart: 'bar', labelColumn: '' }, 'Choose a label column'],
    [{ decimals: 7 }, 'Decimals must be 0 to 6'],
    [{ valueColumn: 'zz' }, 'Column "zz" not found'],
  ] as const)('explains %j', (patch, message) => {
    const config = { ...registry.tile.defaults, title: 'T', labelColumn: 'k', valueColumn: 'v', ...patch };
    expect(registry.tile.validate(config, [{ view: 'x', columns: ['k', 'v'] }])).toBe(message);
  });
});

describe('unreadable count after a settings change', () => {
  it('is worked out again although the rows are unchanged', async () => {
    const columns = await loadSource(db, 'recount', new TextEncoder().encode('k,v\n1,x\n2,y\n'));
    const build = (valueColumn: string) =>
      graph([node('s', 'source', { fileId: 'recount', columns }), node('t', 'tile', { chart: 'bar', labelColumn: 'k', valueColumn })], [edge('s', 't')]);
    const first = (await runPipeline(db, build('k'), new Map(), () => false))!;
    expect(first.get('t')!.unparsed).toBe(0);
    const second = (await runPipeline(db, build('v'), first, () => false))!;
    expect(second.get('t')!.unparsed).toBe(2);
  });
});

describe('unreadable values upstream', () => {
  it('adds a node and each ancestor once', () => {
    const g = graph(
      [node('a', 'source'), node('b', 'dedupe'), node('c', 'dedupe'), node('j', 'join'), node('x', 'dedupe')],
      [edge('a', 'b'), edge('a', 'c'), edge('b', 'j', 0), edge('c', 'j', 1)],
    );
    const result = (unparsed: number) => ({ unparsed }) as NodeResult;
    const results = new Map([['a', result(5)], ['b', result(1)], ['c', result(0)], ['j', result(2)], ['x', result(100)]]);
    expect(unreadableThrough(g, results, 'j')).toBe(8);
  });
});
