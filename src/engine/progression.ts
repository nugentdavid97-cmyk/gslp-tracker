import { ACCESSORY_TOP_REPS, EXERCISE_IDS, EXERCISES, slotInfo, TEMPLATES } from './programme';
import { gslpId, isGslp } from './types';
import type { ExerciseId, ExerciseLog, GslpSession, Override, Session, Settings } from './types';
import { ceilToLoadable, floorToLoadable, nextAbove } from './weights';

export type Outcome = 'success' | 'fail' | 'incomplete' | 'skipped';
export interface ExerciseState { workingKg: number; streak: number }
export type ProgressState = Record<ExerciseId, ExerciseState>;
export interface Decision {
  at: string; sessionId: string | null; exerciseId: ExerciseId;
  change: 'increase' | 'hold' | 'deload' | 'override'; outcome: Outcome | null;
  beforeKg: number; afterKg: number;
}

export function classify(log: ExerciseLog): Outcome {
  const done = log.sets.filter((s) => s.reps !== null);
  if (done.length === 0) return 'skipped';
  if (EXERCISES[gslpId(log.exerciseId)].kind === 'accessory') {
    return done.length === log.sets.length && done.every((s) => (s.reps as number) >= ACCESSORY_TOP_REPS) ? 'success' : 'incomplete';
  }
  if (done.some((s) => (s.reps as number) < s.targetReps)) return 'fail';
  return done.length === log.sets.length ? 'success' : 'incomplete';
}

type Event =
  | { at: string; id: string; kind: 'session'; session: GslpSession }
  | { at: string; id: string; kind: 'override'; override: Override };

export function deriveState(s: Settings, sessions: Session[], overrides: Override[]): { state: ProgressState; decisions: Decision[] } {
  const eqOf = (id: ExerciseId) => s.equipment[s.exercises[id].equipmentId];
  const state = {} as ProgressState;
  for (const id of EXERCISE_IDS) state[id] = { workingKg: floorToLoadable(eqOf(id), s.exercises[id].startKg), streak: 0 };

  const events: Event[] = [
    ...sessions.filter(isGslp).filter((x) => x.status === 'finished').map((session): Event => ({ at: session.startedAt, id: session.id, kind: 'session', session })),
    ...overrides.map((override): Event => ({ at: override.at, id: override.id, kind: 'override', override })),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const decisions: Decision[] = [];
  for (const ev of events) {
    if (ev.kind === 'override') {
      const { exerciseId, weightKg } = ev.override;
      const beforeKg = state[exerciseId].workingKg;
      const afterKg = floorToLoadable(eqOf(exerciseId), weightKg);
      state[exerciseId] = { workingKg: afterKg, streak: 0 };
      decisions.push({ at: ev.at, sessionId: null, exerciseId, change: 'override', outcome: null, beforeKg, afterKg });
      continue;
    }
    for (const log of ev.session.entries) {
      const id = gslpId(log.exerciseId);
      const cfg = s.exercises[id];
      const eq = eqOf(id);
      const outcome = classify(log);
      const beforeKg = state[id].workingKg;
      let next: ExerciseState;
      let change: Decision['change'] = 'hold';
      if (EXERCISES[id].kind === 'accessory') {
        next = outcome === 'success' ? { workingKg: nextAbove(eq, log.weightKg), streak: 0 } : state[id];
        if (outcome === 'success' && next.workingKg > log.weightKg) change = 'increase';
      } else if (outcome === 'fail') {
        next = { workingKg: floorToLoadable(eq, log.weightKg * (1 - s.deloadPct)), streak: 0 };
        change = 'deload';
      } else if (outcome === 'success') {
        const streak = state[id].streak + 1;
        if (streak >= cfg.sessionsPerIncrease) {
          next = { workingKg: ceilToLoadable(eq, log.weightKg + cfg.incrementKg), streak: 0 };
          change = next.workingKg > log.weightKg ? 'increase' : 'hold';
        } else {
          next = { workingKg: floorToLoadable(eq, log.weightKg), streak };
        }
      } else {
        next = state[id];
      }
      state[id] = next;
      decisions.push({ at: ev.at, sessionId: ev.session.id, exerciseId: id, change, outcome, beforeKg, afterKg: next.workingKg });
    }
  }
  return { state, decisions };
}

export function upcomingIncreases(s: Settings, state: ProgressState): { exerciseId: ExerciseId; nextKg: number }[] {
  return EXERCISE_IDS
    .filter((id) => EXERCISES[id].kind === 'main' && s.exercises[id].enabled && state[id].streak === s.exercises[id].sessionsPerIncrease - 1)
    .map((id) => ({
      exerciseId: id,
      nextKg: ceilToLoadable(s.equipment[s.exercises[id].equipmentId], state[id].workingKg + s.exercises[id].incrementKg),
    }));
}

export function prescribe(s: Settings, state: ProgressState, slot: number, now: string, id: string): Session {
  const { templateId } = slotInfo(slot);
  return {
    id, templateId, slot, startedAt: now, finishedAt: null, status: 'in_progress',
    entries: TEMPLATES[templateId].filter((ex) => s.exercises[ex].enabled).map((exerciseId) => {
      const def = EXERCISES[exerciseId];
      return {
        exerciseId,
        weightKg: state[exerciseId].workingKg,
        sets: Array.from({ length: def.sets }, (_, i) => ({ targetReps: def.targetReps, reps: null, amrap: def.lastSetAmrap && i === def.sets - 1 })),
      };
    }),
  };
}

export function lastPerformance(sessions: Session[], exerciseId: ExerciseId, excludeSessionId?: string): ExerciseLog | null {
  const candidates = sessions
    .filter((x) => isGslp(x) && x.status === 'finished' && x.id !== excludeSessionId)
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  for (const x of candidates) {
    const log = x.entries.find((e) => e.exerciseId === exerciseId);
    if (log) return log;
  }
  return null;
}
