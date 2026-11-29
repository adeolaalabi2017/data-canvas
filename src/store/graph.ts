import { create } from 'zustand';
import { connectionError, type Graph, type PipelineNode } from '../engine/graph';
import { registry } from '../nodes/registry';
import type { Configs, NodeKind, SampleName } from '../nodes/types';
import { moveTile, toggleWide } from './layout';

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
  const at = <K extends NodeKind>(id: string, kind: K, x: number, y: number, config: Partial<Configs[K]> = {}) =>
    ({ id, kind, position: { x, y }, config: { ...structuredClone(registry[kind].defaults), ...config } }) as unknown as PipelineNode;
  const sum = { fn: 'sum' as const, column: 'amount' };
  const tile = (id: string, x: number, y: number, config: Partial<Configs['tile']>) => at(id, 'tile', x, y, config);
  return {
    nodes: [
      at('orders', 'source', 0, 280, sampleConfig('orders')),
      at('customers', 'source', 600, 430, sampleConfig('customers')),
      at('dedupe', 'dedupe', 200, 280),
      at('missing', 'missing', 400, 280, { columns: ['email'] }),
      at('dates', 'dates', 600, 280, { columns: ['order_date'] }),
      at('join', 'join', 800, 350, { leftKey: 'customer_id', rightKey: 'customer_id' }),
      at('output', 'output', 1000, 0, { fileName: 'clean_orders.csv' }),
      at('totals', 'summarize', 1000, 140, { measures: [{ fn: 'rows', column: '' }, sum] }),
      tile('t_revenue', 1200, 70, { title: 'Revenue', valueColumn: 'sum_amount', decimals: 2 }),
      tile('t_orders', 1200, 210, { title: 'Orders', valueColumn: 'rows' }),
      at('dated', 'filter', 1000, 280, { conditions: [{ column: 'order_date', test: 'not_empty', value: '', as: 'text' }] }),
      at('by_month', 'summarize', 1200, 350, { dateColumn: 'order_date', period: 'month', measures: [sum] }),
      tile('t_month', 1400, 350, { title: 'Revenue by month', chart: 'line', labelColumn: 'order_date_month', valueColumn: 'sum_amount' }),
      at('by_segment', 'summarize', 1000, 420, { groups: ['segment'], measures: [sum] }),
      tile('t_segment', 1200, 490, { title: 'Revenue by segment', chart: 'bar', labelColumn: 'segment', valueColumn: 'sum_amount', decimals: 2 }),
      at('by_customer', 'summarize', 1000, 560, { groups: ['customer_id', 'name'], measures: [sum] }),
      at('top', 'sort', 1200, 630, { column: 'sum_amount', as: 'number', direction: 'desc', limit: 10 }),
      tile('t_top', 1400, 630, { title: 'Top 10 customers', chart: 'table' }),
    ],
    edges: [
      wire('orders', 'dedupe'), wire('dedupe', 'missing'), wire('missing', 'dates'), wire('dates', 'join'), wire('customers', 'join', 1),
      wire('join', 'output'),
      wire('join', 'totals'), wire('totals', 't_revenue'), wire('totals', 't_orders'),
      wire('join', 'dated'), wire('dated', 'by_month'), wire('by_month', 't_month'),
      wire('join', 'by_segment'), wire('by_segment', 't_segment'),
      wire('join', 'by_customer'), wire('by_customer', 'top'), wire('top', 't_top'),
    ],
    layout: [
      { id: 't_revenue', wide: false }, { id: 't_orders', wide: false }, { id: 't_month', wide: true },
      { id: 't_segment', wide: false }, { id: 't_top', wide: false },
    ],
  };
}

type Check = (value: unknown) => boolean;
const oneOf = (...choices: unknown[]): Check => (value) => choices.includes(value);
const text: Check = (value) => typeof value === 'string';
const listOf = (item: Check): Check => (value) => Array.isArray(value) && value.every(item);
const shaped = (shape: Record<string, Check>): Check => (value) =>
  typeof value === 'object' && value !== null && Object.entries(shape).every(([key, ok]) => ok((value as Record<string, unknown>)[key]));

/** Settings whose type the default value alone does not describe. */
const CHECKS: Record<string, Check> = {
  mode: oneOf('drop', 'fill'),
  order: oneOf('dmy', 'mdy'),
  type: oneOf('inner', 'left'),
  sample: oneOf(null, 'orders', 'customers'),
  fileId: (value) => value === null || typeof value === 'string',
  match: oneOf('all', 'any'),
  decimal: oneOf('point', 'comma'),
  as: oneOf('text', 'number', 'date'),
  direction: oneOf('asc', 'desc'),
  limit: (value) => value === null || typeof value === 'number',
  period: oneOf('day', 'week', 'month'),
  chart: oneOf('number', 'bar', 'line', 'table'),
  conditions: listOf(shaped({
    column: text, value: text, as: oneOf('text', 'number', 'date'),
    test: oneOf('is', 'is_not', 'contains', 'empty', 'not_empty', 'gt', 'gte', 'lt', 'lte'),
  })),
  measures: listOf(shaped({ column: text, fn: oneOf('rows', 'count', 'sum', 'avg', 'min', 'max') })),
};
const layoutCheck = listOf(shaped({ id: text, wide: (value) => typeof value === 'boolean' }));

/** True when every saved setting has a type the node can work with. */
function isUsable(config: object, defaults: object): boolean {
  return Object.entries(defaults).every(([key, fallback]) => {
    const value = (config as Record<string, unknown>)[key];
    if (Object.hasOwn(CHECKS, key)) return CHECKS[key](value);
    if (Array.isArray(fallback)) return listOf(text)(value);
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
    // Layout is cosmetic: a bad one is forgotten rather than costing the whole pipeline.
    const layout = layoutCheck(saved.layout) ? saved.layout! : [];
    return { nodes, edges, layout };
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
  moveTile(id: string, by: -1 | 1): void;
  toggleWide(id: string): void;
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
  moveTile(id, by) {
    set((s) => ({ layout: moveTile(s, id, by) }));
  },
  toggleWide(id) {
    set((s) => ({ layout: toggleWide(s, id) }));
  },
  reset() {
    set({ ...exampleGraph(), selectedId: null });
  },
}));

useGraph.subscribe(({ nodes, edges, layout }, before) => {
  if (nodes === before.nodes && edges === before.edges && layout === before.layout) return;
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify({ nodes, edges, layout }));
  } catch {
    // Storage full or blocked: the canvas still works, it just will not survive a reload.
  }
});
