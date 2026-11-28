import * as duckdb from '@duckdb/duckdb-wasm';
import ehWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import mvpWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import ehModule from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import mvpModule from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import { fetchWithProgress } from './download';
import type { SqlExecutor } from './executor';

export type { SqlExecutor };

// Non-threaded bundles only, so the app needs no COOP/COEP headers.
const BUNDLES: duckdb.DuckDBBundles = {
  mvp: { mainModule: mvpModule, mainWorker: mvpWorker },
  eh: { mainModule: ehModule, mainWorker: ehWorker },
};

export async function createBrowserExecutor(onProgress: (fraction: number) => void): Promise<SqlExecutor> {
  const bundle = await duckdb.selectBundle(BUNDLES);
  const worker = new Worker(bundle.mainWorker!);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  // Downloaded here so progress can be shown; the worker then reads it from memory.
  const size = bundle.mainModule === mvpModule ? __ENGINE_BYTES__.mvp : __ENGINE_BYTES__.eh;
  const engine = URL.createObjectURL(await fetchWithProgress(bundle.mainModule, size, onProgress));
  try {
    await db.instantiate(engine, bundle.pthreadWorker);
  } finally {
    URL.revokeObjectURL(engine);
  }
  const connection = await db.connect();
  // Extensions would be fetched from a third-party host; nothing may leave this origin.
  await connection.query('SET autoinstall_known_extensions = false');
  await connection.query('SET autoload_known_extensions = false');

  return {
    async query(sql) {
      const table = await connection.query(sql);
      return table.toArray().map((row) => row.toJSON() as Record<string, unknown>);
    },
    async registerFile(name, bytes) {
      // The buffer is transferred to the worker, so hand over a copy.
      await db.registerFileBuffer(name, bytes.slice());
    },
    async readFile(name) {
      const bytes = await db.copyFileToBuffer(name);
      await db.dropFile(name);
      return bytes;
    },
  };
}
