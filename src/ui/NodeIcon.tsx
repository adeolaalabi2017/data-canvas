import type { NodeKind } from '../nodes/types';

const PATHS: Record<NodeKind, string> = {
  // A sheet with a folded corner.
  source: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  // Two stacked copies.
  dedupe: 'M9 9h11v11H9zM15 9V4H4v11h5',
  // A dashed cell with a plus.
  missing: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 9v6M9 12h6',
  // A calendar.
  dates: 'M4 6h16v14H4zM4 11h16M9 3v5M15 3v5',
  // Two paths merging.
  join: 'M4 6h4c5 0 4 6 9 6h3M4 18h4c5 0 4-6 9-6M17 9l3 3-3 3',
  // A funnel.
  filter: 'M4 5h16l-6 7v6l-4 2v-8z',
  // Bars of falling length.
  sort: 'M4 7h16M4 12h11M4 17h6',
  // A sigma.
  summarize: 'M17 6V4H6l7 8-7 8h11v-2',
  // A chart in a frame.
  tile: 'M4 5h16v14H4zM8 15v-3M12 15V9M16 15v-5',
  // A download arrow.
  output: 'M12 4v11M7 11l5 5 5-5M5 20h14',
};

export function NodeIcon({ kind }: { kind: NodeKind }) {
  return (
    <span className="node-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d={PATHS[kind]} />
      </svg>
    </span>
  );
}
