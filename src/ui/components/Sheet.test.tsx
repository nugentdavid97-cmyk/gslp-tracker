import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Sheet from './Sheet';

/** A stand-in for Safari's visualViewport: the part of the screen the keyboard leaves visible. */
function fakeViewport(height: number, offsetTop = 0) {
  const listeners = new Set<() => void>();
  const vv = {
    height, offsetTop,
    addEventListener: (_t: string, f: () => void) => listeners.add(f),
    removeEventListener: (_t: string, f: () => void) => listeners.delete(f),
    change(h: number, top = 0) { vv.height = h; vv.offsetTop = top; listeners.forEach((f) => f()); },
  };
  vi.stubGlobal('visualViewport', vv);
  return vv;
}

let scrolled: ReturnType<typeof vi.fn>;
beforeEach(() => {
  scrolled = vi.fn();
  Element.prototype.scrollIntoView = scrolled as unknown as Element['scrollIntoView'];
});
afterEach(() => { vi.unstubAllGlobals(); });

const backdrop = () => screen.getByRole('dialog').parentElement as HTMLElement;

test('when the keyboard opens, the sheet sits in the part of the screen still visible', () => {
  const vv = fakeViewport(800);
  render(<Sheet title="Edit" onClose={() => {}}><input aria-label="Amount" /></Sheet>);
  act(() => vv.change(450, 30));
  expect(backdrop().style.height).toBe('450px');
  expect(backdrop().style.top).toBe('30px');
  act(() => vv.change(800));
  expect(backdrop().style.height).toBe('800px');
  expect(backdrop().style.top).toBe('0px');
});

test('the box being typed in is scrolled into view once the keyboard is up', () => {
  const vv = fakeViewport(800);
  render(<Sheet title="Edit" onClose={() => {}}><input aria-label="Amount" /></Sheet>);
  const box = screen.getByLabelText('Amount');
  act(() => box.focus());
  scrolled.mockClear();
  act(() => vv.change(450));
  expect(scrolled).toHaveBeenCalled();
  expect(scrolled.mock.contexts[0]).toBe(box);
});

test('without visualViewport the sheet still opens normally', () => {
  vi.stubGlobal('visualViewport', undefined);
  render(<Sheet title="Edit" onClose={() => {}}><p>hi</p></Sheet>);
  expect(backdrop().style.height).toBe('');
});
