import { act, cleanup as cleanupAll, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import Sheet from './components/Sheet';
import { CountUp, Ring } from './motion';
import Dashboard from './pages/Dashboard';
import { resetDb, seedSettings } from './testUtils';

const withMotion = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

test('with motion on, a sheet slides away before it closes', () => {
  withMotion();
  vi.useFakeTimers();
  const onClose = vi.fn();
  render(<Sheet title="Test" onClose={onClose}><p>Hi</p></Sheet>);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.getByRole('dialog')).toHaveClass('closing');
  expect(onClose).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(250); });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('without motion (Reduce Motion) a sheet closes at once, and only once', () => {
  const onClose = vi.fn();
  render(<Sheet title="Test" onClose={onClose}><p>Hi</p></Sheet>);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('dragging the top of a sheet down closes it; a small drag does not', () => {
  const onClose = vi.fn();
  render(<Sheet title="Test" onClose={onClose}><p>Hi</p></Sheet>);
  const grab = screen.getByRole('heading', { name: 'Test' });
  fireEvent.pointerDown(grab, { clientY: 100, pointerId: 1 });
  fireEvent.pointerMove(grab, { clientY: 120, pointerId: 1 });
  fireEvent.pointerUp(grab, { clientY: 120, pointerId: 1 });
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.pointerDown(grab, { clientY: 100, pointerId: 1 });
  fireEvent.pointerMove(grab, { clientY: 260, pointerId: 1 });
  fireEvent.pointerUp(grab, { clientY: 260, pointerId: 1 });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('count-up lands on the value; without motion it shows it straight away', async () => {
  const { rerender } = render(<CountUp value={1385} format={(n) => String(Math.round(n))} />);
  expect(screen.getByText('1385')).toBeInTheDocument();
  withMotion();
  rerender(<CountUp value={900} format={(n) => String(Math.round(n))} ms={30} />);
  expect(await screen.findByText('900')).toBeInTheDocument();
});

test('the ring reports its value and turns the warning colour when over', () => {
  const { rerender } = render(<Ring value={995} max={2380} label="Calories" />);
  const ring = screen.getByRole('meter', { name: 'Calories' });
  expect(ring).toHaveAttribute('aria-valuenow', '995');
  expect(ring.closest('.ring')).not.toHaveClass('over');
  rerender(<Ring value={2500} max={2380} label="Calories" />);
  expect(screen.getByRole('meter', { name: 'Calories' }).closest('.ring')).toHaveClass('over');
});

describe('finishing a workout', () => {
  beforeEach(async () => { await resetDb(); await seedSettings(); });
  const home = (state?: unknown) => render(
    <MemoryRouter initialEntries={[{ pathname: '/', state }]}><Routes><Route path="/" element={<Dashboard />} /></Routes></MemoryRouter>,
  );
  test('Home celebrates straight after you finish a workout', async () => {
    home({ finished: true });
    expect(await screen.findByRole('status', { name: 'Workout done' })).toHaveTextContent(/workout logged/i);
  });
  test('but not on a normal visit', async () => {
    home();
    await screen.findByRole('button', { name: /Start workout/ });
    expect(screen.queryByRole('status', { name: 'Workout done' })).not.toBeInTheDocument();
  });
});

test('with motion on, tapping close again while it slides away still closes once, and never after it is gone', () => {
  withMotion();
  vi.useFakeTimers();
  const onClose = vi.fn();
  const { unmount } = render(<Sheet title="Test" onClose={onClose}><p>Hi</p></Sheet>);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  act(() => { vi.advanceTimersByTime(250); });
  expect(onClose).toHaveBeenCalledTimes(1);
  const second = vi.fn();
  render(<Sheet title="Other" onClose={second}><p>Hi</p></Sheet>);
  fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);
  unmount();
  cleanupAll();
  act(() => { vi.advanceTimersByTime(250); });
  expect(second).not.toHaveBeenCalled();
});

test('the ring never reports more than its maximum to screen readers, but says how far over', () => {
  render(<Ring value={2500} max={2380} label="Calories" />);
  const m = screen.getByRole('meter', { name: 'Calories' });
  expect(m).toHaveAttribute('aria-valuenow', '2380');
  expect(m).toHaveAttribute('aria-valuetext', '2500 of 2380, 120 over');
});
