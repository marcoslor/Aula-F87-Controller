/** Ready-made paint for the keys, as screen colours. Nothing here is on the keyboard until it's chosen. */

import type { RGB } from './hid/protocol';
import type { Key, Layout } from './layout';

export interface Paint {
  id: string;
  name: string;
  /** Keys left out stay dark. */
  colors: ReadonlyMap<number, RGB>;
}

/** The rows, F row included, counted as if they stood close together. */
const ROWS = 6;
/** Where a key is: `u` across and `v` down, both 0–1 at its middle. */
interface Spot {
  /** Its `y` is its row, so a gap under the F row doesn't break a pattern. */
  key: Key;
  u: number;
  v: number;
}
type Brush = (s: Spot) => string | null;

const rgb = (hex: string): RGB => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as RGB;

/** A place along evenly spaced colours. */
function along(stops: readonly string[], t: number): string {
  const at = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
  const [a, b] = [rgb(stops[Math.floor(at)]), rgb(stops[Math.floor(at) + 1])];
  return a.map((v, i) => Math.round(v + (b[i] - v) * (at % 1)).toString(16).padStart(2, '0')).join('');
}

const across = (...c: string[]): Brush => ({ u }) => along(c, u);
const down = (...c: string[]): Brush => ({ v }) => along(c, (v - 1 / 12) * 1.2);
const slant = (...c: string[]): Brush => ({ u, v }) => along(c, u * 0.72 + v * 0.28);
/** From the middle, or wherever is given, outwards. */
const around = (c: string[], x = 0.42, y = 0.55, reach = 0.6): Brush => ({ u, v }) => along(c, Math.hypot(u - x, (v - y) * 0.526) / reach);
/** Solid stripes across. */
const bands = (...c: string[]): Brush => ({ u }) => c[Math.min(c.length - 1, Math.floor(u * c.length))];
const rows = (...c: string[]): Brush => ({ key }) => c[Math.floor((key.y * c.length) / ROWS)];
/** The same scatter every time. */
const chance = (key: Key, salt = 0) => {
  const n = Math.sin((key.index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return n - Math.floor(n);
};
const scatter = (...c: string[]): Brush => ({ key }) => c[Math.floor(chance(key) * c.length)];

/** The first group a key is in decides; the rest get `other`. */
const groups = (other: string | null, ...parts: [ReadonlySet<number>, string][]): Brush => ({ key }) => parts.find(([keys]) => keys.has(key.index))?.[1] ?? other;

/** Key units from a point on the board to a key's middle. */
const far = ({ key }: Spot, x: number, y: number) => Math.hypot(key.x + key.w / 2 - x, key.y + 0.5 - y);
/** How far round a point a key is, 0–1 from the left. */
const turn = ({ key }: Spot, x: number, y: number) => Math.atan2(key.y + 0.5 - y, key.x + key.w / 2 - x) / (2 * Math.PI) + 0.5;
/** Colours repeated, one step each. */
const repeat = (c: readonly (string | null)[], at: number) => c[((Math.floor(at) % c.length) + c.length) % c.length];
/** A key's middle, across, in key units. */
const mid = ({ key }: Spot) => key.x + key.w / 2;

/** Out of a hundred, how often English uses each letter. */
const USE = { E: 12.7, T: 9.1, A: 8.2, O: 7.5, I: 7, N: 6.7, S: 6.3, H: 6.1, R: 6, D: 4.3, L: 4, C: 2.8, U: 2.8, M: 2.4, W: 2.4, F: 2.2, G: 2, Y: 2, P: 1.9, B: 1.5, V: 1, K: 0.8, J: 0.2, X: 0.2, Q: 0.1, Z: 0.1 };

/** Every pattern, for the keys one keyboard has. */
function shapesFor({ keys, groups: all }: Layout): readonly [string, Brush][] {
  const { letters, numbers, fn, mods, nav, arrows, wasd } = Object.fromEntries(all.map((g): [string, ReadonlySet<number>] => [g.id, new Set(g.keys)]));
  const byCode = (...list: string[]) => new Set(keys.filter((k) => list.includes(k.code)).map((k) => k.index));
  const codes = (list: string) => byCode(...list.split(' ').map((k) => (k.length > 1 ? k : /\d/.test(k) ? `Digit${k}` : `Key${k}`)));
  const HOME = codes('F J');
  const LEFT = codes('5 T G B');
  const ESC = codes('Escape');
  const SPACE = codes('Space');
  const HEART = codes('R T U I D F G H J K V B N');
  const USED = new Map(Object.entries(USE).map(([k, n]) => [[...codes(k)][0], n]));

  return [
    ['Sunset', across('ff2d78', 'ff5a3c', 'ffb02e')],
    ['Ice', across('00e5ff', '2f7bff', '5b2dff')],
    ['Vapor', slant('ff4fd8', '9b5cff', '21d4fd')],
    ['WASD', groups(null, [wasd, 'ff2d55'])],
    ['Lagoon', slant('00ffa3', '00c2ff', '0047ff')],
    ['Ember', around(['fff1a8', 'ff8a00', 'e01e00', '5a0000'])],
    ['Rainbow', across('ff0000', 'ffb000', '40ff00', '00ffd0', '0060ff', 'c000ff', 'ff0060')],
    ['Aurora', ({ u, v }) => along(['00ff88', '00d5ff', '7a3cff', '00ff88'], (u * 1.1 + Math.sin(u * 9) * 0.12 + v * 0.35) % 1)],
    ['Typist', groups('ffffff', [mods, 'ff7a1a'], [ESC, 'ff2d2d'], [arrows, 'ff7a1a'])],
    ['Peach', down('ffd0a8', 'ff8f7a', 'ff5a8a')],
    ['Forest', slant('c8ff5a', '2fd04a', '006b3c')],
    ['Heart', groups('30000c', [HEART, 'ff1f4b'])],
    ['Deep sea', down('4de8ff', '0a6cff', '10128c')],
    ['Candy', ({ key }) => (Math.floor(key.x + key.y) % 4 < 2 ? 'ff5fb0' : 'fff0f8')],
    ['Midnight', groups('1a1fff', [letters, '7a5cff'], [ESC, 'ffffff'])],
    ['Citrus', across('d4ff00', 'ffe600', 'ff9500')],
    ['Shooter', groups(null, [wasd, 'ff3b30'], [byCode('KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyG'), 'ff9500'], [byCode('Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'), '34c759'], [byCode('ShiftLeft', 'ControlLeft', 'Space', 'Tab'), '0a84ff'], [ESC, 'ffffff'])],
    ['Lavender', slant('e8d0ff', 'b58cff', '7f5cff')],
    ['Confetti', scatter('ff2d55', 'ffcc00', '34ff7a', '00d5ff', 'b14dff')],
    ['Matrix', ({ key, v }) => along(['b6ffb0', '00ff41', '003b10'], (v + chance(key) * 0.9) / 1.9)],
    ['Rose gold', across('ffb7a0', 'ff7f8e', 'ffd6b8')],
    ['Ocean floor', around(['a8fff0', '00c8d4', '0050a0', '000b50'], 0.5, 1, 0.7)],
    ['Two hands', ({ key, u }) => (HOME.has(key.index) ? 'ffffff' : LEFT.has(key.index) || u < 0.37 ? '00c2ff' : 'ff5ac8')],
    ['Lava', ({ key, v }) => along(['3a0000', 'ff2a00', 'ffd000'], v * 0.75 + chance(key, 2) * 0.3)],
    ['Retro', bands('f94144', 'f8961e', 'f9c74f', '90be6d', '277da1')],
    ['Mint', down('eafff4', '7dffc8', '00d18f')],
    ['Night sky', ({ key }) => (chance(key, 5) > 0.82 ? 'ffffff' : along(['0a0a80', '2a0a8c'], chance(key)))],
    ['Vim', groups('10243a', [byCode('KeyH', 'KeyJ', 'KeyK', 'KeyL'), '00ff9c'], [byCode('Escape', 'KeyI', 'KeyA', 'KeyO'), 'ffb000'], [byCode('KeyW', 'KeyB', 'KeyE'), '00aaff'])],
    ['Bubblegum', slant('ff9de2', 'ff5fa2', '9ad8ff')],
    ['Amber', ({ v }) => along(['ffb000', 'ff8000'], v)],
    ['Editor', groups('4d5bff', [letters, 'f0f4ff'], [numbers, 'ffd166'], [fn, 'ef476f'], [nav, '06d6a0'], [arrows, '06d6a0'], [ESC, 'ef476f'])],
    ['Spotlight', around(['ffffff', 'ffd9a0', '40200a', '000000'], 0.4, 0.5, 0.5)],
    ['Toxic', slant('eaff00', '6bff00', '7a00ff')],
    ['Checks', ({ key }) => ((Math.round(key.x) + key.y) % 2 ? 'ffffff' : '1030ff')],
    ['Layers', rows('ff3b6b', 'ff7a3b', 'ffc53b', '4be07a', '3bb8ff', '8a5cff')],
    ['Soft white', groups('ffd9b0', [SPACE, 'ffb878'])],

    // Skies and places
    ['Dusk', down('ffc06b', 'ff5f6e', '8a2be2', '2a1070')],
    ['Galaxy', (s) => (chance(s.key, 9) > 0.9 ? 'ffffff' : along(['fff0ff', 'ff6af0', '6a1bff', '12084a'], (far(s, 8, 3) + Math.sin(turn(s, 8, 3) * 12) * 1.4) / 9))],
    ['Eclipse', (s) => along(['000000', '000000', 'fff2c0', 'ff9a1f', '5a1400', '1c0400'], far(s, 7.6, 3) / 8)],
    ['Day and night', (s) => (mid(s) < 7.7 ? (far(s, 2.6, 1.8) < 1.9 ? 'ffd400' : '39b8ff') : chance(s.key, 6.3) > 0.8 ? 'ffffff' : '1a1470')],
    ['Mountains', (s) => {
      const peak = Math.min(Math.abs(mid(s) - 4.5) * 0.75 + 1, Math.abs(mid(s) - 11) * 0.62 + 0.4);
      return s.key.y < peak ? '2a6bff' : s.key.y < peak + 1.1 ? 'ffffff' : '4a2fa8';
    }],
    ['Skyline', (s) => {
      const at = Math.floor(mid(s) / 2.04);
      const top = [3, 1, 4, 2, 1, 3, 2, 4, 2][at];
      return s.key.y < top ? along(['3a1090', 'ff3f8e', 'ff9a5a'], s.v) : (Math.floor(mid(s)) + s.key.y * 3) % 4 < 2 ? 'ffc84a' : '081026';
    }],
    ['Snowfall', ({ key }) => (key.y === 5 || chance(key, 11) > 0.74 ? 'ffffff' : '0a3cc8')],
    ['Island', (s) => (far(s, 7.4, 4.6) < 2.6 ? (far(s, 7.4, 4.6) < 1.7 ? '1fc24a' : 'ffd98a') : along(['3df5e0', '008cff', '003cc0'], (far(s, 7.4, 4.6) - 2.6) / 8))],

    // Patterns
    ['Zebra', (s) => repeat(['ffffff', null], (mid(s) + s.key.y * 0.8) / 1.3)],
    ['Tiger', (s) => (Math.sin(mid(s) * 2.1 + Math.sin(s.key.y * 1.7) * 1.5) > 0.35 ? '2a0c00' : along(['ffb020', 'ff6a00'], s.v))],
    ['Rings', (s) => repeat(['ff2d78', 'ffffff', '00b7ff', 'ffffff'], far(s, 7.6, 3) / 1.35)],
    ['Pinwheel', (s) => repeat(['ff3b30', 'ff9500', 'ffe100', '34d158', '00b8ff', '8a4dff'], turn(s, 7.6, 3) * 12)],
    ['Colour wheel', (s) => along(['ff0000', 'ffff00', '00ff00', '00ffff', '0000ff', 'ff00ff', 'ff0000'], turn(s, 7.6, 3))],
    ['Zigzag', (s) => repeat(['00e0c6', 'ff4d8d', 'ffd23f'], (s.key.y + Math.abs((mid(s) % 4) - 2)) / 1.5)],
    ['Waves', (s) => {
      const at = s.key.y + Math.sin(mid(s) * 0.75) * 0.8;
      return at < 1.4 ? '9be8ff' : at < 2.5 ? 'ffffff' : at < 4 ? '00a2ff' : '0a2ccc';
    }],
    ['Barber', (s) => repeat(['ff2035', 'ffffff', '1a4dff', 'ffffff'], (mid(s) + s.key.y * 0.9) / 1.6)],
    ['Tartan', (s) => {
      const a = Math.floor(mid(s)) % 5 < 2;
      const b = s.key.y % 3 === 1;
      return a && b ? 'ffe08a' : a ? 'e01030' : b ? '0c8a3c' : '4a0010';
    }],
    ['Blocks', ({ key }) => ['ff3b30', 'ff9500', 'ffe100', '34d158', '00c8ff', '2f5bff', 'b14dff'][Math.floor(chance({ ...key, index: Math.floor((key.x + (key.y >> 1) * 1.5) / 2.6) + (key.y >> 1) * 13 }, 7) * 7)]],
    ['Spiral', (s) => ((turn(s, 7.6, 3) * 2 + far(s, 7.6, 3) / 4.2) % 1 < 0.5 ? 'ff3df0' : '1a0a6a')],
    ['Equalizer', (s) => (5 - s.key.y < [2, 4, 5, 3, 6, 4, 2, 5, 3, 6, 5, 3, 4, 2, 1, 3, 5, 2, 4][Math.floor(mid(s))] ? ['ff2d2d', 'ff9500', 'ffe100', 'a4f000', '2fe04a', '00c853'][s.key.y] : null)],
    ['Outline', ({ key }) => (key.y === 0 || key.y === 5 || key.x === 0 || key.x + key.w > 14.9 ? '00f0ff' : '14082e')],
    ['Fairy lights', ({ key }) => (chance(key, 21) > 0.62 ? ['ff2b2b', 'ffd000', '20e060', '3a8cff', 'ff6ad5'][Math.floor(chance(key, 22) * 5)] : '04200f')],

    // Pictures
    ['Watermelon', ({ key }) => (key.y === 5 ? '12a83a' : key.y === 4 ? 'e8ffd8' : chance(key, 31) > 0.84 ? '1a0008' : 'ff2f55')],
    ['Avocado', (s) => {
      const d = far(s, 7.6, 3.2);
      return d < 1.7 ? '8a4a1a' : d < 4.4 ? 'e6f58a' : d < 6.4 ? '8ed03a' : '1c6a24';
    }],
    ['Fried egg', (s) => {
      const d = far(s, 6.6, 3) + Math.sin(turn(s, 6.6, 3) * 19) * 0.5;
      return d < 1.7 ? 'ffae00' : d < 4.3 ? 'ffffff' : '16181f';
    }],
    ['Strawberry', ({ key }) => (key.y === 0 ? '22c03c' : (Math.floor(key.x) + key.y * 2) % 4 === 0 ? 'ffe27a' : 'ff1838')],
    ['Smile', groups('1c1408', [codes('4 R 8 I D K C V B N M'), 'ffd000'])],
    ['Lightning', groups('1c1266', [codes('F6 F7 6 7 T Y G H J N H B V'), 'fff04a'])],
    ['Campfire', (s) => {
      const d = Math.abs(mid(s) - 7.4) + (5 - s.key.y) * 0.75;
      return d < 2 ? 'fff3b0' : d < 3.4 ? 'ffa200' : d < 4.8 ? 'ff3c00' : '1a0a2a';
    }],
    ['Koi', (s) => {
      const n = Math.sin(mid(s) * 0.95 + 1) + Math.sin(s.key.y * 1.5 + mid(s) * 0.4);
      return n > 0.75 ? 'ff4a12' : n < -1.35 ? '16161c' : 'fff6ee';
    }],
    ['Cherry blossom', ({ key }) => ['fff0f6', 'ffb3d1', 'ff5f9e', 'ffd3e4'][Math.floor(chance(key, 41) * 4)]],

    // Moods
    ['Neon sign', groups('00e5ff', [letters, 'ff2fd0'], [ESC, 'fff000'], [arrows, 'fff000'])],
    ['Siren', (s) => (mid(s) < 7.6 ? along(['ff0020', '5a0010'], mid(s) / 7.6) : along(['00105a', '0040ff'], (mid(s) - 7.6) / 7.6))],
    ['Halloween', groups('6a14d1', [letters, 'ff7a00'], [ESC, '5aff2a'], [SPACE, '5aff2a'], [arrows, '5aff2a'])],
    ['Peacock', slant('c8ff4a', '00d8a0', '0068d8', '6a14b8')],
    ['Mango', around(['fff04a', 'ffa01a', 'ff3a5e'], 0.4, 0.5, 0.55)],
    ['Moonlight', around(['ffffff', 'b8ccff', '4a66d8', '101a50'], 0.78, 0.1, 0.85)],

    // To type and play by
    ['Fingers', (s) => {
      const at = [codes('1 Q A Z'), codes('2 W S X'), codes('3 E D C'), codes('4 5 R T F G V B'), codes('6 7 Y U H J N M'), codes('8 I K Comma'), codes('9 O L Period'), codes('0 P Semicolon Slash')].findIndex((keys) => keys.has(s.key.index));
      return at < 0 ? null : ['ff3b5c', 'ff9a1f', 'ffe11f', '2fdc5a', '1fc8ff', '4a6bff', 'a04dff', 'ff5fd0'][at];
    }],
    ['Heat map', ({ key }) => {
      const n = USED.get(key.index);
      return n === undefined ? '081050' : along(['1030c0', '00c8b0', 'ffe100', 'ff2a00'], Math.sqrt(n / 12.7));
    }],
    ['Piano', groups('0c1030', [codes('A S D F G H J K L Semicolon Quote'), 'ffffff'], [codes('W E T Y U O P'), 'ff3d8a'])],
    ['Brackets', groups('1a2a6a', [codes('BracketLeft BracketRight 9 0 Semicolon Quote Comma Period Slash Backslash Minus Equal'), 'ffb300'], [codes('Tab Enter Backspace'), '00e08a'])],
    ['Spells', groups(null, [codes('Q W E R'), '00e0ff'], [codes('D F'), 'ffe100'], [codes('1 2 3 4 5 6'), 'b04dff'], [codes('B Space'), '2fe06a'])],
  ];
}

const made = new WeakMap<Layout, readonly Paint[]>();
/** All of them, on one keyboard's keys. */
export function paintsOf(layout: Layout): readonly Paint[] {
  const kept = made.get(layout);
  if (kept) return kept;
  const paints = shapesFor(layout).map(([name, brush]) => ({
    id: name.toLowerCase().replaceAll(' ', '-'),
    name,
    colors: new Map(
      layout.keys.flatMap((key): [number, RGB][] => {
        const c = brush({ key: { ...key, y: key.row }, u: (key.x + key.w / 2) / layout.width, v: (key.row + 0.5) / ROWS });
        return c && c !== '000000' ? [[key.index, rgb(c)]] : [];
      }),
    ),
  }));
  made.set(layout, paints);
  return paints;
}
