import { ident, lit } from '../engine/sql';
import { missingColumn } from './shared';
import type { NodeDef } from './types';

export const missing: NodeDef<'missing'> = {
  kind: 'missing',
  label: 'Missing values',
  inputs: 1,
  outputs: 1,
  uses: (config) => config.columns.map((column) => ({ port: 0, column })),
  defaults: { columns: [], mode: 'drop', fill: '' },
  validate: (config, [input]) =>
    missingColumn(config.columns, input.columns) ??
    (config.mode === 'fill' && config.fill === '' ? 'Enter a fill value' : null),
  columns: (_config, [input]) => input.columns,
  toSQL: (config, [input]) => {
    const chosen = (config.columns.length ? config.columns : input.columns).map(ident);
    const from = ident(input.view);
    if (config.mode === 'drop') {
      return `SELECT * FROM ${from} WHERE ${chosen.map((c) => `${c} IS NOT NULL`).join(' AND ')}`;
    }
    const replaced = chosen.map((c) => `coalesce(${c}, ${lit(config.fill)}) AS ${c}`).join(', ');
    return `SELECT * REPLACE (${replaced}) FROM ${from}`;
  },
};
