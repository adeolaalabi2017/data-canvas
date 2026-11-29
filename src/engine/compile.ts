import { registry } from '../nodes/registry';
import type { NodeDef, NodeKind, Relation } from '../nodes/types';
import { topoOrder, type Graph } from './graph';

export interface Step {
  nodeId: string;
  view: string;
  columns: string[];
  sql: string | null;
  unparsedSQL: string | null;
  /** Changes whenever this node or anything upstream of it changes. */
  signature: string;
  status: 'ready' | 'unconfigured' | 'waiting';
  message: string | null;
}

export const viewName = (nodeId: string) => `n_${nodeId.replace(/[^a-zA-Z0-9]/g, '_')}`;

export function compile(g: Graph): Step[] {
  const done = new Map<string, Step>();
  return topoOrder(g).map((id) => {
    const node = g.nodes.find((n) => n.id === id)!;
    // The registry is keyed by kind, so the config matches the definition.
    const def = registry[node.kind] as unknown as NodeDef<NodeKind>;
    const parents = Array.from({ length: def.inputs }, (_, port) => {
      const edge = g.edges.find((e) => e.target === id && e.port === port);
      return edge ? done.get(edge.source) : undefined;
    });

    const blocked = (status: 'unconfigured' | 'waiting', message: string): Step => ({
      nodeId: id, view: viewName(id), columns: [], sql: null, unparsedSQL: null, signature: '', status, message,
    });
    const finish = (step: Step) => {
      done.set(id, step);
      return step;
    };

    if (parents.some((p) => !p)) return finish(blocked('unconfigured', 'Connect an input'));
    if (parents.some((p) => p!.status !== 'ready')) return finish(blocked('waiting', 'Waiting on upstream'));

    const inputs: Relation[] = parents.map((p) => ({ view: p!.view, columns: p!.columns }));
    const problem = def.validate(node.config, inputs);
    if (problem) return finish(blocked('unconfigured', problem));

    const sql = def.toSQL(node.config, inputs);
    const unparsedSQL = def.unparsedSQL?.(node.config, inputs) ?? null;
    return finish({
      nodeId: id,
      view: viewName(id),
      columns: def.columns(node.config, inputs),
      sql,
      unparsedSQL,
      // The count of unreadable values can change while the rows stay the same.
      signature: JSON.stringify([viewName(id), sql, unparsedSQL, parents.map((p) => p!.signature)]),
      status: 'ready',
      message: null,
    });
  });
}
