import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../../data/db';
import { putSession, saveProfile } from '../../data/repo';
import { defaultProfile, type Session } from '../../engine';
import { resetDb, seedSettings } from '../testUtils';
import Dashboard from './Dashboard';

beforeEach(resetDb);
const renderPage = () => render(
  <MemoryRouter>
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/workout" element={<h1>Workout page</h1>} />
      <Route path="/settings" element={<h1>Settings page</h1>} />
      <Route path="/setup" element={<h1>Setup page</h1>} />
    </Routes>
  </MemoryRouter>,
);
const finished = (i: number): Session => ({
  id: `f${i}`, templateId: 'A1', slot: i % 6, startedAt: `2026-01-${String(i + 1).padStart(2, '0')}T10:00:00.000Z`,
  finishedAt: `2026-01-${String(i + 1).padStart(2, '0')}T11:00:00.000Z`, status: 'finished', entries: [],
});

test('a phone that is not set up goes to setup', async () => {
  renderPage();
  expect(await screen.findByText('Setup page')).toBeInTheDocument();
});

test('shows the next workout in the rotation', async () => {
  await seedSettings();
  renderPage();
  expect(await screen.findByText('Week 1 · Monday')).toBeInTheDocument();
  expect(screen.getByText('A1')).toBeInTheDocument();
  expect(screen.getAllByText('Bench press').length).toBeGreaterThan(0);
});

test('start creates an in-progress session for the next slot', async () => {
  await seedSettings();
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Start workout' }));
  expect(await screen.findByText('Workout page')).toBeInTheDocument();
  const all = await db.sessions.toArray();
  expect(all).toHaveLength(1);
  expect(all[0]).toMatchObject({ status: 'in_progress', slot: 0, templateId: 'A1' });
  expect(all[0].entries[0]).toMatchObject({ exerciseId: 'bench', weightKg: 60 });
});

test('offers to resume an in-progress workout', async () => {
  await seedSettings();
  await putSession(db, { ...finished(0), id: 'ip', status: 'in_progress', finishedAt: null });
  renderPage();
  expect(await screen.findByRole('button', { name: 'Resume workout' })).toBeInTheDocument();
});

test('nags for a backup after 10 workouts without one', async () => {
  await seedSettings();
  for (let i = 0; i < 10; i++) await putSession(db, finished(i));
  renderPage();
  expect(await screen.findByText(/back up/i)).toBeInTheDocument();
  expect(screen.getByText('10')).toBeInTheDocument(); // workouts completed
});

test('shows lifts due to go up', async () => {
  await seedSettings();
  renderPage();
  expect(await screen.findByText('Squat → 102.5')).toBeInTheDocument();
});

test('double-tapping start creates one workout', async () => {
  await seedSettings();
  renderPage();
  const btn = await screen.findByRole('button', { name: 'Start workout' });
  btn.click(); btn.click();
  expect(await screen.findByText('Workout page')).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 50));
  expect(await db.sessions.count()).toBe(1);
});

test('Home is titled with your name, and asks for it when there is none', async () => {
  await seedSettings();
  renderPage();
  expect(await screen.findByRole('heading', { level: 1, name: 'Lifts' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: /add your name/i }));
  expect(await screen.findByText('Settings page')).toBeInTheDocument();
});

test("Home says Sam's Lifts once a name is saved", async () => {
  await seedSettings();
  await saveProfile(db, { ...defaultProfile(), name: 'Sam' });
  renderPage();
  expect(await screen.findByRole('heading', { level: 1, name: "Sam's Lifts" })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /add your name/i })).not.toBeInTheDocument();
});
