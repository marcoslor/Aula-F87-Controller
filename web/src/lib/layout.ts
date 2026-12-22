/**
 * Physical layout of the F87 Pro: US ANSI, 87 keys.
 *
 * `index` is the key's position in the switch matrix, which is also its LED
 * number (from the OEM KB.ini). `x` and `y` are key units from the top left.
 */

export type Tone = 'alpha' | 'mod' | 'accent';

export type Icon = 'backspace' | 'tab' | 'enter' | 'shift' | 'up' | 'down' | 'left' | 'right';

export interface Key {
  index: number;
  id: string;
  /** Full name, for tooltips and screen readers. */
  name: string;
  x: number;
  y: number;
  w: number;
  tone: Tone;
  /** Printed legend: upper line, lower line, icon. */
  upper?: string;
  legend: string;
  icon?: Icon;
  /** KeyboardEvent.code */
  code: string;
  /** Factory assignment on the base layer. */
  base: number;
}

type Row = [index: number, id: string, code: string, base: number, w?: number, extra?: Partial<Key>][];

const key = (hid: number) => hid;
const mod = (bit: number) => bit << 16;
const gap = (w: number): [number, string, string, number, number] => [-1, '', '', 0, w];

const NAV_X = 15.25;

const ROWS: { y: number; x: number; keys: Row }[] = [
  {
    y: 0,
    x: 0,
    keys: [
      [0, 'Esc', 'Escape', key(0x29), 1, { tone: 'accent', name: 'Escape' }],
      gap(1),
      ...fn(1, 12),
      ...fn(2, 18),
      ...fn(3, 24),
      ...fn(4, 30),
      gap(0.5),
      ...fn(5, 36, 'mod'),
      ...fn(6, 42, 'mod'),
      ...fn(7, 48, 'mod'),
      ...fn(8, 54, 'mod'),
      gap(0.5),
      ...fn(9, 60),
      ...fn(10, 66),
      ...fn(11, 72),
      ...fn(12, 78),
    ],
  },
  {
    y: 0,
    x: NAV_X,
    keys: [
      [84, 'Print', 'PrintScreen', key(0x46), 1, { tone: 'mod', name: 'Print Screen' }],
      [90, 'Scroll', 'ScrollLock', key(0x47), 1, { tone: 'mod', name: 'Scroll Lock' }],
      [96, 'Pause', 'Pause', key(0x48), 1, { tone: 'mod' }],
    ],
  },
  {
    y: 1,
    x: 0,
    keys: [
      sym(1, '`', '~', 'Backquote', 0x35),
      sym(7, '1', '!', 'Digit1', 0x1e),
      sym(13, '2', '@', 'Digit2', 0x1f),
      sym(19, '3', '#', 'Digit3', 0x20),
      sym(25, '4', '$', 'Digit4', 0x21),
      sym(31, '5', '%', 'Digit5', 0x22),
      sym(37, '6', '^', 'Digit6', 0x23),
      sym(43, '7', '&', 'Digit7', 0x24),
      sym(49, '8', '*', 'Digit8', 0x25),
      sym(55, '9', '(', 'Digit9', 0x26),
      sym(61, '0', ')', 'Digit0', 0x27),
      sym(67, '-', '_', 'Minus', 0x2d),
      sym(73, '=', '+', 'Equal', 0x2e),
      [79, 'Backspace', 'Backspace', key(0x2a), 2, { tone: 'mod', icon: 'backspace' }],
    ],
  },
  {
    y: 1,
    x: NAV_X,
    keys: [
      [85, 'Insert', 'Insert', key(0x49), 1, { tone: 'mod' }],
      [91, 'Home', 'Home', key(0x4a), 1, { tone: 'mod' }],
      [97, 'PgUp', 'PageUp', key(0x4b), 1, { tone: 'mod', name: 'Page Up' }],
    ],
  },
  {
    y: 2,
    x: 0,
    keys: [
      [2, 'Tab', 'Tab', key(0x2b), 1.5, { tone: 'mod', icon: 'tab' }],
      ...letters('QWERTYUIOP', [8, 14, 20, 26, 32, 38, 44, 50, 56, 62]),
      sym(68, '[', '{', 'BracketLeft', 0x2f),
      sym(74, ']', '}', 'BracketRight', 0x30),
      sym(80, '\\', '|', 'Backslash', 0x31, 1.5),
    ],
  },
  {
    y: 2,
    x: NAV_X,
    keys: [
      [86, 'Delete', 'Delete', key(0x4c), 1, { tone: 'mod' }],
      [92, 'End', 'End', key(0x4d), 1, { tone: 'mod' }],
      [98, 'PgDn', 'PageDown', key(0x4e), 1, { tone: 'mod', name: 'Page Down' }],
    ],
  },
  {
    y: 3,
    x: 0,
    keys: [
      [3, 'Caps Lock', 'CapsLock', key(0x39), 1.75, { tone: 'mod' }],
      ...letters('ASDFGHJKL', [9, 15, 21, 27, 33, 39, 45, 51, 57]),
      sym(63, ';', ':', 'Semicolon', 0x33),
      sym(69, "'", '"', 'Quote', 0x34),
      [81, 'Enter', 'Enter', key(0x28), 2.25, { tone: 'accent', icon: 'enter' }],
    ],
  },
  {
    y: 4,
    x: 0,
    keys: [
      [4, 'Shift', 'ShiftLeft', mod(0x02), 2.25, { tone: 'mod', icon: 'shift', name: 'Left Shift' }],
      ...letters('ZXCVBNM', [10, 16, 22, 28, 34, 40, 46]),
      sym(52, ',', '<', 'Comma', 0x36),
      sym(58, '.', '>', 'Period', 0x37),
      sym(64, '/', '?', 'Slash', 0x38),
      [82, 'Shift', 'ShiftRight', mod(0x20), 2.75, { tone: 'mod', icon: 'shift', name: 'Right Shift' }],
    ],
  },
  {
    y: 4,
    x: NAV_X + 1,
    keys: [[94, '', 'ArrowUp', key(0x52), 1, { tone: 'accent', icon: 'up', name: 'Up' }]],
  },
  {
    y: 5,
    x: 0,
    keys: [
      [5, 'Ctrl', 'ControlLeft', mod(0x01), 1.25, { tone: 'mod', name: 'Left Ctrl' }],
      [11, 'Win', 'MetaLeft', mod(0x08), 1.25, { tone: 'mod', name: 'Left Win' }],
      [17, 'Alt', 'AltLeft', mod(0x04), 1.25, { tone: 'mod', name: 'Left Alt' }],
      [35, '', 'Space', key(0x2c), 6.25, { tone: 'accent', name: 'Space' }],
      [53, 'Alt', 'AltRight', mod(0x40), 1.25, { tone: 'mod', name: 'Right Alt' }],
      [59, 'Fn', 'Fn', 0x0d000000, 1.25, { tone: 'mod' }],
      [65, 'Super', 'ContextMenu', key(0x65), 1.25, { tone: 'mod', name: 'Super (menu)' }],
      [83, 'Ctrl', 'ControlRight', mod(0x10), 1.25, { tone: 'mod', name: 'Right Ctrl' }],
    ],
  },
  {
    y: 5,
    x: NAV_X,
    keys: [
      [89, '', 'ArrowLeft', key(0x50), 1, { tone: 'accent', icon: 'left', name: 'Left' }],
      [95, '', 'ArrowDown', key(0x51), 1, { tone: 'accent', icon: 'down', name: 'Down' }],
      [101, '', 'ArrowRight', key(0x4f), 1, { tone: 'accent', icon: 'right', name: 'Right' }],
    ],
  },
];

