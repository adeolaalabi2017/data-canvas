# Data Cleaning Canvas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser-only node canvas that imports CSVs, cleans them through wired nodes, previews each step and exports the result.

**Architecture:** A pure compiler turns the node graph into one DuckDB view per node. A runner executes the views through a small executor interface, so the same code runs on DuckDB-WASM in the browser and native DuckDB in tests. React Flow and Zustand sit on top.

**Tech Stack:** React 19, TypeScript, Vite 8, `@xyflow/react`, Zustand, `@duckdb/duckdb-wasm`, Vitest, `@duckdb/node-api` (dev only).

**Spec:** `docs/superpowers/specs/2026-11-28-data-cleaning-canvas-design.md`

## Global Constraints

- Pin exact dependency versions (no `^` or `~`).
- Only the non-threaded DuckDB bundles (`mvp`, `eh`); the build must work without COOP/COEP headers.
- DuckDB files are served from the app's own origin. No data request leaves the origin.
- `src/nodes/*` (except `settings/`) and `src/engine/{sql,compile,graph,run}.ts` import no browser, React or DuckDB code.
- Every identifier and literal goes through `src/engine/sql.ts`.
- Sources are read with `all_varchar = true`; values are trimmed and empty strings become NULL.
- Hidden row id column is `__rid`; it never appears in preview or export.
- Design: Architectural calm (Solithic). Page `#e4e6e1`, accent `#5a8a3c`, highlight `#f2c94c`, darker olive for text (AA), light and dark, one radius family, sentence case, self-hosted font.
- Read installed typings and READMEs for `@xyflow/react`, Vite and DuckDB-WASM instead of relying on memory.
- No charts, ML, schema design, GIS, AI, accounts, database connections, backend or deployment.

## Review Focus

1. Two-digit years (`03/04/24`): parsed as 2024, never year 0024. (Task 4)
2. Join columns that differ only in case (`ID`, `id`): both survive with distinct names. (Task 2)
3. Headers containing quotes, spaces or the name `__rid`: load, clean and export without SQL errors or lost data. (Tasks 2, 4)
4. Upstream change removes a configured column: node shows "Column … not found", downstream waits. (Task 3)
5. Header-only, empty or unreadable file: a clear node message or 0 rows, never a hang. (Task 4)

## File Structure

```
src/engine/sql.ts       quoting
src/engine/graph.ts     connection rules, topological order
src/engine/compile.ts   graph -> compiled steps
src/engine/run.ts       load sources, execute steps, preview, export
src/engine/duckdb.ts    DuckDB-WASM executor
src/nodes/types.ts      shared types
src/nodes/{source,dedupe,missing,dates,join,output}.ts
src/nodes/registry.ts   kind -> definition
src/nodes/settings/     one React settings form per kind
src/store/graph.ts      Zustand store, persistence, example pipeline
src/store/runtime.ts    debounced runs, results, file loading
src/ui/                 App, Canvas, NodeCard, Palette, Inspector, Preview, tokens.css
scripts/make-samples.mjs
public/samples/{orders,customers}.csv
tests/                  unit and integration tests, fixtures
```

---

### Task 1: Scaffold and DuckDB spike

**Files:** Create `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/engine/duckdb.ts`, `.gitignore`.

**Interfaces produced:**
```ts
export interface SqlExecutor {
  query(sql: string): Promise<Record<string, unknown>[]>;
  registerFile(name: string, bytes: Uint8Array): Promise<void>;
  readFile(name: string): Promise<Uint8Array>;
}
export function createBrowserExecutor(): Promise<SqlExecutor>;
```

- [ ] `git init`; scaffold Vite React TS; install the stack with exact versions; scripts `dev`, `build`, `preview`, `test`, `typecheck`.
- [ ] Implement `createBrowserExecutor` with `selectBundle` over locally imported (`?url`) `mvp` and `eh` files.
- [ ] Spike in `main.tsx`: register the bytes of `a,b\n1,2\n`, run `SELECT count(*) AS n FROM read_csv('t.csv')`, render `n`.
- [ ] Run `npm run build && npm run preview`; open in the browser pane. Expected: page shows `1`, no console errors, no cross-origin requests. Record `.wasm` sizes for the README.
- [ ] Commit `chore: scaffold app and prove DuckDB-WASM production build`.

### Task 2: Quoting and node definitions

**Files:** Create `src/engine/sql.ts`, `src/nodes/*.ts`; tests `tests/sql.test.ts`, `tests/nodes.test.ts`.

