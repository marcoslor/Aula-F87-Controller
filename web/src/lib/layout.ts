/**
 * Where the keys are on each keyboard. All of them are US ANSI.
 *
 * `index` is the key's position in the switch matrix, which is also its LED
 * number (from the OEM KB.ini). `x` and `y` are key units from the top left,
 * measured from AULA's straight-down photos.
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
  h: number;
  /** 0 is the F row and 5 the space bar's. Rows have caps of different shapes. */
  row: number;
  tone: Tone;
  /** Printed legend: upper line, lower line, icon. */
  upper?: string;
  legend: string;
  /** What a number pad key does without Num Lock, in small print. */
  minor?: string;
  icon?: Icon;
  /** KeyboardEvent.code */
  code: string;
  /** Factory assignment on the base layer. */
  base: number;
}

export interface KeyGroup {
  id: string;
  label: string;
  keys: readonly number[];
}

export interface Layout {
  keys: readonly Key[];
  byIndex: ReadonlyMap<number, Key>;
  byCode: ReadonlyMap<string, Key>;
  width: number;
  height: number;
  groups: readonly KeyGroup[];
}

type Cell = [index: number, legend: string, code: string, base: number, w?: number, extra?: Partial<Key>];
type Cells = Cell[];
interface Block {
  row: number;
  x: number;
  y: number;
  keys: Cells;
}

const mod = (bit: number) => bit << 16;
const gap = (w: number): Cell => [-1, '', '', 0, w];
const named = (index: number, legend: string, code: string, base: number, name = legend, w = 1): Cell => [index, legend, code, base, w, { tone: 'mod', name }];
const fn = (n: number, index: number, tone: Tone = 'alpha'): Cell => [index, `F${n}`, `F${n}`, 0x39 + n, 1, { tone }];
const sym = (index: number, lower: string, upper: string, code: string, hid: number, w = 1): Cell => [index, lower, code, hid, w, { upper }];
const letters = (chars: string, first: number): Cells => [...chars].map((c, i) => [first + i * 6, c, `Key${c}`, 4 + c.charCodeAt(0) - 65]);
const arrow = (index: number, icon: 'up' | 'down' | 'left' | 'right', hid: number): Cell => {
  const name = icon[0].toUpperCase() + icon.slice(1);
  return [index, '', `Arrow${name}`, hid, 1, { tone: 'accent', icon, name }];
};
const pad = (index: number, legend: string, code: string, hid: number, name: string, extra: Partial<Key> = {}): Cell => [index, legend, `Numpad${code}`, hid, 1, { name: `Numpad ${name}`, ...extra }];

/** The main block, from the number row to the letters above the space bar, is the same on all of them. */
const NUMBERS: Cells = [
  sym(1, '`', '~', 'Backquote', 0x35),
  ...[...'!@#$%^&*()'].map((upper, i) => sym(7 + i * 6, String((i + 1) % 10), upper, `Digit${(i + 1) % 10}`, 0x1e + i)),
  sym(67, '-', '_', 'Minus', 0x2d),
  sym(73, '=', '+', 'Equal', 0x2e),
  [79, 'Backspace', 'Backspace', 0x2a, 2, { tone: 'mod', icon: 'backspace' }],
];
const TOP: Cells = [
  [2, 'Tab', 'Tab', 0x2b, 1.5, { tone: 'mod', icon: 'tab' }],
  ...letters('QWERTYUIOP', 8),
  sym(68, '[', '{', 'BracketLeft', 0x2f),
  sym(74, ']', '}', 'BracketRight', 0x30),
  sym(80, '\\', '|', 'Backslash', 0x31, 1.5),
];
const HOME: Cells = [
  named(3, 'Caps Lock', 'CapsLock', 0x39, 'Caps Lock', 1.75),
  ...letters('ASDFGHJKL', 9),
  sym(63, ';', ':', 'Semicolon', 0x33),
  sym(69, "'", '"', 'Quote', 0x34),
  [81, 'Enter', 'Enter', 0x28, 2.25, { tone: 'accent', icon: 'enter' }],
];
/** Ends in the right Shift, which each keyboard sizes and wires its own way. */
const bottom = (index: number, w: number): Cells => [
  [4, 'Shift', 'ShiftLeft', mod(0x02), 2.25, { tone: 'mod', icon: 'shift', name: 'Left Shift' }],
  ...letters('ZXCVBNM', 10),
  sym(52, ',', '<', 'Comma', 0x36),
  sym(58, '.', '>', 'Period', 0x37),
  sym(64, '/', '?', 'Slash', 0x38),
  [index, 'Shift', 'ShiftRight', mod(0x20), w, { tone: 'mod', icon: 'shift', name: 'Right Shift' }],
];
const CORNER: Cells = [
  named(5, 'Ctrl', 'ControlLeft', mod(0x01), 'Left Ctrl', 1.25),
  named(11, 'Win', 'MetaLeft', mod(0x08), 'Left Win', 1.25),
  named(17, 'Alt', 'AltLeft', mod(0x04), 'Left Alt', 1.25),
  [35, '', 'Space', 0x2c, 6.25, { tone: 'accent', name: 'Space' }],
];
const FN_KEY = 0x0d000000;
const rightAlt = (w: number) => named(53, 'Alt', 'AltRight', mod(0x40), 'Right Alt', w);
const fnKey = (index: number, w: number) => named(index, 'Fn', 'Fn', FN_KEY, 'Fn', w);
const rightCtrl = (index: number, w: number) => named(index, 'Ctrl', 'ControlRight', mod(0x10), 'Right Ctrl', w);
const ESC: Cell = [0, 'Esc', 'Escape', 0x29, 1, { tone: 'accent', name: 'Escape' }];
/** Twelve F keys in fours, `between` apart. The middle four match the modifiers. */
const fRow = (first: number, between: number): Cells =>
  Array.from({ length: 12 }, (_, i) => i).flatMap((i) => [...(i % 4 === 0 && i ? [gap(between)] : []), fn(i + 1, first + i * 6, i >> 2 === 1 ? 'mod' : 'alpha')]);

