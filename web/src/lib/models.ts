/** The keyboards this app knows, and everything that is different between them. */

import { CODE_BADGE_MODE, CODE_BATTERY, type LayerMap } from './actions';
import type { KeyCode, StripId } from './hid/protocol';
import { F75_LAYOUT, F87_LAYOUT, F99_LAYOUT, type Layout } from './layout';

export type ModelId = 'f87pro' | 'f87' | 'f75' | 'f99';

export interface Model extends Layout {
  id: ModelId;
  name: string;
  /**
   * What it answers to `identify`: `Psd` in the OEM driver's KB.ini. The second
   * is the version that only has a cable.
   */
  codes: readonly (readonly number[])[];
  /** Steps of key brightness, off included. */
  levels: number;
  /** The light strips it has, by the place their settings are kept in, and what to call them. */
  strips: Partial<Record<StripId, string>>;
  /** Whether Fn + B turns a strip into a battery gauge. */
  gauge: boolean;
  /** The middle of its volume knob, in key units. */
  knob?: { x: number; y: number };
  /** A strip that is a slot beside the keys, its middle, in key units. The F87's are in its badge and its sides. */
  slot?: { x: number; y: number; h: number };
  /** Where its factory settings differ from the F87 Pro's: milliseconds, seconds, and 0–4. */
  settings?: { debounce: number; sleep: number; speed: number };
  /** What every key does from the factory: base, Fn, Fn2 and tap. */
  factory: readonly LayerMap[];
}

/** The same on every one of them. */
const FN_COMMON: Record<string, KeyCode> = {
  Escape: 0x07000004,
  F3: 0x0004002b,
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
  KeyQ: 0x07000019,
  KeyW: 0x07000018,
  KeyE: 0x0700001a,
  KeyG: 0x0700000a,
  MetaLeft: 0x07000001,
  ArrowLeft: 0x08040200,
  ArrowDown: 0x08030200,
  ArrowRight: 0x08040100,
  ArrowUp: 0x08030100,
};

const FN_F87: Record<string, KeyCode> = {
  ...FN_COMMON,
  F1: 0x02000070,
  F2: 0x0200006f,
  F4: 0x00040029,
  Insert: 0x08000000,
  Delete: 0x08020000,
  KeyR: 0x0700001b,
  ShiftLeft: CODE_BADGE_MODE,
  ControlLeft: 0x08040002,
  KeyZ: 0x08020002,
  AltRight: 0x08030001,
  Slash: 0x08020001,
  ShiftRight: 0x08000001,
  ControlRight: 0x08040001,
  KeyB: CODE_BATTERY,
};

const FN_F75: Record<string, KeyCode> = {
  ...FN_COMMON,
  F1: 0x02000223,
  F2: 0x0200018a,
  F4: 0x00080008,
  Delete: 0x49,
  Tab: 0x08020000,
  KeyU: 0x46,
  KeyI: 0x47,
  KeyO: 0x48,
  Backslash: 0x08000000,
  KeyB: 0x07000011,
  End: 0x4a,
  ShiftLeft: 0x08000001,
};

const FN_F99: Record<string, KeyCode> = {
  ...FN_COMMON,
  F1: 0x02000070,
  F2: 0x0200006f,
  F4: 0x00040029,
  Delete: 0x49,
  Tab: 0x08020000,
  KeyR: 0x0700001b,
  KeyU: 0x46,
  KeyI: 0x47,
  KeyO: 0x48,
  Backslash: 0x08000000,
  KeyB: CODE_BATTERY,
  Slash: 0x08020002,
  ShiftRight: CODE_BADGE_MODE,
  AltRight: 0x08030002,
  ControlRight: 0x08040002,
};

const factory = ({ keys, byCode }: Layout, fn: Record<string, KeyCode>): readonly LayerMap[] => [
  new Map(keys.map((k) => [k.index, k.base])),
  new Map(Object.entries(fn).map(([code, value]) => [byCode.get(code)!.index, value])),
  new Map(),
  new Map(),
];

const code = (...last: [number, number]) => [0x03, 0x00, 0x00, 0x00, ...last];

const F87 = { ...F87_LAYOUT, levels: 5, strips: { badge: 'Badge strip', edge: 'Side lights' }, gauge: true, factory: factory(F87_LAYOUT, FN_F87) };

export const MODELS: Record<ModelId, Model> = {
  f87pro: { ...F87, id: 'f87pro', name: 'F87 Pro', codes: [code(0x01, 0x0b), code(0x00, 0xa9)] },
  f87: { ...F87, id: 'f87', name: 'F87', codes: [code(0x00, 0x8f)], settings: { debounce: 3, sleep: 60, speed: 3 } },
  f75: {
    ...F75_LAYOUT,
    id: 'f75',
    name: 'F75',
    codes: [code(0x00, 0xcd), code(0x00, 0xe1)],
    levels: 10,
    strips: { edge: 'Light strip' },
    gauge: false,
    knob: { x: 15.52, y: 0.46 },
    slot: { x: 1.49, y: 0.49, h: 0.89 },
    factory: factory(F75_LAYOUT, FN_F75),
  },
  f99: {
    ...F99_LAYOUT,
    id: 'f99',
    name: 'F99',
    codes: [code(0x00, 0xa4), code(0x00, 0x9a)],
    levels: 5,
    strips: { badge: 'Light strip' },
    gauge: true,
    slot: { x: 15.23, y: 1.38, h: 1.55 },
    factory: factory(F99_LAYOUT, FN_F99),
  },
};

/** Best known first. */
export const MODEL_LIST: readonly Model[] = [MODELS.f75, MODELS.f87pro, MODELS.f87, MODELS.f99];
export const DEFAULT_MODEL: ModelId = 'f87pro';

/** Sold with the same USB IDs, but the app has no layout for them yet. */
const OTHERS: readonly [string, readonly number[]][] = [
  ['F99 Pro', code(0x01, 0x58)],
  ['F65', code(0x01, 0xaa)],
  ['F75 with Korean keys', code(0x01, 0x91)],
];

const answered = (is: readonly number[], says: ArrayLike<number>) => is.every((b, i) => says[i] === b);

export const MODEL_CODE_SIZE = 6;
/** Which keyboard gave this answer, or what it's called if the app can't use it. */
export function modelOf(says: ArrayLike<number>): Model | string | null {
  return MODEL_LIST.find((m) => m.codes.some((c) => answered(c, says))) ?? OTHERS.find(([, c]) => answered(c, says))?.[0] ?? null;
}

export const isModelId = (id: unknown): id is ModelId => typeof id === 'string' && id in MODELS;

/** The strips it has, in the order they're shown. */
export const stripsOf = (model: Model): readonly StripId[] => (['badge', 'edge'] as const).filter((id) => model.strips[id]);