**Interfaces produced:**
```ts
export const ident: (name: string) => string;   // "a""b"
export const lit: (value: string) => string;    // 'it''s'
export type NodeKind = 'source' | 'dedupe' | 'missing' | 'dates' | 'join' | 'output';
export interface Configs {
  source:  { fileId: string | null; fileName: string; sample: 'orders' | 'customers' | null; columns: string[] };
  dedupe:  { columns: string[] };                 // empty = all
  missing: { columns: string[]; mode: 'drop' | 'fill'; fill: string };  // empty = all
  dates:   { columns: string[]; order: 'dmy' | 'mdy' };                 // at least one
  join:    { type: 'inner' | 'left'; leftKey: string; rightKey: string };
  output:  { fileName: string };
}
export interface Relation { view: string; columns: string[] }  // columns exclude __rid
export interface NodeDef<K extends NodeKind> {
  kind: K; label: string; inputs: 0 | 1 | 2; defaults: Configs[K];
  validate(config: Configs[K], inputs: Relation[]): string | null;
  columns(config: Configs[K], inputs: Relation[]): string[];
  toSQL(config: Configs[K], inputs: Relation[]): string;        // SELECT including __rid
  unparsedSQL?(config: Configs[K], inputs: Relation[]): string; // returns column n
}
export const registry: { [K in NodeKind]: NodeDef<K> };
```
Source `toSQL` selects from the table `src_<fileId>` that Task 4 creates.

- [ ] Write failing tests:
  - `ident('a"b') === '"a""b"'`, `lit("it's") === "'it''s'"`.
  - Join of left `['ID','name']` and right `['id','name']` yields columns `['ID','name','id_right','name_right']`; a left column already named `name_right` yields `name_right2`.
  - `validate` messages: `Choose a file`, `Column "x" not found`, `Choose at least one date column`, `Choose a key on both sides`.
  - Fill value `O'Brien` appears as `'O''Brien'`.
- [ ] `npm test`; expect FAIL. Implement. Dedupe uses `QUALIFY row_number() OVER (PARTITION BY … ORDER BY __rid) = 1`; join assigns `row_number() OVER (ORDER BY l.__rid, r.__rid)` as the new `__rid` and compares names case-insensitively.
- [ ] Date formats, tried in this order inside `coalesce(try_strptime(col, fmt), …)`, output `strftime(…, '%Y-%m-%d')`: `%Y-%m-%d`, `%Y-%m-%d %H:%M:%S`, `%Y/%m/%d`, then for `dmy`: `%d/%m/%y`, `%d/%m/%Y`, `%d-%m-%y`, `%d-%m-%Y`, `%d.%m.%y`, `%d.%m.%Y`, then `%d %b %Y`, `%d %B %Y`, `%b %d, %Y`, `%B %d, %Y`. `mdy` swaps `%d` and `%m` in the numeric slash, dash and dot formats. `unparsedSQL` counts non-null inputs that parse to NULL.
- [ ] `npm test`; expect PASS. Commit `feat: add quoting and node definitions`.

### Task 3: Graph rules and compiler

**Files:** Create `src/engine/graph.ts`, `src/engine/compile.ts`; test `tests/compile.test.ts`.

**Interfaces produced:**
```ts
export type PipelineNode = { [K in NodeKind]: { id: string; kind: K; config: Configs[K]; position: { x: number; y: number } } }[NodeKind];
export interface PipelineEdge { id: string; source: string; target: string; port: number }
export interface Graph { nodes: PipelineNode[]; edges: PipelineEdge[] }
export function connectionError(g: Graph, source: string, target: string, port: number): string | null;
export function topoOrder(g: Graph): string[];
export interface Step { nodeId: string; view: string; columns: string[]; sql: string | null; unparsedSQL: string | null; signature: string; status: 'ready' | 'unconfigured' | 'waiting'; message: string | null }
export function compile(g: Graph): Step[];   // topological order
```

