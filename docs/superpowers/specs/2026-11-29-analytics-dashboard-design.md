# Version 2: analytics and a dashboard

## Intent

Build repeatable reports on the same canvas: aggregate sales, calculate metrics and show them on a dashboard, so a weekly report means choosing a new file rather than rebuilding a spreadsheet. It remains a portfolio demo that runs entirely in the browser.

## Decided by the owner

- A Dashboard tab fed by nodes on the canvas.
- Calculations: group and summarize (including by day, week and month), sum, count, average, minimum, maximum, filter, sort and top N.
- Reuse: the pipeline and dashboard stay saved; swapping the file updates everything and warns when columns changed.
- Charts are our own SVG, with no chart library.

## Goals

- A visitor sees a filled dashboard built from the sample data.
- Every number on it can be traced to a node whose rows and SQL can be inspected.
- No number is silently wrong or out of date.

## Non-goals

Calculated columns, several series per chart, pie charts, filtering by clicking a chart, free drag layout, several dashboards, pipeline files, exporting images, ML, schema design, mapping, AI, accounts, a backend.

## Approaches

1. **Own SVG charts (chosen).** Matches the design, adds no download. We maintain axes, tooltips and accessibility.
2. Observable Plot. Less code, more download, partly constrained styling.
3. Apache ECharts. Most chart types, largest download, its own look.

## New nodes

All compile to one view each, like the version 1 nodes, and live in the same registry.

| Node | Settings | Result |
|---|---|---|
| Filter | conditions (column, test, value, compare as text, number or date); match all or any | matching rows |
| Group and summarize | group columns (none gives one total row); optional day, week or month for a date column; measures (function, column) | one row per group |
| Sort and top N | column, compare as text, number or date, direction, optional row limit | ordered rows |
| Tile | title, kind (number, bar, line, table), label column, value column, prefix, decimals | a dashboard tile; no output port |

Tests available in Filter: is, is not, contains, is empty, is not empty, greater than, at least, less than, at most.

## Rules against wrong results

- Values stay text between nodes, as today. Nodes cast when they calculate, and write results back as text.
- Reading a number: each node that calculates has a decimal separator setting (point by default, or comma). Thousands separators and surrounding spaces are removed. Anything else, including currency symbols, is unreadable.
- Unreadable numbers and dates are left out of calculations, counted, and shown on the node and on every tile downstream.
- Sums use exact decimals, not floating point. Averages keep six decimal places.
- Count means rows; "count of a column" means non-empty values. Other functions ignore empty values; a group with no readable value shows empty, never zero.
- Weeks start on Monday and are labelled with that date; months are labelled `YYYY-MM`. Date grouping reads `YYYY-MM-DD`, so messy dates go through Standardize dates first.
- A number tile needs exactly one row and says so otherwise.
- A bar tile shows at most 20 bars and a line tile at most 500 points; both say how many rows were left out. Line tiles draw rows in the order received.
- A tile shows data only when its result matches the current settings. Otherwise it shows its message or that it is updating.

## Dashboard

```
┌ Data Canvas   [ Dashboard | Canvas ]            theme · reset ┐
│ ┌ Revenue ───────┐ ┌ Orders ────────┐                         │
│ │ 000,000        │ │ 000            │                         │
│ └────────────────┘ └────────────────┘                         │
│ ┌ Revenue by month ────────────────────────────────────────┐  │
│ │ line                                                     │  │
│ └──────────────────────────────────────────────────────────┘  │
│ ┌ By segment ────┐ ┌ Top customers ─┐                         │
│ │ bars           │ │ table          │                         │
│ └────────────────┘ └────────────────┘                         │
└───────────────────────────────────────────────────────────────┘
```

- Each tile is half or full width. Buttons move it earlier or later and change its width. Order and width are saved with the pipeline.
- Number tiles may sit four to a row on wide screens; everything stacks to one column on narrow screens.
- Each tile has a link that opens the canvas with its node selected.
- With no tiles, the view explains how to add one.

## Reuse

Choosing a new file keeps the pipeline. If columns that nodes use are missing from the new file, a notice names them and the affected nodes, and downstream tiles show why they cannot update. Saved version 1 pipelines still load.

## Design and accessibility

- Architectural calm continues. Number tiles use large tabular figures; one accent per chart, with yellow only for a highlight.
- Every chart has a text name, values on hover and keyboard focus, and a table view of the same rows.
- Load the `dataviz`, `design-benchmarks` and `better-motion` skills before chart and motion code. Movement respects reduced motion.

## Constraints

Same as version 1: no data leaves the browser, no new runtime dependency, pure compiler, one quoting helper, both themes, and all 91 existing tests keep passing.

## Example pipeline

The version 1 cleaning chain stays. Branches after the join produce: total revenue and order count (number tiles), revenue by month (line), revenue by segment (bar) and top 10 customers (table).

## Calls made by the builder, open to change

- The app opens on the Dashboard; the canvas is one click away.
- Revenue in the sample means the sum of `amount`.
- Reset demo restores both pipeline and dashboard.
- The canvas grows to about 17 nodes, so its example layout is rearranged in rows.

## Verification

- Compiler and runner tests in native DuckDB for each node, including hostile column names, comma decimals, unreadable values, empty groups, week and month boundaries.
- Sample dashboard figures checked against totals computed independently from the CSV files.
- Browser checks on the production build: both themes, narrow screen, keyboard use, reduced motion, file swap with a missing column, no console errors, no third-party requests.
