import { lit } from '../engine/sql';

export type Decimal = 'point' | 'comma';
export type CompareAs = 'text' | 'number' | 'date';

/** Digits before the separator that still fit DECIMAL(38,10). */
const MAX_WHOLE_DIGITS = 28;

const marks = (decimal: Decimal) => (decimal === 'point' ? { mark: '.', group: ',' } : { mark: ',', group: '.' });

/**
 * Thousands separators are accepted only in groups of three after a leading digit other than zero,
 * so neither "1,5" nor "0,625" is ever read as a whole number.
 */
function pattern(decimal: Decimal): string {
  const { mark, group } = marks(decimal);
  const m = `[${mark}]`;
  return `^[+-]?(([1-9][0-9]{0,2}([${group}][0-9]{3})+|[0-9]+)(${m}[0-9]+)?|${m}[0-9]+)$`;
}

export function isNumber(value: string, decimal: Decimal): boolean {
  const trimmed = value.trim();
  if (!new RegExp(pattern(decimal)).test(trimmed)) return false;
  const { mark } = marks(decimal);
  return trimmed.split(mark)[0].replace(/[^0-9]/g, '').replace(/^0+/, '').length <= MAX_WHOLE_DIGITS;
}

/** The number a text value holds, as DECIMAL(38,10), or NULL when it is not one. */
export function numberSQL(expr: string, decimal: Decimal): string {
  const { mark, group } = marks(decimal);
  const text = `trim(${expr}, ' ' || chr(9) || chr(10) || chr(13))`;
  const plain = `ltrim(replace(replace(${text}, ${lit(group)}, ''), ${lit(mark)}, '.'), '+')`;
  return `CASE WHEN regexp_matches(${text}, ${lit(pattern(decimal))}) THEN TRY_CAST(${plain} AS DECIMAL(38, 10)) END`;
}

/** The date a YYYY-MM-DD text value holds, or NULL. */
export function dateSQL(expr: string): string {
  return `CASE WHEN regexp_matches(${expr}, '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') THEN TRY_CAST(${expr} AS DATE) END`;
}

/**
 * Writes a decimal expression back as text using the chosen separator, without trailing zeros.
 * Exactly three decimals get a fourth: "2,125" would read as 2125 where the other separator is
 * set, while "2,1250" is reported there as unreadable.
 */
export function numberTextSQL(expr: string, decimal: Decimal): string {
  const text = `CAST(${expr} AS VARCHAR)`;
  const trimmed = `CASE WHEN contains(${text}, '.') THEN rtrim(rtrim(${text}, '0'), '.') ELSE ${text} END`;
  const safe = `regexp_replace(${trimmed}, '([.][0-9]{3})$', '\\10')`;
  return decimal === 'comma' ? `replace(${safe}, '.', ',')` : safe;
}

export function isDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** The comparable form of a text column. */
export function keySQL(expr: string, as: CompareAs, decimal: Decimal): string {
  if (as === 'number') return numberSQL(expr, decimal);
  return as === 'date' ? dateSQL(expr) : expr;
}

/** Counts non-empty values that cannot be read as asked. */
export function unreadableSQL(expr: string, as: 'number' | 'date', decimal: Decimal): string {
  return `count(*) FILTER (WHERE ${expr} IS NOT NULL AND (${keySQL(expr, as, decimal)}) IS NULL)`;
}