- [ ] Failing tests: self-loop and cycle rejected; occupied port rejected; output node cannot be a source; order puts parents first; a dedupe keyed on a column its source lacks is `unconfigured` with `Column "x" not found` and its child is `waiting` with `Waiting on upstream`; a missing input says `Connect an input`; changing a parent's config changes the child's `signature` but not a sibling branch's.
- [ ] Run, implement (view name `n_<id>` with non-alphanumerics replaced; signature = own SQL plus parents' signatures), run to PASS.
- [ ] Commit `feat: add graph rules and compiler`.

### Task 4: Runner

**Files:** Create `src/engine/run.ts`; tests `tests/run.test.ts`, `tests/nodeExecutor.ts`, `tests/fixtures/*.csv`.

**Interfaces produced:**
```ts
export interface NodeResult { status: 'ok' | 'error' | 'unconfigured' | 'waiting'; message: string | null; rows: number | null; unparsed: number; columns: string[]; signature: string }
export function loadSource(db: SqlExecutor, fileId: string, bytes: Uint8Array): Promise<string[]>; // creates src_<fileId>, returns columns
export function runPipeline(db: SqlExecutor, g: Graph, previous: Map<string, NodeResult>, isStale: () => boolean): Promise<Map<string, NodeResult> | null>;
export interface Preview { columns: string[]; rows: (string | null)[][]; nulls: number[] }
export function preview(db: SqlExecutor, view: string, columns: string[], limit?: number): Promise<Preview>; // default 100, ordered by __rid
export function exportCsv(db: SqlExecutor, view: string): Promise<Uint8Array>; // header, no __rid, ordered
```
A file column named `__rid` (any case) is renamed `__rid_1` on load. `tests/nodeExecutor.ts` implements `SqlExecutor` on `@duckdb/node-api` with a temp directory.

- [ ] Fixture `orders.csv`: 12 data rows including 2 exact duplicates, 2 rows with empty `email`, dates `2024-01-05`, `03/04/24`, `5 Jan 2024`, `not a date`; a `customers.csv` with 4 rows matching 3 customer ids.
- [ ] Failing tests: source 12 rows → dedupe 10 → drop missing email 8; `03/04/24` becomes `2024-04-03` (`dmy`) and `2024-03-04` (`mdy`); `unparsed === 1`; inner and left join row counts asserted against the fixture; export equals preview and has no `__rid`; headers `a "b",__rid` survive a full run; header-only file gives 0 rows; empty file and invalid UTF-8 reject with a message; a failing step is `error` and its child `waiting`; `isStale() === true` resolves `null`; an unchanged signature issues no new `count` query.
- [ ] Run, implement, run to PASS. Commit `feat: add pipeline runner`.

### Task 5: Samples and stores

**Files:** Create `scripts/make-samples.mjs`, `public/samples/*.csv`, `src/store/graph.ts`, `src/store/runtime.ts`; test `tests/store.test.ts`.

**Interfaces produced:**
```ts
export function exampleGraph(): Graph; // orders -> dedupe -> missing -> dates -> join(port 0) -> output; customers -> join(port 1)
export const useGraph; // { nodes, edges, selectedId, addNode(kind, position), removeNode(id), updateConfig(id, config), connect(source, target, port): string | null, removeEdge(id), move(id, position), select(id), reset() }
export const useRuntime; // { engine: 'booting' | 'ready' | 'failed', results, loadFile(nodeId, file: File), run() }
```

- [ ] Seeded generator: 1,000 unique orders plus 50 duplicates, 30 missing emails, mixed date formats including 12 unparseable; 200 customers. Running twice gives identical files.
- [ ] Failing tests: sample counts above; example graph compiles with every step `ready`; `reset()` restores it; persisted graph restores from storage, with user-file sources cleared to `fileId: null` and sample sources kept; corrupt storage falls back to the example.
- [ ] Implement (storage key `data-canvas:v1`; run debounced 250 ms, run counter drives `isStale`). Run to PASS. Commit `feat: add sample data and stores`.

### Task 6: Canvas and panels

**Files:** Create `src/ui/{App,Canvas,NodeCard,Palette,Inspector,Preview}.tsx`, `src/nodes/settings/*.tsx`; modify `src/main.tsx`.

**Consumes:** `useGraph`, `useRuntime`, `registry`, `preview`, `exportCsv`.

- [ ] Load `modern-web-guidance` and `design-benchmarks`.
- [ ] Build the spec's layout: header with source rows in and output rows out; palette (click or drag to add); canvas with one input handle per port; node card showing label, row count, unparsed count and message; inspector with settings and read-only SQL; preview table with null counts; output node download button.
- [ ] Show engine booting and failed states, and an empty-canvas prompt.
- [ ] Verify in the browser pane: example runs; add, wire, delete and configure nodes; rejected connections explain why; import a user CSV; reload restores the graph.
- [ ] `npm run typecheck && npm test` pass. Commit `feat: add canvas interface`.

### Task 7: Design and accessibility

**Files:** Create `src/ui/tokens.css`; modify `src/ui/*`.

- [ ] Apply the benchmark in both themes (follow system, toggle persists), tabular row counts, self-hosted font.
- [ ] Below 900px, palette and inspector become drawers.
- [ ] Keyboard path without drag: add a node from the palette; connect through an "Input" select in the inspector; delete with a button. Visible focus, labels, `aria-live` for run status, reduced motion.
- [ ] Run the benchmark review checklist; check contrast in both themes; screenshot both at desktop and 375px.
- [ ] Commit `feat: apply visual design and accessibility`.

### Task 8: README and end-to-end verification

**Files:** Create `README.md`.

- [ ] README: what it does, run, test, build, hosting note with `.wasm` size, limits (browser memory, files not persisted).
- [ ] `npm run typecheck && npm test && npm run build` pass.
- [ ] On `npm run preview`: example pipeline row counts match the sample counts; user CSV imports; downloaded CSV matches preview; reload restores; no console errors; no cross-origin requests.
- [ ] Commit `docs: add README`.
