import type { Condition, Test } from '../types';
import { Choice, COMPARE } from './Choice';
import { ColumnSelect } from './ColumnSelect';
import { DecimalSelect } from './DecimalSelect';
import type { SettingsProps } from './types';

const TESTS: readonly (readonly [Test, string])[] = [
  ['is', 'is'], ['is_not', 'is not'], ['contains', 'contains'], ['empty', 'is empty'], ['not_empty', 'is not empty'],
  ['gt', 'is greater than'], ['gte', 'is at least'], ['lt', 'is less than'], ['lte', 'is at most'],
];

export function FilterSettings({ config, inputs, onChange }: SettingsProps<'filter'>) {
  const edit = (index: number, patch: Partial<Condition>) =>
    onChange({ conditions: config.conditions.map((c, i) => (i === index ? { ...c, ...patch } : c)) });
  return (
    <>
      {config.conditions.length > 1 && (
        <Choice label="Keep rows that match" value={config.match} onChange={(match) => onChange({ match })}
          options={[['all', 'All conditions'], ['any', 'Any condition']]} />
      )}
      {config.conditions.map((c, i) => {
        const valued = c.test !== 'empty' && c.test !== 'not_empty';
        return (
          <fieldset className="group" key={i}>
            <legend>Condition {i + 1}</legend>
            <ColumnSelect label="Column" columns={inputs[0]} value={c.column} onChange={(column) => edit(i, { column })} />
            <Choice label="Test" value={c.test} options={TESTS} onChange={(test) => edit(i, { test })} />
            {valued && c.test !== 'contains' && <Choice label="Compare as" value={c.as} options={COMPARE} onChange={(as) => edit(i, { as })} />}
            {valued && (
              <label className="field">
                <span>Value</span>
                <input type="text" value={c.value} onChange={(e) => edit(i, { value: e.target.value })} />
              </label>
            )}
            <button type="button" onClick={() => onChange({ conditions: config.conditions.filter((_, n) => n !== i) })}>Remove condition</button>
          </fieldset>
        );
      })}
      <button type="button" className="add"
        onClick={() => onChange({ conditions: [...config.conditions, { column: '', test: 'is', value: '', as: 'text' }] })}>
        Add condition
      </button>
      {config.conditions.some((c) => c.as === 'number') && <DecimalSelect value={config.decimal} onChange={(decimal) => onChange({ decimal })} />}
    </>
  );
}
