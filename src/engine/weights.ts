import { toG, toKg } from './grams';
import type { Equipment } from './types';

const cache = new WeakMap<Equipment, number[]>();

/** Ascending, unique list of loadable weights in grams. */
function loadableG(eq: Equipment): number[] {
  const hit = cache.get(eq);
  if (hit) return hit;
  let result: number[];
  if (eq.kind === 'fixed') {
    result = [...new Set(eq.weightsKg.map(toG))].sort((a, b) => a - b);
  } else {
    let sums = new Set<number>([0]);
    for (const p of eq.plates) {
      const pg = toG(p.kg);
      const next = new Set<number>();
      for (const s of sums) for (let n = 0; n <= p.pairs; n++) next.add(s + n * pg);
      sums = next;
    }
    const bar = toG(eq.barKg);
    result = [...sums].map((s) => bar + 2 * s).sort((a, b) => a - b);
  }
  cache.set(eq, result);
  return result;
}

export function loadableWeights(eq: Equipment): number[] {
  return loadableG(eq).map(toKg);
}

/** Largest loadable weight <= kg, or the lightest loadable weight if none is. */
export function floorToLoadable(eq: Equipment, kg: number): number {
  const all = loadableG(eq);
  const g = toG(kg);
  let best = all[0];
  for (const w of all) if (w <= g) best = w;
  return toKg(best);
}

/** Smallest loadable weight >= kg, or the heaviest loadable weight if none is. */
export function ceilToLoadable(eq: Equipment, kg: number): number {
  const all = loadableG(eq);
  const g = toG(kg);
  return toKg(all.find((w) => w >= g) ?? all[all.length - 1]);
}

/** Smallest loadable weight strictly above kg, or kg's floor if nothing is heavier. */
export function nextAbove(eq: Equipment, kg: number): number {
  const g = toG(kg);
  const up = loadableG(eq).find((w) => w > g);
  return up === undefined ? floorToLoadable(eq, kg) : toKg(up);
}

/** Inclusive range, computed in grams. */
export function rangeKg(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  const s = toG(step);
  for (let g = toG(min); g <= toG(max); g += s) out.push(toKg(g));
  return out;
}
