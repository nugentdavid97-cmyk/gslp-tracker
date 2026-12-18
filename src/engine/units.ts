export const KG_PER_LB = 0.45359237;
export type BodyweightUnit = 'kg' | 'st';

/** Stone and pounds, pounds to 0.1 (a value that rounds to 14 lb carries into the stone). */
export function kgToStLb(kg: number): { st: number; lb: number } {
  const tenthsLb = Math.round((kg / KG_PER_LB) * 10);
  const st = Math.floor(tenthsLb / 140);
  return { st, lb: (tenthsLb - st * 140) / 10 };
}

/** kg to 0.01: fine enough that the stone and pounds you typed (to 0.1 lb) show again exactly. */
export function stLbToKg(st: number, lb: number): number {
  return Math.round((st * 14 + lb) * KG_PER_LB * 100) / 100;
}

const fmt1 = (n: number) => String(Math.round(n * 10) / 10);

export function fmtBodyweight(kg: number, unit: BodyweightUnit): string {
  if (unit === 'kg') return `${fmt1(kg)} kg`;
  const { st, lb } = kgToStLb(kg);
  return `${st} st ${fmt1(lb)} lb`;
}

export function appTitle(name: string | undefined): string {
  const n = name?.trim();
  return n ? `${n}'s Lifts` : 'Lifts';
}
