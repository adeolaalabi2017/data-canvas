import { ColumnPicker } from './ColumnPicker';
import type { SettingsProps } from './types';

export function MissingSettings({ config, inputs, onChange }: SettingsProps<'missing'>) {
  return (
    <>
      <label className="field">
        <span>When a value is empty</span>
        <select value={config.mode} onChange={(e) => onChange({ mode: e.target.value as 'drop' | 'fill' })}>
          <option value="drop">Drop the row</option>
          <option value="fill">Fill in a value</option>
        </select>
      </label>
      {config.mode === 'fill' && (
        <label className="field">
          <span>Fill value</span>
          <input type="text" value={config.fill} onChange={(e) => onChange({ fill: e.target.value })} />
        </label>
      )}
      <ColumnPicker legend="Check these columns" hint="Tick none to check every column."
        columns={inputs[0]} value={config.columns} onChange={(columns) => onChange({ columns })} />
    </>
  );
}
