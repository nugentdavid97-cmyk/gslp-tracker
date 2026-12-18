import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import type { BarbellEquipment, ExerciseId, ExerciseLog, Override, Session, Settings } from './types';
import { applyPreset, defaultSettings } from './programme';
import { classify, deriveState, lastPerformance, prescribe, upcomingIncreases } from './progression';

function settings(mut?: (s: Settings) => Settings): Settings {
  let s = defaultSettings();
  const start: Partial<Record<ExerciseId, number>> = { bench: 60, squat: 100, row: 50, ohp: 40, pulldown: 40, deadlift: 120, inclineCurl: 12 };
  for (const [id, kg] of Object.entries(start)) s.exercises[id as ExerciseId].startKg = kg;
  if (mut) s = mut(s);
  return s;
}
const main = (exerciseId: ExerciseId, weightKg: number, reps: (number | null)[]): ExerciseLog => ({
  exerciseId, weightKg, sets: reps.map((r, i) => ({ targetReps: 5, reps: r, amrap: i === reps.length - 1 })),
});
const accLog = (exerciseId: ExerciseId, weightKg: number, reps: (number | null)[]): ExerciseLog => ({
  exerciseId, weightKg, sets: reps.map((r) => ({ targetReps: 10, reps: r, amrap: false })),
});
const sess = (id: string, date: string, entries: ExerciseLog[], status: Session['status'] = 'finished'): Session => ({
  id, templateId: 'A1', slot: 0, startedAt: `${date}T10:00:00.000Z`,
  finishedAt: status === 'finished' ? `${date}T11:00:00.000Z` : null, status, entries,
});
const ov = (id: string, date: string, exerciseId: ExerciseId, weightKg: number): Override =>
  ({ id, exerciseId, weightKg, at: `${date}T09:00:00.000Z` });

describe('classify', () => {
  test('main lift outcomes', () => {
    expect(classify(main('bench', 60, [5, 5, 8]))).toBe('success');
    expect(classify(main('bench', 60, [5, 5, 4]))).toBe('fail');
    expect(classify(main('bench', 60, [null, null, null]))).toBe('skipped');
    expect(classify(main('bench', 60, [5, null, null]))).toBe('incomplete');
    expect(classify(main('bench', 60, [4, null, null]))).toBe('fail');
  });
  test('accessory outcomes never fail', () => {
    expect(classify(accLog('inclineCurl', 12, [12, 12]))).toBe('success');
    expect(classify(accLog('inclineCurl', 12, [12, 11]))).toBe('incomplete');
    expect(classify(accLog('inclineCurl', 12, [6, 6]))).toBe('incomplete');
    expect(classify(accLog('inclineCurl', 12, [null, null]))).toBe('skipped');
  });
});

