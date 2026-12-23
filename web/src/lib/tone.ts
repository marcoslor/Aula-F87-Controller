/**
 * How the keyboard's colours really look, and what to send to get a colour.
 *
 * The keyboard stores a red, green and blue level for each LED. What comes out
 * depends on the LEDs, the switch housings and the caps, so it is described by
 * five things a person can match by eye: the look of red, green, blue and white,
 * and how much light half a level gives.
 */

import { EFFECT_PER_KEY, STRIP, type RGB } from './hid/protocol';
import type { Layout } from './layout';

/** A full LED colour: degrees away from the pure hue, and how much white is in it, 0–1. */
export interface Primary {
  hue: number;
  pale: number;
}

export interface Match {
  red: Primary;
  green: Primary;
  blue: Primary;
  /** From cool to warm and from green to pink, both −1 to 1. */
  white: { warm: number; pink: number };
  /** Light is level^gamma. LEDs without correction give 1, screens are near 2.2. */
  gamma: number;
}

export interface Calibration extends Match {
  id: string;
  name: string;
}

/** Nobody has matched this keyboard yet: pure colours, and light in step with the level. */
export const UNMATCHED: Match = {
  red: { hue: 0, pale: 0 },
  green: { hue: 0, pale: 0 },
  blue: { hue: 0, pale: 0 },
  white: { warm: 0, pink: 0 },
  gamma: 1,
};

/** A match, worked out as numbers. */
export interface Tone {
  gamma: number;
  /** Linear light from full red, green and blue, one after the other. */
  out: readonly number[];
  /** Its inverse, a row for each channel. */
  back: readonly number[];
}

const encode = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** Linear light of a hue, its brightest channel at 1. */
function hueLight(degrees: number, pale: number): number[] {
  const h = (((degrees / 60) % 6) + 6) % 6;
  return [5, 3, 1].map((n) => {
    const k = (n + h) % 6;
    return decode(1 - (1 - pale) * Math.max(0, Math.min(k, 4 - k, 1)));
  });
}

function whiteLight({ warm, pink }: Match['white']): number[] {
  return [2 ** (warm * 1.3), 2 ** (-pink * 0.9), 2 ** (-warm * 1.3)];
}

function invert([a, d, g, b, e, h, c, f, i]: readonly number[]): number[] {
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((v) => v / det);
}

const times = (rows: readonly number[], v: readonly number[]) => [0, 3, 6].map((r) => rows[r] * v[0] + rows[r + 1] * v[1] + rows[r + 2] * v[2]);

const worked = new WeakMap<Match, Tone>();

export function toneOf(m: Match): Tone {
  const known = worked.get(m);
  if (known) return known;
  const pure = [hueLight(m.red.hue, m.red.pale), hueLight(120 + m.green.hue, m.green.pale), hueLight(240 + m.blue.hue, m.blue.pale)];
  // How much of each it takes to add up to this white.
  const share = times(invert(pure.flat()), whiteLight(m.white)).map((v) => Math.max(0.02, v));
  const out = pure.flatMap((light, i) => light.map((v) => v * share[i]));
  const tone = { gamma: m.gamma, out, back: invert(out) };
  worked.set(m, tone);
  return tone;
}

/**
 * Light from LED levels of 0–1, written to `to`. Only the colour changes: the
 * brightest channel is as bright as the brightest LED, because eyes adapt to
 * the keyboard and a dim blue would just read as a mistake.
 */
export function light({ out, gamma }: Tone, from: ArrayLike<number>, to: Float32Array | number[], at = 0): void {
  const r = from[at] ** gamma;
  const g = from[at + 1] ** gamma;
  const b = from[at + 2] ** gamma;
  const x = out[0] * r + out[3] * g + out[6] * b;
  const y = out[1] * r + out[4] * g + out[7] * b;
  const z = out[2] * r + out[5] * g + out[8] * b;
  const top = Math.max(x, y, z);
  const scale = top > 0 ? Math.max(r, g, b) / top : 0;
  to[at] = x * scale;
  to[at + 1] = y * scale;
  to[at + 2] = z * scale;
}

