import type { SettingsProps } from './types';

function KeySelect({ label, columns, value, onChange }: { label: string; columns: string[]; value: string; onChange(v: string): void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a column</option>
        {value && !columns.includes(value) && <option value={value}>{value} (not in input)</option>}
        {columns.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </label>
  );
}

export function JoinSettings({ config, inputs, onChange }: SettingsProps<'join'>) {
  return (
    <>
      <label className="field">
        <span>Rows to keep</span>
        <select value={config.type} onChange={(e) => onChange({ type: e.target.value as 'inner' | 'left' })}>
          <option value="inner">Only rows that match</option>
          <option value="left">Every left row</option>
        </select>
      </label>
      <KeySelect label="Left key" columns={inputs[0]} value={config.leftKey} onChange={(leftKey) => onChange({ leftKey })} />
      <KeySelect label="Right key" columns={inputs[1]} value={config.rightKey} onChange={(rightKey) => onChange({ rightKey })} />
    </>
  );
}
