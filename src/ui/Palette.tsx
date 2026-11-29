import { useReactFlow } from '@xyflow/react';
import { registry } from '../nodes/registry';
import type { NodeKind } from '../nodes/types';
import { useGraph } from '../store/graph';
import { KIND_DRAG_TYPE } from './Canvas';
import { NodeIcon } from './NodeIcon';

const HELP: Record<NodeKind, string> = {
  source: 'Bring in a file',
  dedupe: 'Keep one of each row',
  missing: 'Drop or fill blanks',
  dates: 'One date format',
  join: 'Combine two tables',
  output: 'Download the result',
  filter: 'Keep matching rows',
  sort: 'Order and cut rows',
  summarize: 'Totals per group',
  tile: 'Show on the dashboard',
};

const GROUPS: [string, NodeKind[]][] = [
  ['Clean', ['source', 'dedupe', 'missing', 'dates', 'join', 'output']],
  ['Analyse', ['filter', 'summarize', 'sort', 'tile']],
];

export function Palette({ onAdd }: { onAdd(): void }) {
  const { screenToFlowPosition } = useReactFlow();

  function add(kind: NodeKind) {
    const box = document.querySelector('.canvas')!.getBoundingClientRect();
    const centre = screenToFlowPosition({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
    // Step new nodes down so they do not stack exactly.
    const offset = (useGraph.getState().nodes.length % 5) * 28;
    useGraph.getState().addNode(kind, { x: centre.x - 100 + offset, y: centre.y - 50 + offset });
    onAdd();
  }

  return (
    <>
      {GROUPS.map(([name, kinds]) => (
        <section key={name} aria-label={name}>
          <h3>{name}</h3>
          <ul className="palette">
            {kinds.map((kind) => (
              <li key={kind}>
                <button type="button" draggable title={HELP[kind]} onClick={() => add(kind)}
                  onDragStart={(e) => e.dataTransfer.setData(KIND_DRAG_TYPE, kind)}>
                  <NodeIcon kind={kind} />
                  <strong>{registry[kind].label}</strong>
                  <span>{HELP[kind]}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
