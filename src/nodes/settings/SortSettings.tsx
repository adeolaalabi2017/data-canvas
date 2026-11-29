import { Choice, COMPARE } from './Choice';
import { ColumnSelect } from './ColumnSelect';
import { DecimalSelect } from './DecimalSelect';
import type { SettingsProps } from './types';

export function SortSettings({ config, inputs, onChange }: SettingsProps<'sort'>) {
  return (
    <>
      <ColumnSelect label="Order by" columns={inputs[0]} value={config.column} onChange={(column) => onChange({ column })} />
      <Choice label="Compare as" value={config.as} options={COMPARE} onChange={(as) => onChange({ as })} />
      <Choice label="Direction" value={config.direction} onChange={(direction) => onChange({ direction })}
        options={[['asc', 'Smallest first'], ['desc', 'Largest first']]} />
      <label className="field">
        <span>Keep only the first (empty keeps all)</span>
        <input type="number" min={1} step={1} value={config.limit ?? ''}
          onChange={(e) => onChange({ limit: e.target.value === '' ? null : Number(e.target.value) })} />
      </label>
      {config.as === 'number' && <DecimalSelect value={config.decimal} onChange={(decimal) => onChange({ decimal })} />}
    </>
  );
}