describe('deriveState', () => {
  test('initial state uses start weights', () => {
    const { state } = deriveState(settings(), [], []);
    expect(state.bench).toEqual({ workingKg: 60, streak: 0 });
  });

  test('bench standard needs two successes', () => {
    const s1 = sess('s1', '2026-01-05', [main('bench', 60, [5, 5, 6])]);
    expect(deriveState(settings(), [s1], []).state.bench).toEqual({ workingKg: 60, streak: 1 });
    const s2 = sess('s2', '2026-01-07', [main('bench', 60, [5, 5, 6])]);
    expect(deriveState(settings(), [s1, s2], []).state.bench).toEqual({ workingKg: 62.5, streak: 0 });
  });

  test('squat increases every success', () => {
    const r = deriveState(settings(), [sess('s1', '2026-01-05', [main('squat', 100, [5, 5, 5])])], []);
    expect(r.state.squat).toEqual({ workingKg: 102.5, streak: 0 });
    expect(r.decisions).toContainEqual(expect.objectContaining({ exerciseId: 'squat', change: 'increase', beforeKg: 100, afterKg: 102.5 }));
  });

  test('fail deloads 10% rounded down', () => {
    const r = deriveState(settings(), [sess('s1', '2026-01-05', [main('bench', 60, [5, 5, 4])])], []);
    expect(r.state.bench).toEqual({ workingKg: 52.5, streak: 0 });
    expect(r.decisions[0]).toMatchObject({ sessionId: 's1', exerciseId: 'bench', change: 'deload', outcome: 'fail', beforeKg: 60, afterKg: 52.5 });
  });

  test('deload never below bar', () => {
    const r = deriveState(settings(), [sess('s1', '2026-01-05', [main('bench', 20, [5, 5, 4])])], []);
    expect(r.state.bench.workingKg).toBe(20);
  });

  test('skipped exercise holds', () => {
    const s1 = sess('s1', '2026-01-05', [main('bench', 60, [5, 5, 5])]);
    const s2 = sess('s2', '2026-01-07', [main('bench', 60, [null, null, null])]);
    expect(deriveState(settings(), [s1, s2], []).state.bench).toEqual({ workingKg: 60, streak: 1 });
  });

  test('abandoned partway holds, no deload', () => {
    const r = deriveState(settings(), [sess('s1', '2026-01-05', [main('bench', 60, [5, null, null])])], []);
    expect(r.state.bench).toEqual({ workingKg: 60, streak: 0 });
    expect(r.decisions[0].change).toBe('hold');
  });

  test('exercises progress independently', () => {
    const r = deriveState(settings(), [sess('s1', '2026-01-05', [main('bench', 60, [5, 5, 3]), main('row', 50, [5, 5, 7])])], []);
    expect(r.state.bench).toEqual({ workingKg: 52.5, streak: 0 });
    expect(r.state.row).toEqual({ workingKg: 50, streak: 1 });
  });

  test('progression uses logged weight', () => {
    const s1 = sess('s1', '2026-01-05', [main('bench', 55, [5, 5, 5])]);
    const s2 = sess('s2', '2026-01-07', [main('bench', 55, [5, 5, 5])]);
    expect(deriveState(settings(), [s1, s2], []).state.bench.workingKg).toBe(57.5);
  });

  test('accessory double progression', () => {
    const a = deriveState(settings(), [sess('s1', '2026-01-05', [accLog('inclineCurl', 12, [12, 11])])], []);
    expect(a.state.inclineCurl.workingKg).toBe(12);
    const b = deriveState(settings(), [sess('s1', '2026-01-05', [accLog('inclineCurl', 12, [12, 12])])], []);
    expect(b.state.inclineCurl.workingKg).toBe(14);
  });

  test('accessory at heaviest dumbbell holds', () => {
    const r = deriveState(settings(), [sess('s1', '2026-01-05', [accLog('inclineCurl', 50, [12, 12])])], []);
    expect(r.state.inclineCurl.workingKg).toBe(50);
  });

  test('pulldown uses its stack', () => {
    const ok = [sess('s1', '2026-01-05', [main('pulldown', 40, [5, 5, 5])]), sess('s2', '2026-01-07', [main('pulldown', 40, [5, 5, 5])])];
    expect(deriveState(settings(), ok, []).state.pulldown.workingKg).toBe(45);
    const fail = [...ok, sess('s3', '2026-01-09', [main('pulldown', 45, [5, 4, 4])])];
    expect(deriveState(settings(), fail, []).state.pulldown.workingKg).toBe(40);
  });

  test('in-progress sessions are ignored', () => {
    const r = deriveState(settings(), [sess('s1', '2026-01-05', [main('bench', 60, [5, 5, 3])], 'in_progress')], []);
    expect(r.state.bench).toEqual({ workingKg: 60, streak: 0 });
    expect(r.decisions).toEqual([]);
  });

  test('override sets weight and resets streak', () => {
    const s1 = sess('s1', '2026-01-05', [main('bench', 60, [5, 5, 5])]);
    const r = deriveState(settings(), [s1], [ov('o1', '2026-01-06', 'bench', 70)]);
    expect(r.state.bench).toEqual({ workingKg: 70, streak: 0 });
    expect(r.decisions.at(-1)).toMatchObject({ sessionId: null, change: 'override', beforeKg: 60, afterKg: 70 });
  });

  test('editing an earlier session recomputes, later override still wins', () => {
    const o = [ov('o1', '2026-01-06', 'bench', 70)];
    const s2 = sess('s2', '2026-01-07', [main('bench', 70, [5, 5, 5])]);
    const before = deriveState(settings(), [sess('s1', '2026-01-05', [main('bench', 60, [5, 5, 5])]), s2], o);
    const after = deriveState(settings(), [sess('s1', '2026-01-05', [main('bench', 60, [5, 5, 3])]), s2], o);
    expect(after.decisions.find((d) => d.sessionId === 's1')).toMatchObject({ change: 'deload', beforeKg: 60, afterKg: 52.5 });
    expect(before.state.bench).toEqual({ workingKg: 70, streak: 1 });
    expect(after.state.bench).toEqual({ workingKg: 70, streak: 1 });
  });

  test('events are replayed in time order regardless of array order', () => {
    const s1 = sess('s1', '2026-01-05', [main('bench', 60, [5, 5, 5])]);
    const s2 = sess('s2', '2026-01-07', [main('bench', 60, [5, 5, 3])]);
    expect(deriveState(settings(), [s2, s1], []).state.bench).toEqual({ workingKg: 52.5, streak: 0 });
  });

  test('microloading ohp +1 each success', () => {
    const s = settings((x) => {
      const bar = x.equipment.barbell as BarbellEquipment;
      return applyPreset({ ...x, equipment: { ...x.equipment, barbell: { ...bar, plates: [...bar.plates, { kg: 0.5, pairs: 1 }] } } }, 'micro');
    });
    expect(deriveState(s, [sess('s1', '2026-01-05', [main('ohp', 40, [5, 5, 5])])], []).state.ohp.workingKg).toBe(41);
  });
});

