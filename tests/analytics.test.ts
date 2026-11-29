import { beforeAll, describe, expect, it } from 'vitest';
import { compile, viewName } from '../src/engine/compile';
import type { SqlExecutor } from '../src/engine/executor';
import { loadSource, preview, runPipeline } from '../src/engine/run';
import type { PipelineNode } from '../src/engine/graph';
import { edge, graph, node } from './helpers';
import { createNodeExecutor } from './nodeExecutor';

let db: SqlExecutor;
beforeAll(async () => {
  ({ db } = await createNodeExecutor());
});

let files = 0;
/** Runs a chain of nodes over CSV text and returns each node's result plus the rows of the last. */
async function chain(csv: string, ...nodes: PipelineNode[]) {
  const fileId = `a${++files}`;
  const columns = await loadSource(db, fileId, new TextEncoder().encode(csv));
  const all = [node('s', 'source', { fileId, columns }), ...nodes];
  const g = graph(all, all.slice(1).map((n, i) => edge(all[i].id, n.id)));
  const results = (await runPipeline(db, g, new Map(), () => false))!;
  const last = all.at(-1)!.id;
  const result = results.get(last)!;
  const rows = result.status === 'ok' ? (await preview(db, viewName(last), result.columns)).rows : [];
  return { results, result, rows, steps: compile(g) };
}

const data = 'id,name,n,d\n1,Ada,9,2025-01-05\n2,bo_b,10,2025-02-01\n3,,,\n4,100% O\'Brien,abc,soon\n5,ada,"1,000",2025-03-09\n';
type Condition = { column: string; test: string; value: string; as: string };
const where = (conditions: Condition[], match: 'all' | 'any' = 'all') => node('f', 'filter', { conditions: conditions as never, match });
const ids = (rows: (string | null)[][]) => rows.map((r) => r[0]).join('');
const c = (column: string, test: string, value = '', as = 'text'): Condition => ({ column, test, value, as });

describe('filter', () => {
  it.each([
    [c('name', 'is', 'Ada'), '1'],
    [c('name', 'is_not', 'Ada'), '2345'],
    [c('name', 'contains', 'ADA'), '15'],
    [c('name', 'contains', '%'), '4'],
    [c('name', 'contains', '_'), '2'],
    [c('name', 'contains', "O'Brien"), '4'],
    [c('name', 'empty'), '3'],
    [c('name', 'not_empty'), '1245'],
    [c('n', 'gt', '9'), '4'],
    [c('n', 'gt', '9', 'number'), '25'],
    [c('n', 'gte', '9', 'number'), '125'],
    [c('n', 'lt', '10', 'number'), '1'],
    [c('n', 'lte', '10', 'number'), '12'],
    [c('n', 'is', '1000', 'number'), '5'],
    [c('n', 'is_not', '9', 'number'), '235'],
    [c('d', 'gte', '2025-02-01', 'date'), '25'],
  ])('keeps the right rows for %j', async (condition, expected) => {
    expect(ids((await chain(data, where([condition]))).rows)).toBe(expected);
  });

  it('counts values it could not read', async () => {
    expect((await chain(data, where([c('n', 'gt', '0', 'number')]))).result.unparsed).toBe(1);
    expect((await chain(data, where([c('d', 'gt', '2000-01-01', 'date')]))).result.unparsed).toBe(1);
  });

  it('matches all or any condition', async () => {
    const both = [c('name', 'contains', 'ada'), c('n', 'gt', '100', 'number')];
    expect(ids((await chain(data, where(both))).rows)).toBe('5');
    expect(ids((await chain(data, where(both, 'any'))).rows)).toBe('15');
  });

  it.each([
    [[], 'Add a condition'],
    [[c('', 'is', 'x')], 'Choose a column'],
    [[c('zz', 'is', 'x')], 'Column "zz" not found'],
    [[c('n', 'gt', 'ten', 'number')], '"ten" is not a number'],
    [[c('d', 'gt', '2025-02-30', 'date')], '"2025-02-30" is not a YYYY-MM-DD date'],
    [[c('name', 'is', ' ')], 'Enter a value'],
  ])('explains %j', async (conditions, message) => {
    expect((await chain(data, where(conditions))).result.message).toBe(message);
  });
});

