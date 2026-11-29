import { useRuntime } from '../store/runtime';

/** Shown over either view until the data engine is ready. */
export function EngineProgress() {
  const engine = useRuntime((s) => s.engine);
  const download = useRuntime((s) => s.download);
  if (engine !== 'booting') return null;

  const downloading = download !== null && download < 1;
  const label = downloading ? 'Downloading the data engine' : 'Starting the data engine';
  return (
    <div className="engine-progress">
      <p id="engine-progress-label">{label}</p>
      {downloading && <strong aria-hidden="true">{Math.round(download * 100)}<span>%</span></strong>}
      {/* Without a value the bar shows that work continues but cannot be measured. */}
      <progress aria-labelledby="engine-progress-label" {...(downloading ? { value: download } : {})} />
      <p className="hint">The first visit takes longest. Your data stays in this browser.</p>
    </div>
  );
}
