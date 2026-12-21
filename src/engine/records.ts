import { workoutDate } from './types';
import type { Decision } from './progression';
import type { LiftId, Session } from './types';

/** Estimated one-rep max (Epley), rounded to 0.1 kg. A single rep is the weight itself. */
export function epley(kg: number, reps: number): number {
  if (reps < 1) return 0;
  if (reps === 1) return kg;
  return Math.round(kg * (1 + reps / 30) * 10) / 10;
}

export interface WeightPoint { at: string; kg: number; deload: boolean }
export interface E1rmPoint { at: string; kg: number; setKg: number; reps: number }
export interface Records {
  heaviest: { kg: number; at: string } | null;
  bestE1rm: E1rmPoint | null;
  repsByWeight: { kg: number; reps: number; at: string }[];
}

/** Finished sessions that logged at least one counted set (reps >= 1) of the exercise, oldest first. */
/**
 * Finished sessions that logged at least one counted set (reps >= 1) of the exercise, oldest first.
 * Each counted set carries its own weight (own-plan sets) or the exercise's weight (GSLP); kg is the heaviest.
 */
function logsFor(sessions: Session[], id: LiftId) {
  return sessions
    .filter((s) => s.status === 'finished')
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0))
    .flatMap((s) => {
      const log = s.entries.find((e) => e.exerciseId === id);
      if (!log) return [];
      const sets = log.sets.filter((x) => (x.reps ?? 0) >= 1).map((x) => ({ kg: x.weightKg ?? log.weightKg, reps: x.reps as number }));
      return sets.length ? [{ session: s, kg: Math.max(...sets.map((x) => x.kg)), sets }] : [];
    });
}

export function weightHistory(sessions: Session[], decisions: Decision[], id: LiftId): WeightPoint[] {
  const deloads = new Set(decisions.filter((d) => d.exerciseId === id && d.change === 'deload').map((d) => d.sessionId));
  return logsFor(sessions, id).map(({ session, kg }) => ({ at: workoutDate(session), kg, deload: deloads.has(session.id) }));
}

export function e1rmHistory(sessions: Session[], id: LiftId): E1rmPoint[] {
  return logsFor(sessions, id).map(({ session, sets }) => {
    let best: E1rmPoint | null = null;
    for (const x of sets) {
      const e = epley(x.kg, x.reps);
      if (!best || e > best.kg || (e === best.kg && x.reps > best.reps)) best = { at: workoutDate(session), kg: e, setKg: x.kg, reps: x.reps };
    }
    return best as E1rmPoint;
  });
}

export function records(sessions: Session[], id: LiftId): Records {
  const logs = logsFor(sessions, id);
  let heaviest: Records['heaviest'] = null;
  const byWeight = new Map<number, { kg: number; reps: number; at: string }>();
  for (const { session, kg, sets } of logs) {
    if (!heaviest || kg > heaviest.kg) heaviest = { kg, at: workoutDate(session) };
    for (const x of sets) {
      const cur = byWeight.get(x.kg);
      if (!cur || x.reps > cur.reps) byWeight.set(x.kg, { kg: x.kg, reps: x.reps, at: workoutDate(session) });
    }
  }
  let bestE1rm: E1rmPoint | null = null;
  for (const p of e1rmHistory(sessions, id)) if (!bestE1rm || p.kg > bestE1rm.kg) bestE1rm = p;
  return { heaviest, bestE1rm, repsByWeight: [...byWeight.values()].sort((a, b) => b.kg - a.kg) };
}
