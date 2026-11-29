import type { Configs } from '../nodes/types';
import { useGraph } from '../store/graph';
import { orderedTiles } from '../store/layout';
import { TileCard } from './TileCard';

export function Dashboard() {
  const { nodes, edges, layout } = useGraph();
  const tiles = orderedTiles({ nodes, edges, layout });
  return (
    <main className="dashboard" aria-label="Dashboard">
      {tiles.length === 0 ? (
        <p className="hint">No tiles yet. Add a Tile node on the canvas.</p>
      ) : (
        <div className="tiles">
          {tiles.map((t, i) => (
            <TileCard key={t.id} id={t.id} wide={t.wide} first={i === 0} last={i === tiles.length - 1}
              config={nodes.find((n) => n.id === t.id)!.config as Configs['tile']} />
          ))}
        </div>
      )}
    </main>
  );
}
