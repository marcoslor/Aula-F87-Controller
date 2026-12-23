import { expect, test } from 'bun:test';
import { MODELS } from '@/lib/models';
import { BRUSH_SIZES, underBrush } from './paint';

const model = MODELS.f87pro;
const KEYS = model.keys;
const at = (code: string) => model.byCode.get(code)!.index;
const names = (code: string, size: number) => underBrush(model, at(code), size).map((i) => model.byIndex.get(i)!.code);

test('the smallest brush is one key, and each size covers the one before', () => {
  let last = 0;
  for (const size of BRUSH_SIZES.keys()) {
    const all = KEYS.reduce((n, k) => n + underBrush(model, k.index, size).length, 0);
    expect(all).toBeGreaterThan(last);
    last = all;
  }
  for (const k of KEYS) {
    expect(underBrush(model, k.index, 0)).toEqual([k.index]);
    for (let size = 1; size < BRUSH_SIZES.length; size++) {
      const smaller = new Set(underBrush(model, k.index, size - 1));
      const bigger = new Set(underBrush(model, k.index, size));
      expect([...smaller].every((i) => bigger.has(i))).toBe(true);
    }
  }
});

test('it spreads to the keys around', () => {
  expect(names('KeyG', 1)).toEqual(expect.arrayContaining(['KeyF', 'KeyH', 'KeyT', 'KeyB']));
  expect(names('KeyG', 1)).not.toContain('KeyD');
});
