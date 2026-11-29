import { ident, ROW_ID } from '../engine/sql';
import { missingColumn } from './shared';
import type { NodeDef } from './types';
import { keySQL, unreadableSQL } from './values';

export const sort: NodeDef<'sort'> = {
  kind: 'sort',
  label: 'Sort and top N',
  inputs: 1,
  outputs: 1,
  unreadable: 'unreadable values',
  defaults: { column: '', as: 'number', direction: 'asc', limit: null, decimal: 'point' },
  uses: (config) => (config.column ? [{ port: 0, column: config.column }] : []),
  validate(config, [input]) {
    if (!config.column) return 'Choose a column';
    if (config.limit !== null && !(Number.isInteger(config.limit) && config.limit >= 1)) return 'Enter a row limit of 1 or more';
    return missingColumn([config.column], input.columns);
  },
  columns: (_config, [input]) => input.columns,
  toSQL(config, [input]) {
    const key = keySQL(ident(config.column), config.as, config.decimal);
    const direction = config.direction === 'desc' ? 'DESC' : 'ASC';
    const ordered = `SELECT * REPLACE (row_number() OVER (ORDER BY ${key} ${direction} NULLS LAST, ${ROW_ID}) AS ${ROW_ID}) FROM ${ident(input.view)}`;
    return config.limit === null ? ordered : `SELECT * FROM (${ordered}) AS ranked WHERE ${ROW_ID} <= ${config.limit}`;
  },
  unparsedSQL(config, [input]) {
    const count = config.as === 'text' ? '0' : unreadableSQL(ident(config.column), config.as, config.decimal);
    return `SELECT ${count} AS n FROM ${ident(input.view)}`;
  },
};
