import { expect, test } from 'bun:test';
import { MODEL_LIST } from './models';
import { paintsOf } from './paints';

test.each(MODEL_LIST.map((m) => [m.name, m] as const))('ready-made paint for the %s is all different, and only on keys there are', (_, model) => {
  const PAINTS = paintsOf(model);
  expect(PAINTS.length).toBeGreaterThanOrEqual(78);
  expect(new Set(PAINTS.map((p) => p.id)).size).toBe(PAINTS.length);
  expect(new Set(PAINTS.map((p) => JSON.stringify([...p.colors]))).size).toBe(PAINTS.length);
  for (const { colors } of PAINTS) {
    expect(colors.size).toBeGreaterThan(3);
    for (const [key, c] of colors) {
      expect(model.byIndex.has(key)).toBe(true);
      expect(c.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)).toBe(true);
    }
  }
});
