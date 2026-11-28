import { createBrowserExecutor } from './engine/duckdb';

const root = document.getElementById('root')!;
createBrowserExecutor()
  .then(async (db) => {
    await db.registerFile('t.csv', new TextEncoder().encode('a,b\n1,2\n'));
    const [row] = await db.query("SELECT count(*) AS n, version() AS v FROM read_csv('t.csv')");
    await db.query("COPY (SELECT * FROM read_csv('t.csv')) TO 'o.csv' (HEADER)");
    const out = new TextDecoder().decode(await db.readFile('o.csv'));
    root.textContent = `rows=${row.n} version=${row.v} out=${JSON.stringify(out)}`;
  })
  .catch((error) => (root.textContent = `failed: ${error}`));
