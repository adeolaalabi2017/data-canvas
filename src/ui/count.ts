/** The whole number to show at progress t (0 to 1) between two counts, easing out. */
export function countAt(from: number, to: number, t: number): number {
  const eased = 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
  return Math.round(from + (to - from) * eased);
}
