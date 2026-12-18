import type { Decision } from './progression';
import type { ExerciseId, Session } from './types';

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
function logsFor(sessions: Session[], id: ExerciseId) {
  return sessions
    .filter((s) => s.status === 'finished')
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0))
    .flatMap((s) => {
      const log = s.entries.find((e) => e.exerciseId === id);
      const reps = (log?.sets ?? []).map((x) => x.reps ?? 0).filter((r) => r >= 1);
      return log && reps.length ? [{ session: s, kg: log.weightKg, reps }] : [];
    });
}

export function weightHistory(sessions: Session[], decisions: Decision[], id: ExerciseId): WeightPoint[] {
  const deloads = new Set(decisions.filter((d) => d.exerciseId === id && d.change === 'deload').map((d) => d.sessionId));
  return logsFor(sessions, id).map(({ session, kg }) => ({ at: session.startedAt, kg, deload: deloads.has(session.id) }));
}

export function e1rmHistory(sessions: Session[], id: ExerciseId): E1rmPoint[] {
  return logsFor(sessions, id).map(({ session, kg, reps }) => {
    const best = Math.max(...reps);
    return { at: session.startedAt, kg: epley(kg, best), setKg: kg, reps: best };
  });
}

export function records(sessions: Session[], id: ExerciseId): Records {
  const logs = logsFor(sessions, id);
  let heaviest: Records['heaviest'] = null;
  const byWeight = new Map<number, { kg: number; reps: number; at: string }>();
  for (const { session, kg, reps } of logs) {
    if (!heaviest || kg > heaviest.kg) heaviest = { kg, at: session.startedAt };
    const best = Math.max(...reps);
    const cur = byWeight.get(kg);
    if (!cur || best > cur.reps) byWeight.set(kg, { kg, reps: best, at: session.startedAt });
  }
  let bestE1rm: E1rmPoint | null = null;
  for (const p of e1rmHistory(sessions, id)) if (!bestE1rm || p.kg > bestE1rm.kg) bestE1rm = p;
  return { heaviest, bestE1rm, repsByWeight: [...byWeight.values()].sort((a, b) => b.kg - a.kg) };
}
