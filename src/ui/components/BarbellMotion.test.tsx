import { act, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { defaultSettings, type BarbellEquipment } from '../../engine';
import Barbell, { plateRects } from './Barbell';
import PlateInfo from './PlateInfo';

const allowMotion = () => vi.stubGlobal('matchMedia', () => ({ matches: false }));
const plates = (state?: string) =>
  [...document.querySelectorAll(`.plates-right .plate${state ? `[data-state="${state}"]` : ''}`)].map((e) => e.getAttribute('data-kg'));
const plate = (kg: number) => document.querySelector(`.plates-right .plate[data-kg="${kg}"]`);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('the first bar shown is already loaded, without plates sliding in', () => {
  allowMotion();
  render(<Barbell perSideKg={[20]} />);
  expect(plates('on')).toEqual(['20']);
});

test('adding a plate slides only the new one on, one after another', () => {
  allowMotion();
  const { rerender } = render(<Barbell perSideKg={[20]} />);
  const kept = plate(20);
  rerender(<Barbell perSideKg={[20, 5, 1.25]} />);
  expect(plates('on')).toEqual(['20']);
  expect(plates('in')).toEqual(['5', '1.25']);
  expect(plate(20)).toBe(kept);
  const delay = (kg: number) => parseInt((plate(kg)!.firstElementChild as SVGElement).style.animationDelay || '0');
  expect(delay(1.25)).toBeGreaterThan(delay(5));
});

test('a removed plate slides off, then is gone', () => {
  allowMotion();
  const { rerender } = render(<Barbell perSideKg={[20, 5]} />);
  rerender(<Barbell perSideKg={[20]} />);
  expect(plates('out')).toEqual(['5']);
  expect(screen.getByRole('img', { name: '20 kg each side' })).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(1500); });
  expect(plates()).toEqual(['20']);
});

test('a plate put back while sliding off turns round', () => {
  allowMotion();
  const { rerender } = render(<Barbell perSideKg={[20, 5]} />);
  const five = plate(5);
  rerender(<Barbell perSideKg={[20]} />);
  rerender(<Barbell perSideKg={[20, 5]} />);
  expect(plate(5)).toBe(five);
  act(() => { vi.advanceTimersByTime(1500); });
  expect(plates('on')).toEqual(['20', '5']);
});

test('two of the same plate are tracked separately', () => {
  allowMotion();
  const { rerender } = render(<Barbell perSideKg={[25, 25]} />);
  rerender(<Barbell perSideKg={[25]} />);
  expect(plates('on')).toEqual(['25']);
  expect(plates('out')).toEqual(['25']);
});

test('with Reduce Motion plates just appear and disappear', () => {
  const { rerender } = render(<Barbell perSideKg={[20, 5]} />);
  rerender(<Barbell perSideKg={[20, 10]} />);
  expect(plates()).toEqual(['20', '10']);
  expect(plates('on')).toEqual(['20', '10']);
});

test('the bar stays on screen, loaded to the nearest weight, when a weight cannot be loaded', () => {
  const eq = defaultSettings().equipment.barbell as BarbellEquipment;
  const { rerender } = render(<PlateInfo eq={eq} kg={60} />);
  const bar = screen.getByRole('img');
  rerender(<PlateInfo eq={eq} kg={61} />);
  expect(screen.getByRole('img', { name: '20 kg each side' })).toBe(bar);
  expect(screen.getByText("Can't load 61 kg — nearest 60 kg")).toBeInTheDocument();
});

test('a 0.5 kg plate is drawn smaller than a 1.25 kg one', () => {
  const [big, small] = plateRects([1.25, 0.5]);
  expect(small.h).toBeLessThan(big.h);
  expect(small.w).toBeLessThan(big.w);
});

test("Home's workout card takes its tint from the chosen colour", () => {
  const css = readFileSync('src/ui/theme.css', 'utf8');
  const hero = css.match(/^\.card\.hero \{ background.*$/m)![0];
  expect(hero).toContain('var(--accent)');
  expect(hero).not.toMatch(/#[0-9a-f]{3,6}/i);
});
