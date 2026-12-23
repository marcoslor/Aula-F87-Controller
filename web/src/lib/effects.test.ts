import { describe, expect, test } from 'bun:test';
import recorded from './__fixtures__/firmware-frames.json';
import { EFFECTS, EffectSim, StripSim, effectInfo, stripWait, type Lighting } from './effects';
import { COLORFUL, STRIP } from './hid/protocol';
import { F87_LAYOUT } from './layout';

const KEYS = F87_LAYOUT.keys;

const RED = [255, 0, 0] as const;
const lighting = (effect: number, speed = 2, slot = COLORFUL, reverse = false): Lighting => ({ effect, params: { brightness: 4, speed, slot, reverse }, color: [...RED], keyColors: new Map() });
const key = (code: string) => KEYS.findIndex((k) => k.code === code);
const fnv = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
};

/** The firmware keeps two keys dark after it starts, for its own status lights. */
const COMPARED = KEYS.map((k, i) => (k.code === 'Digit4' || k.code === 'KeyW' ? -1 : i)).filter((i) => i >= 0);

/** Runs an effect and returns each new picture it draws, with when it appeared. */
function frames(l: Lighting, count: number): { text: string; ms: number }[] {
  const sim = new EffectSim(F87_LAYOUT);
  const seen: { text: string; ms: number }[] = [];
  sim.step(0, l);
  for (let ms = 0; ms < 5000 && seen.length < count; ms++) {
    if (ms === 100) sim.press(33);
    const out = sim.step(0.001, l);
    const text = COMPARED.map((i) => [0, 1, 2].map((c) => Math.round(out[i * 3 + c] * 255)).join()).join(' ');
    if (/[1-9]/.test(text) && text !== seen.at(-1)?.text) seen.push({ text, ms });
  }
  return seen;
}

describe('against the firmware, run in an emulator', () => {
  for (const r of recorded) {
    const name = `${effectInfo(r.effect).name}, speed ${r.speed + 1}${r.slot === COLORFUL ? ', colourful' : ''}${r.reverse ? ', reversed' : ''}`;
    test(name, () => {
      const got = frames(lighting(r.effect, r.speed, r.slot, r.reverse), r.frames);
      expect(got.length).toBe(r.frames);
      expect(fnv(got.map((f) => f.text).join('|'))).toBe(r.hash);
      expect(Math.abs(got.at(-1)!.ms - got[0].ms - r.ms)).toBeLessThan(Math.max(6, r.ms * 0.05));
    });
  }
});

describe('what that means', () => {
  test('a key in Ripples takes about a second to go dark, at any speed', () => {
    for (const speed of [0, 4]) {
      const sim = new EffectSim(F87_LAYOUT);
      const l = lighting(7, speed, 0);
      const g = key('KeyG') * 3;
      sim.step(0, l);
      sim.press(KEYS[key('KeyG')].index);
      let lit = -1;
      let dark = -1;
      for (let ms = 0; ms < 4000 && dark < 0; ms++) {
        const v = sim.step(0.001, l)[g];
        if (v === 1 && lit < 0) lit = ms;
        if (lit >= 0 && v === 0) dark = ms;
      }
      expect(dark - lit).toBeGreaterThan(1000);
      expect(dark - lit).toBeLessThan(1250);
    }
  });

  test('Waterfall at full speed takes three seconds round, as filmed', () => {
    const got = frames(lighting(16, 4), 193);
    expect(got[192].text).toBe(got[0].text);
    expect(got[192].ms - got[0].ms).toBeGreaterThan(2950);
    expect(got[192].ms - got[0].ms).toBeLessThan(3050);
  });

  test('every effect draws something at every speed, and a long pause does no harm', () => {
    for (const { id } of EFFECTS) {
      for (let speed = 0; speed < 5; speed++) {
        const sim = new EffectSim(F87_LAYOUT);
        const l = lighting(id, speed);
        sim.step(0, l);
        sim.press(33);
        let most = 0;
        for (let i = 0; i < 90; i++) most = Math.max(most, ...sim.step(0.033, l));
        expect(most).toBeGreaterThan(0.3);
        expect(Math.max(...sim.step(600, l))).toBeLessThanOrEqual(1);
      }
    }
  });

  test('a busy key effect holds the strips back', () => {
    expect(stripWait(5)).toBe(5);
    expect(stripWait(5, lighting(1))).toBe(5);
    expect(stripWait(5, lighting(7, 2))).toBeGreaterThan(32);
    expect(stripWait(31, lighting(16, 0))).toBeLessThan(35);
    const strip = { mode: STRIP.wave, speed: 2, brightness: 4, color: 0 };
    const [alone, held] = [new StripSim(), new StripSim()];
    expect([...alone.step(0.4, strip)]).not.toEqual([...held.step(0.4, strip, lighting(7))]);
  });
});
