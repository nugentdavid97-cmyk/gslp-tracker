import { toG, toKg } from './grams';
import type { BarbellEquipment } from './types';
import { floorToLoadable } from './weights';

export interface PlateResult { achievable: boolean; perSideKg: number[]; nearestBelowKg: number }

/** Is list a better than b? Fewer plates first, then heavier plates first. */
function better(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return a.length < b.length;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** Per-side plates (descending) with the fewest plates that hit targetKg exactly. */
export function platesPerSide(eq: BarbellEquipment, targetKg: number): PlateResult {
  const sideG = (toG(targetKg) - toG(eq.barKg)) / 2;
  const nearestBelowKg = floorToLoadable(eq, targetKg);
  if (!Number.isInteger(sideG) || sideG < 0) return { achievable: false, perSideKg: [], nearestBelowKg };

  const singles = eq.plates
    .flatMap((p) => Array<number>(p.pairs).fill(toG(p.kg)))
    .sort((a, b) => b - a);

  // best[s] = best descending plate list (grams) summing to s
  const best = new Map<number, number[]>([[0, []]]);
  for (const plate of singles) {
    for (const [s, list] of [...best.entries()].sort((x, y) => y[0] - x[0])) {
      const ns = s + plate;
      if (ns > sideG) continue;
      const cand = [...list, plate];
      const cur = best.get(ns);
      if (!cur || better(cand, cur)) best.set(ns, cand);
    }
  }
  const hit = best.get(sideG);
  if (!hit) return { achievable: false, perSideKg: [], nearestBelowKg };
  return { achievable: true, perSideKg: hit.map(toKg), nearestBelowKg: targetKg };
}
