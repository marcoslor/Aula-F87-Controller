import { describe, expect, test } from 'bun:test';
import { parseMacroCode } from '@/lib/actions';
import { EFFECT_PER_KEY, factoryConfig } from '@/lib/hid/protocol';
import { MODELS } from '@/lib/models';
import { factoryDraft } from '@/state/draft';
import { ascii, diff, nameOf, read } from './command';

const { keys: KEYS, byCode: KEY_BY_CODE } = MODELS.f87pro;
const d = factoryDraft('f87pro');
const run = (line: string, from = d) => read(line, from).command?.edit?.(from) ?? null;
const at = (code: string) => KEY_BY_CODE.get(code)!.index;

describe('ascii command line', () => {
  test('sets effects and their settings', () => {
    expect(run('rain')!.config.effect).toBe(5);
    expect(run('effect sine')!.config.effect).toBe(13);
    const rain = run('rain')!;
    expect(run('speed 2', rain)!.config.effectParams(5).speed).toBe(1);
    expect(run('color #ff8800', rain)!.palette.get(5, run('color #ff8800', rain)!.config.effectParams(5).slot)).toEqual([255, 136, 0]);
    expect(run('speed 9', rain)).toBeNull();
  });

  test('paints keys, runs, ranges, groups and gradients', () => {
    const p = run('wasd red')!;
    expect(p.config.effect).toBe(EFFECT_PER_KEY);
    expect([...p.keyColors.keys()].sort()).toEqual(['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(at).sort());
    expect([...run('f1-f4 #00f')!.keyColors.keys()]).toEqual(['F1', 'F2', 'F3', 'F4'].map(at));
    expect(run('esc q arrows green')!.keyColors.size).toBe(6);
    const g = run('all blue -> pink')!;
    expect(g.keyColors.size).toBe(KEYS.length);
    expect(run('wasd off', p)!.keyColors.size).toBe(0);
  });

  test('remaps, with layers, combinations and text', () => {
    expect(run('caps = esc')!.layers[0].get(at('CapsLock'))).toBe(0x29);
    expect(run('caps = ctrl+shift+t')!.layers[0].get(at('CapsLock'))).toBe(0x030017);
    expect(run('fn+j = down')!.layers[1].get(at('KeyJ'))).toBe(0x51);
    expect(run('f1 = play / pause')!.layers[0].get(at('F1'))).toBe(0x020000cd);
    expect(run('caps = default', run('caps = esc')!)!.layers[0].get(at('CapsLock'))).toBe(0x39);
    const m = run('f12 = "Hi there"')!;
    expect(m.macros[0].name).toBe('Hi there');
    expect(parseMacroCode(m.layers[0].get(at('F12'))!)?.macro).toBe(0);
    expect(run('f11 = "Hi there"', m)!.macros).toHaveLength(1);
  });

  test('sets sleep and debounce', () => {
    expect(run('sleep 10m')!.config.sleep).toBe(600);
    expect(run('sleep never')!.config.sleep).toBe(0);
    expect(run('debounce 4')!.config.debounce).toBe(4);
    expect(factoryConfig().debounce).not.toBe(4);
  });

  test('explains what it cannot read', () => {
    expect(read('zzz', d).problem).toContain('zzz');
    expect(read('caps = blorp', d).problem).toContain('blorp');
    expect(read('f13 = esc', d).problem).toContain('f13');
  });

  test('every suggestion can be run or continued', () => {
    for (const line of ['', 'effect ', 'speed ', 'color ', 'sleep ', 'debounce ', 'caps ', 'caps = ', 'caps red -> ', 'fn+j ', 'w', 's', 'e']) {
      for (const s of read(line, d).suggestions) {
        const r = read(s.text, d);
        expect({ line, text: s.text, ok: s.open ? !r.problem : Boolean(r.command) }).toEqual({ line, text: s.text, ok: true });
      }
    }
  });

  test('every key has a name that finds it, in ascii', () => {
    for (const k of KEYS) {
      expect(read(`${nameOf(k)} red`, d).keys).toEqual([k.index]);
      expect(ascii(nameOf(k))).toBe(nameOf(k));
    }
  });

  test('the diff reads as commands', () => {
    expect(diff(d, run('caps = esc')!)).toEqual([
      { sign: '-', text: 'caps = caps lock' },
      { sign: '+', text: 'caps = escape' },
    ]);
    expect(diff(d, run('f12 = "Hi"')!).at(-1)?.text).toBe('f12 = "Hi"');
    expect(diff(d, run('wasd red')!).map((l) => l.text)).toContain('wasd red');
  });
});
