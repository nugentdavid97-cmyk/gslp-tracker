import { fireEvent, render } from '@testing-library/react';
import { expect, test } from 'vitest';
import LineChart from './LineChart';

const pts = (base: number) => [0, 1, 2, 3].map((i) => ({ x: Date.UTC(2026, 0, 1 + i * 7), y: base + i }));
const caption = () => document.querySelector('figcaption') as HTMLElement;
const touch = (container: HTMLElement) => {
  const svg = container.querySelector('svg[role="img"]') as SVGSVGElement;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 340, height: 180, right: 340, bottom: 180, x: 0, y: 0, toJSON: () => ({}) });
  fireEvent.pointerDown(svg, { clientX: 330, clientY: 50, pointerType: 'touch' });
  fireEvent.pointerLeave(svg, { pointerType: 'touch' });
};

test('a touched reading stays after lifting the finger, but not onto a different lift', () => {
  const { container, rerender } = render(<LineChart label="Working weight" unit="kg" points={pts(100)} />);
  touch(container);
  expect(caption()).toHaveTextContent('103 kg');
  rerender(<LineChart label="Working weight" unit="kg" points={pts(100)} />); // same data re-rendered: keep it
  expect(caption()).toHaveTextContent('103 kg');
  rerender(<LineChart label="Working weight" unit="kg" points={pts(40)} />); // another lift
  expect(caption()).toHaveTextContent(/touch the chart/i);
});