function fn(n: number, index: number, tone: Tone = 'alpha'): Row {
  return [[index, `F${n}`, `F${n}`, key(0x39 + n), 1, { tone }]];
}

function sym(index: number, lower: string, upper: string, code: string, hid: number, w = 1): Row[number] {
  return [index, lower, code, key(hid), w, { upper }];
}

function letters(chars: string, indices: number[]): Row {
  return [...chars].map((c, i) => [indices[i], c, `Key${c}`, key(4 + c.charCodeAt(0) - 65)]);
}

export const KEYS: readonly Key[] = ROWS.flatMap((row) => {
  let x = row.x;
  const out: Key[] = [];
  for (const [index, legend, code, base, w = 1, extra] of row.keys) {
    if (index >= 0) {
      out.push({ index, id: code, name: legend, legend, code, base, x, y: row.y, w, tone: 'alpha', ...extra });
    }
    x += w;
  }
  return out;
});

export const KEY_BY_INDEX: ReadonlyMap<number, Key> = new Map(KEYS.map((k) => [k.index, k]));
export const KEY_BY_CODE: ReadonlyMap<string, Key> = new Map(KEYS.map((k) => [k.code, k]));

export const BOARD_W = 18.25;
export const BOARD_H = 6;

const codes = (...list: string[]) => list.map((c) => KEY_BY_CODE.get(c)!.index);
const inRow = (y: number, from: number, to: number) =>
  KEYS.filter((k) => k.y === y && k.x >= from && k.x < to).map((k) => k.index);

export interface KeyGroup {
  id: string;
  label: string;
  keys: readonly number[];
}

export const GROUPS: readonly KeyGroup[] = [
  { id: 'all', label: 'All', keys: KEYS.map((k) => k.index) },
  { id: 'letters', label: 'Letters', keys: KEYS.filter((k) => /^Key[A-Z]$/.test(k.code)).map((k) => k.index) },
  { id: 'numbers', label: 'Numbers', keys: KEYS.filter((k) => k.code.startsWith('Digit')).map((k) => k.index) },
  { id: 'fn', label: 'F-row', keys: inRow(0, 0, 15.1) },
  { id: 'mods', label: 'Modifiers', keys: codes('Tab', 'CapsLock', 'ShiftLeft', 'ControlLeft', 'MetaLeft', 'AltLeft', 'AltRight', 'Fn', 'ContextMenu', 'ControlRight', 'ShiftRight', 'Enter', 'Backspace') },
  { id: 'nav', label: 'Navigation', keys: KEYS.filter((k) => k.x >= NAV_X && k.y < 3).map((k) => k.index) },
  { id: 'arrows', label: 'Arrows', keys: codes('ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight') },
  { id: 'wasd', label: 'WASD', keys: codes('KeyW', 'KeyA', 'KeyS', 'KeyD') },
];
