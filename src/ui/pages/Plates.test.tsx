import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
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
