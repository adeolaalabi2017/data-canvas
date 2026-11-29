import type { Measure } from '../types';
import { Choice } from './Choice';
import { ColumnPicker } from './ColumnPicker';
import { ColumnSelect } from './ColumnSelect';
import { DecimalSelect } from './DecimalSelect';
import type { SettingsProps } from './types';

const FUNCTIONS: readonly (readonly [Measure['fn'], string])[] = [
  ['rows', 'Count rows'], ['count', 'Count values'], ['sum', 'Sum'], ['avg', 'Average'], ['min', 'Smallest'], ['max', 'Largest'],
];

export function SummarizeSettings({ config, inputs, onChange }: SettingsProps<'summarize'>) {
  const edit = (index: number, patch: Partial<Measure>) =>
    onChange({ measures: config.measures.map((m, i) => (i === index ? { ...m, ...patch } : m)) });
  return (
    <>
      <ColumnPicker legend="Group by" hint="Tick none for a single total row."
        columns={inputs[0]} value={config.groups} onChange={(groups) => onChange({ groups })} />
      <ColumnSelect label="Group dates in" none="No date grouping" columns={inputs[0]} value={config.dateColumn}
        onChange={(dateColumn) => onChange({ dateColumn })} />
      {config.dateColumn && (
        <Choice label="By" value={config.period} onChange={(period) => onChange({ period })}
          options={[['day', 'Day'], ['week', 'Week (from Monday)'], ['month', 'Month']]} />
      )}
      {config.measures.map((m, i) => (
        <fieldset className="group" key={i}>
          <legend>Calculation {i + 1}</legend>
          <Choice label="Work out" value={m.fn} options={FUNCTIONS} onChange={(fn) => edit(i, { fn })} />
          {m.fn !== 'rows' && <ColumnSelect label="Of column" columns={inputs[0]} value={m.column} onChange={(column) => edit(i, { column })} />}
          <button type="button" onClick={() => onChange({ measures: config.measures.filter((_, n) => n !== i) })}>Remove calculation</button>
        </fieldset>
      ))}
      <button type="button" className="add" onClick={() => onChange({ measures: [...config.measures, { fn: 'rows', column: '' }] })}>
        Add calculation
      </button>
      <DecimalSelect value={config.decimal} onChange={(decimal) => onChange({ decimal })} />
    </>
  );
}
