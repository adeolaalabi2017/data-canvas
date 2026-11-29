import { ident } from '../engine/sql';
import { missingColumn } from './shared';
import type { Configs, NodeDef } from './types';
import { unreadableSQL } from './values';

/** The columns this chart reads. */
const wanted = (config: Configs['tile']) =>
  config.chart === 'table' ? [] : config.chart === 'number' ? [config.valueColumn] : [config.labelColumn, config.valueColumn];

export const tile: NodeDef<'tile'> = {
  kind: 'tile',
  label: 'Dashboard tile',
  inputs: 1,
  outputs: 0,
  unreadable: 'unreadable values',
  defaults: { title: 'New tile', chart: 'number', labelColumn: '', valueColumn: '', prefix: '', decimals: 0, decimal: 'point' },
  uses: (config) => wanted(config).filter(Boolean).map((column) => ({ port: 0, column })),
  validate(config, [input]) {
    if (!config.title.trim()) return 'Enter a title';
    if (config.chart !== 'table' && !config.valueColumn) return 'Choose a value column';
    if ((config.chart === 'bar' || config.chart === 'line') && !config.labelColumn) return 'Choose a label column';
    if (!(Number.isInteger(config.decimals) && config.decimals >= 0 && config.decimals <= 6)) return 'Decimals must be 0 to 6';
    return missingColumn(wanted(config), input.columns);
  },
  columns: (_config, [input]) => input.columns,
  toSQL: (_config, [input]) => `SELECT * FROM ${ident(input.view)}`,
  unparsedSQL(config, [input]) {
    const count = config.chart === 'table' ? '0' : unreadableSQL(ident(config.valueColumn), 'number', config.decimal);
    return `SELECT ${count} AS n FROM ${ident(input.view)}`;
  },
};
