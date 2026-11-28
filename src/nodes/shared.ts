export function missingColumn(wanted: string[], available: string[]): string | null {
  const absent = wanted.find((column) => !available.includes(column));
  return absent === undefined ? null : `Column "${absent}" not found`;
}
