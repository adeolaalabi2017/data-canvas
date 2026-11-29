import type { Point } from '../../engine/tiles';
import { formatValue } from './format';
import { niceDomain, scale } from './scale';
import { useCursor } from './useCursor';
import { useWidth } from './useWidth';

const ROW = 30;
const BAR = 14;

export interface ChartProps {
  title: string;
  points: Point[];
  format: { prefix: string; decimals: number };
}

/** Horizontal bars from a zero baseline, so long category names stay readable. */
export function BarChart({ title, points, format }: ChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const { active, setActive, keys } = useCursor(points.length);
  const labelWidth = Math.min(150, Math.max(60, width * 0.28));
  const valueWidth = 96;
  const plot = Math.max(0, width - labelWidth - valueWidth);
  const x = scale(niceDomain(points.map((p) => p.value ?? 0)), plot);
  const zero = x(0);
  const read = active === null ? '' : `${points[active].label}: ${formatValue(points[active].text, format)}`;

  return (
    <div ref={ref} className="chart">
      <svg width={width} height={points.length * ROW} role="group" aria-label={`${title}, bar chart. Use arrow keys to read values.`} {...keys}>
        {points.map((point, i) => {
          const end = x(point.value ?? 0);
          const length = Math.abs(end - zero);
          const radius = Math.min(4, length);
          const from = labelWidth + zero;
          const to = labelWidth + end;
          const turn = end >= zero ? -radius : radius;
          const top = i * ROW + (ROW - BAR) / 2;
          return (
            <g key={i} data-active={active === i || undefined} onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}>
              <rect className="hit" x={0} y={i * ROW} width={width} height={ROW} />
              <text x={labelWidth - 10} y={i * ROW + ROW / 2} textAnchor="end" dominantBaseline="central">
                {point.label.length > 20 ? `${point.label.slice(0, 19)}…` : point.label}
              </text>
              {length > 0 && (
                // Rounded at the data end, square at the baseline.
                <path className="bar" d={`M${from} ${top}H${to + turn}Q${to} ${top} ${to} ${top + radius}V${top + BAR - radius}Q${to} ${top + BAR} ${to + turn} ${top + BAR}H${from}Z`} />
              )}
              <text className="value" x={width} y={i * ROW + ROW / 2} textAnchor="end" dominantBaseline="central">
                {formatValue(point.text, format)}
              </text>
            </g>
          );
        })}
        <line className="baseline" x1={labelWidth + zero} x2={labelWidth + zero} y1={0} y2={points.length * ROW} />
      </svg>
      <p className="visually-hidden" aria-live="polite">{read}</p>
    </div>
  );
}
