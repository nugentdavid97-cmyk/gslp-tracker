export const fmtKg = (kg: number): string => (Number.isInteger(kg) ? String(kg) : String(Number(kg.toFixed(3))));
export const fmtTime = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
export const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const newId = (): string => crypto.randomUUID();
const pad = (n: number) => String(n).padStart(2, '0');
/** The local calendar day as 'YYYY-MM-DD' (never UTC, so late-night entries stay on the right day). */
export const localDate = (d: Date = new Date()): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Move a 'YYYY-MM-DD' day by whole days. */
export function shiftDate(day: string, by: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return localDate(new Date(y, m - 1, d + by));
}
/** 'Mon 5 Jan' for a 'YYYY-MM-DD' day. */
export function fmtDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
/** 2780 -> '2,780' */
export const fmtInt = (n: number): string => Math.round(n).toLocaleString('en-GB');
