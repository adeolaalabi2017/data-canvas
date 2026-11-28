/**
 * Returns a column name not yet taken, and records it. DuckDB compares identifiers
 * ignoring case, so names must differ by more than case.
 */
export function uniqueName(wanted: string, taken: Set<string>, suffix = ''): string {
  let name = wanted;
  for (let n = 1; taken.has(name.toLowerCase()); n++) {
    name = suffix ? `${wanted}${suffix}${n > 1 ? n : ''}` : `${wanted}_${n + 1}`;
  }
  taken.add(name.toLowerCase());
  return name;
}
