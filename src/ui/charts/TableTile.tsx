export function TableTile({ title, columns, rows }: { title: string; columns: string[]; rows: (string | null)[][] }) {
  return (
    <div className="tile-table" tabIndex={0} role="region" aria-label={`${title}, table`}>
      <table>
        <thead>
          <tr>{columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>{row.map((value, i) => <td key={i}>{value ?? <span className="null">empty</span>}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
