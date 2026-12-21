import { expect, test } from 'vitest';
import { defaultSettings, deriveState, nextSlot } from './index';
import { LIBRARY, liftEquipment, liftName, liftStep } from './library';
import { defaultPlan, lastLift, nextCustomWorkout, type PlanConfig } from './plan';
import type { CustomSession, GslpSession, Session } from './types';

const plan: PlanConfig = {
  mode: 'custom',
  exercises: [{ id: 'c-1', name: 'Landmine press', equipment: 'barbell' }],
  workouts: [
    { id: 'w1', name: 'Push', items: [{ exerciseId: 'bench', sets: 3, reps: 8, restSec: 120 }] },
    { id: 'w2', name: 'Pull', items: [{ exerciseId: 'pullUp', sets: 3, reps: 8, restSec: 90 }] },
    { id: 'w3', name: 'Legs', items: [{ exerciseId: 'squat', sets: 3, reps: 8, restSec: 120 }] },
  ],
};
const custom = (id: string, workoutId: string, day: string, entries: CustomSession['entries'] = []): CustomSession => ({
  kind: 'custom', id, workoutId, workoutName: workoutId, startedAt: `2026-01-${day}T10:00:00.000Z`, finishedAt: `2026-01-${day}T11:00:00.000Z`, status: 'finished', entries,
});
const gslp = (id: string, day: string, kg: number, reps: number[]): GslpSession => ({
  id, templateId: 'A1', slot: 0, startedAt: `2026-01-${day}T10:00:00.000Z`, finishedAt: `2026-01-${day}T11:00:00.000Z`, status: 'finished',
  entries: [{ exerciseId: 'bench', weightKg: kg, sets: reps.map((r, i) => ({ targetReps: 5, reps: r, amrap: i === reps.length - 1 })) }],
});

test('the library has the GSLP lifts and common extras with unique ids', () => {
  const ids = LIBRARY.map((l) => l.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ['bench', 'ohp', 'row', 'pulldown', 'squat', 'deadlift', 'inclineCurl', 'hammerCurl', 'pushdown', 'ohExtension']) expect(ids).toContain(id);
  expect(LIBRARY.length).toBe(32);
});

test('names and equipment resolve for library, own and unknown ids', () => {
  expect(liftName('frontSquat', plan)).toBe('Front squat');
  expect(liftEquipment('frontSquat', plan)).toBe('barbell');
  expect(liftName('c-1', plan)).toBe('Landmine press');
  expect(liftEquipment('pullUp', plan)).toBe('bodyweight');
  expect(liftName('gone', plan)).toBe('Removed exercise');
});

test('weight steps per equipment type', () => {
  const s = defaultSettings();
  expect(liftStep('barbell', s, 60, 1)).toBe(62.5);
  expect(liftStep('barbell', s, 60, -1)).toBe(57.5);
  expect(liftStep('machine', s, 40, 1)).toBe(42.5);
  expect(liftStep('bodyweight', s, 0, -1)).toBe(0);
  expect(liftStep('bodyweight', s, 0, 1)).toBe(2.5);
  const db = (s.equipment.dumbbells as { weightsKg: number[] }).weightsKg;
  expect(liftStep('dumbbells', s, db[1], 1)).toBe(db[2]);
  expect(liftStep('dumbbells', s, db[1], -1)).toBe(db[0]);
  expect(liftStep('dumbbells', s, db[0], -1)).toBe(db[0]);
});

test('next own-plan workout follows the plan order and wraps', () => {
  expect(nextCustomWorkout(plan, [])?.id).toBe('w1');
  expect(nextCustomWorkout(plan, [custom('a', 'w1', '05')])?.id).toBe('w2');
  expect(nextCustomWorkout(plan, [custom('a', 'w1', '05'), custom('b', 'w3', '07')])?.id).toBe('w1');
  expect(nextCustomWorkout(plan, [custom('a', 'deleted', '05')])?.id).toBe('w1');
  expect(nextCustomWorkout({ ...plan, workouts: [] }, [])).toBeNull();
  expect(defaultPlan()).toEqual({ mode: 'gslp', workouts: [], exercises: [] });
});

test('last lift looks across both plan types', () => {
  const sessions: Session[] = [
    gslp('g', '05', 60, [5, 5, 7]),
    custom('c', 'w1', '09', [{ exerciseId: 'bench', weightKg: 62.5, sets: [
      { targetReps: 8, reps: 8, amrap: false, weightKg: 60 }, { targetReps: 8, reps: 6, amrap: false, weightKg: 62.5 }] }]),
  ];
  expect(lastLift(sessions, 'bench')).toEqual({ kg: 62.5, reps: 6, at: '2026-01-09T10:00:00.000Z' });
  expect(lastLift(sessions.slice(0, 1), 'bench')).toEqual({ kg: 60, reps: 7, at: '2026-01-05T10:00:00.000Z' });
  expect(lastLift(sessions, 'squat')).toBeNull();
});

test('GSLP progression and rotation ignore own-plan sessions', () => {
  const s = defaultSettings();
  s.exercises.bench.startKg = 60;
  const g = [gslp('g1', '05', 60, [5, 5, 5])];
  const withCustom: Session[] = [...g, custom('c', 'w1', '06', [{ exerciseId: 'bench', weightKg: 100, sets: [{ targetReps: 8, reps: 2, amrap: false, weightKg: 100 }] }])];
  expect(deriveState(s, withCustom, []).state).toEqual(deriveState(s, g, []).state);
  expect(nextSlot(withCustom)).toBe(nextSlot(g));
});

test('PRs and weight history for own-plan lifts use the heaviest set logged', async () => {
  const { records, weightHistory } = await import('./records');
  const s = [custom('c', 'w1', '09', [{ exerciseId: 'c-1', weightKg: 45, sets: [
    { targetReps: 8, reps: 8, amrap: false, weightKg: 40 }, { targetReps: 8, reps: 6, amrap: false, weightKg: 42.5 }, { targetReps: 8, reps: null, amrap: false }] }])];
  expect(records(s, 'c-1').heaviest).toEqual({ kg: 42.5, at: '2026-01-09T11:00:00.000Z' });
  expect(weightHistory(s, [], 'c-1')).toEqual([{ at: '2026-01-09T11:00:00.000Z', kg: 42.5, deload: false }]);
  expect(records(s, 'c-1').bestE1rm).toMatchObject({ kg: 51, setKg: 42.5, reps: 6 }); // 42.5 × 6 beats 40 × 8 (50.7)
});

test('GSLP "last time" ignores own-plan sessions', async () => {
  const { lastPerformance } = await import('./progression');
  const s: Session[] = [gslp('g', '05', 60, [5, 5, 7]), custom('c', 'w1', '09', [{ exerciseId: 'bench', weightKg: 62.5, sets: [{ targetReps: 8, reps: 8, amrap: false, weightKg: 60 }] }])];
  expect(lastPerformance(s, 'bench')?.weightKg).toBe(60);
  expect(lastPerformance(s, 'bench')?.sets.map((x) => x.reps)).toEqual([5, 5, 7]);
});
