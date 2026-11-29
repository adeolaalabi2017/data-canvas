import { ident, lit } from '../engine/sql';
import { missingColumn } from './shared';
import type { Condition, Configs, NodeDef, Test } from './types';
import { isDate, isNumber, keySQL, numberSQL, dateSQL, unreadableSQL, type Decimal } from './values';

const SYMBOL: Partial<Record<Test, string>> = { is: '=', gt: '>', gte: '>=', lt: '<', lte: '<=' };
const needsValue = (test: Test) => test !== 'empty' && test !== 'not_empty';
/** Whether a condition reads the column as a number or date. */
const reads = (c: Condition) => c.as !== 'text' && needsValue(c.test) && c.test !== 'contains';

function problem(c: Condition, decimal: Decimal): string | null {
  const value = c.value.trim();
  if (!needsValue(c.test)) return null;
  if (!value) return 'Enter a value';
  if (!reads(c)) return null;
  if (c.as === 'number') return isNumber(value, decimal) ? null : `"${value}" is not a number`;
  return isDate(value) ? null : `"${value}" is not a YYYY-MM-DD date`;
}

function test(c: Condition, decimal: Decimal): string {
  const column = ident(c.column);
  const value = lit(c.value.trim());
  if (c.test === 'empty') return `${column} IS NULL`;
  if (c.test === 'not_empty') return `${column} IS NOT NULL`;
  if (c.test === 'contains') return `contains(lower(${column}), lower(${value}))`;
  if (c.as === 'text') {
    return c.test === 'is_not' ? `${column} IS DISTINCT FROM ${value}` : `${column} ${SYMBOL[c.test]} ${value}`;
  }
  const left = keySQL(column, c.as, decimal);
  const right = c.as === 'number' ? numberSQL(value, decimal) : dateSQL(value);
  // Empty values differ from any value; unreadable ones match nothing and are counted.
  return c.test === 'is_not' ? `(${column} IS NULL OR ${left} <> ${right})` : `${left} ${SYMBOL[c.test]} ${right}`;
}

export const filter: NodeDef<'filter'> = {
  kind: 'filter',
  label: 'Filter',
  inputs: 1,
  outputs: 1,
  unreadable: 'unreadable values',
  defaults: { conditions: [], match: 'all', decimal: 'point' },
  uses: (config) => config.conditions.flatMap((c) => (c.column ? [{ port: 0, column: c.column }] : [])),
  validate(config: Configs['filter'], [input]) {
    if (config.conditions.length === 0) return 'Add a condition';
    if (config.conditions.some((c) => !c.column)) return 'Choose a column';
    return (
      missingColumn(config.conditions.map((c) => c.column), input.columns) ??
      config.conditions.map((c) => problem(c, config.decimal)).find((p) => p !== null) ??
      null
    );
  },
  columns: (_config, [input]) => input.columns,
  toSQL(config, [input]) {
    const joined = config.conditions.map((c) => `(${test(c, config.decimal)})`).join(config.match === 'any' ? ' OR ' : ' AND ');
    return `SELECT * FROM ${ident(input.view)} WHERE ${joined}`;
  },
  unparsedSQL(config, [input]) {
    // Each column is counted once however many conditions read it.
    const columns = new Map(config.conditions.filter(reads).map((c) => [`${c.column}\n${c.as}`, c]));
    const counts = [...columns.values()].map((c) => unreadableSQL(ident(c.column), c.as as 'number' | 'date', config.decimal));
    return counts.length ? `SELECT ${counts.join(' + ')} AS n FROM ${ident(input.view)}` : null;
  },
};
