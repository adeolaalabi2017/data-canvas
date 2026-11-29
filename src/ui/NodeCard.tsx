import { Handle, Position, type NodeProps } from '@xyflow/react';
import { registry } from '../nodes/registry';
import { useGraph } from '../store/graph';
import { useRuntime } from '../store/runtime';
import { NodeIcon } from './NodeIcon';
import { useCountUp } from './useCountUp';
import { useSteps } from './useSteps';
import { isCurrent, nodeTitle } from './view';

const PORT_TOP = 58;

export function NodeCard({ id }: NodeProps) {
  const nodes = useGraph((s) => s.nodes);
  const result = useRuntime((s) => s.results.get(id));
  const loadError = useRuntime((s) => s.loadErrors[id]);
  const step = useSteps().find((s) => s.nodeId === id);
  const node = nodes.find((n) => n.id === id);
  const rows = useCountUp(isCurrent(step, result) ? result!.rows : null);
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
          // Fixed heights keep wires level even when one card is taller.
          style={{ top: def.inputs > 1 ? (port === 0 ? 40 : 80) : PORT_TOP }}
          aria-label={def.inputs > 1 ? (port === 0 ? 'Left input' : 'Right input') : 'Input'} />
      ))}
      <div className="node-head">
        <NodeIcon kind={node.kind} />
        <div>
          {!title.startsWith(def.label) && <p className="node-kind">{def.label}</p>}
          <p className="node-title">{title}</p>
        </div>
      </div>
      {note ? (
        <p className={failed ? 'node-note error' : 'node-note'}>{note}</p>
      ) : (
        <p className="node-rows">
          <strong>{rows === null ? '…' : rows.toLocaleString('en')}</strong> <span>{current && result!.rows === 1 ? 'row' : 'rows'}</span>
          {current && result!.unparsed > 0 && <span className="flag">{result!.unparsed} {def.unreadable}</span>}
        </p>
      )}
      {def.outputs > 0 && <Handle id="out" type="source" position={Position.Right} style={{ top: PORT_TOP }} aria-label="Output" />}
    </div>
  );
}
