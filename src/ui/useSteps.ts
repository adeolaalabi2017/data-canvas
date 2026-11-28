import { useMemo } from 'react';
import { compile } from '../engine/compile';
import { useGraph } from '../store/graph';

export function useSteps() {
  const nodes = useGraph((s) => s.nodes);
  const edges = useGraph((s) => s.edges);
  return useMemo(() => compile({ nodes, edges }), [nodes, edges]);
}
