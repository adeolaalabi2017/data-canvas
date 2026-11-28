import { ident } from '../engine/sql';
import type { NodeDef } from './types';

export const sourceTable = (fileId: string) => `src_${fileId}`;

export const source: NodeDef<'source'> = {
  kind: 'source',
  label: 'CSV source',
  inputs: 0,
  outputs: 1,
  uses: () => [],
  defaults: { fileId: null, fileName: '', sample: null, columns: [] },
  validate: (config) => (config.fileId ? null : 'Choose a file'),
  columns: (config) => config.columns,
  toSQL: (config) => `SELECT * FROM ${ident(sourceTable(config.fileId!))}`,
};
