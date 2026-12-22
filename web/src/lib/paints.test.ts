import { expect, test } from 'bun:test';
import { KEY_BY_INDEX } from './layout';
import { PAINTS } from './paints';

test('ready-made paint is all different, and only on keys there are', () => {
  expect(PAINTS.length).toBeGreaterThanOrEqual(78);
  expect(new Set(PAINTS.map((p) => p.id)).size).toBe(PAINTS.length);
  expect(new Set(PAINTS.map((p) => JSON.stringify([...p.colors]))).size).toBe(PAINTS.length);
  for (const { colors } of PAINTS) {
    expect(colors.size).toBeGreaterThan(3);
    for (const [key, c] of colors) {
      expect(KEY_BY_INDEX.has(key)).toBe(true);
      expect(c.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)).toBe(true);
    }
  }
});
