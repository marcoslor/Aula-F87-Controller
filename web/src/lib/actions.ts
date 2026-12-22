/** What a key can be made to do, and how each action is stored in the matrix. */

import { KEYS, KEY_BY_CODE } from './layout';
import type { KeyCode } from './hid/protocol';

export const LAYERS = [
  { id: 0, name: 'Base', hint: 'What keys do normally' },
  { id: 1, name: 'Fn', hint: 'While Fn is held' },
  { id: 2, name: 'Fn2', hint: 'While a key set to Fn2 is held' },
  { id: 3, name: 'Tap', hint: 'When a key is tapped instead of held' },
] as const;

export type LayerId = 0 | 1 | 2 | 3;

export interface Action {
  code: KeyCode;
  name: string;
  /** Fits on a keycap. */
  cap: string;
}

export interface ActionGroup {
  id: string;
  name: string;
  actions: Action[];
}

export const MODS = [
  { bit: 0x01, name: 'Ctrl', code: 'ControlLeft' },
  { bit: 0x02, name: 'Shift', code: 'ShiftLeft' },
  { bit: 0x04, name: 'Alt', code: 'AltLeft' },
  { bit: 0x08, name: 'Win', code: 'MetaLeft' },
  { bit: 0x10, name: 'Right Ctrl', code: 'ControlRight' },
  { bit: 0x20, name: 'Right Shift', code: 'ShiftRight' },
  { bit: 0x40, name: 'Right Alt', code: 'AltRight' },
  { bit: 0x80, name: 'Right Win', code: 'MetaRight' },
] as const;

const a = (code: number, name: string, cap = name): Action => ({ code, name, cap });

// ── Keyboard usages ─────────────────────────────────────────────────────────

const NAMED_KEYS: Action[] = [
  a(0x29, 'Escape', 'Esc'),
  a(0x2b, 'Tab'),
  a(0x39, 'Caps Lock', 'Caps'),
  a(0x2c, 'Space'),
  a(0x28, 'Enter'),
  a(0x2a, 'Backspace', 'Bksp'),
  a(0x46, 'Print Screen', 'Print'),
  a(0x47, 'Scroll Lock', 'Scroll'),
  a(0x48, 'Pause'),
  a(0x49, 'Insert'),
  a(0x4c, 'Delete'),
  a(0x4a, 'Home'),
  a(0x4d, 'End'),
  a(0x4b, 'Page Up', 'PgUp'),
  a(0x4e, 'Page Down', 'PgDn'),
  a(0x52, 'Up', '↑'),
  a(0x51, 'Down', '↓'),
  a(0x50, 'Left', '←'),
  a(0x4f, 'Right', '→'),
  a(0x65, 'Menu'),
];

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c, i) => a(0x04 + i, c));
const DIGITS = [...'1234567890'].map((c, i) => a(0x1e + i, c));
const SYMBOLS = [
  a(0x35, '`'),
  a(0x2d, '-'),
  a(0x2e, '='),
  a(0x2f, '['),
  a(0x30, ']'),
  a(0x31, '\\'),
  a(0x33, ';'),
  a(0x34, "'"),
  a(0x36, ','),
  a(0x37, '.'),
  a(0x38, '/'),
  a(0x64, 'ISO \\ |', '\\ |'),
];
const F_KEYS = [
  ...Array.from({ length: 12 }, (_, i) => a(0x3a + i, `F${i + 1}`)),
  ...Array.from({ length: 12 }, (_, i) => a(0x68 + i, `F${i + 13}`)),
];
const NUMPAD = [
  a(0x53, 'Num Lock', 'Num'),
  a(0x54, 'Numpad /', 'N /'),
  a(0x55, 'Numpad *', 'N *'),
  a(0x56, 'Numpad -', 'N -'),
  a(0x57, 'Numpad +', 'N +'),
  a(0x58, 'Numpad Enter', 'N ↵'),
  ...[...'1234567890'].map((c, i) => a(0x59 + i, `Numpad ${c}`, `N ${c}`)),
  a(0x63, 'Numpad .', 'N .'),
];
const MOD_KEYS = MODS.map((m) => a(m.bit << 16, m.bit < 0x10 ? `Left ${m.name}` : m.name, m.name.replace('Right ', 'R ')));