/** The same, for drawing straight to the page: 0–1 as the screen counts. */
export function lightOnScreen(tone: Tone, from: ArrayLike<number>, to: Float32Array | number[], at = 0): void {
  light(tone, from, to, at);
  for (let i = at; i < at + 3; i++) to[i] = encode(to[i]);
}

/** The screen colour that looks like these levels. */
export function look(tone: Tone, levels: RGB): RGB {
  const c = [0, 0, 0];
  lightOnScreen(tone, levels.map((v) => v / 255), c);
  return c.map((v) => Math.round(v * 255)) as unknown as RGB;
}

/** The levels that come closest to a screen colour. */
export function levelsFor(tone: Tone, screen: RGB): RGB {
  const want = screen.map((v) => decode(v / 255));
  const top = Math.max(...want);
  if (!top) return [0, 0, 0];
  const mix = times(tone.back, want).map((v) => Math.max(0, v));
  const most = Math.max(...mix);
  // Never quite off: that would mean something else.
  return mix.map((v) => Math.round(255 * Math.max(v === most ? 1 / 255 : 0, ((v / most) * top) ** (1 / tone.gamma)))) as unknown as RGB;
}

// ── Matching ────────────────────────────────────────────────────────────────

/** Everything on offer for one colour, a row at a time: first far apart, then close to what was chosen. */
export function choices(m: Match, target: Target, fine: boolean): Match[][] {
  const across = (now: number, reach: number, near: number, n: number) =>
    Array.from({ length: n }, (_, i) => (fine ? now + near * (i - (n - 1) / 2) : reach * ((2 * i) / (n - 1) - 1)));
  if (target === 'red' || target === 'green' || target === 'blue') {
    const own = m[target];
    const least = Math.max(0, own.pale - 0.1);
    const pales = fine ? [least, least + 0.1, least + 0.2] : [0, 0.25, 0.5];
    return pales.map((pale) => across(own.hue, 32, 5, 5).map((hue) => ({ ...m, [target]: { hue, pale } })));
  }
  if (target === 'white') {
    return across(m.white.pink, 0.6, 0.2, 3).map((pink) => across(m.white.warm, 0.8, 0.13, 5).map((warm) => ({ ...m, white: { warm, pink } })));
  }
  // On a scale where equal steps look equal, from yellow to red.
  return [across(Math.log(m.gamma), 1, 0.17, 5).map((v) => ({ ...m, gamma: Math.exp(v) }))];
}

/** What each part of the board shows while matching. The last two only check the result. */
export const TARGETS = {
  red: [255, 0, 0],
  green: [0, 255, 0],
  blue: [0, 0, 255],
  white: [255, 255, 255],
  orange: [255, 128, 0],
  violet: [128, 0, 255],
  grey: [64, 64, 64],
} as const satisfies Record<string, RGB>;
export type Target = keyof typeof TARGETS;

const COLUMNS: readonly Target[] = ['red', 'green', 'blue', 'white', 'orange'];

/** Three columns of keys for each colour, then the two blocks on the right. */
export function targetAt({ byIndex }: Layout, index: number): Target {
  const k = byIndex.get(index)!;
  if (k.x >= 15) return k.row < 4 ? 'violet' : 'grey';
  return COLUMNS[Math.min(4, Math.floor((k.x + k.w / 2) / 3))];
}

const tests = new WeakMap<Layout, ReadonlyMap<number, RGB>>();
export function testColors(layout: Layout): ReadonlyMap<number, RGB> {
  const made = tests.get(layout) ?? new Map(layout.keys.map((k) => [k.index, TARGETS[targetAt(layout, k.index)]]));
  tests.set(layout, made);
  return made;
}
export const TEST_EFFECT = EFFECT_PER_KEY;
export const NO_STRIP = { mode: STRIP.off, color: 0, brightness: 0, speed: 0 };
