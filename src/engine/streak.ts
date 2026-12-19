/** Days are local 'YYYY-MM-DD' strings; dates are handled at noon UTC so clock changes can't shift a day. */
const toDate = (day: string) => new Date(`${day}T12:00:00Z`);
const toDay = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (day: string, n: number) => { const d = toDate(day); d.setUTCDate(d.getUTCDate() + n); return toDay(d); };

/** The Monday of the week containing this day. */
export function weekStart(day: string): string {
  return addDays(day, -((toDate(day).getUTCDay() + 6) % 7));
}

export interface WeeklyStreak { current: number; best: number; thisWeek: number }

/**
 * Weeks in a row (Mon–Sun) with at least `target` workouts. `days` has one entry per workout.
 * The current week adds to the streak once it reaches the target, and never breaks it before it's over.
 */
export function weeklyStreak(days: string[], today: string, target: number): WeeklyStreak {
  const perWeek = new Map<string, number>();
  for (const d of days) { const w = weekStart(d); perWeek.set(w, (perWeek.get(w) ?? 0) + 1); }
  const hit = (w: string) => (perWeek.get(w) ?? 0) >= target;
  const now = weekStart(today);
  const thisWeek = perWeek.get(now) ?? 0;

  let current = 0;
  for (let w = hit(now) ? now : addDays(now, -7); hit(w); w = addDays(w, -7)) current++;

  let best = 0;
  const weeks = [...perWeek.keys()].filter((w) => w <= now).sort();
  if (weeks.length) {
    let run = 0;
    for (let w = weeks[0]; w <= now; w = addDays(w, 7)) {
      run = hit(w) ? run + 1 : 0;
      best = Math.max(best, run);
    }
  }
  return { current, best, thisWeek };
}

/** A month as Monday-first weeks of day strings, with null before the 1st and after the last day. */
export function monthGrid(year: number, month0: number): (string | null)[][] {
  const first = toDay(new Date(Date.UTC(year, month0, 1, 12)));
  const count = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array((toDate(first).getUTCDay() + 6) % 7).fill(null);
  for (let i = 0; i < count; i++) cells.push(addDays(first, i));
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
