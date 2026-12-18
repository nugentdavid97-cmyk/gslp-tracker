import { expect, test } from 'vitest';
import type { BarbellEquipment, Session } from './types';
import { applyPreset, defaultSettings, EXERCISES, microIncrementKg, nextSlot, ROTATION, slotInfo, TEMPLATES } from './programme';

const mk = (id: string, slot: number, startedAt: string, status: Session['status']): Session => ({
  id, slot, startedAt, status, templateId: ROTATION[slot], finishedAt: status === 'finished' ? startedAt : null, entries: [],
});
const fin = (id: string, slot: number, d: string) => mk(id, slot, d, 'finished');
const inProgress = (id: string, slot: number, d: string) => mk(id, slot, d, 'in_progress');

test('rotation and templates', () => {
  expect(ROTATION).toEqual(['A1', 'B1', 'A1', 'A2', 'B2', 'A2']);
  expect(TEMPLATES.B2).toEqual(['bench', 'row', 'deadlift', 'hammerCurl', 'ohExtension']);
  expect(slotInfo(4)).toEqual({ templateId: 'B2', week: 2, day: 'Wed' });
  expect(slotInfo(0)).toEqual({ templateId: 'A1', week: 1, day: 'Mon' });
});

test('exercise prescriptions', () => {
  expect(EXERCISES.bench).toMatchObject({ kind: 'main', sets: 3, targetReps: 5, lastSetAmrap: true });
  expect(EXERCISES.deadlift).toMatchObject({ kind: 'main', sets: 1, targetReps: 5, lastSetAmrap: true });
  expect(EXERCISES.inclineCurl).toMatchObject({ kind: 'accessory', sets: 2, targetReps: 10, lastSetAmrap: false, perDumbbell: true });
});

test('nextSlot follows the last finished session', () => {
  expect(nextSlot([])).toBe(0);
  expect(nextSlot([fin('a', 5, '2026-01-01')])).toBe(0);
  expect(nextSlot([fin('a', 1, '2026-01-01'), inProgress('b', 2, '2026-01-03')])).toBe(2);
  expect(nextSlot([fin('b', 3, '2026-01-05'), fin('a', 1, '2026-01-01')])).toBe(4);
});

test('default settings use the standard preset', () => {
  const s = defaultSettings();
  expect(s.deloadPct).toBe(0.1);
  expect(s.exercises.bench).toMatchObject({ incrementKg: 2.5, sessionsPerIncrease: 2, restSec: 150, startKg: 20 });
  expect(s.exercises.squat).toMatchObject({ incrementKg: 2.5, sessionsPerIncrease: 1, restSec: 240 });
  expect(s.exercises.pulldown).toMatchObject({ incrementKg: 5, sessionsPerIncrease: 2 });
  expect(s.exercises.pushdown.restSec).toBe(90);
});

test('microloading', () => {
  const s = defaultSettings();
  expect(microIncrementKg(s.equipment.barbell)).toBeNull();
  expect(() => applyPreset(s, 'micro')).toThrow('Microloading needs plates under 1.25 kg');
  const bar = s.equipment.barbell as BarbellEquipment;
  const withHalf = { ...s, equipment: { ...s.equipment, barbell: { ...bar, plates: [...bar.plates, { kg: 0.5, pairs: 1 }] } } };
  const m = applyPreset(withHalf, 'micro');
  expect(m.exercises.ohp).toMatchObject({ incrementKg: 1, sessionsPerIncrease: 1 });
  expect(m.exercises.squat.incrementKg).toBe(2.5);
  expect(applyPreset(m, 'standard').exercises.ohp).toMatchObject({ incrementKg: 2.5, sessionsPerIncrease: 2 });
  expect(withHalf.exercises.ohp.incrementKg).toBe(2.5); // not mutated
});

test('currentPreset recognises standard, micro and custom', async () => {
  const { currentPreset } = await import('./programme');
  const s = defaultSettings();
  expect(currentPreset(s)).toBe('standard');
  const bar = s.equipment.barbell as BarbellEquipment;
  const m = applyPreset({ ...s, equipment: { ...s.equipment, barbell: { ...bar, plates: [...bar.plates, { kg: 0.5, pairs: 1 }] } } }, 'micro');
  expect(currentPreset(m)).toBe('micro');
  expect(currentPreset({ ...s, exercises: { ...s.exercises, bench: { ...s.exercises.bench, incrementKg: 5 } } })).toBe('custom');
});
