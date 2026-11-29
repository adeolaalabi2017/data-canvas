import { useEffect, useState } from 'react';
import { tileData, type TileData } from '../engine/tiles';
import type { Configs } from '../nodes/types';
import { useRuntime } from '../store/runtime';
import { useSteps } from './useSteps';
import { isCurrent } from './view';

/** A tile's data, only ever for the pipeline and settings as they are now. */
export function useTileData(id: string, config: Configs['tile']): TileData | null {
  const steps = useSteps();
  const step = steps.find((s) => s.nodeId === id);
  const result = useRuntime((s) => s.results.get(id));
  const withDb = useRuntime((s) => s.withDb);
  // The tile's SQL passes rows through, so its settings are part of the key as well.
  const key = isCurrent(step, result) ? `${step!.signature}${JSON.stringify(config)}` : null;
  const [loaded, setLoaded] = useState<{ key: string; data: TileData } | null>(null);

  useEffect(() => {
    if (!key) return;
    let stale = false;
    withDb((db) => tileData(db, steps, id, config))
      .catch((error: Error): TileData => ({ chart: 'problem', message: error.message.split('\n')[0] }))
      .then((data) => !stale && setLoaded({ key, data }));
    return () => {
      stale = true;
    };
    // The key covers the steps, the id and the settings.
  }, [key, withDb]);

  return key && loaded?.key === key ? loaded.data : null;
}
