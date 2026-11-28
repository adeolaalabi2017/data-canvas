import { ident, ROW_ID } from '../engine/sql';
import { missingColumn } from './shared';
import type { NodeDef, Relation } from './types';

/** DuckDB compares identifiers ignoring case, so names must differ by more than case. */
function rightNames(left: Relation, right: Relation): string[] {
  const taken = new Set([ROW_ID, ...left.columns].map((c) => c.toLowerCase()));
  return right.columns.map((column) => {
    let name = column;
    for (let n = 1; taken.has(name.toLowerCase()); n++) name = `${column}_right${n > 1 ? n : ''}`;
    taken.add(name.toLowerCase());
    return name;
  });
}

export const join: NodeDef<'join'> = {
  kind: 'join',
  label: 'Join',
  inputs: 2,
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
