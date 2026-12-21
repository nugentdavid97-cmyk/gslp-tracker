import { useId, useRef, useState } from 'react';
import { fmtKg } from '../format';

export interface ChartPoint { x: number; y: number; marker?: boolean; /** Has a progress photo. */ photo?: boolean }

/** Round tick values (1/2/2.5/5 × 10^n steps) covering [min, max]. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (max - min < 1e-9) {
    const pad = Math.max(Math.abs(max) * 0.05, 1);
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / Math.max(1, count - 1);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 1000; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

const W = 340, H = 180, PAD_L = 36, PAD_R = 14, PAD_T = 22, PAD_B = 24;
const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

interface Props {
  points: ChartPoint[]; label: string; unit: string; markerLabel?: string;
  /** Formats a value with its unit (default: "<kg> <unit>") and an axis tick (default: the number). */
  format?: (v: number) => string; tickFormat?: (v: number) => string;
  /** Optional smoothed values, one per point. Then the points are drawn as dots and the trend as the line. */
  trend?: number[];
  emptyText?: string;
  /** Opens the photo of the point at this index (points with photo: true). */
  onViewPhoto?: (index: number) => void;
}

/** Single-series line chart over time, with crosshair tooltip, deload markers and a table view. */
export default function LineChart({ points, label, unit, markerLabel = 'Deload', trend, format, tickFormat = fmtKg, emptyText = 'Log a couple of workouts to see your progress', onViewPhoto }: Props) {
  const gradId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  // A reading stays after the finger lifts, but not when the chart switches to different data (another lift).
  const sig = `${label}|${points.map((p) => `${p.x}:${p.y}`).join(',')}`;
  const [shownSig, setShownSig] = useState(sig);
  if (shownSig !== sig) { setShownSig(sig); setHover(null); }

  if (points.length < 2) {
    return <p className="muted small chart-empty">{emptyText}</p>;
  }

  const hasTrend = trend !== undefined && trend.length === points.length;
  const lineY = (i: number) => (hasTrend ? trend[i] : points[i].y);
  const ys = [...points.map((p) => p.y), ...(hasTrend ? trend : [])];
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys), 4);
  const yMin = ticks[0], yMax = ticks[ticks.length - 1];
  const xMin = points[0].x, xMax = points[points.length - 1].x;
  const sx = (x: number) => PAD_L + (xMax === xMin ? 0.5 : (x - xMin) / (xMax - xMin)) * (W - PAD_L - PAD_R);
  const sy = (y: number) => PAD_T + (1 - (y - yMin) / (yMax - yMin)) * (H - PAD_T - PAD_B);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(lineY(i)).toFixed(1)}`).join(' ');
  const area = `${line} L${sx(xMax).toFixed(1)},${sy(yMin).toFixed(1)} L${sx(xMin).toFixed(1)},${sy(yMin).toFixed(1)} Z`;
  const last = points[points.length - 1];
  const lastY = lineY(points.length - 1);
  const fmt = format ?? ((v: number) => `${fmtKg(v)} ${unit}`);

  const onMove = (e: React.PointerEvent) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(sx(p.x) - x) < Math.abs(sx(points[best].x) - x)) best = i; });
    setHover(best);
  };
  const h = hover === null ? null : points[hover];
  const hasMarkers = points.some((p) => p.marker);
  const hasPhotos = !!onViewPhoto && points.some((p) => p.photo);

  return (
    <figure className="chart">
      {hasTrend && (
        <ul className="legend" aria-label="Legend">
          <li><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="3.5" fill="var(--muted)" /></svg> Weigh-in</li>
          <li><svg width="16" height="10" aria-hidden="true"><line x1="1" x2="15" y1="5" y2="5" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" /></svg> Trend</li>
          {hasPhotos && <li><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="none" stroke="var(--text)" strokeWidth="1.5" /></svg> Photo</li>}
        </ul>
      )}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${label}: ${fmt(lineY(0))} to ${fmt(lastY)}${hasTrend ? ' (trend)' : ''}`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        // On a phone the finger lifting fires pointerleave: keep the readout so its buttons can be tapped.
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHover(null); }}
        style={{ touchAction: 'pan-y' }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.14" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD_L} x2={W - PAD_R} y1={sy(t)} y2={sy(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={PAD_L - 6} y={sy(t) + 4} textAnchor="end" className="axis">{tickFormat(t)}</text>
          </g>
        ))}
        <text x={PAD_L} y={H - 6} className="axis">{shortDate(xMin)}</text>
        <text x={W - PAD_R} y={H - 6} textAnchor="end" className="axis">{shortDate(xMax)}</text>
        <path d={area} fill={`url(#${gradId})`} />
        {hasTrend && points.map((p) => (
          <circle key={`d${p.x}`} className="raw-dot" cx={sx(p.x)} cy={sy(p.y)} r={4} fill="var(--muted)" stroke="var(--surface)" strokeWidth={2} />
        ))}
        {hasPhotos && points.map((p) => p.photo && (
          <circle key={`p${p.x}`} className="photo-dot" cx={sx(p.x)} cy={sy(p.y)} r={7.5} fill="none" stroke="var(--text)" strokeWidth={1.5} />
        ))}
        <path className="series-line" pathLength={1} d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.filter((p) => p.marker).map((p) => {
          const cx = sx(p.x), cy = sy(p.y);
          return (
            <path key={`m${p.x}`} data-marker="true" d={`M${cx},${cy - 6} L${cx + 6},${cy + 4.5} L${cx - 6},${cy + 4.5} Z`}
              fill="var(--warn)" stroke="var(--surface)" strokeWidth={2} />
          );
        })}
        <circle cx={sx(last.x)} cy={sy(lastY)} r={4.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
        <text x={Math.min(sx(last.x), W - PAD_R)} y={sy(lastY) - 10} textAnchor="end" className="end-label">{fmt(lastY)}</text>
        {h && (
          <g pointerEvents="none">
            <line x1={sx(h.x)} x2={sx(h.x)} y1={PAD_T} y2={H - PAD_B} stroke="var(--muted)" strokeWidth={1} />
            <circle cx={sx(h.x)} cy={sy(lineY(hover as number))} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
          </g>
        )}
      </svg>
      <figcaption className="chart-caption">
        {h
          ? <span className="num"><strong>{fmt(h.y)}</strong>{hasTrend ? ` · trend ${fmt(lineY(hover as number))}` : ''} · {shortDate(h.x)}{h.marker ? ` · ${markerLabel}` : ''}</span>
          : <span className="muted">{hasTrend ? 'Touch the chart to see each weigh-in' : 'Touch the chart to see each workout'}</span>}
        {h && hasPhotos && h.photo && <button type="button" className="btn small" onClick={() => onViewPhoto?.(hover as number)}>View photo</button>}

        {hasMarkers && <span className="muted"><span style={{ color: 'var(--warn)' }}>▲</span> {markerLabel}</span>}
      </figcaption>
      <details className="chart-data">
        <summary>Show data</summary>
        <table aria-label={label}>
          <thead><tr><th scope="col">Date</th>{hasTrend ? <><th scope="col">Weigh-in</th><th scope="col">Trend</th></> : <th scope="col">{label}</th>}{hasPhotos && <th scope="col">Photo</th>}</tr></thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.x}><td>{shortDate(p.x)}</td><td className="num">{fmt(p.y)}{p.marker ? ` (${markerLabel.toLowerCase()})` : ''}</td>{hasTrend && <td className="num">{fmt(trend[points.indexOf(p)])}</td>}{hasPhotos && <td>{p.photo && <button type="button" className="btn small" aria-label={`View photo for ${shortDate(p.x)}`} onClick={() => onViewPhoto?.(points.indexOf(p))}>View</button>}</td>}</tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
