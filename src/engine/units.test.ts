import { expect, test } from 'vitest';
import { appTitle, fmtBodyweight, kgToStLb, stLbToKg } from './units';

test('kg to stone and pounds', () => {
  expect(kgToStLb(140)).toEqual({ st: 22, lb: 0.6 });
  expect(kgToStLb(63.5)).toEqual({ st: 10, lb: 0 });
});

test('pounds that round up to 14 carry into a stone', () => {
  // 13.96 lb over 10 st -> 11 st 0 lb
  expect(kgToStLb(stLbToKgRaw(10, 13.96))).toEqual({ st: 11, lb: 0 });
});
const stLbToKgRaw = (st: number, lb: number) => (st * 14 + lb) * 0.45359237;

test('stone to kg, and kg shown in stone comes back within 0.05 kg from 40 to 200 kg', () => {
  expect(stLbToKg(22, 0.6)).toBe(139.98);
  expect(stLbToKg(11, 4)).toBe(71.67);
  for (let t = 400; t <= 2000; t++) {
    const kg = t / 10;
    const { st, lb } = kgToStLb(kg);
    expect(Math.abs(stLbToKg(st, lb) - kg)).toBeLessThanOrEqual(0.05);
  }
});

test('bodyweight is formatted in the chosen unit', () => {
  expect(fmtBodyweight(140.2, 'kg')).toBe('140.2 kg');
  expect(fmtBodyweight(140, 'kg')).toBe('140 kg');
  expect(fmtBodyweight(140.2, 'st')).toBe('22 st 1.1 lb');
  expect(fmtBodyweight(63.5, 'st')).toBe('10 st 0 lb');
});

test('app title uses the name', () => {
  expect(appTitle('David')).toBe("David's Lifts");
  expect(appTitle('  Chris ')).toBe("Chris's Lifts");
  expect(appTitle('')).toBe('Lifts');
  expect(appTitle(undefined)).toBe('Lifts');
});

test('what you type in stone and pounds is what you see again', () => {
  for (let st = 6; st <= 30; st++) {
    for (let tenths = 0; tenths < 140; tenths++) {
      const lb = tenths / 10;
      expect(kgToStLb(stLbToKg(st, lb))).toEqual({ st, lb });
    }
  }
});
