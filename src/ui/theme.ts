import { THEME_IDS, type ThemeId } from '../engine';

export interface Theme { id: ThemeId; name: string; accent: string }

// Keep in step with the start-up script in index.html (a test checks).
export const THEMES: Theme[] = [
  { id: 'red', name: 'Red', accent: '#f25c5c' },
  { id: 'orange', name: 'Orange', accent: '#f97316' },
  { id: 'green', name: 'Green', accent: '#22c55e' },
  { id: 'teal', name: 'Teal', accent: '#14b8a6' },
  { id: 'blue', name: 'Blue', accent: '#4f8ff7' },
  { id: 'purple', name: 'Purple', accent: '#b06ef8' },
];
const KEY = 'lifts-theme';
/** Button text on the accent: dark on every colour (white fails 4.5:1 on all of them). */
export const ACCENT_INK = '#0e0f12';

const isTheme = (v: unknown): v is ThemeId => (THEME_IDS as readonly unknown[]).includes(v);

export function storedThemeId(): ThemeId {
  try {
    const v = localStorage.getItem(KEY);
    return isTheme(v) ? v : 'red';
  } catch {
    return 'red';
  }
}

export function applyTheme(id: ThemeId | undefined): void {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0];
  document.documentElement.style.setProperty('--accent', t.accent);
  document.documentElement.style.setProperty('--accent-ink', ACCENT_INK);
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', t.accent);
  try {
    localStorage.setItem(KEY, t.id);
  } catch {
    // private mode etc.: the colour still applies for this visit
  }
}
