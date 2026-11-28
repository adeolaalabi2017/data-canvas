# AI Data Canvas, version 1: visual data cleaning in the browser

## Context

The goal is a node-based canvas where raw data enters on one side, passes through transformation blocks, and leaves as clean tables. The original description lists five use cases (cleaning, analytics, no-code ML, SQL/schema design, GIS). Each is its own project, so version 1 builds only data cleaning on an engine the others can extend later.

Decisions you made: data cleaning first, portfolio demo, no AI yet, processing in the browser, nodes compile to SQL in DuckDB-WASM, "Architectural calm" visual direction.

The project folder is empty.

## Goals

- A visitor opens the page and sees a working, pre-wired pipeline on sample data.
- They can import their own CSV, wire cleaning nodes, inspect each step, and download the result.
- The look would hold up in a portfolio.
- Data never leaves the browser.

**Non-goals:** charts and metrics, ML, schema design, GIS, AI features, accounts, database connections, a backend, deployment (the output is a static build that is ready to host).

**Failure:** an empty first screen, silently wrong results, or a generic dark node editor.

## Approaches

1. **Each node compiles to a DuckDB view (chosen).** Fast joins, visible SQL, extends to SQL design later. Costs a large WebAssembly download.
2. Each node materializes a table. Easier to debug, much more memory.
3. Plain JavaScript transforms in a worker. Light, but slow joins and no SQL story.

## Stack

React 19, TypeScript, Vite 8, `@xyflow/react`, Zustand, `@duckdb/duckdb-wasm`, Vitest. Pin exact versions (DuckDB-WASM's `latest` tag is a `-dev` build). Read the installed typings and READMEs for `@xyflow/react` and Vite instead of relying on memory.

## Nodes

| Node | Inputs | Settings | SQL idea |
|---|---|---|---|
| CSV source | 0 | file or bundled sample | `read_csv(..., all_varchar = true)`, trim, empty string to NULL, add hidden row id |
| Remove duplicates | 1 | key columns (default all) | `QUALIFY row_number() OVER (PARTITION BY … ORDER BY rid) = 1` |
| Missing values | 1 | columns; drop rows or fill a value | `WHERE … IS NOT NULL` or `coalesce` |
| Standardize dates | 1 | columns, day-first or month-first | `coalesce(try_strptime(…))`, output ISO date |
| Join | 2 | inner or left, key pair | suffix clashing column names, new row id |
| Output | 1 | file name | `COPY` to CSV and download |

Rules that prevent silent errors:

- Dates that cannot be parsed become NULL, and the node shows how many.
- Day-first or month-first is an explicit setting because `03/04/2026` is ambiguous.
- All identifiers and literals go through one quoting helper.

## Architecture

```
src/
  engine/    duckdb.ts (boot, register file, query)
             compile.ts (graph -> ordered view statements)
             run.ts (execute, row counts, per-node errors)
             sql.ts (quoting)
  nodes/     registry.ts + one file per node type:
             { ports, defaults, validate, toSQL, Settings }
  store/     graph.ts (Zustand, localStorage)
  ui/        Canvas, Palette, Inspector, Preview, theme tokens
  samples/   orders.csv, customers.csv (from a seeded script)
```

- `compile.ts` and `toSQL` are pure functions with no browser or DuckDB imports. New use cases add registry entries.
- Edits recompute (debounced) the changed node and everything downstream. A newer run supersedes an older one.
- Cycles and second connections into one input port are rejected at connect time.
- A failed or unconfigured node shows its message; downstream nodes show "waiting on upstream".
- The graph persists in localStorage. User files do not: after a reload their source node asks to pick the file again. Samples reload automatically. "Reset demo" restores the example.

## Screen

```
┌ Title ─────────────── rows in → rows out ── theme · reset ┐
│ Node    │                                    │ Inspector  │
│ palette │   canvas: orders ─ dedupe ─ …      │ settings   │
│         │           customers ───── join ─ ▢ │ SQL view   │
├─────────┴────────────────────────────────────┴────────────┤
│ Preview of selected node: first 100 rows, column nulls    │
└───────────────────────────────────────────────────────────┘
```

Desktop first. Below about 900px the palette and inspector become drawers.

## Design

Benchmark: Architectural calm (Solithic) from the `design-benchmarks` skill.

- Sage page (`#e4e6e1`), white cards, inset third step, hairline borders.
- Olive accent (`#5a8a3c`) for the primary action and active state; yellow (`#f2c94c`) only as a highlight. Use a darker olive for text so contrast meets AA.
- Dark theme designed with its own surface steps and a brighter accent.
- Row counts are large tabular numerals. One radius family, sentence case, self-hosted grotesk font.
- Load `design-benchmarks` and `modern-web-guidance` before writing UI, and run the benchmark's review checklist before finishing.

## Build order

1. `git init`, scaffold, then a spike: DuckDB-WASM boots and reads a CSV in a **production** build. Use only the non-threaded bundles so no COOP/COEP headers are needed. Record the `.wasm` size, since some static hosts cap file size.
2. Quoting helper, node registry and compiler, written test-first.
3. Runner: execution, counts, errors, export.
4. Sample data script and the example pipeline.
5. Canvas, palette, inspector, preview, persistence.
6. Design pass in both themes, accessibility (keyboard, labels, contrast), loading and empty states.
7. README.

## Verification

- Unit tests: compiled SQL, graph ordering, cycle rejection, quoting with hostile column names.
- Integration tests: run compiled SQL in native DuckDB (`@duckdb/node-api`, dev only) on a small fixture with known duplicate, missing and mixed-date counts; assert rows after every node.
- Production build in the browser pane: example pipeline runs, a user CSV imports, the downloaded CSV matches the preview, reload restores the graph, no console errors, no data requests leave the origin, both themes screenshotted.

## Left to the builder

Exact fonts, spacing and tokens, sample data theme, component file splits, wording.
