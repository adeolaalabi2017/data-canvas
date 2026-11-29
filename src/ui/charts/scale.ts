export interface Domain {
  min: number;
  max: number;
  ticks: number[];
}

/** A round step giving about five intervals. */
function niceStep(range: number): number {
  const rough = range / 5;
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((step) => step >= rough * 0.999)!;
}

/** Axis range for bars and lines: always includes zero and ends on round numbers. */
export function niceDomain(values: number[]): Domain {
  const low = Math.min(0, ...values);
  let high = Math.max(0, ...values);
  if (low === high) high = 1;
  const step = niceStep(high - low);
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  // Multiplying whole indexes avoids the drift of adding the step repeatedly.
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
  return { min: ticks[0], max: ticks[ticks.length - 1], ticks };
}

export const scale = (domain: { min: number; max: number }, size: number) => (value: number) =>
  ((value - domain.min) / (domain.max - domain.min)) * size;
