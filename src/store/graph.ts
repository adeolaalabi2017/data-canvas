import { create } from 'zustand';
import { connectionError, type Graph, type PipelineNode } from '../engine/graph';
import { registry } from '../nodes/registry';
import type { Configs, NodeKind, SampleName } from '../nodes/types';

export const STORAGE_KEY = 'data-canvas:v1';
type Position = { x: number; y: number };

export const SAMPLE_COLUMNS: Record<SampleName, string[]> = {
  orders: ['order_id', 'customer_id', 'email', 'order_date', 'product', 'quantity', 'amount'],
  customers: ['customer_id', 'name', 'city', 'segment'],
};

export const sampleConfig = (name: SampleName): Configs['source'] => ({
  fileId: `sample_${name}`, fileName: `${name}.csv`, sample: name, columns: [...SAMPLE_COLUMNS[name]],
});

export function exampleGraph(): Graph {
  const wire = (source: string, target: string, port = 0) => ({ id: `${source}>${target}:${port}`, source, target, port });
  return {
    nodes: [
      { id: 'orders', kind: 'source', position: { x: 0, y: 0 }, config: sampleConfig('orders') },
      { id: 'customers', kind: 'source', position: { x: 600, y: 200 }, config: sampleConfig('customers') },
      { id: 'dedupe', kind: 'dedupe', position: { x: 200, y: 0 }, config: { columns: [] } },
      { id: 'missing', kind: 'missing', position: { x: 400, y: 0 }, config: { columns: ['email'], mode: 'drop', fill: '' } },
      { id: 'dates', kind: 'dates', position: { x: 600, y: 0 }, config: { columns: ['order_date'], order: 'dmy' } },
      { id: 'join', kind: 'join', position: { x: 800, y: 100 }, config: { type: 'inner', leftKey: 'customer_id', rightKey: 'customer_id' } },
      { id: 'output', kind: 'output', position: { x: 1000, y: 100 }, config: { fileName: 'clean_orders.csv' } },
    ],
    edges: [wire('orders', 'dedupe'), wire('dedupe', 'missing'), wire('missing', 'dates'), wire('dates', 'join'), wire('customers', 'join', 1), wire('join', 'output')],
  };
}

const CHOICES: Record<string, unknown[]> = {
  mode: ['drop', 'fill'], order: ['dmy', 'mdy'], type: ['inner', 'left'], sample: [null, 'orders', 'customers'],
};

/** True when every saved setting has a type the node can work with. */
function isUsable(config: object, defaults: object): boolean {
  return Object.entries(defaults).every(([key, fallback]) => {
    const value = (config as Record<string, unknown>)[key];
    if (key in CHOICES) return CHOICES[key].includes(value);
    if (key === 'fileId') return value === null || typeof value === 'string';
    if (Array.isArray(fallback)) return Array.isArray(value) && value.every((item) => typeof item === 'string');
    return typeof value === typeof fallback;
  });
}

/** Reads a saved graph, falling back to the example when it is unusable. */
export function restore(raw: string | null): Graph {
  try {
    const saved = JSON.parse(raw!) as Graph;
    const nodes = saved.nodes.map((n): PipelineNode => {
      if (!Object.hasOwn(registry, n.kind) || typeof n.id !== 'string' || !Number.isFinite(n.position.x) || !Number.isFinite(n.position.y)) {
        throw new Error('bad node');
      }
      const config = { ...registry[n.kind].defaults, ...n.config };
      if (!isUsable(config, registry[n.kind].defaults)) throw new Error('bad config');
      // User files live only in memory, so they must be chosen again.
      if (n.kind === 'source' && !(config as Configs['source']).sample) (config as Configs['source']).fileId = null;
      return { ...n, config } as PipelineNode;
    });
    // Replaying each wire drops any that would be invalid.
    const edges = saved.edges.reduce<Graph['edges']>(
      (kept, e) => (connectionError({ nodes, edges: kept }, e.source, e.target, e.port) ? kept : [...kept, e]),
      [],
    );
    return { nodes, edges };
  } catch {
    return exampleGraph();
  }
}

interface GraphState extends Graph {
  selectedId: string | null;
  addNode(kind: NodeKind, position: Position): string;
  removeNode(id: string): void;
  updateConfig<K extends NodeKind>(id: string, patch: Partial<Configs[K]>): void;
  connect(source: string, target: string, port: number): string | null;
  removeEdge(id: string): void;
  move(id: string, position: Position): void;
  select(id: string | null): void;
  reset(): void;
}

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);
const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

function initial(): Graph {
  try {
    return restore(storage()?.getItem(STORAGE_KEY) ?? null);
  } catch {
    return exampleGraph();
  }
}

export const useGraph = create<GraphState>()((set, get) => ({
  ...initial(),
  selectedId: null,
  addNode(kind, position) {
    const id = newId(kind);
    const config = structuredClone(registry[kind].defaults);
    set((s) => ({ nodes: [...s.nodes, { id, kind, position, config } as PipelineNode], selectedId: id }));
    return id;
  },
  removeNode(id) {
    set((s) => ({
      nodes: s.nodes.filter((n) => n.id !== id),
      edges: s.edges.filter((e) => e.source !== id && e.target !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
    }));
  },
  updateConfig(id, patch) {
    set((s) => ({ nodes: s.nodes.map((n) => (n.id === id ? ({ ...n, config: { ...n.config, ...patch } } as PipelineNode) : n)) }));
  },
  connect(source, target, port) {
    const problem = connectionError(get(), source, target, port);
    if (!problem) set((s) => ({ edges: [...s.edges, { id: newId('wire'), source, target, port }] }));
    return problem;
  },
  removeEdge(id) {
    set((s) => ({ edges: s.edges.filter((e) => e.id !== id) }));
  },
  move(id, position) {
    set((s) => ({ nodes: s.nodes.map((n) => (n.id === id ? { ...n, position } : n)) }));
  },
  select(selectedId) {
    set({ selectedId });
  },
  reset() {
    set({ ...exampleGraph(), selectedId: null });
  },
}));

useGraph.subscribe(({ nodes, edges }, before) => {
  if (nodes === before.nodes && edges === before.edges) return;
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify({ nodes, edges }));
  } catch {
    // Storage full or blocked: the canvas still works, it just will not survive a reload.
  }
});
