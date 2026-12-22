import { useEffect, useState } from 'react';
import { motionOK } from '../motion';

const COLOURS: [number, string][] = [
  [25, '#e5484d'], [20, '#3e63dd'], [15, '#f5d90a'], [10, '#30a46c'], [5, '#e8e8ec'], [2.5, '#e5484d'], [1.25, '#9ba1a6'],
];
const colour = (kg: number) => COLOURS.find(([w]) => kg >= w)?.[1] ?? '#c1c8cd';
const height = (kg: number) => (kg >= 15 ? 76 : kg >= 10 ? 62 : kg >= 5 ? 48 : kg >= 2.5 ? 38 : kg >= 1.25 ? 30 : 22);
const width = (kg: number) => (kg >= 20 ? 12 : kg >= 10 ? 10 : kg >= 1.25 ? 7 : 5);

export const BAR_VIEW_W = 320;
const H = 84;
const OFF = 110; // how far out a plate slides to leave the drawing
const COLLAR = 58; // distance from centre to the inside collar

/** Right-side plate rectangles (heaviest next to the collar) plus their mirror on the left. */
export function plateRects(perSideKg: number[]): { x: number; w: number; h: number; kg: number }[] {
  const centre = BAR_VIEW_W / 2;
  const start = centre + COLLAR + 6;
  const room = BAR_VIEW_W - 6 - start;
  const total = perSideKg.reduce((t, kg) => t + width(kg) + 2, 0);
  const scale = total > room ? room / total : 1;
  let x = start;
  const right = perSideKg.map((kg) => {
    const w = width(kg) * scale;
    const r = { x, w, h: height(kg), kg };
    x += w + 2 * scale;
    return r;
  });
  return [...right, ...right.map((r) => ({ ...r, x: BAR_VIEW_W - r.x - r.w }))];
}

interface Plate {
  /** Weight and which one of that weight it is, so a plate that stays on keeps its place on screen. */
  key: string; kg: number; x: number; w: number; h: number;
  state: 'on' | 'in' | 'out';
  /** Plays the slide-on; kept until everything settles so a quick second tap doesn't cut it short. */
  entering: boolean;
  delayMs: number;
}

const SETTLE_MS = 1100;

/** Where each plate goes when the load changes: kept plates stay, new ones slide on, removed ones slide off. */
function nextPlates(prev: Plate[], perSideKg: number[], animate: boolean): Plate[] {
  const seen = new Map<number, number>();
  const old = new Map(prev.map((p) => [p.key, p]));
  const right = plateRects(perSideKg).slice(0, perSideKg.length).map((p) => {
    const n = seen.get(p.kg) ?? 0;
    seen.set(p.kg, n + 1);
    return { ...p, key: `${p.kg}#${n}` };
  });
  if (!animate) return right.map((p) => ({ ...p, state: 'on', entering: false, delayMs: 0 }));
  const keep = new Set(right.map((p) => p.key));
  const leaving = prev.filter((p) => !keep.has(p.key));
  const newlyOff = leaving.filter((p) => p.state !== 'out').sort((a, b) => b.x - a.x); // outermost first
  const wait = newlyOff.length ? 180 : 0; // let the old plates clear the bar first
  let added = 0;
  const next = right.map((p): Plate => {
    const was = old.get(p.key);
    if (!was) return { ...p, state: 'in', entering: true, delayMs: wait + 80 * added++ };
    return { ...p, state: was.state === 'in' ? 'in' : 'on', entering: was.entering, delayMs: was.entering ? was.delayMs : 0 };
  });
  return [...next, ...leaving.map((p): Plate => (p.state === 'out' ? p : { ...p, state: 'out' }))];
}

/** A loaded barbell, plates mirrored on both sides. Changing the load slides plates on and off. */
export default function Barbell({ perSideKg }: { perSideKg: number[] }) {
  const W = BAR_VIEW_W, mid = H / 2, centre = W / 2;
  const load = perSideKg.join('+');
  const [shown, setShown] = useState(() => ({ load, plates: nextPlates([], perSideKg, false) }));
  // Worked out while rendering, so the new load is never drawn a frame late.
  if (shown.load !== load) setShown({ load, plates: nextPlates(shown.plates, perSideKg, motionOK()) });
  const { plates } = shown;

  const moving = plates.some((p) => p.state !== 'on' || p.entering);
  useEffect(() => {
    if (!moving) return;
    const last = Math.max(0, ...plates.map((p) => p.delayMs));
    const t = setTimeout(() => setShown((s) => ({
      ...s, plates: s.plates.filter((p) => p.state !== 'out').map((p) => ({ ...p, state: 'on', entering: false, delayMs: 0 })),
    })), SETTLE_MS + last);
    return () => clearTimeout(t);
  }, [moving, plates]);

  const side = plates.map((p) => (
    <g key={p.key} className="plate" data-kg={p.kg} data-state={p.state}
      style={{ transform: `translateX(${p.state === 'out' ? p.x + OFF : p.x}px)` }}>
      <rect className={p.entering ? 'plate-in' : undefined} style={p.entering ? { animationDelay: `${p.delayMs}ms` } : undefined}
        x={0} y={mid - p.h / 2} width={p.w} height={p.h} rx={2} fill={colour(p.kg)} />
    </g>
  ));
  return (
    <svg className="barbell" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={perSideKg.length ? `${perSideKg.join(' + ')} kg each side` : 'Empty bar'}>
      <rect x={8} y={mid - 3} width={W - 16} height={6} rx={3} fill="#5b616e" />
      <rect x={centre + COLLAR} y={mid - 9} width={5} height={18} rx={2} fill="#7c8391" />
      <rect x={centre - COLLAR - 5} y={mid - 9} width={5} height={18} rx={2} fill="#7c8391" />
      <g className="plates-right">{side}</g>
      <g transform={`translate(${W} 0) scale(-1 1)`}>{side}</g>
    </svg>
  );
}