const usageNames = new Map<number, Action>(
  [...NAMED_KEYS, ...LETTERS, ...DIGITS, ...SYMBOLS, ...F_KEYS, ...NUMPAD].map((x) => [x.code, x]),
);

// ── Everything else ─────────────────────────────────────────────────────────

export const FN = 0x0d000000;
export const FN2 = 0x0d010000;
/** Turns the badge strip into a battery gauge. */
export const CODE_BATTERY = 0x0700000c;
/** Next badge strip mode. From the gauge it goes back to the mode before. */
export const CODE_BADGE_MODE = 0x08000002;

export const ACTION_GROUPS: readonly ActionGroup[] = [
  { id: 'letters', name: 'Letters', actions: LETTERS },
  { id: 'digits', name: 'Numbers', actions: [...DIGITS, ...SYMBOLS] },
  { id: 'editing', name: 'Editing', actions: NAMED_KEYS },
  { id: 'fkeys', name: 'F keys', actions: F_KEYS },
  { id: 'numpad', name: 'Numpad', actions: NUMPAD },
  { id: 'mods', name: 'Modifiers', actions: [...MOD_KEYS, a(FN, 'Fn'), a(FN2, 'Fn2')] },
  {
    id: 'media',
    name: 'Media',
    actions: [
      a(0x020000cd, 'Play / pause', 'Play'),
      a(0x020000b6, 'Previous track', 'Prev'),
      a(0x020000b5, 'Next track', 'Next'),
      a(0x020000b7, 'Stop'),
      a(0x020000e2, 'Mute'),
      a(0x020000ea, 'Volume down', 'Vol −'),
      a(0x020000e9, 'Volume up', 'Vol +'),
      a(0x02000070, 'Screen brightness down', 'Bri −'),
      a(0x0200006f, 'Screen brightness up', 'Bri +'),
      a(0x02000183, 'Media player', 'Player'),
    ],
  },
  {
    id: 'mouse',
    name: 'Mouse',
    actions: [
      a(0x01010100, 'Left click', 'L click'),
      a(0x01020100, 'Right click', 'R click'),
      a(0x01030100, 'Middle click', 'M click'),
      a(0x01010200, 'Double click', '2× click'),
      a(0x01010300, 'Triple click', '3× click'),
      a(0x01050100, 'Mouse back', 'M back'),
      a(0x01040100, 'Mouse forward', 'M fwd'),
      a(0x01080000, 'Scroll up', 'Whl ↑'),
      a(0x01090000, 'Scroll down', 'Whl ↓'),
      a(0x0107ff32, 'Rapid left click', 'Rapid L'),
    ],
  },
  {
    id: 'apps',
    name: 'Apps',
    actions: [
      a(0x02000192, 'Calculator', 'Calc'),
      a(0x0200018a, 'Email', 'Mail'),
      a(0x02000194, 'File explorer', 'Files'),
      a(0x02000221, 'Search'),
      a(0x02000223, 'Browser home', 'Web'),
      a(0x02000224, 'Browser back', 'Back'),
      a(0x02000225, 'Browser forward', 'Fwd'),
      a(0x02000227, 'Browser refresh', 'Refresh'),
      a(0x02000226, 'Browser stop', 'Stop'),
      a(0x0200022a, 'Favourites', 'Favs'),
    ],
  },
  {
    id: 'shortcuts',
    name: 'Shortcuts',
    actions: [
      a(0x00010006, 'Copy'),
      a(0x00010019, 'Paste'),
      a(0x0001001b, 'Cut'),
      a(0x0001001d, 'Undo'),
      a(0x00010016, 'Save'),
      a(0x00010004, 'Select all', 'Sel all'),
      a(0x0004002b, 'Switch window', 'Alt Tab'),
      a(0x00040029, 'Cycle windows', 'Alt Esc'),
      a(0x0004003d, 'Close window', 'Close'),
      a(0x00080007, 'Show desktop', 'Desktop'),
      a(0x0008000f, 'Lock computer', 'Lock'),
      a(0x00080015, 'Run…', 'Run'),
      a(0x0005004c, 'Ctrl + Alt + Delete', 'C-A-Del'),
      a(0x0001002e, 'Zoom in', 'Zoom +'),
      a(0x0001002d, 'Zoom out', 'Zoom −'),
    ],
  },
  {
    id: 'lighting',
    name: 'Lighting',
    actions: [
      a(0x08000000, 'Next effect', 'Effect'),
      a(0x08020000, 'Next colour', 'Colour'),
      a(0x08030100, 'Brighter', 'Light +'),
      a(0x08030200, 'Dimmer', 'Light −'),
      a(0x08040100, 'Effect faster', 'Speed +'),
      a(0x08040200, 'Effect slower', 'Speed −'),
      a(0x08000001, 'Side lights: next mode', 'Sides'),
      a(0x08020001, 'Side lights: next colour', 'Side col'),
      a(0x08030001, 'Side lights: brightness', 'Side bri'),
      a(0x08040001, 'Side lights: speed', 'Side spd'),
      a(CODE_BADGE_MODE, 'Badge strip: next mode', 'Badge'),
      a(0x08020002, 'Badge strip: next colour', 'Badge col'),
      a(0x08030002, 'Badge strip: brightness', 'Badge bri'),
      a(0x08040002, 'Badge strip: speed', 'Badge spd'),
    ],
  },
  {
    id: 'board',
    name: 'Keyboard',
    actions: [
      a(0x07000008, 'Connect to 2.4 GHz', '2.4G'),
      a(0x07000005, 'Connect to Bluetooth 1', 'BT 1'),
      a(0x07000006, 'Connect to Bluetooth 2', 'BT 2'),
      a(0x07000007, 'Connect to Bluetooth 3', 'BT 3'),
      a(CODE_BATTERY, 'Show battery level', 'Battery'),
      a(0x07000001, 'Lock the Win key', 'Win lock'),
      a(0x07000002, 'Lock all keys', 'Lock all'),
      a(0x07000018, 'Windows mode', 'Windows'),
      a(0x0700001a, 'Mac mode', 'Mac'),
      a(0x0700001b, 'iOS mode', 'iOS'),
      a(0x07000019, 'Android mode', 'Android'),
      a(0x07000004, 'Factory reset (hold)', 'Reset'),
    ],
  },
];

