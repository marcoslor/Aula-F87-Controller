import { describe, expect, test } from 'bun:test';
import type { RGB } from './hid/protocol';
import { F87_LAYOUT } from './layout';
import { TARGETS, UNMATCHED, choices, levelsFor, look, testColors, toneOf, type Match } from './tone';

const KEYS = F87_LAYOUT.keys;
const TEST_COLORS = testColors(F87_LAYOUT);
const plain = toneOf(UNMATCHED);
/** Strong green and blue LEDs behind milky switches. */
const milky: Match = {
  red: { hue: 8, pale: 0.12 },
  green: { hue: 14, pale: 0.2 },
  blue: { hue: -9, pale: 0.15 },
  white: { warm: -0.5, pink: -0.2 },
  gamma: 1.3,
};
const tone = toneOf(milky);
const near = (a: RGB, b: RGB, by: number) => a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThanOrEqual(by));

describe('unmatched', () => {
  test('full colours are themselves', () => {
    for (const c of [TARGETS.red, TARGETS.green, TARGETS.blue, TARGETS.white, [255, 255, 0]] as RGB[]) {
      expect(look(plain, c)).toEqual(c);
      expect(levelsFor(plain, c)).toEqual(c);
    }
  });

  test('half a level is far more than half as bright on a screen', () => {
    expect(look(plain, [255, 128, 0])).toEqual([255, 188, 0]);
    expect(levelsFor(plain, [255, 128, 0])).toEqual([255, 55, 0]);
  });
});

describe('matched', () => {
  test('white and the primaries look the way they were matched', () => {
    const [r, g, b] = look(tone, TARGETS.white);
    expect(b).toBe(255);
    expect(r).toBeLessThan(g);
    const red = look(tone, TARGETS.red);
    expect(red[0]).toBe(255);
    expect(red[1]).toBeGreaterThan(red[2]);
  });

  test('a neutral white asks for less of the strong LEDs', () => {
    const [r, g, b] = levelsFor(tone, [255, 255, 255]);
    expect(r).toBe(255);
    expect(g).toBeLessThan(230);
    expect(b).toBeLessThan(200);
    near(look(tone, [r, g, b]), [255, 255, 255], 2);
  });

  test('colours survive the trip there and back', () => {
    for (const c of [[255, 160, 90], [140, 90, 230], [90, 200, 190], [240, 240, 200]] as RGB[]) near(look(tone, levelsFor(tone, c)), c, 3);
    for (const l of [[255, 128, 0], [10, 200, 90], [255, 0, 0], [40, 40, 40]] as RGB[]) near(levelsFor(tone, look(tone, l)), l, 3);
  });

  test('colours the LEDs can’t reach get the closest levels', () => {
    for (const c of [TARGETS.red, TARGETS.green, TARGETS.blue] as RGB[]) {
      const l = levelsFor(tone, c);
      expect(Math.max(...l)).toBe(255);
      expect(Math.min(...l)).toBe(0);
    }
  });

  test('only black is off', () => {
    expect(levelsFor(tone, [0, 0, 0])).toEqual([0, 0, 0]);
    expect(Math.max(...levelsFor(tone, [2, 1, 0]))).toBeGreaterThan(0);
  });
});

test('every key has a test colour, and every colour has keys', () => {
  expect(TEST_COLORS.size).toBe(KEYS.length);
  for (const c of Object.values(TARGETS)) expect([...TEST_COLORS.values()].filter((v) => v === c).length).toBeGreaterThan(3);
});

test('two choices get close to any match', () => {
  let m = UNMATCHED;
  for (const target of ['red', 'green', 'blue', 'white', 'orange'] as const) {
    const off = (c: Match) => Math.hypot(...look(toneOf(c), TARGETS[target]).map((v, i) => v - look(tone, TARGETS[target])[i]));
    for (const fine of [false, true]) m = choices(m, target, fine).flat().sort((a, b) => off(a) - off(b))[0];
    expect(off(m)).toBeLessThan(22);
  }
});
