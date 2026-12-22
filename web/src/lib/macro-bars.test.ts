import { expect, test } from 'bun:test';
import type { MacroEvent } from './hid/protocol';
import { barsOf } from './macro-bars';
import { typeText } from './macro-text';

const room = () => 40;

test('each press is one bar, one after the other', () => {
  const { bars, lanes } = barsOf(typeText('hello'), room);
  expect(bars.map((b) => b.name)).toEqual(['H', 'E', 'L', 'L', 'O']);
  expect(bars.map((b) => [b.from, b.to])).toEqual([[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]]);
  expect(lanes).toBe(1);
  bars.slice(1).forEach((b, i) => expect(b.x).toBeGreaterThan(bars[i].x + bars[i].width));
});

test('keys held together sit under each other, and names always fit', () => {
  const { bars, lanes, width } = barsOf(typeText('A'), room);
  expect(bars.map((b) => [b.name, b.lane])).toEqual([['Shift', 0], ['A', 1]]);
  expect(lanes).toBe(2);
  expect(bars.every((b) => b.width >= 40 && b.x + b.width <= width)).toBe(true);
});

test('the wheel, a press never let go and a stray release all show', () => {
  const events: MacroEvent[] = [
    { type: 'key', code: 5, release: true, delay: 0 },
    { type: 'wheel', code: 1, delay: 20 },
    { type: 'key', code: 4, delay: 20 },
  ];
  const { bars } = barsOf(events, room);
  expect(bars.map((b) => [b.name, b.to])).toEqual([['B', null], ['Scroll up', null], ['A', null]]);
  expect(barsOf([], room)).toEqual({ bars: [], lanes: 0, width: 0 });
});
