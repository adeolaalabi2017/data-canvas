import { statSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const engineBytes = (bundle: string) =>
  statSync(new URL(`./node_modules/@duckdb/duckdb-wasm/dist/duckdb-${bundle}.wasm`, import.meta.url)).size;

export default defineConfig({
  define: { __ENGINE_BYTES__: JSON.stringify({ mvp: engineBytes('mvp'), eh: engineBytes('eh') }) },
  // Set when the site is served from a sub-path, as on GitHub Pages.
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
});
