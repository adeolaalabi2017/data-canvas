# Analytics and Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add filter, summarize, sort and tile nodes plus a Dashboard view with hand-built SVG charts.

**Architecture:** The new nodes join the existing registry and compile to one DuckDB view each. Tile data is read through the same view-redefining path as preview and export. The dashboard is a second view over the same graph; its tile order and widths are stored with the pipeline.

**Tech Stack:** Existing stack (React 19, TypeScript, Vite 8, `@xyflow/react` 13, Zustand, DuckDB-WASM, Vitest). No new dependency.

**Spec:** `docs/superpowers/specs/2026-11-29-analytics-dashboard-design.md`

## Global Constraints

- No new runtime dependency. No data request leaves the origin.
- `src/nodes/*` (except `settings/`), `src/engine/{sql,compile,graph,run,tiles}.ts` and `src/ui/charts/scale.ts` import no browser, React or DuckDB code.
- Every identifier and literal goes through `src/engine/sql.ts`.
- Values stay text between nodes. `__rid` never appears in preview, export or a tile.
- Reading numbers: separator setting `point` (default) or `comma`; thousands separators accepted only in groups of three; surrounding spaces removed; anything else is unreadable.
- Sums use `DECIMAL(38,10)`; averages are rounded to six places; a group with no readable value is empty, never zero.
- Weeks start Monday and are labelled with that date; months are `YYYY-MM`; date grouping reads only `YYYY-MM-DD`.
- Bar tile at most 20 bars, line tile at most 500 points, table tile at most 20 rows; each says how many rows were left out. A number tile needs exactly one row.
- A tile shows data only when its result matches the current settings.
- Architectural calm, both themes, one accent per chart, movement only under `prefers-reduced-motion: no-preference`.
- Saved version 1 pipelines still load (storage key stays `data-canvas:v1`).
- All existing tests keep passing. Assertions that describe the example pipeline's shape are updated in Task 5.

## Review Focus

1. Comma-decimal data through summarize then sort: `1,5` stays one and a half at every step, never fifteen. (Task 3)
2. Empty input (filter removes every row): total row shows count 0 and empty sum; tiles say there is nothing to show. (Tasks 3, 4)
3. Negative and all-zero values: bars grow from a zero baseline and nothing divides by zero. (Task 7)
4. New file lacks a column used downstream: notice names column and node; no tile keeps old numbers. (Task 5)
5. Measure names that collide with group or file columns (`rows`, `sum_amount`, case only): all columns survive distinct. (Task 3)

## File Structure

```
src/nodes/values.ts        reading numbers and dates in SQL and TypeScript
src/nodes/names.ts         unique column names (moved out of join.ts)
src/nodes/{filter,summarize,sort,tile}.ts
src/nodes/settings/{Filter,Summarize,Sort,Tile}Settings.tsx, DecimalSelect.tsx
src/engine/tiles.ts        read one tile's data; upstream unreadable count
src/store/layout.ts        tile order and width
src/store/view.ts          dashboard or canvas
src/ui/charts/{scale.ts,format.ts,NumberTile,BarChart,LineChart,TableTile}.tsx
src/ui/Dashboard.tsx, TileCard.tsx, ViewSwitch.tsx
```

---

### Task 1: Value reading and node definition changes

**Files:** Create `src/nodes/values.ts`, `src/nodes/names.ts`; modify `src/nodes/types.ts`, all existing node files, `src/engine/{graph,compile,run}.ts`, `src/ui/NodeCard.tsx`; test `tests/values.test.ts`.

**Interfaces produced:**
```ts
export type Decimal = 'point' | 'comma';
export type CompareAs = 'text' | 'number' | 'date';
export function isNumber(value: string, decimal: Decimal): boolean;
export function numberSQL(expr: string, decimal: Decimal): string;  // DECIMAL(38,10) or NULL
export function dateSQL(expr: string): string;                      // DATE or NULL, YYYY-MM-DD only
export function numberTextSQL(expr: string, decimal: Decimal): string; // trailing zeros trimmed, chosen separator
export function uniqueName(wanted: string, taken: Set<string>, suffix?: string): string; // case-insensitive, adds to taken
// NodeDef gains:
outputs: 0 | 1;
unreadable?: string;                                      // e.g. 'unreadable dates'
uses(config: Configs[K]): { port: number; column: string }[];
// NodeResult and Step are unchanged.
```

