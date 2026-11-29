import { statSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const engineBytes = (bundle: string) =>
  statSync(new URL(`./node_modules/@duckdb/duckdb-wasm/dist/duckdb-${bundle}.wasm`, import.meta.url)).size;

export default defineConfig({
  define: { __ENGINE_BYTES__: JSON.stringify({ mvp: engineBytes('mvp'), eh: engineBytes('eh') }) },
  // Set when the site is served from a sub-path, as on GitHub Pages.
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  // Integration tests run the whole example pipeline in DuckDB: about 2 s alone and close to 5 s
  // beside the other test files, so the 5 s default failed at random.
  test: { testTimeout: 30_000, hookTimeout: 30_000 },
});