const byCode = new Map<number, Action>();
for (const g of ACTION_GROUPS) for (const x of g.actions) if (!byCode.has(x.code)) byCode.set(x.code, x);

export const DISABLED: Action = { code: 0, name: 'Nothing', cap: '' };

// ── Macro triggers ──────────────────────────────────────────────────────────

export type MacroMode = 'count' | 'hold' | 'toggle';

const MACRO_MODES: Record<MacroMode, number> = { count: 1, hold: 2, toggle: 4 };

export interface MacroTrigger {
  macro: number;
  mode: MacroMode;
  count: number;
}

export function macroCode({ macro, mode, count }: MacroTrigger): KeyCode {
  const n = mode === 'count' ? Math.min(255, Math.max(1, count)) : 1;
  return ((0x03 << 24) | (MACRO_MODES[mode] << 16) | (n << 8) | macro) >>> 0;
}

export function parseMacroCode(code: KeyCode): MacroTrigger | null {
  if (code >>> 24 !== 0x03) return null;
  const bits = (code >> 16) & 0xff;
  const mode = (Object.keys(MACRO_MODES) as MacroMode[]).find((m) => MACRO_MODES[m] === bits) ?? 'count';
  return { macro: code & 0xff, mode, count: (code >> 8) & 0xff };
}

// ── Combos ──────────────────────────────────────────────────────────────────

/** A key pressed together with modifiers, e.g. Ctrl + Shift + T. */
export function comboCode(mods: number, usage: number): KeyCode {
  return ((mods & 0xff) << 16) | (usage & 0xff);
}

const CODE_TO_USAGE = new Map<string, number>([
  ...KEYS.filter((k) => k.base > 0 && k.base < 0x100).map((k): [string, number] => [k.code, k.base]),
  ['NumLock', 0x53],
  ['NumpadDivide', 0x54],
  ['NumpadMultiply', 0x55],
  ['NumpadSubtract', 0x56],
  ['NumpadAdd', 0x57],
  ['NumpadEnter', 0x58],
  ...[...'1234567890'].map((c, i): [string, number] => [`Numpad${c}`, 0x59 + i]),
  ['NumpadDecimal', 0x63],
  ['IntlBackslash', 0x64],
  ...Array.from({ length: 12 }, (_, i): [string, number] => [`F${i + 13}`, 0x68 + i]),
]);

