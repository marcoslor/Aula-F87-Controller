import { expect, test } from 'bun:test';
import { Pace } from './pace';

const run = (pace: Pace, frames: number, ms: (share: number) => number) => {
  for (let i = 0; i < frames; i++) pace.frame(ms(pace.share));
};

test('a fast computer gets every pixel, hiccups or not', () => {
  const pace = new Pace();
  run(pace, 300, () => 16.7);
  run(pace, 3, () => 100);
  run(pace, 300, () => 16.7);
  expect(pace.share).toBe(1);
});

test('a slow one gets fewer, as far as it helps', () => {
  const pace = new Pace();
  run(pace, 400, (share) => 36 * share * share);
  expect(pace.share).toBe(0.8);
});

test('a gain that only shows after two steps still counts', () => {
  const pace = new Pace();
  run(pace, 400, (share) => (share < 0.7 ? 16.7 : 33.3));
  expect(pace.share).toBe(0.65);
});

test('a browser that only draws 30 times a second keeps the sharp picture', () => {
  const pace = new Pace();
  run(pace, 600, () => 33);
  expect(pace.share).toBe(1);
});

test('it gets sharp again once the computer is free', () => {
  const pace = new Pace();
  run(pace, 400, (share) => 40 * share * share);
  expect(pace.share).toBeLessThan(1);
  run(pace, 6000, () => 16.7);
  expect(pace.share).toBe(1);
});