- [ ] Failing tests, run against native DuckDB: point reads `1234.5`, `1,234.50`, ` -3 `, `.5`; rejects `1,5`, `12,34`, `$5`, `1e3`, `abc`, empty. Comma reads `1,5`, `1.234,50`; rejects `1.5`. `isNumber` agrees with `numberSQL` on that whole list. `dateSQL` reads `2025-02-28`, rejects `2025-02-30`, `28/02/2025`, `2025-02-28 10:00`. `numberTextSQL` gives `672.95`, `5`, `0`, and `672,95` for comma.
- [ ] Failing test in `tests/compile.test.ts`: wiring from a node with `outputs: 0` other than output is refused with `A tile has nothing to pass on` (written here, passes after Task 4; mark `it.todo` until then).
- [ ] Implement. Join uses `uniqueName(column, taken, '_right')` with unchanged results; `connectionError` reads `outputs`; the node card shows `def.unreadable`.
- [ ] `npm test && npm run typecheck`: PASS. Commit `refactor: prepare node definitions for analytics`.

### Task 2: Filter and sort nodes

**Files:** Create `src/nodes/filter.ts`, `src/nodes/sort.ts`; modify `types.ts`, `registry.ts`; test `tests/analytics.test.ts`.

**Interfaces produced:**
```ts
export type Test = 'is' | 'is_not' | 'contains' | 'empty' | 'not_empty' | 'gt' | 'gte' | 'lt' | 'lte';
filter: { conditions: { column: string; test: Test; value: string; as: CompareAs }[]; match: 'all' | 'any'; decimal: Decimal }
sort:   { column: string; as: CompareAs; direction: 'asc' | 'desc'; limit: number | null; decimal: Decimal }
```

- [ ] Failing tests: every test kind on a fixture with empty and unreadable values; `is_not` as text keeps empty rows; `contains` ignores case and treats `%` and `_` literally; number and date comparisons exclude and count unreadable values; `match: 'any'` versus `'all'`; validation messages `Add a condition`, `Choose a column`, `"x" is not a number`, `"x" is not a YYYY-MM-DD date`, `Column "x" not found`; value `O'Brien` works. Sort: `10` after `9` as number and before it as text; empty and unreadable last in both directions; ties keep input order; `limit: 2` gives two rows in preview order; `limit` below 1 or not whole gives `Enter a row limit of 1 or more`.
- [ ] Implement. Sort replaces `__rid` with `row_number() OVER (ORDER BY key dir NULLS LAST, __rid)` and keeps `__rid <= limit`.
- [ ] Tests PASS. Commit `feat: add filter and sort nodes`.

### Task 3: Group and summarize

**Files:** Create `src/nodes/summarize.ts`; modify `types.ts`, `registry.ts`; extend `tests/analytics.test.ts`.

**Interfaces produced:**
```ts
export type Measure = { fn: 'rows' | 'count' | 'sum' | 'avg' | 'min' | 'max'; column: string };
summarize: { groups: string[]; dateColumn: string; period: 'day' | 'week' | 'month'; measures: Measure[]; decimal: Decimal }
// Output columns: dateColumn as `${dateColumn}_${period}` (when set), then groups, then measures
// named 'rows' or `${fn}_${column}`, each passed through uniqueName.
```

