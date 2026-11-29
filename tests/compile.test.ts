import { describe, expect, it } from 'vitest';
import { compile } from '../src/engine/compile';
import { connectionError, topoOrder } from '../src/engine/graph';
import { edge, graph, node } from './helpers';

const src = (id = 's', columns = ['a']) => node(id, 'source', { fileId: id, columns });
const step = (steps: ReturnType<typeof compile>, id: string) => steps.find((s) => s.nodeId === id)!;

describe('connection rules', () => {
  const g = graph([src(), node('a', 'dedupe'), node('b', 'dedupe'), node('o', 'output')], [edge('s', 'a'), edge('a', 'b')]);
  it('rejects a self-loop and a cycle', () => {
    expect(connectionError(g, 'a', 'a', 0)).toBe('A node cannot feed itself');
    expect(connectionError(graph(g.nodes, [edge('a', 'b')]), 'b', 'a', 0)).toBe('That connection would create a loop');
  });
  it('rejects a second connection into one port', () => {
    expect(connectionError(g, 's', 'b', 0)).toBe('That input is already connected');
  });
  it('rejects wiring from an output node or into a source', () => {
    expect(connectionError(g, 'o', 'b', 0)).toBe('An output node has nothing to pass on');
    expect(connectionError(g, 'a', 's', 0)).toBe('That node has no such input');
  });
  it('refuses wiring from a tile', () => {
    const withTile = graph([...g.nodes, node('t', 'tile')]);
    expect(connectionError(withTile, 't', 'b', 0)).toBe('A tile has nothing to pass on');
  });
  it('accepts a valid connection', () => {
    expect(connectionError(g, 'b', 'o', 0)).toBeNull();
  });
});

describe('compile', () => {
  it('orders parents first', () => {
    const g = graph([node('b', 'dedupe'), node('a', 'dedupe'), src()], [edge('a', 'b'), edge('s', 'a')]);
    expect(topoOrder(g)).toEqual(['s', 'a', 'b']);
  });
  it('flags a stale column and makes the child wait', () => {
    const g = graph([src(), node('d', 'dedupe', { columns: ['x'] }), node('o', 'output')], [edge('s', 'd'), edge('d', 'o')]);
    const steps = compile(g);
    expect(step(steps, 'd')).toMatchObject({ status: 'unconfigured', message: 'Column "x" not found', sql: null });
    expect(step(steps, 'o')).toMatchObject({ status: 'waiting', message: 'Waiting on upstream' });
  });
  it('asks for a missing input', () => {
    expect(step(compile(graph([node('d', 'dedupe')])), 'd').message).toBe('Connect an input');
  });
  it('changes the signature downstream of an edit only', () => {
    const build = (fill: string) =>
      compile(graph(
        [src(), node('m', 'missing', { mode: 'fill', fill }), node('c', 'dedupe'), node('side', 'dedupe')],
        [edge('s', 'm'), edge('m', 'c'), edge('s', 'side')],
      ));
    const before = build('1');
    const after = build('2');
    expect(step(after, 'c').signature).not.toBe(step(before, 'c').signature);
    expect(step(after, 'side').signature).toBe(step(before, 'side').signature);
  });
});

describe('counting unreadable values', () => {
  const step = (kind: 'filter' | 'sort' | 'summarize' | 'tile', config: object) =>
    compile(graph([src(), node('n', kind, config)], [edge('s', 'n')])).find((s) => s.nodeId === 'n')!;

  it.each([
    ['filter', { conditions: [{ column: 'a', test: 'is', value: 'x', as: 'text' }] }],
    ['sort', { column: 'a', as: 'text' }],
    ['summarize', { measures: [{ fn: 'rows', column: '' }] }],
    ['tile', { chart: 'table' }],
  ] as const)('asks nothing of the database when a %s node reads no numbers or dates', (kind, config) => {
    expect(step(kind, config)).toMatchObject({ status: 'ready', unparsedSQL: null });
  });

  it.each([
    ['filter', { conditions: [{ column: 'a', test: 'gt', value: '1', as: 'number' }] }],
    ['sort', { column: 'a' }],
    ['summarize', { measures: [{ fn: 'sum', column: 'a' }] }],
    ['tile', { valueColumn: 'a' }],
  ] as const)('counts with one aggregate query when a %s node does', (kind, config) => {
    expect(step(kind, config).unparsedSQL).toContain('count(*) FILTER');
  });
});
