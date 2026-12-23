import { describe, expect, test } from 'bun:test';
import { colorwaysOf } from './colorways';
import { MODEL_LIST, modelOf, stripsOf } from './models';

test('every keyboard is told apart by its answer', () => {
  for (const m of MODEL_LIST) for (const code of m.codes) expect(modelOf(code)).toBe(m);
  // One the app can't use is still called by its name, and a stranger by none.
  expect(modelOf([3, 0, 0, 0, 1, 0x58])).toBe('F99 Pro');
  expect(modelOf([3, 0, 0, 0, 9, 9])).toBeNull();
});

test('the number of keys is the one on the box', () => {
  expect(Object.fromEntries(MODEL_LIST.map((m) => [m.id, m.keys.length]))).toEqual({ f75: 80, f87pro: 87, f87: 87, f99: 99 });
});

describe.each(MODEL_LIST.map((m) => [m.name, m] as const))('%s', (_, m) => {
  test('no two keys share an LED or a place', () => {
    expect(m.byIndex.size).toBe(m.keys.length);
    expect(m.byCode.size).toBe(m.keys.length);
    for (const a of m.keys) {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= m.width + 1e-6 && a.y + a.h <= m.height + 1e-6).toBe(true);
      const over = m.keys.find((b) => b !== a && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-6 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-6);
      expect(over && `${a.name} over ${over.name}`).toBeUndefined();
    }
  });

  test('the light slot and the knob touch no key', () => {
    const clear = (x0: number, x1: number, y0: number, y1: number) => m.keys.every((k) => k.x >= x1 || k.x + k.w <= x0 || k.y >= y1 || k.y + k.h <= y0);
    if (m.slot) expect(clear(m.slot.x - 0.05, m.slot.x + 0.05, m.slot.y - m.slot.h / 2, m.slot.y + m.slot.h / 2)).toBe(true);
    if (m.knob) expect(clear(m.knob.x - 0.5, m.knob.x + 0.5, m.knob.y - 0.5, m.knob.y + 0.5)).toBe(true);
  });

  test('its shortcuts are on keys it has, and it has a strip and colours', () => {
    expect(m.factory).toHaveLength(4);
    for (const layer of m.factory) for (const key of layer.keys()) expect(m.byIndex.has(key)).toBe(true);
    expect(stripsOf(m).length).toBeGreaterThan(0);
    expect(colorwaysOf(m).length).toBeGreaterThan(0);
  });
});
