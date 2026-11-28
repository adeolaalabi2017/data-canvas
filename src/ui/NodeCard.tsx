import { Handle, Position, type NodeProps } from '@xyflow/react';
import { registry } from '../nodes/registry';
import { useGraph } from '../store/graph';
import { useRuntime } from '../store/runtime';
import { useSteps } from './useSteps';
import { isCurrent, nodeTitle } from './view';

export function NodeCard({ id }: NodeProps) {
  const nodes = useGraph((s) => s.nodes);
  const result = useRuntime((s) => s.results.get(id));
  const loadError = useRuntime((s) => s.loadErrors[id]);
  const step = useSteps().find((s) => s.nodeId === id);
  const node = nodes.find((n) => n.id === id);
  if (!node || !step) return null;

  const def = registry[node.kind];
  const title = nodeTitle(nodes, id);
  const current = isCurrent(step, result);
  const failed = loadError ?? (result?.status === 'error' ? result.message : null);
  const note = failed ?? (step.status !== 'ready' ? step.message : result?.status === 'waiting' ? result.message : null);

  return (
    <div className="node" data-state={failed ? 'error' : current ? 'ok' : 'idle'}>
      {Array.from({ length: def.inputs }, (_, port) => (
        <Handle key={port} id={`in-${port}`} type="target" position={Position.Left}
          style={def.inputs > 1 ? { top: port === 0 ? '32%' : '72%' } : undefined}
          aria-label={def.inputs > 1 ? (port === 0 ? 'Left input' : 'Right input') : 'Input'} />
      ))}
      {title !== def.label && <p className="node-kind">{def.label}</p>}
      <p className="node-title">{title}</p>
      {note ? (
        <p className={failed ? 'node-note error' : 'node-note'}>{note}</p>
      ) : (
        <p className="node-rows">
          <strong>{current ? result!.rows!.toLocaleString('en') : '…'}</strong> <span>rows</span>
          {current && result!.unparsed > 0 && <span className="flag">{result!.unparsed} unreadable dates</span>}
        </p>
      )}
      {node.kind !== 'output' && <Handle id="out" type="source" position={Position.Right} aria-label="Output" />}
    </div>
  );
}
