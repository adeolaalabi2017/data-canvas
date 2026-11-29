import { describe, expect, it } from 'vitest';
import { compile } from '../src/engine/compile';
import type { NodeResult } from '../src/engine/run';
import { initialView, useView } from '../src/store/view';
import { exampleGraph, useGraph } from '../src/store/graph';
import { blockedReason, fileProblem } from '../src/ui/view';

describe('why a tile cannot update', () => {
  const g = exampleGraph();
  const broken = { ...g, nodes: g.nodes.map((n) => (n.id === 'by_segment' && n.kind === 'summarize' ? { ...n, config: { ...n.config, groups: ['zz'] } } : n)) };
  it('names the node upstream that stopped it', () => {
    expect(blockedReason(broken, compile(broken), new Map(), 't_segment')).toBe('Group and summarize 3: Column "zz" not found');
  });
  it('reports a failed run upstream', () => {
    const results = new Map([['join', { status: 'error', message: 'Out of memory' } as NodeResult]]);
    expect(blockedReason(g, compile(g), results, 't_segment')).toBe('Join: Out of memory');
  });
  it('reports a file problem on its source', () => {
    expect(blockedReason(g, compile(g), new Map(), 't_segment', { orders: 'The file is empty' })).toBe('orders.csv: The file is empty');
  });
  it('says nothing when only waiting for results', () => {
    expect(blockedReason(g, compile(g), new Map(), 't_segment')).toBeNull();
  });
});

describe('a newly chosen file that could not be read', () => {
  it('is reported on every tile it feeds, so old figures are not shown as new', () => {
    const g = exampleGraph();
    expect(fileProblem(g, { orders: 'The file is empty' }, 't_segment')).toBe('orders.csv: The file is empty');
    expect(fileProblem(g, { elsewhere: 'x' }, 't_segment')).toBeNull();
  });
});

describe('view', () => {
  it('opens the dashboard only when there is something on it', () => {
    expect(initialView(exampleGraph())).toBe('dashboard');
    expect(initialView({ nodes: [], edges: [] })).toBe('canvas');
  });
  it('switches to the canvas with a node selected', () => {
    useView.getState().show('canvas', 'top');
    expect([useView.getState().view, useGraph.getState().selectedId]).toEqual(['canvas', 'top']);
  });
});
