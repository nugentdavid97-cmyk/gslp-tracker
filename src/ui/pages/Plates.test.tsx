import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../../data/db';
import { saveSettings } from '../../data/repo';
import { defaultSettings, type BarbellEquipment } from '../../engine';
import { resetDb, seedSettings } from '../testUtils';
import Plates from './Plates';

beforeEach(async () => { await resetDb(); await seedSettings(); });

async function setTarget(v: string) {
  render(<MemoryRouter><Plates /></MemoryRouter>);
  const input = await screen.findByLabelText('Target weight (kg)');
  await userEvent.clear(input);
  await userEvent.type(input, v);
}

test('shows plates per side', async () => {
  await setTarget('52.5');
  expect(await screen.findByText('15 + 1.25')).toBeInTheDocument();
  expect(screen.getByText('each side')).toBeInTheDocument();
});

test('explains when a weight cannot be loaded', async () => {
  await setTarget('21');
  expect(await screen.findByText("Can't load 21 kg — nearest 20 kg")).toBeInTheDocument();
});

test('+ goes up 2.5 kg with standard plates', async () => {
  render(<MemoryRouter><Plates /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('button', { name: 'Increase target weight' }));
  expect(await screen.findByText('62.5 kg')).toBeInTheDocument();
});

test('+ goes to the next loadable weight when you own small plates', async () => {
  const s = defaultSettings();
  const bar = s.equipment.barbell as BarbellEquipment;
  await saveSettings(db, { ...s, equipment: { ...s.equipment, barbell: { ...bar, barKg: 15, plates: [...bar.plates, { kg: 0.5, pairs: 1 }] } } });
  render(<MemoryRouter><Plates /></MemoryRouter>);
  await screen.findByText(/^15 kg bar/); // the saved plates have loaded
  await userEvent.click(screen.getByRole('button', { name: 'Increase target weight' }));
  expect(screen.getByText('61 kg')).toBeInTheDocument();
});
