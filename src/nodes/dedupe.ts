import { ident, ROW_ID } from '../engine/sql';
import { missingColumn } from './shared';
import type { NodeDef } from './types';

export const dedupe: NodeDef<'dedupe'> = {
  kind: 'dedupe',
  label: 'Remove duplicates',
  inputs: 1,
  outputs: 1,
  uses: (config) => config.columns.map((column) => ({ port: 0, column })),
  defaults: { columns: [] },
  validate: (config, [input]) => missingColumn(config.columns, input.columns),
  columns: (_config, [input]) => input.columns,
  toSQL: (config, [input]) => {
    const keys = (config.columns.length ? config.columns : input.columns).map(ident).join(', ');
    return `SELECT * FROM ${ident(input.view)} QUALIFY row_number() OVER (PARTITION BY ${keys} ORDER BY ${ROW_ID}) = 1`;
  },
};
