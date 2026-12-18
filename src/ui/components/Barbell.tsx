const COLOURS: [number, string][] = [
  [25, '#e5484d'], [20, '#3e63dd'], [15, '#f5d90a'], [10, '#30a46c'], [5, '#e8e8ec'], [2.5, '#e5484d'], [1.25, '#9ba1a6'],
];
const colour = (kg: number) => COLOURS.find(([w]) => kg >= w)?.[1] ?? '#c1c8cd';
const height = (kg: number) => (kg >= 15 ? 76 : kg >= 10 ? 62 : kg >= 5 ? 48 : kg >= 2.5 ? 38 : 30);
const width = (kg: number) => (kg >= 20 ? 12 : kg >= 10 ? 10 : 7);

/** A loaded barbell, plates mirrored on both sides. */
export default function Barbell({ perSideKg }: { perSideKg: number[] }) {
  const W = 320, H = 84, mid = H / 2;
  const sleeveStart = 96;
  let x = sleeveStart;
  const right = perSideKg.map((kg) => {
    const w = width(kg), h = height(kg);
    const r = { x, w, h, kg };
    x += w + 2;
    return r;
  });
  return (
    <svg className="barbell" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={perSideKg.length ? `${perSideKg.join(' + ')} kg each side` : 'Empty bar'}>
      <rect x={8} y={mid - 3} width={W - 16} height={6} rx={3} fill="#5b616e" />
      <rect x={sleeveStart - 8} y={mid - 8} width={6} height={16} rx={2} fill="#7c8391" />
      <rect x={W - sleeveStart + 2} y={mid - 8} width={6} height={16} rx={2} fill="#7c8391" />
      {right.map((p, i) => (
        <g key={i}>
          <rect x={W - p.x - p.w} y={mid - p.h / 2} width={p.w} height={p.h} rx={2} fill={colour(p.kg)} />
          <rect x={p.x} y={mid - p.h / 2} width={p.w} height={p.h} rx={2} fill={colour(p.kg)} />
        </g>
      ))}
    </svg>
  );
}
