import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DuckDBInstance } from '@duckdb/node-api';
import type { SqlExecutor } from '../src/engine/executor';

/** Native DuckDB behind the same interface the browser uses. Relative file names resolve in a temp directory. */
export async function createNodeExecutor() {
  const dir = mkdtempSync(join(tmpdir(), 'canvas-'));
  process.chdir(dir);
  const connection = await (await DuckDBInstance.create(':memory:')).connect();
  const log: string[] = [];
  const db: SqlExecutor = {
    async query(sql) {
      log.push(sql);
      return (await connection.runAndReadAll(sql)).getRowObjectsJson();
    },
    async registerFile(name, bytes) {
      writeFileSync(join(dir, name), bytes);
    },
    async readFile(name) {
      const bytes = new Uint8Array(readFileSync(join(dir, name)));
      rmSync(join(dir, name));
      return bytes;
    },
  };
  return { db, log };
}
