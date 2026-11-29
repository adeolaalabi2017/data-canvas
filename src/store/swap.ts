import type { Step } from '../engine/compile';
import type { Graph } from '../engine/graph';
import { registry } from '../nodes/registry';
import type { NodeDef, NodeKind } from '../nodes/types';
import { nodeTitle } from '../ui/view';

/** Names the columns that settings refer to but their inputs no longer have. */
export function swapProblems(g: Graph, steps: Step[]): string | null {
  const columns = new Set<string>();
  const affected: string[] = [];
  for (const node of g.nodes) {
    const def = registry[node.kind] as unknown as NodeDef<NodeKind>;
    let lacking = false;
    for (const { port, column } of def.uses(node.config)) {
      const wire = g.edges.find((e) => e.target === node.id && e.port === port);
      const parent = steps.find((s) => s.nodeId === wire?.source);
      if (parent?.status !== 'ready' || parent.columns.includes(column)) continue;
      columns.add(column);
      lacking = true;
    }
    if (lacking) affected.push(nodeTitle(g.nodes, node.id));
  }
  if (!columns.size) return null;
  const named = [...columns].map((c) => `"${c}"`).join(', ');
  return `Missing column${columns.size > 1 ? 's' : ''} ${named} in ${affected.join(', ')}`;
}
