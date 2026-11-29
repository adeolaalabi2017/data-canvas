import type { Graph, TileLayout } from '../engine/graph';

/** Tiles in dashboard order: the saved order first, then tiles added since. */
export function orderedTiles(g: Graph): TileLayout[] {
  const tiles = new Set(g.nodes.filter((n) => n.kind === 'tile').map((n) => n.id));
  const placed = new Set<string>();
  const saved = (g.layout ?? []).filter((t) => {
    const keep = tiles.has(t.id) && !placed.has(t.id);
    placed.add(t.id);
    return keep;
  });
  return [...saved, ...[...tiles].filter((id) => !placed.has(id)).map((id) => ({ id, wide: false }))];
}

export function moveTile(g: Graph, id: string, by: -1 | 1): TileLayout[] {
  const tiles = orderedTiles(g);
  const from = tiles.findIndex((t) => t.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= tiles.length) return tiles;
  [tiles[from], tiles[to]] = [tiles[to], tiles[from]];
  return tiles;
}

export const toggleWide = (g: Graph, id: string): TileLayout[] =>
  orderedTiles(g).map((t) => (t.id === id ? { ...t, wide: !t.wide } : t));
