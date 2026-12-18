import { readFileSync } from 'node:fs';
import { afterEach, expect, test } from 'vitest';
import { THEME_IDS } from '../engine';
import { applyTheme, storedThemeId, THEMES } from './theme';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

afterEach(() => { localStorage.clear(); document.documentElement.removeAttribute('style'); });

test('there are six colours, red first', () => {
  expect(THEMES.map((t) => t.id)).toEqual([...THEME_IDS]);
  expect(THEMES.map((t) => t.name)).toEqual(['Red', 'Orange', 'Green', 'Teal', 'Blue', 'Purple']);
});

test.each(THEMES)('$name is readable as text on cards and under button text', (t) => {
  expect(contrast(t.accent, '#181a20')).toBeGreaterThanOrEqual(4.5);
  expect(contrast(t.accent, '#22252d')).toBeGreaterThanOrEqual(4.5);
  expect(contrast(t.accent, '#0e0f12')).toBeGreaterThanOrEqual(4.5);
});

test('applying a colour sets the page colour, the browser bar colour and remembers it', () => {
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  document.head.append(meta);
  applyTheme('teal');
  const teal = THEMES.find((t) => t.id === 'teal')!.accent;
  expect(document.documentElement.style.getPropertyValue('--accent')).toBe(teal);
  expect(meta.content).toBe(teal);
  expect(localStorage.getItem('lifts-theme')).toBe('teal');
  expect(storedThemeId()).toBe('teal');
  localStorage.setItem('lifts-theme', 'nonsense');
  expect(storedThemeId()).toBe('red');
  meta.remove();
});

test('the start-up script in index.html applies the stored colour before the app loads, with the same values', () => {
  const html = readFileSync('index.html', 'utf8');
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
  expect(script).toBeTruthy();
  for (const t of THEMES) expect(script).toContain(`${t.id}:'${t.accent}'`);
  localStorage.setItem('lifts-theme', 'purple');
  new Function(script!)();
  expect(document.documentElement.style.getPropertyValue('--accent')).toBe(THEMES.find((t) => t.id === 'purple')!.accent);
  expect(html).toContain('<title>Lifts</title>');
  expect(html).toContain('content="Lifts"');
});
