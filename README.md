# Data Canvas

**[Live demo](https://adeolaalabi2017.github.io/data-canvas/)**

Clean and report on CSV files with a visual pipeline that runs entirely in the browser. Raw files enter on the left, pass through cleaning and analysis nodes, and leave as a clean CSV or a dashboard. Your data is never uploaded.

Each node becomes one DuckDB view (DuckDB-WASM), so every step can be previewed and its SQL read.

![The Data Canvas dashboard built from the sample data: revenue and order totals, revenue by month and by segment, and the top customers](docs/screenshot.png)

## Nodes

| Node | What it does |
|---|---|
| CSV source | Reads a file or a bundled sample. Values are trimmed and blanks become empty. |
| Remove duplicates | Keeps the first row for each combination of the chosen columns. |
| Missing values | Drops rows with empty values, or fills them. |
| Standardize dates | Rewrites dates and date-times as `YYYY-MM-DD`. Unreadable values become empty and are counted. Two-digit years 69 to 99 mean 19xx; 00 to 68 mean 20xx. |
| Join | Inner or left join of two inputs. Clashing right-hand columns get a `_right` suffix. |
| Output | Downloads the result as CSV. |
| Filter | Keeps rows matching all or any of your conditions. |
| Group and summarize | Counts, sums, averages, smallest and largest, per group or per day, week or month. |
| Sort and top N | Orders rows and optionally keeps the first few. |
| Dashboard tile | Shows its input as a number, bar chart, line chart or table. |

Numeric dates such as `03/04/2025` are ambiguous, so each date node asks whether the day or the month comes first.

## Dashboard

Every tile node appears on the Dashboard. Tiles can be moved and widened, and the order is saved with the pipeline. To refresh a report, choose the new file in its CSV source; a notice names any column the new file lacks.

## How numbers are read

- Each calculating node asks whether decimals use a point (`1,234.56`) or a comma (`1.234,56`). Choosing the wrong one can misread values such as `1,234`.
- Thousands separators are accepted only in groups of three. Currency signs, percent signs and exponents are unreadable.
- Unreadable values are left out of calculations and counted on the node and on tiles downstream.
- A calculated result with exactly three decimals is written with a fourth (`2.1250`), so a node set to the other separator reports it instead of reading thousands.
- Sums are exact to ten decimal places and averages are rounded to six.
- Date grouping needs `YYYY-MM-DD`, so use Standardize dates first. Weeks start on Monday.
- A bar chart shows 20 bars, a line chart 500 points and a table tile 20 rows.

## Run it

Requires Node 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

Other commands: `npm test`, `npm run typecheck`, `npm run build`, `npm run preview`, and `npm run samples` (regenerates the sample files).

## Hosting

`npm run build` writes a static site to `dist/`. It needs no server code and no special headers.

- It expects the root of a domain. For a sub-path, build with `BASE_PATH=/your-path/`.
- Pushes to `main` deploy to GitHub Pages through `.github/workflows/pages.yml`.
- The DuckDB engine is about 35 MB (`eh`) or 41 MB (`mvp` fallback), roughly 8 to 9 MB when compressed. A visitor downloads only one. Some static hosts limit single files to 25 MB; check yours, and make sure it compresses `.wasm` files.

## Limits

- Files must be UTF-8 text with a header row.
- Data is held in browser memory, so very large files will fail.
- The engine is kept in the browser cache, so later visits skip the download until its version changes. The page itself still needs a connection.
- The pipeline is saved in the browser. Your files are not: after a reload, choose them again.
- Exported values are not escaped against spreadsheet formulas. Take care when opening output from untrusted files in a spreadsheet.

## Layout

```
src/engine   compile the graph, run it, talk to DuckDB
src/nodes    one definition and one settings form per node
src/store    graph, dashboard layout and runtime state
src/ui       canvas, dashboard, charts and styles
```

To add a node, create its definition in `src/nodes`, register it, and add a settings form.

## License

[MIT](LICENSE). The sample data is generated and describes no real people.
