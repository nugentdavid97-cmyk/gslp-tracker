// The app icon, drawn with signed distances so edges are smooth at any size. No dependencies.
// Order from the middle outwards: grip, inner collar, BIG plate, small plate, clip, sleeve end.

const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Distance from (u, v) to a rounded rectangle (negative inside). */
function rrect(u, v, x0, y0, x1, y1, r) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2 - r, hh = (y1 - y0) / 2 - r;
  const dx = Math.abs(u - cx) - hw, dy = Math.abs(v - cy) - hh;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

// Each part of the left half; the right half mirrors it.
const PARTS = [
  { x0: 0.352, x1: 0.374, h: 0.090, r: 0.006, kind: 'collar' },   // inner collar
  { x0: 0.268, x1: 0.348, h: 0.520, r: 0.024, kind: 'big' },      // big plate
  { x0: 0.208, x1: 0.264, h: 0.330, r: 0.020, kind: 'small' },    // small plate (outside)
  { x0: 0.184, x1: 0.205, h: 0.085, r: 0.006, kind: 'collar' },   // clip
];
const BAR = { x0: 0.11, x1: 0.87, h: 0.026, r: 0.013 };
const SLEEVE = { x0: 0.11, x1: 0.19, h: 0.042, r: 0.010 };

export const VARIANTS = {
  graphite: { bg: ['#2a2e36', '#0b0c0f'], glow: 0.10, shadow: 0.45, big: ['#f3f4f6', '#aeb4bd'], small: ['#e6e8eb', '#9aa1ab'], steel: ['#d7dbe0', '#7d848e'], collar: ['#c9ced5', '#6f7680'] },
  red:      { bg: ['#2a2e36', '#0b0c0f'], glow: 0.10, shadow: 0.45, big: ['#f0545a', '#a8181f'], small: ['#e9434a', '#951219'], steel: ['#e3e6ea', '#868d97'], collar: ['#d5d9de', '#7a818b'] },
  light:    { bg: ['#fafbfc', '#d9dde3'], glow: 0, shadow: 0.16, big: ['#3a3f48', '#16181c'], small: ['#4a505a', '#1f2226'], steel: ['#b4bac3', '#6b727c'], collar: ['#8e959f', '#4f555e'] },
};

/** A draw function (u, v in 0..1, size in px) → [r, g, b, a] for one variant. */
export function iconDraw(name) {
  const c = VARIANTS[name];
  const C = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Array.isArray(v) ? v.map(hex) : v]));
  return (u, v, size) => {
    const aa = 1.2 / size;
    const cov = (d) => clamp(0.5 - d / aa);
    // Background: top-to-bottom gradient with a soft light behind the bar.
    let col = mix(C.bg[0], C.bg[1], v);
    if (C.glow) col = mix(col, [255, 255, 255], C.glow * Math.exp(-((u - 0.5) ** 2 + (v - 0.42) ** 2) / 0.06));
    const m = u > 0.5 ? 1 - u : u; // mirror: work in the left half

    // Soft shadow under the plates.
    let shadow = 0;
    for (const p of PARTS) {
      const d = rrect(m, v, p.x0, 0.5 - p.h / 2 + 0.03, p.x1, 0.5 + p.h / 2 + 0.03, p.r);
      shadow = Math.max(shadow, clamp(1 - (d + 0.01) / 0.05) * C.shadow);
    }
    col = mix(col, [0, 0, 0], shadow);

    // Steel: bar and sleeve, lit from above.
    const steel = (y0, y1) => mix(C.steel[0], C.steel[1], clamp((v - y0) / (y1 - y0)));
    const bar = rrect(m, v, BAR.x0, 0.5 - BAR.h / 2, 0.5 + (0.5 - BAR.x0), 0.5 + BAR.h / 2, BAR.r);
    col = mix(col, steel(0.5 - BAR.h / 2, 0.5 + BAR.h / 2), cov(bar));
    const sl = rrect(m, v, SLEEVE.x0, 0.5 - SLEEVE.h / 2, SLEEVE.x1, 0.5 + SLEEVE.h / 2, SLEEVE.r);
    col = mix(col, steel(0.5 - SLEEVE.h / 2, 0.5 + SLEEVE.h / 2), cov(sl));

    // Plates and collars: lit from top-left, with a fine highlight on the outer edge.
    for (const p of PARTS) {
      const y0 = 0.5 - p.h / 2, y1 = 0.5 + p.h / 2;
      const d = rrect(m, v, p.x0, y0, p.x1, y1, p.r);
      if (d > aa) continue;
      const [top, bottom] = C[p.kind];
      const across = clamp((m - p.x0) / (p.x1 - p.x0));
      let pc = mix(top, bottom, clamp(0.65 * (v - y0) / (y1 - y0) + 0.35 * across));
      pc = mix(pc, [255, 255, 255], 0.22 * clamp(1 + d / 0.006) * (d < 0 ? 1 : 0) * (v < 0.5 ? 1 : 0.4));
      col = mix(col, pc, cov(d));
    }
    return [...col.map(Math.round), 255];
  };
}
