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