describe('sort', () => {
  const list = 'id,v\na,10\nb,9\nc,\nd,abc\ne,9\n';
  const sort = (as: 'text' | 'number', direction: 'asc' | 'desc', limit: number | null = null) => node('o', 'sort', { column: 'v', as, direction, limit });

  it('orders numbers as numbers, keeping ties in input order and unreadable values last', async () => {
    expect(ids((await chain(list, sort('number', 'asc'))).rows)).toBe('beacd');
    expect(ids((await chain(list, sort('number', 'desc'))).rows)).toBe('abecd');
  });
  it('compares as numbers unless told otherwise', async () => {
    const out = await chain('id,v\na,999\nb,1000\n', node('o', 'sort', { column: 'v', direction: 'desc' }));
    expect(ids(out.rows)).toBe('ba');
  });
  it('reports text sorted by the default as unreadable, keeping input order', async () => {
    const out = await chain('id,v\na,pear\nb,apple\n', node('o', 'sort', { column: 'v' }));
    expect([ids(out.rows), out.result.unparsed]).toEqual(['ab', 2]);
  });
  it('orders text as text', async () => {
    expect(ids((await chain(list, sort('text', 'asc'))).rows)).toBe('abedc');
  });
  it('keeps the top rows', async () => {
    const out = await chain(list, sort('number', 'desc', 2));
    expect([ids(out.rows), out.result.rows, out.result.unparsed]).toEqual(['ab', 2, 1]);
  });
  it.each([0, -1, 1.5])('rejects a limit of %s', async (limit) => {
    expect((await chain(list, sort('number', 'asc', limit))).result.message).toBe('Enter a row limit of 1 or more');
  });
  it('asks for a column', async () => {
    expect((await chain(list, node('o', 'sort'))).result.message).toBe('Choose a column');
  });
});

type Measure = { fn: 'rows' | 'count' | 'sum' | 'avg' | 'min' | 'max'; column: string };
const m = (fn: Measure['fn'], column = ''): Measure => ({ fn, column });
const group = (config: Record<string, unknown>) => node('g', 'summarize', config as never);

