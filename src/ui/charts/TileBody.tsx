import { useState } from 'react';
import type { TileData } from '../../engine/tiles';
import type { Configs } from '../../nodes/types';
import { BarChart } from './BarChart';
import { formatValue } from './format';
import { LineChart } from './LineChart';
import { TableTile } from './TableTile';

/** Draws one tile's data. */
export function TileBody({ config, data }: { config: Configs['tile']; data: TileData }) {
  const [asTable, setAsTable] = useState(false);

  if (data.chart === 'problem') return <p className="hint">{data.message}</p>;
  if (data.chart === 'number') {
    // Decimals and the prefix are set smaller so the whole number leads.
    const shown = formatValue(data.value.text, config);
    const [, sign, prefix, whole, fraction = ''] = shown.match(/^(-?)([^0-9–]*)([0-9,–]+)(\..*)?$/) ?? [null, '', '', shown];
    return (
      <p className="big-number">
        {sign}{prefix && <span>{prefix}</span>}{whole}{fraction && <span>{fraction}</span>}
      </p>
    );
  }
  if (data.chart === 'table') {
    return (
      <>
        <TableTile title={config.title} columns={data.columns} rows={data.rows} />
        {data.omitted > 0 && <p className="hint">{data.omitted.toLocaleString('en')} more rows not shown</p>}
      </>
    );
  }

  const Chart = data.chart === 'bar' ? BarChart : LineChart;
  return (
    <>
      {asTable ? (
        <TableTile title={config.title} columns={[config.labelColumn, config.valueColumn]}
          rows={data.points.map((p) => [p.label, p.text === null ? null : formatValue(p.text, config)])} />
      ) : (
        <Chart title={config.title} points={data.points} format={config} />
      )}
      <div className="tile-foot">
        <button type="button" className="quiet" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>Show as table</button>
        {data.omitted > 0 && <p className="hint">{data.omitted.toLocaleString('en')} more rows not shown</p>}
      </div>
    </>
  );
}
