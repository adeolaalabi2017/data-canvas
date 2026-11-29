import type { PointerEvent } from 'react';
import type { ChartProps } from './BarChart';
import { formatTick, formatValue } from './format';
import { niceDomain, scale } from './scale';
import { useCursor } from './useCursor';
import { useWidth } from './useWidth';

const HEIGHT = 220;
const PAD = { top: 12, right: 12, bottom: 26, left: 52 };

export function LineChart({ title, points, format }: ChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const { active, setActive, keys } = useCursor(points.length);
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const domain = niceDomain(points.flatMap((p) => (p.value === null ? [] : [p.value])));
  const up = scale(domain, plotH);
  const x = (i: number) => PAD.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - up(v);

  // A missing value breaks the line rather than being bridged.
  let path = '';
  points.forEach((p, i) => {
    if (p.value === null) return;
    path += `${i > 0 && points[i - 1].value !== null ? 'L' : 'M'}${x(i)} ${y(p.value)}`;
  });
  // Label as many positions as fit, always from the first.
  const every = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotW / 72))));
  const marked = points.length <= 31;
  const current = active === null ? null : points[active];

  function follow(event: PointerEvent<SVGSVGElement>) {
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left - PAD.left;
    setActive(Math.min(points.length - 1, Math.max(0, Math.round((at / (plotW || 1)) * (points.length - 1)))));
  }

  return (
    <div ref={ref} className="chart">
      <svg width={width} height={HEIGHT} role="group" aria-label={`${title}, line chart. Use arrow keys to read values.`}
        onPointerMove={follow} onPointerLeave={() => setActive(null)} {...keys}>
        {domain.ticks.map((tick) => (
          <g key={tick}>
            <line className={tick === 0 ? 'baseline' : 'grid'} x1={PAD.left} x2={PAD.left + plotW} y1={y(tick)} y2={y(tick)} />
            <text x={PAD.left - 8} y={y(tick)} textAnchor="end" dominantBaseline="central">{formatTick(tick)}</text>
          </g>
        ))}
        {points.map((p, i) => i % every === 0 && (
          <text key={i} x={x(i)} y={HEIGHT - 6} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>{p.label}</text>
        ))}
        {current && <line className="crosshair" x1={x(active!)} x2={x(active!)} y1={PAD.top} y2={PAD.top + plotH} />}
        <path className="line" d={path} />
        {points.map((p, i) => {
          // A value with gaps on both sides has no line segment, so it always gets a dot.
          const alone = (points[i - 1]?.value ?? null) === null && (points[i + 1]?.value ?? null) === null;
          return p.value !== null && (marked || alone || active === i) && (
            <circle key={i} className="dot" cx={x(i)} cy={y(p.value)} r={active === i ? 6 : 4} />
          );
        })}
      </svg>
      {current && (
        <div className="tooltip" style={{ left: Math.min(Math.max(x(active!), 70), width - 70) }} aria-hidden="true">
          <span>{current.label}</span>
          <strong>{formatValue(current.text, format)}</strong>
        </div>
      )}
      <p className="visually-hidden" aria-live="polite">{current ? `${current.label}: ${formatValue(current.text, format)}` : ''}</p>
    </div>
  );
}
