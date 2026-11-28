import { ident } from '../engine/sql';
import type { NodeDef } from './types';

export const output: NodeDef<'output'> = {
  kind: 'output',
  label: 'Output',
  inputs: 1,
  defaults: { fileName: 'clean.csv' },
  validate: (config) => (config.fileName.trim() ? null : 'Enter a file name'),
  columns: (_config, [input]) => input.columns,
  toSQL: (_config, [input]) => `SELECT * FROM ${ident(input.view)}`,
};
