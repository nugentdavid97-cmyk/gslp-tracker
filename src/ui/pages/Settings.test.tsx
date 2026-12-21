import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../data/db';
import { resetDb, seedSettings } from '../testUtils';
import Settings from './Settings';

beforeEach(resetDb);
const renderPage = () => render(<MemoryRouter><Settings /></MemoryRouter>);

test('first run asks for starting weights and saves them', async () => {
  renderPage();
  expect(await screen.findByText('Starting weights')).toBeInTheDocument();
  const bench = screen.getByLabelText('Bench press start (kg)');
  await userEvent.clear(bench);
  await userEvent.type(bench, '60');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await expect.poll(async () => (await db.meta.get('meta'))?.settings.exercises.bench.startKg).toBe(60);
});

test('microloading is unavailable with default plates', async () => {
  await seedSettings();
  renderPage();
  const progression = await screen.findByRole('group', { name: 'Progression mode' });
  expect(within(progression).getByRole('button', { name: 'Microloading' })).toBeDisabled();
  expect(within(progression).getByRole('button', { name: 'Standard' })).toHaveAttribute('aria-pressed', 'true');
});

test('setting a working weight now adds an override', async () => {
  await seedSettings();
  renderPage();
  await userEvent.selectOptions(await screen.findByLabelText('Exercise'), 'squat');
  const w = screen.getByLabelText('New working weight (kg)');
  await userEvent.clear(w);
  await userEvent.type(w, '110');
  await userEvent.click(screen.getByRole('button', { name: 'Set weight' }));
  await expect.poll(async () => (await db.overrides.toArray()).map((o) => [o.exerciseId, o.weightKg])).toEqual([['squat', 110]]);
});

test('picks up settings changed elsewhere (e.g. an import) when there are no unsaved edits', async () => {
  const s = await seedSettings();
  renderPage();
  await screen.findByLabelText('Bench press start (kg)');
  const { saveSettings } = await import('../../data/repo');
  await saveSettings(db, { ...s, exercises: { ...s.exercises, bench: { ...s.exercises.bench, startKg: 80 } } });
  await expect.poll(() => (screen.getByLabelText('Bench press start (kg)') as HTMLInputElement).value).toBe('80');
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
});

test('restore is offered on a fresh install', async () => {
  renderPage();
  expect(await screen.findByRole('button', { name: 'Import' })).toBeInTheDocument();
});

test('changing the lightest stack weight keeps the heaviest', async () => {
  await seedSettings();
  renderPage();
  const lightest = (await screen.findAllByLabelText('Lightest'))[0]; // lat pulldown stack
  await userEvent.clear(lightest);
  await userEvent.type(lightest, '10');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await expect.poll(async () => {
    const eq = (await db.meta.get('meta'))?.settings.equipment.pulldownStack;
    return eq && eq.kind === 'fixed' ? [eq.weightsKg[0], eq.weightsKg.at(-1)] : null;
  }).toEqual([10, 120]);
});

test('importing a backup drops unsaved edits so Save cannot overwrite it', async () => {
  const { buildExport } = await import('../../data/backup');
  const s = await seedSettings({ bench: 70 });
  const backup = (await buildExport(db)).text;
  const { saveSettings } = await import('../../data/repo');
  await saveSettings(db, { ...s, exercises: { ...s.exercises, bench: { ...s.exercises.bench, startKg: 60 } } });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  renderPage();
  const bench = await screen.findByLabelText('Bench press start (kg)');
  await userEvent.clear(bench);
  await userEvent.type(bench, '99'); // unsaved edit
  await userEvent.upload(screen.getByLabelText('Backup file'), new File([backup], 'b.json', { type: 'application/json' }));
  await expect.poll(() => (screen.getByLabelText('Bench press start (kg)') as HTMLInputElement).value).toBe('70');
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
});

test('Settings shows the app version, a pre-release 0.x number', async () => {
  await seedSettings();
  renderPage();
  const v = await screen.findByText(/^Lifts version /);
  expect(v.textContent).toMatch(/^Lifts version 0\.\d+\.\d+$/);
});
