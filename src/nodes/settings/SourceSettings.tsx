import { useRuntime } from '../../store/runtime';
import type { SettingsProps } from './types';

export function SourceSettings({ nodeId, config }: SettingsProps<'source'>) {
  const { loadFile, useSample: chooseSample, engine, loadErrors } = useRuntime();
  return (
    <>
      <label className="field">
        <span>CSV file</span>
        <input
          type="file"
          accept=".csv,.tsv,.txt,text/csv"
          disabled={engine !== 'ready'}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void loadFile(nodeId, file);
            e.target.value = '';
          }}
        />
      </label>
      {loadErrors[nodeId] && <p className="error" role="alert">{loadErrors[nodeId]}</p>}
      {config.fileName && !config.fileId && (
        <p className="hint">Your files are not stored. Choose {config.fileName} again to continue.</p>
      )}
      {config.fileName && config.fileId && <p className="hint">Using {config.fileName}, {config.columns.length} columns.</p>}
      <div className="field">
        <span>Or use sample data</span>
        <div className="row">
          <button type="button" onClick={() => chooseSample(nodeId, 'orders')}>Orders</button>
          <button type="button" onClick={() => chooseSample(nodeId, 'customers')}>Customers</button>
        </div>
      </div>
    </>
  );
}
