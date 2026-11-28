import { useState } from 'react';
import { exportStep } from '../../engine/run';
import { useRuntime } from '../../store/runtime';
import { useSteps } from '../../ui/useSteps';
import { isCurrent } from '../../ui/view';
import type { SettingsProps } from './types';

export function OutputSettings({ nodeId, config, onChange }: SettingsProps<'output'>) {
  const steps = useSteps();
  const { results, withDb } = useRuntime();
  const [problem, setProblem] = useState<string | null>(null);
  const step = steps.find((s) => s.nodeId === nodeId);
  const ready = isCurrent(step, results.get(nodeId));

  async function download() {
    setProblem(null);
    try {
      const bytes = await withDb((db) => exportStep(db, steps, nodeId));
      const url = URL.createObjectURL(new Blob([bytes.slice()], { type: 'text/csv' }));
      const name = config.fileName.trim();
      const link = Object.assign(document.createElement('a'), { href: url, download: /\.csv$/i.test(name) ? name : `${name}.csv` });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <>
      <label className="field">
        <span>File name</span>
        <input type="text" value={config.fileName} onChange={(e) => onChange({ fileName: e.target.value })} />
      </label>
      <button type="button" className="primary" disabled={!ready} onClick={() => void download()}>Download CSV</button>
      {problem && <p className="error" role="alert">{problem}</p>}
    </>
  );
}
