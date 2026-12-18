import type { ReactElement } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { db } from '../../data/db';
import { getMeta, logWeight, saveProfile } from '../../data/repo';
import { defaultProfile } from '../../engine';
import { localDate, shiftDate } from '../format';
import { resetDb, seedSettings } from '../testUtils';
import Dashboard from './Dashboard';
import Progress from './Progress';
import Settings from './Settings';

const today = localDate();
beforeEach(async () => { await resetDb(); await seedSettings(); localStorage.clear(); document.documentElement.removeAttribute('style'); });
const at = (el: ReactElement) => render(<MemoryRouter><Routes><Route path="/" element={el} /></Routes></MemoryRouter>);

test('Settings saves your name, bodyweight unit and colour, and the colour applies', async () => {
  at(<Settings />);
  await userEvent.click(await screen.findByText('Profile & targets'));
  await userEvent.type(screen.getByLabelText('Name'), 'Sam');
  await userEvent.click(screen.getByRole('button', { name: 'st & lb' }));
  await userEvent.click(within(screen.getByRole('group', { name: 'Colour' })).getByRole('button', { name: 'Purple' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
  expect((await getMeta(db))?.profile).toMatchObject({ name: 'Sam', bodyweightUnit: 'st', theme: 'purple' });
  expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#b06ef8');
});

test('logging weight in stone stores kg and shows stone', async () => {
  await saveProfile(db, { ...defaultProfile(), bodyweightUnit: 'st' });
  at(<Dashboard />);
  await userEvent.click(await screen.findByRole('button', { name: 'Log weight' }));
  const sheet = screen.getByRole('dialog', { name: 'Log weight' });
  await userEvent.type(within(sheet).getByLabelText('Stone'), '22');
  await userEvent.type(within(sheet).getByLabelText('Pounds'), '14');
  expect(within(sheet).getByRole('button', { name: 'Save' })).toBeDisabled();
  await userEvent.clear(within(sheet).getByLabelText('Pounds'));
  await userEvent.type(within(sheet).getByLabelText('Pounds'), '0.6');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('22 st 0.6 lb today')).toBeInTheDocument();
  expect(await db.weights.toArray()).toEqual([{ date: today, kg: 139.98 }]);
});

test('Progress shows bodyweight in stone when chosen', async () => {
  await saveProfile(db, { ...defaultProfile(), bodyweightUnit: 'st' });
  await logWeight(db, shiftDate(today, -1), 140);
  await logWeight(db, today, 140);
  at(<Progress />);
  await userEvent.click(await screen.findByRole('button', { name: 'Bodyweight' }));
  const trend = await screen.findByRole('group', { name: 'Latest trend' });
  expect(trend).toHaveTextContent('22 st 0.6 lb');
  expect(screen.getByRole('group', { name: 'Since first weigh-in' })).toHaveTextContent('0 lb');
});
