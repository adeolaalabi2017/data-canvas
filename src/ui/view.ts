import type { Step } from '../engine/compile';
import type { Graph, PipelineNode } from '../engine/graph';
import type { NodeResult } from '../engine/run';
import { registry } from '../nodes/registry';

export function nodeTitle(nodes: PipelineNode[], id: string): string {
  const node = nodes.find((n) => n.id === id);
  if (!node) return '';
  if (node.kind === 'source' && node.config.fileName) return node.config.fileName;
  if (node.kind === 'tile' && node.config.title.trim()) return node.config.title;
  const peers = nodes.filter((n) => n.kind === node.kind);
  const label = registry[node.kind].label;
  return peers.length > 1 ? `${label} ${peers.indexOf(node) + 1}` : label;
}

/** Columns arriving at each input port; empty when the parent is not ready. */
export function inputColumns(g: Graph, steps: Step[], id: string): string[][] {
  const node = g.nodes.find((n) => n.id === id)!;
  return Array.from({ length: registry[node.kind].inputs }, (_, port) => {
    const edge = g.edges.find((e) => e.target === id && e.port === port);
    return steps.find((s) => s.nodeId === edge?.source)?.columns ?? [];
  });
}

/** True when the result describes the pipeline as it is configured now. */
export const isCurrent = (step: Step | undefined, result: NodeResult | undefined) =>
  step?.status === 'ready' && result?.status === 'ok' && result.signature === step.signature;

export function formatSql(sql: string): string {
  // Odd-numbered parts are quoted identifiers or literals and stay as they are.
  return sql
    .split(/("(?:[^"]|"")*"|'(?:[^']|'')*')/)
    .map((part, i) => (i % 2 ? part : part.replace(/ (FROM|WHERE|QUALIFY|INNER JOIN|LEFT JOIN|ON) /g, '\n$1 ')))
    .join('');
}

/** The first thing upstream (or at the node) that stops it from updating, if anything has failed. */
export function blockedReason(
  g: Graph,
  steps: Step[],
  results: Map<string, NodeResult>,
  id: string,
  loadErrors: Record<string, string> = {},
): string | null {
  for (const edge of g.edges.filter((e) => e.target === id)) {
    const upstream = blockedReason(g, steps, results, edge.source, loadErrors);
    if (upstream) return upstream;
  }
  const step = steps.find((s) => s.nodeId === id);
  const result = results.get(id);
  const own =
    loadErrors[id] ?? (step?.status === 'unconfigured' ? step.message : result?.status === 'error' ? result.message : null);
  return own ? `${nodeTitle(g.nodes, id)}: ${own}` : null;
}

/** A chosen file that could not be read, anywhere upstream. The old file's results are still there. */
export function fileProblem(g: Graph, loadErrors: Record<string, string>, id: string): string | null {
  if (loadErrors[id]) return `${nodeTitle(g.nodes, id)}: ${loadErrors[id]}`;
  for (const edge of g.edges.filter((e) => e.target === id)) {
    const upstream = fileProblem(g, loadErrors, edge.source);
    if (upstream) return upstream;
  }
  return null;
}
