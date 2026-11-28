import type { Graph, PipelineEdge, PipelineNode } from '../src/engine/graph';
import type { Configs, NodeKind } from '../src/nodes/types';
import { registry } from '../src/nodes/registry';

export function node<K extends NodeKind>(id: string, kind: K, config: Partial<Configs[K]> = {}): PipelineNode {
  return { id, kind, config: { ...registry[kind].defaults, ...config }, position: { x: 0, y: 0 } } as PipelineNode;
}

export const edge = (source: string, target: string, port = 0): PipelineEdge => ({ id: `${source}-${target}-${port}`, source, target, port });

export const graph = (nodes: PipelineNode[], edges: PipelineEdge[] = []): Graph => ({ nodes, edges });
