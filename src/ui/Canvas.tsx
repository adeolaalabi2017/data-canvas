import { Background, Controls, ReactFlow, useReactFlow, type Edge, type Node, type OnEdgesChange, type OnNodesChange } from '@xyflow/react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { PipelineEdge, PipelineNode } from '../engine/graph';
import type { NodeKind } from '../nodes/types';
import { registry } from '../nodes/registry';
import { useGraph } from '../store/graph';
import { useRuntime } from '../store/runtime';
import { NodeCard } from './NodeCard';
import { useLinger } from './useLinger';
import { nodeTitle } from './view';

export const KIND_DRAG_TYPE = 'application/x-node-kind';
const nodeTypes = { step: NodeCard };
export const FIT = { padding: '3%', maxZoom: 1 } as const;

// Merging over the previous objects keeps the sizes React Flow measured.
const toFlowNodes = (nodes: PipelineNode[], selectedId: string | null, previous: Node[]): Node[] =>
  nodes.map((n) => ({
    ...previous.find((p) => p.id === n.id),
    id: n.id, type: 'step', position: n.position, data: {}, selected: n.id === selectedId,
    ariaLabel: nodeTitle(nodes, n.id),
  }));

const toFlowEdges = (edges: PipelineEdge[], previous: Edge[]): Edge[] =>
  edges.map((e) => ({
    ...previous.find((p) => p.id === e.id),
    id: e.id, source: e.source, target: e.target, sourceHandle: 'out', targetHandle: `in-${e.port}`,
  }));

export function Canvas({ onNotice }: { onNotice(message: string): void }) {
  const { nodes, edges, selectedId, move, select, removeNode, removeEdge, connect, addNode } = useGraph();
  const { screenToFlowPosition, fitView } = useReactFlow();
  const surface = useRef<HTMLDivElement>(null);
  const flowing = useLinger(useRuntime((s) => s.running), 900);

  // Keep the whole pipeline in view when the canvas changes size.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void fitView(FIT), 150);
    });
    observer.observe(surface.current!);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [fitView]);
  // React Flow keeps its own measurements on these objects, so they live in local state.
  // Filled from the start so the first fit sees every node.
  const [flowNodes, setFlowNodes] = useState(() => toFlowNodes(nodes, selectedId, []));
  const [flowEdges, setFlowEdges] = useState(() => toFlowEdges(edges, []));

  useEffect(() => setFlowNodes((previous) => toFlowNodes(nodes, selectedId, previous)), [nodes, selectedId]);
  useEffect(() => setFlowEdges((previous) => toFlowEdges(edges, previous)), [edges]);

  const onNodesChange: OnNodesChange = (changes) => {
    setFlowNodes((current) => changes.applyTo(current));
    for (const change of changes) {
      if (change.type === 'remove') removeNode(change.id);
      if (change.type === 'select' && change.selected) select(change.id);
      if (change.type === 'position' && change.position && !change.dragging) move(change.id, change.position);
    }
  };

  const onEdgesChange: OnEdgesChange = (changes) => {
    setFlowEdges((current) => changes.applyTo(current));
    for (const change of changes) if (change.type === 'remove') removeEdge(change.id);
  };

  function onDrop(event: DragEvent) {
    event.preventDefault();
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const kind = event.dataTransfer.getData(KIND_DRAG_TYPE);
    if (Object.hasOwn(registry, kind)) return void addNode(kind as NodeKind, position);
    // A CSV dropped on the canvas becomes a new source.
    Array.from(event.dataTransfer.files).forEach((file, i) => {
      if (useRuntime.getState().engine !== 'ready') return onNotice('The data engine is still starting');
      const id = addNode('source', { x: position.x, y: position.y + i * 140 });
      void useRuntime.getState().loadFile(id, file);
    });
  }

  return (
    <div className="canvas" data-flowing={flowing || undefined} ref={surface} onDrop={onDrop} onDragOver={(e) => e.preventDefault()}>
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={(_, node) => move(node.id, node.position)}
        onPaneClick={() => select(null)}
        onConnect={({ source, target, targetHandle }) => {
          const problem = connect(source, target, Number(targetHandle?.slice(3) ?? 0));
          if (problem) onNotice(problem);
        }}
        deleteKeyCode={['Backspace', 'Delete']}
        fitView
        fitViewOptions={FIT}
        minZoom={0.2}
      >
        <Background gap={24} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
      {nodes.length === 0 && (
        <p className="canvas-empty">The canvas is empty. Add a CSV source from the node list, or drop a CSV file here.</p>
      )}
    </div>
  );
}
