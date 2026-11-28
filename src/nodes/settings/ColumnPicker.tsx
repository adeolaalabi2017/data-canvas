interface Props {
  legend: string;
  hint?: string;
  columns: string[];
  value: string[];
  onChange(columns: string[]): void;
}

export function ColumnPicker({ legend, hint, columns, value, onChange }: Props) {
  // Keep columns the input no longer has, so they can be unticked.
  const all = [...columns, ...value.filter((c) => !columns.includes(c))];
  return (
    <fieldset>
      <legend>{legend}</legend>
      {hint && <p className="hint">{hint}</p>}
      {all.length === 0 && <p className="hint">Connect an input to see its columns.</p>}
      <div className="checks">
        {all.map((column) => (
          <label key={column} className="check">
            <input
              type="checkbox"
              checked={value.includes(column)}
              onChange={(e) => onChange(e.target.checked ? [...value, column] : value.filter((c) => c !== column))}
            />
            <span>{column}</span>
            {!columns.includes(column) && <em className="hint">not in input</em>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
