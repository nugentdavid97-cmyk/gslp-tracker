import type { CustomExercise } from './library';
import type { CustomSession, LiftId, Session } from './types';

export interface PlanItem { exerciseId: LiftId; sets: number; reps: number; restSec: number }
export interface CustomWorkout { id: string; name: string; items: PlanItem[] }
export interface PlanConfig { mode: 'gslp' | 'custom'; workouts: CustomWorkout[]; exercises: CustomExercise[] }

export const defaultPlan = (): PlanConfig => ({ mode: 'gslp', workouts: [], exercises: [] });

const byTime = (a: Session, b: Session) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The workout after the last finished own-plan session, in plan order (first if none, or if that workout was deleted). */
export function nextCustomWorkout(plan: PlanConfig, sessions: Session[]) {
  if (plan.workouts.length === 0) return null;
  const done = sessions.filter((s): s is CustomSession => s.kind === 'custom' && s.status === 'finished').sort(byTime);
  const last = done[done.length - 1];
  const i = last ? plan.workouts.findIndex((w) => w.id === last.workoutId) : -1;
  return plan.workouts[i === -1 ? 0 : (i + 1) % plan.workouts.length];
}

/** The most recent finished session (either plan type) that logged a set of this exercise: its weight and best reps. */
export function lastLift(sessions: Session[], id: LiftId): { kg: number; reps: number; at: string } | null {
  const done = sessions.filter((s) => s.status === 'finished').sort(byTime).reverse();
  for (const s of done) {
    const log = s.entries.find((e) => e.exerciseId === id);
    const sets = (log?.sets ?? []).filter((x) => (x.reps ?? 0) >= 1);
    if (!log || !sets.length) continue;
    const top = Math.max(...sets.map((x) => x.weightKg ?? log.weightKg));
    const reps = Math.max(...sets.filter((x) => (x.weightKg ?? log.weightKg) === top).map((x) => x.reps as number));
    return { kg: top, reps, at: s.startedAt };
  }
  return null;
}
