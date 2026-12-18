import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../data/db';
import { addEntries } from '../../data/repo';
import { resetDb, seedSettings } from '../testUtils';
import Food from './Food';

beforeEach(async () => { await resetDb(); await seedSettings(); });
afterEach(() => { vi.useRealTimers(); });

test('an app left open overnight moves to the new day when you come back', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 2, 1, 23, 50));
  await addEntries(db, [{ id: 'e1', date: '2026-03-01', meal: 'breakfast', name: 'Late snack', amount: { servings: 1 }, kcal: 300, protein: 5, carbs: null, fat: null, createdAt: 'x' }]);
  render(<MemoryRouter><Food /></MemoryRouter>);
  expect(await screen.findByText('Late snack')).toBeInTheDocument();
  vi.setSystemTime(new Date(2026, 2, 2, 7, 0));
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
  await vi.waitFor(() => expect(screen.queryByText('Late snack')).toBeNull());
});
