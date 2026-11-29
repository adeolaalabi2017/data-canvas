import { topoOrder, type Graph } from '../engine/graph';
import { registry } from '../nodes/registry';
import type { NodeDef, NodeKind } from '../nodes/types';
import { nodeTitle } from '../ui/view';

/**
 * Names the columns that settings refer to but their inputs no longer have.
 * Unlike compiling, this looks past the first node that stops, so every affected node is named.
 */
export function swapProblems(g: Graph): string | null {
  /** What each node would pass on; absent when that cannot be known. */
  const known = new Map<string, string[]>();
  const columns = new Set<string>();
  const affected = new Set<string>();
  for (const id of topoOrder(g)) {
    const node = g.nodes.find((n) => n.id === id)!;
    const def = registry[node.kind] as unknown as NodeDef<NodeKind>;
    const inputs = Array.from({ length: def.inputs }, (_, port) =>
      known.get(g.edges.find((e) => e.target === id && e.port === port)?.source ?? ''),
    );
    if (inputs.some((input) => !input) || (node.kind === 'source' && !node.config.fileId)) continue;
    for (const { port, column } of def.uses(node.config)) {
      if (inputs[port]!.includes(column)) continue;
      columns.add(column);
      affected.add(id);
    }
    // Output columns follow from the settings even when a column they refer to is gone.
    known.set(id, def.columns(node.config, inputs.map((input) => ({ view: '', columns: input! }))));
  }
  if (!columns.size) return null;
  const named = [...columns].map((c) => `"${c}"`).join(', ');
  const titles = topoOrder(g).filter((id) => affected.has(id)).map((id) => nodeTitle(g.nodes, id));
  return `Missing column${columns.size > 1 ? 's' : ''} ${named} in ${titles.join(', ')}`;
}