describe('summarize', () => {
  const sales = 'k,v\nb,0.1\nb,0.2\na,1\na,2\na,2\na,\nc,oops\n';

  it('sums exactly, averages to six places and orders groups by key', async () => {
    const out = await chain(sales, group({ groups: ['k'], measures: [m('rows'), m('count', 'v'), m('sum', 'v'), m('avg', 'v'), m('min', 'v'), m('max', 'v')] }));
    expect(out.result.columns).toEqual(['k', 'rows', 'count_v', 'sum_v', 'avg_v', 'min_v', 'max_v']);
    expect(out.rows).toEqual([
      ['a', '4', '3', '5', '1.666667', '1', '2'],
      ['b', '2', '2', '0.3', '0.15', '0.1', '0.2'],
      ['c', '1', '1', null, null, null, null],
    ]);
    expect(out.result.unparsed).toBe(1);
  });

  it('keeps very large and very small averages in plain digits', async () => {
    expect((await chain('v\n12345678901234.56\n', group({ measures: [m('avg', 'v')] }))).rows).toEqual([['12345678901234.56']]);
    expect((await chain('v\n0.000001\n', group({ measures: [m('avg', 'v')] }))).rows).toEqual([['0.000001']]);
  });

  it('rounds negative averages away from zero and keeps their sign', async () => {
    expect((await chain('v\n-1\n-2\n-2\n', group({ measures: [m('avg', 'v')] }))).rows).toEqual([['-1.666667']]);
    expect((await chain('v\n-0.5\n0\n', group({ measures: [m('avg', 'v')] }))).rows).toEqual([['-0.25']]);
    expect((await chain('v\n-0.0000001\n', group({ measures: [m('avg', 'v')] }))).rows).toEqual([['0']]);
  });

  it('gives one total row for empty input: no rows counted, empty sum', async () => {
    const out = await chain('v\n1\n', where([c('v', 'is', '2')]), group({ measures: [m('rows'), m('sum', 'v')] }));
    expect(out.rows).toEqual([['0', null]]);
  });

  it.each([
    ['week', [['2025-02-24', '1'], ['2025-03-03', '1'], [null, '1']]],
    ['month', [['2025-03', '2'], [null, '1']]],
    ['day', [['2025-03-02', '1'], ['2025-03-03', '1'], [null, '1']]],
  ])('groups dates by %s and counts unreadable ones', async (period, expected) => {
    const out = await chain('d\n2025-03-03\n2025-03-02\nsoon\n', group({ groups: ['d'], dateColumn: 'd', period, measures: [m('rows')] }));
    expect(out.result.columns).toEqual([`d_${period}`, 'rows']);
    expect(out.rows).toEqual(expected);
    expect(out.result.unparsed).toBe(1);
  });

  it('keeps comma decimals right through summarize and sort', async () => {
    const out = await chain('k;v\nx;1,5\ny;10\nz;2,25\nx;0,25\n',
      group({ groups: ['k'], measures: [m('sum', 'v')], decimal: 'comma' }),
      node('o', 'sort', { column: 'sum_v', as: 'number', direction: 'asc', decimal: 'comma' }));
    expect(out.rows).toEqual([['x', '1,75'], ['z', '2,25'], ['y', '10']]);
  });

  it.each([['comma', 'point'], ['point', 'comma']] as const)(
    'never lets %s output with three decimals be read as thousands by a %s reader',
    async (written, read) => {
      const [one, thirty] = written === 'comma' ? ['1,125', '30'] : ['1.125', '30'];
      const csv = `g;v\na;${one}\na;1\nb;${thirty}\n`;
      const sum = group({ groups: ['g'], measures: [m('sum', 'v')], decimal: written });
      const same = await chain(csv, sum, node('o', 'sort', { column: 'sum_v', as: 'number', direction: 'desc', decimal: written }));
      expect(same.rows.map((r) => r[0])).toEqual(['b', 'a']);
      expect(same.result.unparsed).toBe(0);
      const other = await chain(csv, sum, node('o', 'sort', { column: 'sum_v', as: 'number', direction: 'desc', decimal: read }));
      // The mismatched value is reported as unreadable, never silently read as 2125.
      expect(other.rows.map((r) => r[0])).toEqual(['b', 'a']);
      expect(other.result.unparsed).toBe(1);
    },
  );

  it('keeps every column when names collide', async () => {
    const out = await chain('rows,SUM_a,a\nk,x,2\n', group({ groups: ['rows', 'SUM_a'], measures: [m('rows'), m('sum', 'a'), m('sum', 'a')] }));
    expect(out.result.columns).toEqual(['rows', 'SUM_a', 'rows_2', 'sum_a_2', 'sum_a_3']);
    expect(out.rows).toEqual([['k', 'x', '1', '2', '2']]);
  });

  it('counts unreadable values once per column', async () => {
    const out = await chain('v\noops\n', group({ measures: [m('sum', 'v'), m('avg', 'v')] }));
    expect(out.result.unparsed).toBe(1);
  });

  it.each([
    [{}, 'Add a calculation'],
    [{ measures: [m('sum')] }, 'Choose a column for each calculation'],
    [{ measures: [m('sum', 'zz')] }, 'Column "zz" not found'],
    [{ groups: ['zz'], measures: [m('rows')] }, 'Column "zz" not found'],
  ])('explains %j', async (config, message) => {
    expect((await chain('a\n1\n', group(config))).result.message).toBe(message);
  });
});
