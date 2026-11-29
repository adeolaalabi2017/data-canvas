import { registry } from '../nodes/registry';
import type { Configs, NodeKind } from '../nodes/types';

export type PipelineNode = {
  [K in NodeKind]: { id: string; kind: K; config: Configs[K]; position: { x: number; y: number } };
}[NodeKind];

export interface PipelineEdge {
  id: string;
  source: string;
  target: string;
  port: number;
}

/** One dashboard tile's place and width. */
export interface TileLayout {
  id: string;
  wide: boolean;
}

export interface Graph {
  nodes: PipelineNode[];
  edges: PipelineEdge[];
  layout?: TileLayout[];
}

function reaches(g: Graph, from: string, to: string): boolean {
  return g.edges.some((e) => e.source === from && (e.target === to || reaches(g, e.target, to)));
}

/** Why this connection is not allowed, or null when it is. */
export function connectionError(g: Graph, source: string, target: string, port: number): string | null {
  const from = g.nodes.find((n) => n.id === source);
  const to = g.nodes.find((n) => n.id === target);
  if (!from || !to) return 'That node no longer exists';
  if (source === target) return 'A node cannot feed itself';
  if (registry[from.kind].outputs === 0) {
    return from.kind === 'output' ? 'An output node has nothing to pass on' : 'A tile has nothing to pass on';
  }
  if (port < 0 || port >= registry[to.kind].inputs) return 'That node has no such input';
  if (g.edges.some((e) => e.target === target && e.port === port)) return 'That input is already connected';
  if (reaches(g, target, source)) return 'That connection would create a loop';
  return null;
}

/** Node ids with every parent before its children. */
export function topoOrder(g: Graph): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    g.edges.filter((e) => e.target === id).forEach((e) => visit(e.source));
    order.push(id);
  };
  g.nodes.forEach((n) => visit(n.id));
  return order;
}
