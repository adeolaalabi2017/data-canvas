import { ident, lit } from '../engine/sql';
import { missingColumn } from './shared';
import type { Configs, NodeDef } from './types';

/** Formats for values that start with a four-digit year. */
const YEAR_FIRST = ['%Y-%m-%d', '%Y/%m/%d'];
/** A trailing time, with optional seconds, fraction and zone. The output is a date, so it is dropped. */
const TIME_SUFFIX = '[T ][0-9]{1,2}:[0-9]{2}(:[0-9]{2}([.][0-9]+)?)?(Z|[+-][0-9]{2}(:?[0-9]{2})?)?$';
// Two-digit year formats come first, otherwise "24" is read as the year 0024.
const NAMED_MONTH = ['%d %b %y', '%d %b %Y', '%d %B %y', '%d %B %Y', '%b %d, %y', '%b %d, %Y', '%B %d, %y', '%B %d, %Y'];

function numericFormats(order: Configs['dates']['order']): string[] {
  const [a, b] = order === 'dmy' ? ['%d', '%m'] : ['%m', '%d'];
  return ['/', '-', '.'].flatMap((s) => [`${a}${s}${b}${s}%y`, `${a}${s}${b}${s}%Y`]);
}

function isoDate(column: string, order: Configs['dates']['order']): string {
  const value = `regexp_replace(${column}, ${lit(TIME_SUFFIX)}, '')`;
  const attempt = (formats: string[]) =>
    `coalesce(${formats.map((f) => `try_strptime(${value}, ${lit(f)})`).join(', ')})`;
  const parsed = `CASE WHEN regexp_matches(${column}, '^[0-9]{4}') THEN ${attempt(YEAR_FIRST)} ELSE ${attempt([...numericFormats(order), ...NAMED_MONTH])} END`;
  return `CASE WHEN year(${parsed}) >= 1000 THEN strftime(${parsed}, '%Y-%m-%d') END`;
}

export const dates: NodeDef<'dates'> = {
  kind: 'dates',
  label: 'Standardize dates',
  inputs: 1,
  outputs: 1,
  unreadable: 'unreadable dates',
  uses: (config) => config.columns.map((column) => ({ port: 0, column })),
  defaults: { columns: [], order: 'dmy' },
  validate: (config, [input]) =>
    config.columns.length === 0 ? 'Choose at least one date column' : missingColumn(config.columns, input.columns),
  columns: (_config, [input]) => input.columns,
  toSQL: (config, [input]) => {
    const replaced = config.columns.map((c) => `${isoDate(ident(c), config.order)} AS ${ident(c)}`).join(', ');
    return `SELECT * REPLACE (${replaced}) FROM ${ident(input.view)}`;
  },
  unparsedSQL: (config, [input]) => {
    const counts = config.columns
      .map((c) => `count(*) FILTER (WHERE ${ident(c)} IS NOT NULL AND (${isoDate(ident(c), config.order)}) IS NULL)`)
      .join(' + ');
    return `SELECT ${counts} AS n FROM ${ident(input.view)}`;
  },
};
