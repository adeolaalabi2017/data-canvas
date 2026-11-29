import { ColumnSelect } from './ColumnSelect';
import type { SettingsProps } from './types';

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
      <ColumnSelect label="Left key" columns={inputs[0]} value={config.leftKey} onChange={(leftKey) => onChange({ leftKey })} />
      <ColumnSelect label="Right key" columns={inputs[1]} value={config.rightKey} onChange={(rightKey) => onChange({ rightKey })} />
    </>
  );
}
