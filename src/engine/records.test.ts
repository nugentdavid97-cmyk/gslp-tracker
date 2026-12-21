import { expect, test } from 'vitest';
import type { Decision } from './progression';
import type { ExerciseId, ExerciseLog, Session } from './types';
import { e1rmHistory, epley, records, weightHistory } from './records';

const log = (exerciseId: ExerciseId, weightKg: number, reps: (number | null)[]): ExerciseLog =>
  ({ exerciseId, weightKg, sets: reps.map((r, i) => ({ targetReps: 5, reps: r, amrap: i === reps.length - 1 })) });
const sess = (id: string, day: string, entries: ExerciseLog[], status: Session['status'] = 'finished'): Session => ({
  id, templateId: 'A1', slot: 0, startedAt: `2026-01-${day}T10:00:00.000Z`,
  finishedAt: status === 'finished' ? `2026-01-${day}T11:00:00.000Z` : null, status, entries,
});
// Workouts are dated by when they were finished (11:00 in these fixtures).
const at = (day: string) => `2026-01-${day}T11:00:00.000Z`;

const history = [
  sess('a', '05', [log('bench', 60, [5, 5, 8])]),
  sess('b', '07', [log('bench', 62.5, [5, 5, 6]), log('squat', 100, [null, null, null])]),
  sess('c', '09', [log('bench', 65, [5, 4, 3])]),
  sess('d', '11', [log('bench', 70, [5, 5, 5])], 'in_progress'),
];

test('epley', () => {
  expect(epley(100, 1)).toBe(100);
  expect(epley(100, 5)).toBe(116.7);
  expect(epley(100, 0)).toBe(0);
});

test('weightHistory: finished sessions with logged sets, ordered, deload flagged', () => {
  const decisions: Decision[] = [{ at: at('09'), sessionId: 'c', exerciseId: 'bench', change: 'deload', outcome: 'fail', beforeKg: 65, afterKg: 57.5 }];
  expect(weightHistory([...history].reverse(), decisions, 'bench')).toEqual([
    { at: at('05'), kg: 60, deload: false },
    { at: at('07'), kg: 62.5, deload: false },
    { at: at('09'), kg: 65, deload: true },
  ]);
  expect(weightHistory(history, [], 'squat')).toEqual([]); // all sets skipped
});

test('e1rmHistory uses the best set of each session', () => {
  expect(e1rmHistory(history, 'bench')).toEqual([
    { at: at('05'), kg: 76, setKg: 60, reps: 8 },
    { at: at('07'), kg: 75, setKg: 62.5, reps: 6 },
    { at: at('09'), kg: 75.8, setKg: 65, reps: 5 },
  ]);
});

test('records: heaviest, best e1RM, reps by weight', () => {
  const r = records(history, 'bench');
  expect(r.heaviest).toEqual({ kg: 65, at: at('09') });
  expect(r.bestE1rm).toEqual({ at: at('05'), kg: 76, setKg: 60, reps: 8 });
  expect(r.repsByWeight).toEqual([
    { kg: 65, reps: 5, at: at('09') },
    { kg: 62.5, reps: 6, at: at('07') },
    { kg: 60, reps: 8, at: at('05') },
  ]);
});

test('records: ties go to the earliest date; zero-rep sets ignored', () => {
  const h = [
    sess('a', '05', [log('ohp', 40, [5, 5, 6])]),
    sess('b', '07', [log('ohp', 40, [5, 5, 6])]),
    sess('c', '09', [log('ohp', 45, [0, null, null])]),
  ];
  const r = records(h, 'ohp');
  expect(r.heaviest).toEqual({ kg: 40, at: at('05') });
  expect(r.bestE1rm?.at).toBe(at('05'));
  expect(r.repsByWeight).toEqual([{ kg: 40, reps: 6, at: at('05') }]);
});

test('records: nothing logged', () => {
  expect(records(history, 'deadlift')).toEqual({ heaviest: null, bestE1rm: null, repsByWeight: [] });
});
