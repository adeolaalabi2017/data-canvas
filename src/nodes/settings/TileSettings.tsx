import { Choice } from './Choice';
import { ColumnSelect } from './ColumnSelect';
import { DecimalSelect } from './DecimalSelect';
import type { SettingsProps } from './types';

export function TileSettings({ config, inputs, onChange }: SettingsProps<'tile'>) {
  const series = config.chart === 'bar' || config.chart === 'line';
  return (
    <>
      <label className="field">
        <span>Title</span>
        <input type="text" value={config.title} onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <Choice label="Show as" value={config.chart} onChange={(chart) => onChange({ chart })}
        options={[['number', 'Big number'], ['bar', 'Bar chart'], ['line', 'Line chart'], ['table', 'Table']]} />
      {series && <ColumnSelect label="Labels from" columns={inputs[0]} value={config.labelColumn} onChange={(labelColumn) => onChange({ labelColumn })} />}
      {config.chart !== 'table' && (
        <>
          <ColumnSelect label="Values from" columns={inputs[0]} value={config.valueColumn} onChange={(valueColumn) => onChange({ valueColumn })} />
          <label className="field">
            <span>Prefix, such as a currency sign</span>
            <input type="text" value={config.prefix} onChange={(e) => onChange({ prefix: e.target.value })} />
          </label>
          <label className="field">
            <span>Decimal places</span>
            <input type="number" min={0} max={6} step={1} value={config.decimals}
              onChange={(e) => onChange({ decimals: Number(e.target.value) })} />
          </label>
          <DecimalSelect value={config.decimal} onChange={(decimal) => onChange({ decimal })} />
        </>
      )}
    </>
  );
}