- [ ] Failing tests: `0.1 + 0.2` sums to `0.3`; avg of `1,2,2` is `1.666667`; rows versus count with empties; all-unreadable group gives empty sum and a counted total; no groups on empty input gives one row with `rows` `0` and empty sum; week of Sunday `2025-03-02` is `2025-02-24` and Monday `2025-03-03` is `2025-03-03`; month `2025-03`; unreadable date goes to an empty group and is counted; comma data summed then sorted gives comma text and correct order (Review Focus 1); colliding names (Review Focus 5); groups ordered by key; messages `Add a calculation`, `Choose a column for each calculation`, `Column "x" not found`.
- [ ] Implement: compute keys and parsed values under positional aliases in a subquery, aggregate outside, `row_number() OVER (ORDER BY keys)` as `__rid` (constant 1 with no keys). `unparsedSQL` counts unreadable values once per distinct numeric column, plus the date column. `dateColumn` also listed in `groups` is grouped once, by period.
- [ ] Tests PASS. Commit `feat: add group and summarize node`.

### Task 4: Tile node and tile data

**Files:** Create `src/nodes/tile.ts`, `src/engine/tiles.ts`; modify `types.ts`, `registry.ts`; test `tests/tiles.test.ts`.

**Interfaces produced:**
```ts
tile: { title: string; chart: 'number' | 'bar' | 'line' | 'table'; labelColumn: string; valueColumn: string; prefix: string; decimals: number; decimal: Decimal }
export type Point = { label: string; value: number | null; text: string | null }; // text: canonical point-decimal string
export type TileData =
  | { chart: 'number'; value: Point }
  | { chart: 'bar' | 'line'; points: Point[]; omitted: number }
  | { chart: 'table'; columns: string[]; rows: (string | null)[][]; omitted: number }
  | { chart: 'problem'; message: string };
export function tileData(db: SqlExecutor, steps: Step[], nodeId: string, config: Configs['tile']): Promise<TileData>;
export function unreadableThrough(g: Graph, results: Map<string, NodeResult>, nodeId: string): number; // node plus distinct ancestors
```

- [ ] Failing tests: number tile on two rows → `Summarize to one row for a number tile`; zero rows or no readable value → `Nothing to show`; 25 rows bar → 20 points, `omitted` 5; 501 rows line → 500, `omitted` 1; rows keep view order; large value `12345678901234.56` keeps its `text`; empty label becomes `empty`; stale views are redefined before reading; `unreadableThrough` counts a shared ancestor once; enable the Task 1 todo.
- [ ] Implement; `tileData` uses the same view redefinition as `previewStep` (export `currentView` from `run.ts`). Validation: `Enter a title`, `Choose a value column`, `Choose a label column`, `Decimals must be 0 to 6`.
- [ ] Tests PASS. Commit `feat: add tile node and tile data`.

### Task 5: Layout, example pipeline and file swap

**Files:** Create `src/store/layout.ts`; modify `src/engine/graph.ts` (`layout?: TileLayout[]`), `src/store/{graph,runtime}.ts`, `tests/{store,motion}.test.ts`; test `tests/layout.test.ts`.

**Interfaces produced:**
```ts
export type TileLayout = { id: string; wide: boolean };
export function orderedTiles(g: Graph): TileLayout[];                 // saved order, unknown ids dropped, new tiles appended
export function moveTile(g: Graph, id: string, by: -1 | 1): TileLayout[];
export function toggleWide(g: Graph, id: string): TileLayout[];
// useGraph gains moveTile(id, by), toggleWide(id)
export function swapProblems(g: Graph, steps: Step[]): string | null; // 'Missing column "amount" in Total revenue, By segment'
// useRuntime gains notice: string | null, set by loadFile, cleared by dismiss() and reset
```

Example pipeline: the version 1 nodes (same ids) plus, after `join`: `totals` (summarize, no groups, rows and sum amount) → tiles `t_revenue`, `t_orders`; `dated` (filter `order_date` not empty) → `by_month` (summarize month, sum amount) → `t_month` (line, wide); `by_segment` → `t_segment` (bar); `by_customer` (groups `customer_id`, `name`) → `top` (sort `sum_amount` desc, limit 10) → `t_top` (table). `output` stays.

