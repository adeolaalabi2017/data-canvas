import { unreadableThrough } from '../engine/tiles';
import type { Configs } from '../nodes/types';
import { useGraph } from '../store/graph';
import { useRuntime } from '../store/runtime';
import { useView } from '../store/view';
import { TileBody } from './charts/TileBody';
import { useSteps } from './useSteps';
import { useTileData } from './useTileData';
import { blockedReason, fileProblem } from './view';

interface Props {
  id: string;
  config: Configs['tile'];
  wide: boolean;
  first: boolean;
  last: boolean;
}

export function TileCard({ id, config, wide, first, last }: Props) {
  const { nodes, edges, moveTile, toggleWide } = useGraph();
  const { results, loadErrors, engine } = useRuntime();
  const steps = useSteps();
  const show = useView((s) => s.show);
  const loaded = useTileData(id, config);
  const refused = fileProblem({ nodes, edges }, loadErrors, id);
  const data = refused ? null : loaded;
  const title = config.title.trim() || 'Untitled tile';
  const unreadable = data ? unreadableThrough({ nodes, edges }, results, id) : 0;
  const blocked = data ? null : (refused ?? blockedReason({ nodes, edges }, steps, results, id));
  const waiting = engine === 'failed' ? 'The data engine is not running' : 'Updating…';

  return (
    <article className="tile" data-chart={config.chart} data-wide={wide || undefined} aria-label={title}>
      <header>
        <h2>{title}</h2>
        {unreadable > 0 && (
          <p className="flag" title="Values that could not be read, here or earlier in the pipeline">{unreadable.toLocaleString('en')} unreadable values</p>
        )}
      </header>
      {data ? <TileBody config={config} data={data} /> : <p className={blocked ? 'error' : 'hint'}>{blocked ?? waiting}</p>}
      <div className="tile-actions">
        {/* aria-disabled, because a truly disabled button drops keyboard focus; moving past an end does nothing. */}
        <button type="button" className="quiet" aria-disabled={first} aria-label={`Move ${title} earlier`} onClick={() => moveTile(id, -1)}>←</button>
        <button type="button" className="quiet" aria-disabled={last} aria-label={`Move ${title} later`} onClick={() => moveTile(id, 1)}>→</button>
        <button type="button" className="quiet" aria-pressed={wide} aria-label={`Wide ${title}`} onClick={() => toggleWide(id)}>Wide</button>
        <button type="button" className="quiet" aria-label={`Open ${title} on the canvas`} onClick={() => show('canvas', id)}>Open node</button>
      </div>
    </article>
  );
}
