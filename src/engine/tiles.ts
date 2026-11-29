import { numberSQL, numberTextSQL } from '../nodes/values';
import type { Configs } from '../nodes/types';
import type { Step } from './compile';
import type { SqlExecutor } from './executor';
import type { Graph } from './graph';
import { currentView, preview, type NodeResult } from './run';
import { ident, ROW_ID } from './sql';

export interface Point {
  label: string;
  value: number | null;
  /** The value in plain digits with a point separator, for exact display. */
  text: string | null;
}

export type TileData =
  | { chart: 'number'; value: Point }
  | { chart: 'bar' | 'line'; points: Point[]; omitted: number }
  | { chart: 'table'; columns: string[]; rows: (string | null)[][]; omitted: number }
  | { chart: 'problem'; message: string };

export const LIMITS = { bar: 20, line: 500, table: 20 } as const;
const nothing: TileData = { chart: 'problem', message: 'Nothing to show' };

export async function tileData(db: SqlExecutor, steps: Step[], nodeId: string, config: Configs['tile']): Promise<TileData> {
  const step = await currentView(db, steps, nodeId);
  const total = Number((await db.query(`SELECT count(*) AS n FROM ${ident(step.view)}`))[0].n);
  if (total === 0) return nothing;

  if (config.chart === 'table') {
    const { rows } = await preview(db, step.view, step.columns, LIMITS.table);
    return { chart: 'table', columns: step.columns, rows, omitted: total - rows.length };
  }
  if (config.chart === 'number' && total > 1) return { chart: 'problem', message: 'Summarize to one row for a number tile' };

  const label = config.labelColumn && step.columns.includes(config.labelColumn) ? ident(config.labelColumn) : 'NULL';
  const value = numberTextSQL(numberSQL(ident(config.valueColumn), config.decimal), 'point');
  const limit = config.chart === 'number' ? 1 : LIMITS[config.chart];
  const rows = await db.query(
    `SELECT CAST(${label} AS VARCHAR) AS l, ${value} AS v FROM ${ident(step.view)} ORDER BY ${ROW_ID} LIMIT ${limit}`,
  );
  const points = rows.map((row): Point => {
    const text = row.v == null ? null : String(row.v);
    return { label: row.l == null ? 'empty' : String(row.l), value: text === null ? null : Number(text), text };
  });
  if (points.every((p) => p.value === null)) return nothing;
  if (config.chart === 'number') {
    // The label column is optional for a number tile.
    return { chart: 'number', value: points[0] };
  }
  return { chart: config.chart, points, omitted: total - points.length };
}

/** Unreadable values at this node and everything feeding it, each node counted once. */
export function unreadableThrough(g: Graph, results: Map<string, NodeResult>, nodeId: string): number {
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    g.edges.filter((e) => e.target === id).forEach((e) => visit(e.source));
  };
  visit(nodeId);
  return [...seen].reduce((sum, id) => sum + (results.get(id)?.unparsed ?? 0), 0);
}
