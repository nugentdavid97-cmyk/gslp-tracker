import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../data/db';
import { resetDb, seedSettings } from '../testUtils';
import FoodForm from './FoodForm';

beforeEach(async () => { await resetDb(); await seedSettings(); });

const pasta = { id: 'off-1', name: 'Fusilli', barcode: '1', basis: 'per100g' as const, kcal: 357, protein: 12, carbs: 71, fat: 1.5,
  prepared: { kcal: 158, protein: 5.8, carbs: 31, fat: 0.9 }, source: 'off' as const, updatedAt: '2026-12-22T00:00:00.000Z' };

test('editing a scanned food keeps its prepared values', async () => {
  const onSaved = vi.fn();
  render(<FoodForm initial={pasta} onSaved={onSaved} onCancel={() => {}} />);
  const name = screen.getByLabelText('Name');
  await userEvent.clear(name);
  await userEvent.type(name, 'Fusilli (Tesco)');
  await userEvent.click(screen.getByRole('button', { name: /Save/ }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(await db.foods.get('off-1')).toMatchObject({ name: 'Fusilli (Tesco)', prepared: { kcal: 158 } });
});

test('switching a food to per serving drops prepared values, which were per 100 g', async () => {
  const onSaved = vi.fn();
  render(<FoodForm initial={pasta} onSaved={onSaved} onCancel={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Per serving' }));
  await userEvent.click(screen.getByRole('button', { name: /Save/ }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(await db.foods.get('off-1')).not.toHaveProperty('prepared');
});
