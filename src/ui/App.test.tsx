import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../data/db';
import App from './App';
import { seedSettings } from './testUtils';

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); await seedSettings(); window.location.hash = '#/'; });

test('nav shows tabs and routes to settings', async () => {
  render(<App />);
  expect(await screen.findByRole('link', { name: /home/i })).toBeVisible();
  await userEvent.click(screen.getByRole('link', { name: /settings/i }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
});

test('nav has a Progress tab', async () => {
  render(<App />);
  await userEvent.click(await screen.findByRole('link', { name: /progress/i }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Progress' })).toBeInTheDocument();
});

test('nav has Food and no Plates tab', async () => {
  render(<App />);
  const nav = await screen.findByRole('navigation', { name: 'Main' });
  expect(within(nav).getAllByRole('link').map((l) => l.textContent)).toEqual(['Home', 'Food', 'Progress', 'History', 'Settings']);
});
