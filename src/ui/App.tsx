import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import { useEffect, useState } from 'react';
import { createBrowserExecutor } from '../engine/duckdb';
import type { SampleName } from '../nodes/types';
import { useGraph } from '../store/graph';
import { useRuntime } from '../store/runtime';
import { Canvas, FIT } from './Canvas';
import { EngineProgress } from './EngineProgress';
import { Inspector } from './Inspector';
import { Palette } from './Palette';
import { Preview } from './Preview';
import { ThemeSelect } from './ThemeSelect';
import { useCountUp } from './useCountUp';
import { useNarrow } from './useNarrow';
import { useSteps } from './useSteps';
import { isCurrent } from './view';

async function fetchSample(name: SampleName) {
  const response = await fetch(`${import.meta.env.BASE_URL}samples/${name}.csv`);
  if (!response.ok) throw new Error(`Could not load the ${name} sample (${response.status})`);
  return new Uint8Array(await response.arrayBuffer());
}

let booted = false;

/** Boots the engine once and reruns the pipeline shortly after it changes. */
function useEngine() {
  const engine = useRuntime((s) => s.engine);
  // Positions are left out: moving a node does not change the data.
  const shape = useGraph((s) => JSON.stringify([s.nodes.map((n) => [n.id, n.kind, n.config]), s.edges]));

  useEffect(() => {
    if (booted) return;
    booted = true;
    void useRuntime.getState().init(createBrowserExecutor, fetchSample);
  }, []);

  useEffect(() => {
    if (engine !== 'ready') return;
    const timer = setTimeout(() => void useRuntime.getState().run(), 250);
    return () => clearTimeout(timer);
  }, [engine, shape]);
}

function Totals() {
  const nodes = useGraph((s) => s.nodes);
  const results = useRuntime((s) => s.results);
  const steps = useSteps();
  const total = (kind: 'source' | 'output') => {
    const wanted = nodes.filter((n) => n.kind === kind);
    const counts = wanted.map((n) => {
      const result = results.get(n.id);
      return isCurrent(steps.find((s) => s.nodeId === n.id), result) ? result!.rows! : null;
    });
    return counts.length && counts.every((c) => c !== null) ? counts.reduce<number>((a, b) => a + b!, 0) : null;
  };
  const format = (n: number | null) => (n === null ? '–' : n.toLocaleString('en'));
  const rowsIn = useCountUp(total('source'));
  const rowsOut = useCountUp(total('output'));
  return (
    <dl className="totals">
      <div><dt>Rows in</dt><dd>{format(rowsIn)}</dd></div>
      <div><dt>Rows out</dt><dd>{format(rowsOut)}</dd></div>
    </dl>
  );
}

function Workspace() {
  useEngine();
  const { engine, engineError, running } = useRuntime();
  const { fitView } = useReactFlow();
  const [notice, setNotice] = useState('');
  const narrow = useNarrow();
  const drawer = narrow ? ('auto' as const) : undefined;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  function reset() {
    useGraph.getState().reset();
    setTimeout(() => void fitView(FIT), 50);
  }

  const status = engine === 'booting' ? 'Loading the data engine…' : engine === 'failed' ? 'The data engine failed to start' : running ? 'Running…' : 'Up to date';

  return (
    <div className="app">
      <header className="topbar">
        <h1>Data Canvas</h1>
        <p className="status" role="status" data-state={engine === 'ready' ? (running ? 'busy' : 'ready') : engine === 'failed' ? 'failed' : 'busy'}>{status}</p>
        <Totals />
        {narrow && (
          <div className="row">
            <button type="button" popoverTarget="palette-panel">Add node</button>
            <button type="button" popoverTarget="settings-panel">Settings</button>
          </div>
        )}
        <ThemeSelect />
        <button type="button" onClick={reset}>Reset demo</button>
      </header>
      {engine === 'failed' && (
        <p className="banner error" role="alert">
          The data engine could not start: {engineError}. Reload the page, or try a current browser with WebAssembly enabled.
        </p>
      )}
      <nav id="palette-panel" className="side left" popover={drawer} aria-label="Add nodes">
        {narrow && <button type="button" className="close-drawer" popoverTarget="palette-panel" popoverTargetAction="hide">Close</button>}
        <h2>Add a node</h2>
        <Palette onAdd={() => narrow && document.getElementById('palette-panel')?.hidePopover()} />
      </nav>
      <main className="stage" aria-label="Pipeline canvas"><Canvas onNotice={setNotice} /><EngineProgress /></main>
      <aside id="settings-panel" className="side right" popover={drawer} aria-label="Node settings">
        {narrow && <button type="button" className="close-drawer" popoverTarget="settings-panel" popoverTargetAction="hide">Close</button>}
        <Inspector />
      </aside>
      <Preview />
      <p className="notice" role="alert">{notice}</p>
    </div>
  );
}

export function App() {
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  );
}
