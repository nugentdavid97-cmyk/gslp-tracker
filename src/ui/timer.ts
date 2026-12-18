export interface Timer { endsAtMs: number; totalSec: number }

const KEY = 'gslp.timer';

export const startTimer = (nowMs: number, sec: number): Timer => ({ endsAtMs: nowMs + sec * 1000, totalSec: sec });

export const remainingSec = (t: Timer, nowMs: number): number => Math.max(0, Math.ceil((t.endsAtMs - nowMs) / 1000));

export function adjust(t: Timer, deltaSec: number, nowMs: number): Timer {
  const endsAtMs = Math.max(nowMs, t.endsAtMs + deltaSec * 1000);
  return { endsAtMs, totalSec: Math.max(0, t.totalSec + (endsAtMs - t.endsAtMs) / 1000) };
}

export function loadTimer(): Timer | null {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Timer | null;
    return t && typeof t.endsAtMs === 'number' ? t : null;
  } catch {
    return null;
  }
}

export function storeTimer(t: Timer | null): void {
  if (t) localStorage.setItem(KEY, JSON.stringify(t));
  else localStorage.removeItem(KEY);
}