- [ ] Failing tests: reorder at both ends is a no-op; v1 saved graph loads without `layout`; unusable layout or config falls back to the example (`conditions` and `measures` validated element by element, `limit` number or null, `decimals` whole); example compiles all `ready`; **sample figures**: run the example natively and compare revenue, order count, each month, each segment and the top 10 to totals computed in the test directly from the CSV files and the v1 cleaning rules; swapping orders for a file without `amount` names the column and nodes, and no downstream result stays `ok` (Review Focus 4); no node cards overlap.
- [ ] Implement; lay the example out in three rows within 1200 px of width.
- [ ] Tests PASS. Commit `feat: add tile layout, analytics example and file swap notice`.

### Task 6: Settings forms and palette

**Files:** Create the settings forms listed above; modify `Inspector.tsx`, `Palette.tsx`, `NodeIcon.tsx`.

**Consumes:** the `Configs` shapes of Tasks 2 to 4 and `SettingsProps<K>`.

- [ ] One labelled control per setting; condition and measure rows can be added and removed with buttons; palette groups "Clean" and "Analyse" and does not scroll at 1440×900.
- [ ] `npm run typecheck`: PASS. Browser: build each node by keyboard, check row counts against Task 5 figures.
- [ ] Commit `feat: add analytics node settings`.

### Task 7: Charts

**Files:** Create `src/ui/charts/*`; test `tests/charts.test.ts`.

**Interfaces produced:**
```ts
export function niceDomain(values: number[]): { min: number; max: number; ticks: number[] }; // always includes zero for bars and lines
export function scale(domain: { min: number; max: number }, size: number): (v: number) => number;
export function formatValue(text: string | null, opts: { prefix: string; decimals: number }): string; // en grouping, '–' for null
// Components: <NumberTile data/>, <BarChart data title/>, <LineChart data title/>, <TableTile data/>
```

- [ ] Load `dataviz`, `design-benchmarks`, `better-motion`.
- [ ] Failing tests: domains for `[5, 9]`, `[-3, 4]`, `[0, 0]` (max 1), `[]`; ticks are round numbers; `formatValue('12345678901234.56', {prefix: '', decimals: 2})` is `12,345,678,901,234.56`; prefix and negative: `-$5.00`.
- [ ] Implement. Charts are SVG sized by a `ResizeObserver`; each has an accessible name, focusable points or bars with value readout on hover and focus, and a "Show as table" toggle. Line gaps stay gaps.
- [ ] Tests PASS. Commit `feat: add dashboard charts`.

### Task 8: Dashboard view

**Files:** Create `src/ui/{Dashboard,TileCard,ViewSwitch}.tsx`, `src/store/view.ts`; modify `App.tsx`, `layout.css`.

**Interfaces produced:** `useView: { view: 'dashboard' | 'canvas'; show(view, selectId?: string): void }`, starting on `dashboard`.

- [ ] Header switch (two buttons with `aria-pressed`); both views stay mounted, the inactive one `hidden`; engine progress, banner and swap notice show in either view; rows in/out totals show on the canvas only.
- [ ] Tile card: title, unreadable flag, message or "Updating…" unless current, move earlier, move later, width toggle, "Open node". Empty state: `No tiles yet. Add a Tile node on the canvas.`
- [ ] Grid: number tiles up to four per row, others half or full width, one column below 900px.
- [ ] Browser: dashboard shows the Task 5 figures; reorder and width survive reload; "Open node" selects it and the canvas fits.
- [ ] Commit `feat: add dashboard view`.

### Task 9: Polish, README and end-to-end checks

**Files:** Modify `layout.css`, `README.md`, `docs/screenshot.png`.

- [ ] One staggered tile entrance, reduced-motion safe; run the benchmark checklist.
- [ ] README: new nodes, number reading rules, dashboard, new screenshot.
- [ ] `npm run typecheck && npm test && npm run build`: PASS.
- [ ] Production build: both themes at 1440 and 390 px, keyboard pass, reduced motion, file swap with a missing column, cached-engine reload, sub-path build, no console errors, no third-party requests.
- [ ] Commit `docs: describe analytics and dashboard`. Merging and deploying wait for the owner.
