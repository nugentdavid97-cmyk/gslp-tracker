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

/** A new own-plan session: each exercise starts at the weight last lifted (0 if new), with the plan's sets × reps. */
export function buildCustomSession(workout: CustomWorkout, sessions: Session[], now: string, id: string): CustomSession {
  return {
    kind: 'custom', id, workoutId: workout.id, workoutName: workout.name, startedAt: now, finishedAt: null, status: 'in_progress',
    entries: workout.items.map((it) => ({
      exerciseId: it.exerciseId,
      weightKg: lastLift(sessions, it.exerciseId)?.kg ?? 0,
      sets: Array.from({ length: it.sets }, () => ({ targetReps: it.reps, reps: null, amrap: false })),
    })),
  };
}

/** Rest time for an exercise in an own-plan session (90 s if the workout or exercise has since been removed). */
export function restFor(plan: PlanConfig, workoutId: string, exerciseId: LiftId, index?: number): number {
  const items = plan.workouts.find((w) => w.id === workoutId)?.items ?? [];
  // The same exercise can appear twice in a workout: prefer the item at this position.
  const at = index !== undefined ? items[index] : undefined;
  return (at?.exerciseId === exerciseId ? at : items.find((i) => i.exerciseId === exerciseId))?.restSec ?? 90;
}
