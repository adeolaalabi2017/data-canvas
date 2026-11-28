import { describe, expect, it } from 'vitest';
import { exampleGraph } from '../src/store/graph';
import { formatSql, inputColumns, isCurrent, nodeTitle } from '../src/ui/view';
import { compile } from '../src/engine/compile';

const g = exampleGraph();

describe('view helpers', () => {
  it('titles sources by file and numbers repeated kinds', () => {
    expect(nodeTitle(g.nodes, 'orders')).toBe('orders.csv');
    const twice = [...g.nodes, { ...g.nodes.find((n) => n.id === 'dedupe')!, id: 'again' }];
    expect(nodeTitle(twice, 'again')).toBe('Remove duplicates 2');
  });
  it('lists the columns arriving at each port', () => {
    const columns = inputColumns(g, compile(g), 'join');
    expect(columns[0]).toContain('order_date');
    expect(columns[1]).toEqual(['customer_id', 'name', 'city', 'segment']);
    expect(inputColumns({ ...g, edges: [] }, compile({ ...g, edges: [] }), 'join')).toEqual([[], []]);
  });
  it('treats a result as current only while its signature matches', () => {
    const [step] = compile(g);
    const ok = { status: 'ok' as const, message: null, rows: 1, unparsed: 0, columns: [], signature: step.signature };
    expect(isCurrent(step, ok)).toBe(true);
    expect(isCurrent(step, { ...ok, signature: 'old' })).toBe(false);
    expect(isCurrent(step, undefined)).toBe(false);
  });
  it('breaks SQL before clauses without touching quoted text', () => {
    expect(formatSql(`SELECT * FROM "a FROM b" WHERE x = ' WHERE '`)).toBe(`SELECT *\nFROM "a FROM b"\nWHERE x = ' WHERE '`);
  });
});