const home = (index: number) => named(index, 'Home', 'Home', 0x4a);
const end = (index: number) => named(index, 'End', 'End', 0x4d);
const pageUp = (index: number) => named(index, 'PgUp', 'PageUp', 0x4b, 'Page Up');
const pageDown = (index: number) => named(index, 'PgDn', 'PageDown', 0x4e, 'Page Down');
const del = (index: number) => named(index, 'Delete', 'Delete', 0x4c);

const MODIFIERS = ['Tab', 'CapsLock', 'ShiftLeft', 'ControlLeft', 'MetaLeft', 'AltLeft', 'AltRight', 'Fn', 'ContextMenu', 'ControlRight', 'ShiftRight', 'Enter', 'Backspace'];
const NAVIGATION = ['PrintScreen', 'ScrollLock', 'Pause', 'Insert', 'Home', 'PageUp', 'Delete', 'End', 'PageDown'];

function layoutOf(blocks: readonly Block[], width: number, height: number): Layout {
  const keys = blocks.flatMap(({ row, x: from, y, keys: cells }) => {
    let x = from;
    const out: Key[] = [];
    for (const [index, legend, code, base, w = 1, extra] of cells) {
      if (index >= 0) out.push({ index, id: code, name: legend, legend, code, base, x, y, w, h: 1, row, tone: 'alpha', ...extra });
      x += w;
    }
    return out;
  });
  const byCode = new Map(keys.map((k) => [k.code, k]));
  const these = (codes: readonly string[]) => codes.flatMap((c) => byCode.get(c)?.index ?? []);
  const where = (test: (k: Key) => boolean) => keys.filter(test).map((k) => k.index);
  const groups: KeyGroup[] = [
    { id: 'all', label: 'All', keys: where(() => true) },
    { id: 'letters', label: 'Letters', keys: where((k) => /^Key[A-Z]$/.test(k.code)) },
    { id: 'numbers', label: 'Numbers', keys: where((k) => k.code.startsWith('Digit')) },
    { id: 'fn', label: 'F-row', keys: where((k) => /^(Escape|F\d+)$/.test(k.code)) },
    { id: 'mods', label: 'Modifiers', keys: these(MODIFIERS) },
    { id: 'nav', label: 'Navigation', keys: these(NAVIGATION) },
    { id: 'pad', label: 'Number pad', keys: where((k) => /^Num(pad|Lock)/.test(k.code)) },
    { id: 'arrows', label: 'Arrows', keys: these(['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']) },
    { id: 'wasd', label: 'WASD', keys: these(['KeyW', 'KeyA', 'KeyS', 'KeyD']) },
  ];
  return { keys, byIndex: new Map(keys.map((k) => [k.index, k])), byCode, width, height, groups: groups.filter((g) => g.keys.length) };
}

/** F87 and F87 Pro: 87 keys, with a badge under Page Down. */
export const F87_LAYOUT = layoutOf(
  [
    { row: 0, x: 0, y: 0, keys: [ESC, gap(1), ...fRow(12, 0.5)] },
    {
      row: 0,
      x: 15.25,
      y: 0,
      keys: [named(84, 'Print', 'PrintScreen', 0x46, 'Print Screen'), named(90, 'Scroll', 'ScrollLock', 0x47, 'Scroll Lock'), named(96, 'Pause', 'Pause', 0x48)],
    },
    { row: 1, x: 0, y: 1, keys: NUMBERS },
    { row: 1, x: 15.25, y: 1, keys: [named(85, 'Insert', 'Insert', 0x49), home(91), pageUp(97)] },
    { row: 2, x: 0, y: 2, keys: TOP },
    { row: 2, x: 15.25, y: 2, keys: [del(86), end(92), pageDown(98)] },
    { row: 3, x: 0, y: 3, keys: HOME },
    { row: 4, x: 0, y: 4, keys: bottom(82, 2.75) },
    { row: 4, x: 16.25, y: 4, keys: [arrow(94, 'up', 0x52)] },
    { row: 5, x: 0, y: 5, keys: [...CORNER, rightAlt(1.25), fnKey(59, 1.25), named(65, 'Super', 'ContextMenu', 0x65, 'Super (menu)', 1.25), rightCtrl(83, 1.25)] },
    { row: 5, x: 15.25, y: 5, keys: [arrow(89, 'left', 0x50), arrow(95, 'down', 0x51), arrow(101, 'right', 0x4f)] },
  ],
  18.25,
  6,
);

