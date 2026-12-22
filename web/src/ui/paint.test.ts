import { expect, test } from 'bun:test';
import { KEYS, KEY_BY_INDEX } from '@/lib/layout';
import { BRUSH_SIZES, underBrush } from './paint';

const at = (code: string) => KEYS.find((k) => k.code === code)!.index;
const names = (code: string, size: number) => underBrush(at(code), size).map((i) => KEY_BY_INDEX.get(i)!.code);

test('the smallest brush is one key, and each size covers the one before', () => {
  let last = 0;
  for (const size of BRUSH_SIZES.keys()) {
    const all = KEYS.reduce((n, k) => n + underBrush(k.index, size).length, 0);
    expect(all).toBeGreaterThan(last);
    last = all;
  }
  for (const k of KEYS) {
    expect(underBrush(k.index, 0)).toEqual([k.index]);
    for (let size = 1; size < BRUSH_SIZES.length; size++) {
      const smaller = new Set(underBrush(k.index, size - 1));
      const bigger = new Set(underBrush(k.index, size));
      expect([...smaller].every((i) => bigger.has(i))).toBe(true);
    }
  }
});

test('it spreads to the keys around', () => {
  expect(names('KeyG', 1)).toEqual(expect.arrayContaining(['KeyF', 'KeyH', 'KeyT', 'KeyB']));
  expect(names('KeyG', 1)).not.toContain('KeyD');
});
