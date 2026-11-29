interface Props {
  label: string;
  columns: string[];
  value: string;
  /** Text for the empty choice. */
  none?: string;
  onChange(column: string): void;
}

export function ColumnSelect({ label, columns, value, none = 'Choose a column', onChange }: Props) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{none}</option>
        {value && !columns.includes(value) && <option value={value}>{value} (not in input)</option>}
        {columns.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </label>
  );
}
