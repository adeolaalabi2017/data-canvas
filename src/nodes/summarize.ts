import { ident, ROW_ID } from '../engine/sql';
import { uniqueName } from './names';
import { missingColumn } from './shared';
import type { Configs, Measure, NodeDef } from './types';
import { dateSQL, numberSQL, numberTextSQL, unreadableSQL } from './values';

type Config = Configs['summarize'];

/** Group columns in output order: the date column first, grouped once. */
const keys = (config: Config) =>
  config.dateColumn ? [config.dateColumn, ...config.groups.filter((c) => c !== config.dateColumn)] : config.groups;

const numericColumns = (config: Config) => [
  ...new Set(config.measures.filter((m) => m.fn !== 'rows' && m.fn !== 'count').map((m) => m.column)),
];

function outputNames(config: Config): string[] {
  const taken = new Set([ROW_ID]);
  return [
    ...keys(config).map((c) => uniqueName(c === config.dateColumn ? `${c}_${config.period}` : c, taken)),
    ...config.measures.map((m) => uniqueName(m.fn === 'rows' ? 'rows' : `${m.fn}_${m.column}`, taken)),
  ];
}

function keyExpression(column: string, config: Config): string {
  if (column !== config.dateColumn) return ident(column);
  const date = dateSQL(ident(column));
  if (config.period === 'month') return `strftime(${date}, '%Y-%m')`;
  // date_trunc starts weeks on Monday.
  const start = config.period === 'week' ? `CAST(date_trunc('week', ${date}) AS DATE)` : date;
  return `strftime(${start}, '%Y-%m-%d')`;
}

/**
 * The average rounded to six places, in whole-number arithmetic: avg() works in floating
 * point, which changes the digits of large amounts.
 */
function average(value: string): string {
  // The sum scaled by 10^10, as a whole number.
  const scaled = `CAST(replace(CAST(sum(${value}) AS VARCHAR), '.', '') AS HUGEINT)`;
  const divisor = `(CAST(count(${value}) AS HUGEINT) * 10000)`;
  const millionths = `((abs(${scaled}) + ${divisor} // 2) // ${divisor})`;
  const sign = `CASE WHEN ${scaled} < 0 AND ${millionths} > 0 THEN '-' ELSE '' END`;
  // || keeps NULL for a group with nothing to average.
  return `${sign} || CAST(${millionths} // 1000000 AS VARCHAR) || '.' || lpad(CAST(${millionths} % 1000000 AS VARCHAR), 6, '0')`;
}

/** `value` is the positional alias of the parsed column. Results are text. */
function aggregate(measure: Measure, value: string, config: Config): string {
  if (measure.fn === 'rows') return 'CAST(count(*) AS VARCHAR)';
  if (measure.fn === 'count') return `CAST(count(${value}) AS VARCHAR)`;
  const result = measure.fn === 'avg' ? average(value) : `${measure.fn}(${value})`;
  return numberTextSQL(result, config.decimal);
}

export const summarize: NodeDef<'summarize'> = {
  kind: 'summarize',
  label: 'Group and summarize',
  inputs: 1,
  outputs: 1,
  unreadable: 'unreadable values',
  defaults: { groups: [], dateColumn: '', period: 'month', measures: [], decimal: 'point' },
  uses: (config) =>
    [...keys(config), ...config.measures.filter((m) => m.fn !== 'rows').map((m) => m.column)]
      .filter(Boolean)
      .map((column) => ({ port: 0, column })),
  validate(config, [input]) {
    if (config.measures.length === 0) return 'Add a calculation';
    if (config.measures.some((m) => m.fn !== 'rows' && !m.column)) return 'Choose a column for each calculation';
    return missingColumn(summarize.uses(config).map((u) => u.column), input.columns);
  },
  columns: (config) => outputNames(config),
  toSQL(config, [input]) {
    const names = outputNames(config);
    const groups = keys(config);
    // Keys and parsed values get positional aliases, so file column names cannot collide.
    const inner = [
      ...groups.map((c, i) => `${keyExpression(c, config)} AS k${i}`),
      ...config.measures.map((m, i) => {
        if (m.fn === 'rows') return `1 AS v${i}`;
        return `${m.fn === 'count' ? ident(m.column) : numberSQL(ident(m.column), config.decimal)} AS v${i}`;
      }),
    ].join(', ');
    const grouped = groups.map((_, i) => `k${i}`).join(', ');
    const order = grouped ? `row_number() OVER (ORDER BY ${groups.map((_, i) => `k${i} NULLS LAST`).join(', ')})` : '1';
    const select = [
      `${order} AS ${ROW_ID}`,
      ...groups.map((_, i) => `k${i} AS ${ident(names[i])}`),
      ...config.measures.map((m, i) => `${aggregate(m, `v${i}`, config)} AS ${ident(names[groups.length + i])}`),
    ].join(', ');
    return `SELECT ${select} FROM (SELECT ${inner} FROM ${ident(input.view)}) AS parsed${grouped ? ` GROUP BY ${grouped}` : ''}`;
  },
  unparsedSQL(config, [input]) {
    const counts = numericColumns(config).map((c) => unreadableSQL(ident(c), 'number', config.decimal));
    if (config.dateColumn) counts.push(unreadableSQL(ident(config.dateColumn), 'date', config.decimal));
    return counts.length ? `SELECT ${counts.join(' + ')} AS n FROM ${ident(input.view)}` : null;
  },
};