const F75_ROWS = 1.33;
/** F75: 80 keys and a knob. Its F row stands apart from the rest. */
export const F75_LAYOUT = layoutOf(
  [
    { row: 0, x: 0, y: 0, keys: [ESC, gap(1), ...fRow(12, 0.31)] },
    { row: 1, x: 0, y: F75_ROWS, keys: [...NUMBERS, del(85)] },
    { row: 2, x: 0, y: F75_ROWS + 1, keys: [...TOP, pageUp(86)] },
    { row: 3, x: 0, y: F75_ROWS + 2, keys: [...HOME, pageDown(87)] },
    { row: 4, x: 0, y: F75_ROWS + 3, keys: [...bottom(70, 1.75), arrow(82, 'up', 0x52), end(88)] },
    { row: 5, x: 0, y: F75_ROWS + 4, keys: [...CORNER, fnKey(53, 1.25), rightCtrl(59, 1.25), gap(0.5), arrow(77, 'left', 0x50), arrow(83, 'down', 0x51), arrow(89, 'right', 0x4f)] },
  ],
  16,
  F75_ROWS + 5,
);

const F99_ROWS = 1.35;
const F99_PAD = 15.45;
/** The arrows stand a little lower than the row they're in. */
const F99_DROP = 0.14;
/** F99: 99 keys, with a number pad. */
export const F99_LAYOUT = layoutOf(
  [
    { row: 0, x: 0, y: 0, keys: [ESC, gap(0.26), ...fRow(6, 0.24), gap(0.26), del(78)] },
    { row: 0, x: F99_PAD, y: 0, keys: [home(90), end(96), pageUp(102), pageDown(108)] },
    { row: 1, x: 0, y: F99_ROWS, keys: NUMBERS },
    {
      row: 1,
      x: F99_PAD,
      y: F99_ROWS,
      keys: [
        named(91, 'Lock', 'NumLock', 0x53, 'Num Lock'),
        pad(97, '÷', 'Divide', 0x54, '÷', { tone: 'mod' }),
        pad(103, '×', 'Multiply', 0x55, '×', { tone: 'mod' }),
        pad(109, '–', 'Subtract', 0x56, '−', { tone: 'mod' }),
      ],
    },
    { row: 2, x: 0, y: F99_ROWS + 1, keys: TOP },
    {
      row: 2,
      x: F99_PAD,
      y: F99_ROWS + 1,
      keys: [
        pad(92, '7', '7', 0x5f, '7', { minor: 'Home' }),
        pad(98, '8', '8', 0x60, '8', { minor: '↑' }),
        pad(104, '9', '9', 0x61, '9', { minor: 'PgUp' }),
        pad(110, '+', 'Add', 0x57, '+', { tone: 'mod', h: 2 }),
      ],
    },
    { row: 3, x: 0, y: F99_ROWS + 2, keys: HOME },
    {
      row: 3,
      x: F99_PAD,
      y: F99_ROWS + 2,
      keys: [pad(93, '4', '4', 0x5c, '4', { minor: '←' }), pad(99, '5', '5', 0x5d, '5'), pad(105, '6', '6', 0x5e, '6', { minor: '→' })],
    },
    { row: 4, x: 0, y: F99_ROWS + 3, keys: bottom(82, 1.75) },
    { row: 4, x: 14.23, y: F99_ROWS + 3 + F99_DROP, keys: [arrow(88, 'up', 0x52)] },
    {
      row: 4,
      x: F99_PAD,
      y: F99_ROWS + 3,
      keys: [
        pad(94, '1', '1', 0x59, '1', { minor: 'End' }),
        pad(100, '2', '2', 0x5a, '2', { minor: '↓' }),
        pad(106, '3', '3', 0x5b, '3', { minor: 'PgDn' }),
        pad(112, 'Enter', 'Enter', 0x58, 'Enter', { tone: 'accent', icon: 'enter', h: 2 }),
      ],
    },
    { row: 5, x: 0, y: F99_ROWS + 4, keys: [...CORNER, rightAlt(1), fnKey(59, 1), rightCtrl(65, 1)] },
    { row: 5, x: 13.23, y: F99_ROWS + 4 + F99_DROP, keys: [arrow(83, 'left', 0x50), arrow(89, 'down', 0x51), arrow(95, 'right', 0x4f)] },
    { row: 5, x: F99_PAD + 1, y: F99_ROWS + 4, keys: [pad(101, '0', '0', 0x62, '0', { minor: 'Ins' }), pad(107, '.', 'Decimal', 0x63, '.', { minor: 'Del' })] },
  ],
  F99_PAD + 4,
  F99_ROWS + 5 + F99_DROP,
);
