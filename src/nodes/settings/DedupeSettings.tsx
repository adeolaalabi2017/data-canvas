import { ColumnPicker } from './ColumnPicker';
import type { SettingsProps } from './types';

export function DedupeSettings({ config, inputs, onChange }: SettingsProps<'dedupe'>) {
  return (
    <ColumnPicker legend="Compare these columns" hint="Tick none to compare whole rows. The first match is kept."
      columns={inputs[0]} value={config.columns} onChange={(columns) => onChange({ columns })} />
  );
}
