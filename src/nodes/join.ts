import { ident, ROW_ID } from '../engine/sql';
import { uniqueName } from './names';
import { missingColumn } from './shared';
import type { NodeDef, Relation } from './types';

function rightNames(left: Relation, right: Relation): string[] {
  const taken = new Set([ROW_ID, ...left.columns].map((c) => c.toLowerCase()));
  return right.columns.map((column) => uniqueName(column, taken, '_right'));
}

export const join: NodeDef<'join'> = {
  kind: 'join',
  label: 'Join',
  inputs: 2,
  outputs: 1,
  uses: (config) =>
    [config.leftKey, config.rightKey].flatMap((column, port) => (column ? [{ port, column }] : [])),
  defaults: { type: 'inner', leftKey: '', rightKey: '' },
  validate: (config, [left, right]) =>
    !config.leftKey || !config.rightKey
      ? 'Choose a key on both sides'
      : (missingColumn([config.leftKey], left.columns) ?? missingColumn([config.rightKey], right.columns)),
  columns: (_config, [left, right]) => [...left.columns, ...rightNames(left, right)],
  toSQL: (config, [left, right]) => {
    const names = rightNames(left, right);
    const select = [
      `row_number() OVER (ORDER BY l.${ROW_ID}, r.${ROW_ID}) AS ${ROW_ID}`,
      ...left.columns.map((c) => `l.${ident(c)} AS ${ident(c)}`),
      ...right.columns.map((c, i) => `r.${ident(c)} AS ${ident(names[i])}`),
    ].join(', ');
    const type = config.type === 'left' ? 'LEFT' : 'INNER';
    return `SELECT ${select} FROM ${ident(left.view)} AS l ${type} JOIN ${ident(right.view)} AS r ON l.${ident(config.leftKey)} = r.${ident(config.rightKey)}`;
  },
};
