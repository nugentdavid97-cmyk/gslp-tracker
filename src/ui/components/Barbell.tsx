const COLOURS: [number, string][] = [
  [25, '#e5484d'], [20, '#3e63dd'], [15, '#f5d90a'], [10, '#30a46c'], [5, '#e8e8ec'], [2.5, '#e5484d'], [1.25, '#9ba1a6'],
];
const colour = (kg: number) => COLOURS.find(([w]) => kg >= w)?.[1] ?? '#c1c8cd';
const height = (kg: number) => (kg >= 15 ? 76 : kg >= 10 ? 62 : kg >= 5 ? 48 : kg >= 2.5 ? 38 : 30);
const width = (kg: number) => (kg >= 20 ? 12 : kg >= 10 ? 10 : 7);

export const BAR_VIEW_W = 320;
const H = 84;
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

/** A loaded barbell, plates mirrored on both sides. */
export default function Barbell({ perSideKg }: { perSideKg: number[] }) {
  const W = BAR_VIEW_W, mid = H / 2, centre = W / 2;
  return (
    <svg className="barbell" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={perSideKg.length ? `${perSideKg.join(' + ')} kg each side` : 'Empty bar'}>
      <rect x={8} y={mid - 3} width={W - 16} height={6} rx={3} fill="#5b616e" />
      <rect x={centre + COLLAR} y={mid - 9} width={5} height={18} rx={2} fill="#7c8391" />
      <rect x={centre - COLLAR - 5} y={mid - 9} width={5} height={18} rx={2} fill="#7c8391" />
      {plateRects(perSideKg).map((p, i) => (
        <rect key={i} x={p.x} y={mid - p.h / 2} width={p.w} height={p.h} rx={2} fill={colour(p.kg)} />
      ))}
    </svg>
  );
}
