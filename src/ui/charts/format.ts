/** Formats a plain decimal string without passing through floating point. */
export function formatValue(text: string | null, { prefix, decimals }: { prefix: string; decimals: number }): string {
  if (text === null) return '–';
  const formatted = new Intl.NumberFormat('en', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    // Strings are formatted exactly; the type definitions only list numbers.
    .format(text as unknown as number);
  return formatted.startsWith('-') ? `-${prefix}${formatted.slice(1)}` : `${prefix}${formatted}`;
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });
export const formatTick = (value: number) => compact.format(value);
