import { sourceTable } from '../nodes/source';
import { compile, type Step } from './compile';
import type { SqlExecutor } from './executor';
import type { Graph } from './graph';
import { ident, lit, ROW_ID } from './sql';

export interface NodeResult {
  status: 'ok' | 'error' | 'unconfigured' | 'waiting';
  message: string | null;
  rows: number | null;
  unparsed: number;
  columns: string[];
  signature: string;
}

export interface Preview {
  columns: string[];
  rows: (string | null)[][];
  /** Null count per column, over the whole view. */
  nulls: number[];
}

function assertReadable(bytes: Uint8Array) {
  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('The file is not valid UTF-8 text');
  }
  if (!decoded.trim()) throw new Error('The file is empty');
}

/** Reads a CSV into `src_<fileId>` and returns its column names. */
export async function loadSource(db: SqlExecutor, fileId: string, bytes: Uint8Array): Promise<string[]> {
  assertReadable(bytes);
  const file = `${fileId}.csv`;
  await db.registerFile(file, bytes);
  // skip = 0 stops the sniffer from discarding leading lines on its own.
  const read = `read_csv(${lit(file)}, all_varchar = true, header = true, skip = 0)`;
  const described = await db.query(`DESCRIBE SELECT * FROM ${read}`);
  const raw = described.map((row) => String(row.column_name));

  const taken = new Set(raw.map((c) => c.toLowerCase()));
  const columns = raw.map((column) => {
    if (column.toLowerCase() !== ROW_ID) return column;
    let n = 1;
    while (taken.has(`${column}_${n}`.toLowerCase())) n++;
    return `${column}_${n}`;
  });

  const blank = `' ' || chr(9) || chr(10) || chr(13)`;
  // Rename positionally in a subquery so a file column cannot clash with the row id.
  const aliases = raw.map((_, i) => `c${i}`).join(', ');
  const select = columns.map((c, i) => `nullif(trim(c${i}, ${blank}), '') AS ${ident(c)}`).join(', ');
  await db.query(
    `CREATE OR REPLACE TABLE ${ident(sourceTable(fileId))} AS SELECT row_number() OVER () AS ${ROW_ID}, ${select} FROM ${read} AS t(${aliases})`,
  );
  return columns;
}

const result = (patch: Partial<NodeResult> & Pick<NodeResult, 'status'>): NodeResult => ({
  message: null, rows: null, unparsed: 0, columns: [], signature: '', ...patch,
});

const count = async (db: SqlExecutor, sql: string) => Number((await db.query(sql))[0].n);

/**
 * Rebuilds every view and counts the nodes whose signature changed.
 * Callers must not overlap runs on one database. Resolves null once the run is stale.
 */
export async function runPipeline(
  db: SqlExecutor,
  g: Graph,
  previous: Map<string, NodeResult>,
  isStale: () => boolean,
): Promise<Map<string, NodeResult> | null> {
  const results = new Map<string, NodeResult>();
  const steps: Step[] = compile(g);
  for (const step of steps) {
    if (isStale()) return null;
    if (step.status !== 'ready') {
      results.set(step.nodeId, result({ status: step.status, message: step.message }));
      continue;
    }
    const parentFailed = g.edges.some((e) => e.target === step.nodeId && results.get(e.source)?.status !== 'ok');
    if (parentFailed) {
      results.set(step.nodeId, result({ status: 'waiting', message: 'Waiting on upstream' }));
      continue;
    }
    try {
      // Always recreated: an abandoned run may have left a different definition behind.
      await db.query(`CREATE OR REPLACE VIEW ${ident(step.view)} AS ${step.sql}`);
      const cached = previous.get(step.nodeId);
      if (cached?.status === 'ok' && cached.signature === step.signature) {
        results.set(step.nodeId, cached);
        continue;
      }
      const rows = await count(db, `SELECT count(*) AS n FROM ${ident(step.view)}`);
      const unparsed = step.unparsedSQL ? await count(db, step.unparsedSQL) : 0;
      results.set(step.nodeId, result({ status: 'ok', rows, unparsed, columns: step.columns, signature: step.signature }));
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).split('\n')[0];
      results.set(step.nodeId, result({ status: 'error', message }));
    }
  }
  return isStale() ? null : results;
}

export async function preview(db: SqlExecutor, view: string, columns: string[], limit = 100): Promise<Preview> {
  // Positional aliases keep any column name safe as an object key.
  const select = columns.map((c, i) => `${ident(c)} AS c${i}`).join(', ');
  const rows = await db.query(`SELECT ${select} FROM ${ident(view)} ORDER BY ${ROW_ID} LIMIT ${Math.trunc(limit)}`);
  const counts = columns.map((c, i) => `count(*) FILTER (WHERE ${ident(c)} IS NULL) AS c${i}`).join(', ');
  const [nulls] = await db.query(`SELECT ${counts} FROM ${ident(view)}`);
  return {
    columns,
    rows: rows.map((row) => columns.map((_, i) => (row[`c${i}`] == null ? null : String(row[`c${i}`])))),
    nulls: columns.map((_, i) => Number(nulls[`c${i}`])),
  };
}

let exports = 0;

export async function exportCsv(db: SqlExecutor, view: string, columns: string[]): Promise<Uint8Array> {
  const file = `export_${++exports}.csv`;
  const select = columns.map(ident).join(', ');
  await db.query(
    `COPY (SELECT ${select} FROM ${ident(view)} ORDER BY ${ROW_ID}) TO ${lit(file)} (HEADER true, DELIMITER ',')`,
  );
  return db.readFile(file);
}
