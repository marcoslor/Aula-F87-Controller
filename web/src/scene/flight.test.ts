import { describe, expect, test } from 'bun:test';
import { HOP, MOVE, SWAP, capAt, capGone, closed, coming, going, reshaped, rising, type CapAt } from './flight';

const old: CapAt = { x: 2, z: 0, y: -0.15, wide: 0.8, tall: 1.2, size: 1 };
const next: CapAt = { x: 5, z: 1, y: -0.15, wide: 1, tall: 1, size: 1 };
const FRAME = 1 / 240;

describe('a cap', () => {
  for (const plan of [MOVE, HOP]) {
    for (const across of [0, 0.5, 1]) {
      test(`moves without a jump and ends in place (${plan.height}, ${across})`, () => {
        let was = capAt(plan, 0, across, old, next);
        expect(was).toEqual(old);
        for (let t = FRAME; t <= plan.over + 0.1; t += FRAME) {
          const now = capAt(plan, t, across, old, next);
          // Nothing goes faster than about 20 keys a second.
          for (const k of ['x', 'z', 'y', 'wide', 'tall', 'size'] as const) expect(Math.abs(now[k] - was[k])).toBeLessThan(0.09);
          was = now;
        }
        for (const k of ['x', 'z', 'y', 'wide', 'tall', 'size'] as const) expect(was[k]).toBeCloseTo(next[k], 5);
      });
    }
  }

  test('goes on from where it is when plans change', () => {
    const midway = capAt(MOVE, 0.3, 0.4, old, next);
    expect(capAt(MOVE, 0, 0.4, midway, old)).toEqual(midway);
  });

  test('that is new grows in the air, and one that goes is gone before the case is', () => {
    expect(capAt(MOVE, 0.1, 0, null, next).size).toBe(0);
    expect(capAt(MOVE, MOVE.drop, 0, null, next).size).toBe(1);
    expect(capGone(SWAP, 1, old, -0.15).size).toBe(0);
  });
});

test('the case is closed when it changes hands, and open again before a cap gets there', () => {
  expect(closed(SWAP - 0.001, 0)).toBe(1);
  expect(closed(SWAP, 0)).toBe(1);
  expect(reshaped(SWAP)).toBeCloseTo(0.5);
  expect(going(SWAP) + coming(SWAP)).toBe(0);
  expect(closed(MOVE.drop + 0.1, 0)).toBe(0);
});

test('no light comes up before its cap is down', () => {
  expect(rising(MOVE, MOVE.drop, 0)).toBe(0);
  expect(rising(MOVE, MOVE.over + 0.1, 1)).toBe(1);
});