/** HID usage of a KeyboardEvent.code; modifiers return E0–E7. */
export function usageOf(code: string): number | null {
  const m = MODS.findIndex((x) => x.code === code);
  if (m >= 0) return 0xe0 + m;
  return CODE_TO_USAGE.get(code) ?? null;
}

export function usageName(usage: number): string {
  if (usage >= 0xe0 && usage <= 0xe7) return MODS[usage - 0xe0].name;
  return usageNames.get(usage)?.name ?? `Key ${hex2(usage)}`;
}

/** On Fn + G from the factory. Neither the OEM app nor the manuals say what it does. */
const UNNAMED_FN_G = 0x0700000a;

// ── Describing an assignment ────────────────────────────────────────────────

export function describe(raw: KeyCode, macros: readonly { name: string }[] = []): Action {
  if (raw === 0) return DISABLED;
  // The OEM app stores its shortcuts' key in the first HID byte and everything
  // else in the second. They mean the same, so look both up as the second.
  const code = raw >>> 24 === 0 && (raw & 0xff) === 0 ? (raw & 0xff0000) | ((raw >> 8) & 0xff) : raw;
  const known = byCode.get(code);
  if (known) return known;

  if (code === UNNAMED_FN_G) return { code, name: 'Built-in function AULA doesn’t document', cap: '···' };

  const trigger = parseMacroCode(code);
  if (trigger) {
    const name = macros[trigger.macro]?.name ?? `Macro ${trigger.macro + 1}`;
    return { code, name: `Macro: ${name}`, cap: name.slice(0, 8) };
  }
  if (code >>> 24 === 0) {
    const mods = MODS.filter((m) => (code >> 16) & m.bit).map((m) => m.name);
    const keys = [code & 0xff, (code >> 8) & 0xff].filter(Boolean);
    const names = [...mods, ...keys.map(usageName)];
    const caps = [
      ...mods.map((m) => (m.startsWith('Right ') ? m[6] : m[0])),
      ...keys.map((k) => usageNames.get(k)?.cap ?? hex2(k)),
    ];
    return { code, name: names.join(' + '), cap: caps.join('-') };
  }
  return { code, name: `Unknown action ${code.toString(16).padStart(8, '0')}`, cap: '?' };
}

const hex2 = (n: number) => n.toString(16).padStart(2, '0');

// ── Factory layers ──────────────────────────────────────────────────────────

const FACTORY_FN: Record<string, KeyCode> = {
  Escape: 0x07000004,
  F1: 0x02000070,
  F2: 0x0200006f,
  F3: 0x0004002b,
  F4: 0x00040029,
  F5: 0x08030200,
  F6: 0x08030100,
  F7: 0x020000b6,
  F8: 0x020000cd,
  F9: 0x020000b5,
  F10: 0x020000e2,
  F11: 0x020000ea,
  F12: 0x020000e9,
  Backquote: 0x07000008,
  Digit1: 0x07000005,
  Digit2: 0x07000006,
  Digit3: 0x07000007,
  Insert: 0x08000000,
  Delete: 0x08020000,
  KeyQ: 0x07000019,
  KeyW: 0x07000018,
  KeyE: 0x0700001a,
  KeyR: 0x0700001b,
  KeyG: 0x0700000a,
  ShiftLeft: CODE_BADGE_MODE,
  ControlLeft: 0x08040002,
  KeyZ: 0x08020002,
  MetaLeft: 0x07000001,
  AltRight: 0x08030001,
  Slash: 0x08020001,
  ShiftRight: 0x08000001,
  ControlRight: 0x08040001,
  ArrowLeft: 0x08040200,
  ArrowDown: 0x08030200,
  ArrowRight: 0x08040100,
  ArrowUp: 0x08030100,
  KeyB: CODE_BATTERY,
};

export type LayerMap = ReadonlyMap<number, KeyCode>;

export const FACTORY_LAYERS: readonly LayerMap[] = [
  new Map(KEYS.map((k) => [k.index, k.base])),
  new Map(Object.entries(FACTORY_FN).map(([code, value]) => [KEY_BY_CODE.get(code)!.index, value])),
  new Map(),
  new Map(),
];
