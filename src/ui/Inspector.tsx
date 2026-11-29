import type { ComponentType } from 'react';
import { connectionError } from '../engine/graph';
import { FilterSettings } from '../nodes/settings/FilterSettings';
import { SortSettings } from '../nodes/settings/SortSettings';
import { SummarizeSettings } from '../nodes/settings/SummarizeSettings';
import { TileSettings } from '../nodes/settings/TileSettings';
import { DatesSettings } from '../nodes/settings/DatesSettings';
import { DedupeSettings } from '../nodes/settings/DedupeSettings';
import { JoinSettings } from '../nodes/settings/JoinSettings';
import { MissingSettings } from '../nodes/settings/MissingSettings';
import { OutputSettings } from '../nodes/settings/OutputSettings';
import { SourceSettings } from '../nodes/settings/SourceSettings';
import type { SettingsProps } from '../nodes/settings/types';
import { registry } from '../nodes/registry';
import type { NodeKind } from '../nodes/types';
import { useGraph } from '../store/graph';
import { useSteps } from './useSteps';
import { formatSql, inputColumns, nodeTitle } from './view';

const settings: { [K in NodeKind]: ComponentType<SettingsProps<K>> } = {
  source: SourceSettings, dedupe: DedupeSettings, missing: MissingSettings,
  dates: DatesSettings, join: JoinSettings, output: OutputSettings,
  filter: FilterSettings, summarize: SummarizeSettings, sort: SortSettings, tile: TileSettings,
};

export function Inspector() {
  const { nodes, edges, selectedId, select, updateConfig, connect, removeEdge, removeNode } = useGraph();
  const steps = useSteps();
  const node = nodes.find((n) => n.id === selectedId);

  if (!node) {
    return (
      <div className="inspector">
        <p className="hint">Select a node to change its settings.</p>
        <label className="field">
          <span>Node</span>
          <select value="" onChange={(e) => select(e.target.value)}>
            <option value="" disabled>Choose a node</option>
            {nodes.map((n) => <option key={n.id} value={n.id}>{nodeTitle(nodes, n.id)}</option>)}
          </select>
        </label>
      </div>
    );
  }

  const def = registry[node.kind];
  const step = steps.find((s) => s.nodeId === node.id);
  const Settings = settings[node.kind] as unknown as ComponentType<SettingsProps<NodeKind>>;
  const graph = { nodes, edges };

  return (
    <div className="inspector" key={node.id}>
      <h2>{nodeTitle(nodes, node.id)}</h2>
      {Array.from({ length: def.inputs }, (_, port) => {
        const wire = edges.find((e) => e.target === node.id && e.port === port);
        const without = { nodes, edges: edges.filter((e) => e !== wire) };
        const choices = nodes.filter((n) => !connectionError(without, n.id, node.id, port));
        return (
          <label className="field" key={port}>
            <span>{def.inputs > 1 ? (port === 0 ? 'Left input' : 'Right input') : 'Input'}</span>
            <select value={wire?.source ?? ''} onChange={(e) => {
              if (wire) removeEdge(wire.id);
              if (e.target.value) connect(e.target.value, node.id, port);
            }}>
              <option value="">Not connected</option>
              {choices.map((n) => <option key={n.id} value={n.id}>{nodeTitle(nodes, n.id)}</option>)}
            </select>
          </label>
        );
      })}
      <Settings nodeId={node.id} config={node.config} inputs={inputColumns(graph, steps, node.id)}
        onChange={(patch) => updateConfig(node.id, patch)} />
      {step?.sql && (
        <details>
          <summary>SQL for this step</summary>
          <pre tabIndex={0}>{formatSql(step.sql)}</pre>
        </details>
      )}
      <button type="button" className="danger" onClick={() => removeNode(node.id)}>Delete node</button>
    </div>
  );
}
