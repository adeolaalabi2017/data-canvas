import { ColumnPicker } from './ColumnPicker';
import type { SettingsProps } from './types';

export function DatesSettings({ config, inputs, onChange }: SettingsProps<'dates'>) {
  return (
    <>
      <label className="field">
        <span>Numbers like 03/04/2025 mean</span>
        <select value={config.order} onChange={(e) => onChange({ order: e.target.value as 'dmy' | 'mdy' })}>
          <option value="dmy">3 April (day first)</option>
          <option value="mdy">4 March (month first)</option>
        </select>
      </label>
      <ColumnPicker legend="Date columns" hint="Output is YYYY-MM-DD. Values that are not dates become empty."
        columns={inputs[0]} value={config.columns} onChange={(columns) => onChange({ columns })} />
    </>
  );
}
