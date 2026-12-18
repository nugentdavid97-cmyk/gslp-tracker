export const fmtKg = (kg: number): string => (Number.isInteger(kg) ? String(kg) : String(Number(kg.toFixed(3))));
export const fmtTime = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
export const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const newId = (): string => crypto.randomUUID();