describe('upcomingIncreases', () => {
  test('lists lifts one success away from going up', () => {
    const s = settings();
    const { state } = deriveState(s, [sess('s1', '2026-01-05', [main('bench', 60, [5, 5, 5])])], []);
    const up = upcomingIncreases(s, state);
    expect(up).toContainEqual({ exerciseId: 'bench', nextKg: 62.5 });
    expect(up).toContainEqual({ exerciseId: 'squat', nextKg: 102.5 });
    expect(up.find((u) => u.exerciseId === 'row')).toBeUndefined();
    expect(up.find((u) => u.exerciseId === 'inclineCurl')).toBeUndefined();
  });
});

describe('prescribe', () => {
  test('builds the slot template', () => {
    const s = settings();
    const { state } = deriveState(s, [], []);
    const p = prescribe(s, state, 1, '2026-01-07T10:00:00.000Z', 'new');
    expect(p).toMatchObject({ id: 'new', templateId: 'B1', slot: 1, status: 'in_progress', finishedAt: null });
    expect(p.entries.map((e) => e.exerciseId)).toEqual(['ohp', 'pulldown', 'deadlift', 'hammerCurl', 'ohExtension']);
    expect(p.entries[0]).toEqual({ exerciseId: 'ohp', weightKg: 40, sets: [
      { targetReps: 5, reps: null, amrap: false }, { targetReps: 5, reps: null, amrap: false }, { targetReps: 5, reps: null, amrap: true }] });
    expect(p.entries[2].sets).toEqual([{ targetReps: 5, reps: null, amrap: true }]);
    expect(p.entries[3].sets).toEqual([{ targetReps: 10, reps: null, amrap: false }, { targetReps: 10, reps: null, amrap: false }]);
  });
  test('omits disabled accessories', () => {
    const s = settings((x) => ({ ...x, exercises: { ...x.exercises, pushdown: { ...x.exercises.pushdown, enabled: false } } }));
    const p = prescribe(s, deriveState(s, [], []).state, 0, '2026-01-05T10:00:00.000Z', 'n');
    expect(p.entries.map((e) => e.exerciseId)).toEqual(['bench', 'row', 'squat', 'inclineCurl']);
  });
});

describe('lastPerformance', () => {
  test('returns the latest finished log for the exercise', () => {
    const a = sess('a', '2026-01-05', [main('bench', 60, [5, 5, 6])]);
    const b = sess('b', '2026-01-09', [main('bench', 62.5, [5, 5, 5])]);
    const c = sess('c', '2026-01-11', [main('bench', 65, [5, null, null])], 'in_progress');
    expect(lastPerformance([b, a, c], 'bench')?.weightKg).toBe(62.5);
    expect(lastPerformance([b, a, c], 'bench', 'b')?.weightKg).toBe(60);
    expect(lastPerformance([a], 'squat')).toBeNull();
  });
});

test('engine has no UI or storage imports', () => {
  const dir = __dirname;
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))) {
    const src = readFileSync(join(dir, f), 'utf8');
    for (const bad of ["from 'react'", "from 'dexie'", "from 'zod'", '../data', '../ui']) expect(src, `${f}`).not.toContain(bad);
  }
});

test('a success that does not trigger an increase never carries an unloadable weight forward', () => {
  const s = settings((x) => {
    const bar = x.equipment.barbell as BarbellEquipment;
    return { ...x, equipment: { ...x.equipment, barbell: { ...bar, plates: [...bar.plates, { kg: 0.5, pairs: 1 }] } } };
  });
  const r = deriveState(s, [sess('s1', '2026-01-05', [main('bench', 62, [5, 5, 5])])], []);
  expect(r.state.bench).toEqual({ workingKg: 61, streak: 1 });
});
