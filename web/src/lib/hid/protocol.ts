/**
 * How AULA's keyboards talk.
 *
 * Every layout in this file comes from the OEM driver (OemDrv.exe) and is
 * checked byte for byte against USB captures of it: see protocol.test.ts and
 * docs/PROTOCOL.md. Nothing here touches a device.
 */

export type RGB = readonly [number, number, number];

/** Commands. A read is the matching write with bit 6 set (0x04 → 0x44). */
export const CMD = {
  setMatrix: 0x01,
  setKeyColors: 0x02,
  setMacros: 0x03,
  setConfig: 0x04,
  /** Which model it is. Answered like a read, though its number doesn't look like one. */
  identify: 0x05,
  ping: 0x07,
  setPalette: 0x09,
  /** Host → device: select onboard profile. Device → host: notification. */
  notify: 0x0a,
  getMatrix: 0x41,
  getKeyColors: 0x42,
  getMacros: 0x43,
  getConfig: 0x44,
  getPalette: 0x49,
  /** The OEM driver asks this for the profile. This keyboard answers with its battery. */
  getBattery: 0x4a,
} as const;

export const CONFIG_SIZE = 128;
export const PALETTE_SIZE = 512;
export const MATRIX_SIZE = 512;
export const KEY_COLORS_SIZE = 384;
export const MACRO_BLOCK_SIZE = 512;
export const MACRO_MAX_SIZE = 4096;

// ── Wireless framing (2.4 GHz dongle, report 0x13, 20 bytes) ────────────────

export const WIRELESS_REPORT_ID = 0x13;
export const FRAME_SIZE = 20;
export const FRAME_DATA = 14;

/** `13 cmd count index (arg<<4 | len) data[14] checksum` */
export function buildFrame(
  cmd: number,
  count: number,
  index: number,
  arg: number,
  data: ArrayLike<number> = [],
): Uint8Array {
  const f = new Uint8Array(FRAME_SIZE);
  f[0] = WIRELESS_REPORT_ID;
  f[1] = cmd;
  f[2] = count;
  f[3] = index;
  f[4] = ((arg & 0x0f) << 4) | (data.length & 0x0f);
  f.set(data, 5);
  f[19] = checksum(f);
  return f;
}

export function checksum(frame: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < FRAME_SIZE - 1; i++) sum += frame[i];
  return sum & 0xff;
}

export function packetCount(size: number): number {
  return Math.ceil(size / FRAME_DATA);
}

/** Splits a block into the frames the OEM driver sends for it. */
export function packetize(cmd: number, arg: number, block: Uint8Array): Uint8Array[] {
  const count = packetCount(block.length);
  return Array.from({ length: count }, (_, i) =>
    buildFrame(cmd, count, i, arg, block.subarray(i * FRAME_DATA, (i + 1) * FRAME_DATA)),
  );
}

export interface ParsedFrame {
  cmd: number;
  count: number;
  /** Set by the keyboard in an echo when the frame it got was corrupt. */
  rejected: boolean;
  index: number;
  arg: number;
  data: Uint8Array;
}

/** Returns null for anything that is not an intact 0x13 frame. */
export function parseFrame(f: Uint8Array): ParsedFrame | null {
  if (f.length < FRAME_SIZE || f[0] !== WIRELESS_REPORT_ID || checksum(f) !== f[19]) return null;
  const len = Math.min(f[4] & 0x0f, FRAME_DATA);
  return {
    cmd: f[1],
    count: f[2] & 0x7f,
    rejected: (f[2] & 0x80) !== 0,
    index: f[3],
    arg: f[4] >> 4,
    data: f.slice(5, 5 + len),
  };
}

/**
 * Collects a multi-packet reply by packet index.
 *
 * The dongle sometimes repeats a packet. The OEM driver appends whatever
 * arrives, so one repeat shifts the rest of its config by 14 bytes, and it then
 * writes that back: this is the "fell back to rainbow" bug in our captures.
 *
 * The sender decides how many packets there are. The keyboard leaves the unused
 * end of the larger blocks out, so a reply can be shorter than what we write.
 */
export class Reassembler {
  private parts: (Uint8Array | null)[] = [];

  constructor(
    private readonly cmd: number,
    private readonly size: number,
    private readonly arg = 0,
  ) {}

  push(f: ParsedFrame): void {
    if (f.cmd !== this.cmd || f.arg !== this.arg) return;
    if (!this.parts.length && f.count <= packetCount(this.size)) this.parts = new Array(f.count).fill(null);
    if (f.count !== this.parts.length) return;
    if (f.index >= this.parts.length) return;
    this.parts[f.index] = f.data;
  }

  get done(): boolean {
    return this.parts.length > 0 && this.parts.every((p) => p !== null);
  }

  get received(): number {
    return this.parts.filter((p) => p !== null).length;
  }

  /** What did arrive, laid over `block`. */
  over(block: Uint8Array): Uint8Array {
    const out = Uint8Array.from(block);
    this.parts.forEach((p, i) => p && out.set(p.subarray(0, Math.max(0, out.length - i * FRAME_DATA)), i * FRAME_DATA));
    return out;
  }

  /** Nothing that arrived is any different from the first `used` bytes of `block`. */
  agrees(block: Uint8Array, used: number): boolean {
    const seen = this.over(block);
    return this.received > 0 && block.subarray(0, used).every((b, i) => b === seen[i]);
  }

  result(): Uint8Array {
    const out = new Uint8Array(Math.min(this.size, this.parts.length * FRAME_DATA));
    this.parts.forEach((p, i) => p && out.set(p.subarray(0, this.size - i * FRAME_DATA), i * FRAME_DATA));
    return out;
  }
}

// ── Wired framing (USB-C, feature report 0x06, 520 bytes) ───────────────────

export const WIRED_REPORT_ID = 0x06;
export const WIRED_REPORT_SIZE = 520;
const WIRED_DATA = 512;

/** The wired interface numbers its commands differently. */
const WIRED_CMD: Record<number, number> = {
  [CMD.setMatrix]: 0x03,
  [CMD.setConfig]: 0x04,
  [CMD.setMacros]: 0x05,
  [CMD.setKeyColors]: 0x06,
  [CMD.setPalette]: 0x0a,
};

/** Maps a wireless command to its wired number. Wired reads set bit 7. */
export function wiredCommand(cmd: number): number {
  if (cmd === CMD.identify) return 0x82;
  const read = (cmd & 0x40) !== 0;
  const base = WIRED_CMD[cmd & ~0x40];
  if (base === undefined) throw new Error(`No wired equivalent for command 0x${cmd.toString(16)}`);
  return read ? base | 0x80 : base;
}

/** Report body (without the report ID) for one ≤512-byte block. */
export function buildWiredReport(cmd: number, arg: number, block: Uint8Array | null, size = 0): Uint8Array {
  const len = block?.length ?? size;
  const r = new Uint8Array(WIRED_REPORT_SIZE - 1);
  r[0] = wiredCommand(cmd);
  r[1] = arg;
  r[3] = 1;
  r[4] = 0;
  r[5] = len & 0xff;
  r[6] = len >> 8;
  if (block) r.set(block.subarray(0, WIRED_DATA), 7);
  return r;
}

// ── Trailer ─────────────────────────────────────────────────────────────────

function sealed(block: Uint8Array, at: number): boolean {
  return block[at] === 0x5a && block[at + 1] === 0xa5;
}

function seal(block: Uint8Array, at: number): void {
  block[at] = 0x5a;
  block[at + 1] = 0xa5;
}

/**
 * A block as the keyboard returns it, made whole again: it leaves out the
 * unused end and the trailer. Null if anything we use is missing.
 */
export function complete(reply: Uint8Array, size: number, used: number, trailer: number | null): Uint8Array | null {
  if (reply.length >= size) return trailer === null || sealed(reply, trailer) ? reply : null;
  if (reply.length < used) return null;
  const block = new Uint8Array(size);
  block.set(reply);
  if (trailer !== null) seal(block, trailer);
  return block;
}

// ── Config block (128 bytes) ────────────────────────────────────────────────

const CFG = {
  debounce: 0x03,
  perKey: 0x09,
  effect: 0x0a,
  colorGroup: 0x0b,
  /** Two light strips, four bytes each: mode, colour, brightness, speed. */
  strips: { edge: 0x12, badge: 0x1c },
  tapTime: 0x16,
  sleep: 0x18,
  effects: 0x3a,
  /** Brightness of the per-key colours: one byte for each colour group. */
  paintBrightness: 0x75,
  trailer: 0x7e,
} as const;

export const EFFECT_OFF = 0;
export const EFFECT_PER_KEY = 0x15;
/** Colour slot value that makes an effect cycle through every colour. */
export const COLORFUL = 7;
export const LEVELS = 5;
/** Some keyboards have ten steps of brightness instead of five. */
const MAX_BRIGHTNESS = 9;
export const MAX_EFFECT = 20;

export interface EffectParams {
  /** 0–4, or 0–9 on keyboards with ten steps. */
  brightness: number;
  /** 0–4 */
  speed: number;
  /** Palette slot 0–6, or COLORFUL. */
  slot: number;
  /** Runs the other way. Only Stream, Waterfall and Windmill look at it. */
  reverse?: boolean;
}

/**
 * `badge` is the strip beside the logo, which is also the battery gauge.
 * `edge` is the diffuser along the sides of the case.
 */
export type StripId = 'badge' | 'edge';

/** Strip modes, as the firmware numbers them. */
export const STRIP = { off: 0, wave: 1, cycle: 2, steady: 3, breathe: 4 } as const;
export const STRIP_SPEEDS = 3;

export interface Strip {
  /** One of STRIP. */
  mode: number;
  /** 0–6, fixed colours in the order of the default palette. Steady and breathe only. */
  color: number;
  /** 0–4, 0 is off. */
  brightness: number;
  /** 0–2 */
  speed: number;
}

/** The firmware counts the tap time in 20 ms steps. */
const TAP_UNIT = 20;
/** Flag in an effect's brightness byte. */
const REVERSE = 0x80;

/**
 * A config block. Edits are made on top of the bytes the keyboard returned, so
 * the fields we don't understand are always written back unchanged.
 */
export class Config {
  readonly bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = Uint8Array.from(bytes);
  }

  static isValid(b: Uint8Array): boolean {
    return (
      b.length === CONFIG_SIZE &&
      sealed(b, CFG.trailer) &&
      b[CFG.debounce] < LEVELS &&
      b[CFG.effect] <= EFFECT_PER_KEY
    );
  }

  clone(): Config {
    return new Config(this.bytes);
  }

  get effect(): number {
    // Reached with Fn + Insert, painted keys leave 18 in the effect byte. The flag decides.
    return this.bytes[CFG.perKey] ? EFFECT_PER_KEY : this.bytes[CFG.effect];
  }

  set effect(id: number) {
    this.bytes[CFG.effect] = id;
    this.bytes[CFG.perKey] = id === EFFECT_PER_KEY ? 1 : 0;
  }

  /** Takes over every setting this app knows from another block, and nothing else. */
  settle(from: Config): void {
    this.effect = from.effect;
    this.debounce = from.debounce;
    this.sleep = from.sleep;
    for (let id = 1; id <= MAX_EFFECT; id++) this.setEffectParams(id, from.effectParams(id));
    for (const id of ['badge', 'edge'] as const) this.setStrip(id, from.strip(id));
  }

  /** Milliseconds, 1–5. */
  get debounce(): number {
    return this.bytes[CFG.debounce] + 1;
  }

  set debounce(ms: number) {
    this.bytes[CFG.debounce] = clamp(ms, 1, LEVELS) - 1;
  }

  /** Seconds before the keyboard sleeps, 0 = never. Stored in 30 s units. */
  get sleep(): number {
    return this.bytes[CFG.sleep] * 30;
  }

  set sleep(seconds: number) {
    this.bytes[CFG.sleep] = clamp(Math.round(seconds / 30), 0, 255);
  }

  get colorGroup(): number {
    return this.bytes[CFG.colorGroup] & 0x0f;
  }

  effectParams(id: number): EffectParams {
    const at = effectOffset(id);
    const packed = this.bytes[at + 1];
    return {
      brightness: clamp(this.bytes[at] & 0x1f, 0, MAX_BRIGHTNESS),
      speed: clamp(packed >> 4, 0, 4),
      slot: packed & 0x07,
      reverse: (this.bytes[at] & REVERSE) !== 0,
    };
  }

  setEffectParams(id: number, p: EffectParams): void {
    const at = effectOffset(id);
    this.bytes[at] = clamp(p.brightness, 0, MAX_BRIGHTNESS) | (p.reverse ? REVERSE : 0);
    this.bytes[at + 1] = (clamp(p.speed, 0, 4) << 4) | (p.slot & 0x07);
  }

  strip(id: StripId): Strip {
    const [mode, color, brightness, speed] = this.bytes.subarray(CFG.strips[id]);
    return {
      mode: mode > STRIP.breathe ? STRIP.off : mode,
      color: clamp(color, 0, PALETTE_SLOTS - 1),
      brightness: clamp(brightness, 0, 4),
      speed: clamp(speed, 0, STRIP_SPEEDS - 1),
    };
  }

  setStrip(id: StripId, v: Strip): void {
    this.bytes.set([v.mode, v.color, v.brightness, v.speed], CFG.strips[id]);
  }

  /** Longest press that still counts as a tap, in ms. 0 turns the tap layer off. */
  get tapTime(): number {
    return this.bytes[CFG.tapTime] * TAP_UNIT;
  }

  set tapTime(ms: number) {
    this.bytes[CFG.tapTime] = clamp(Math.round(ms / TAP_UNIT), 0, 255);
  }

  /** Like an effect's. */
  get paintBrightness(): number {
    return clamp(this.bytes[CFG.paintBrightness + this.colorGroup], 0, MAX_BRIGHTNESS);
  }

  set paintBrightness(level: number) {
    this.bytes[CFG.paintBrightness + this.colorGroup] = clamp(level, 0, MAX_BRIGHTNESS);
  }
}

/**
 * Someone used an Fn shortcut: `fresh` is what the keyboard has now, `base` what
 * it had before. The press came last, so what it changed wins over `draft`, and
 * edits to anything else stay.
 */
export function followKeyboard(base: Config, draft: Config, fresh: Config): Config {
  const [was, mine, now] = [base.bytes, draft.bytes, fresh.bytes];
  // These bytes only make sense together: which effect, and whether it is per-key.
  const effect: number[] = [CFG.perKey, CFG.effect, CFG.colorGroup];
  const switched = effect.some((i) => was[i] !== now[i]);
  return new Config(
    mine.map((v, i) => {
      if (effect.includes(i)) return switched ? now[i] : v;
      // Each half of these is its own setting, such as speed and colour.
      const halves = i >= CFG.effects && i < CFG.paintBrightness ? [0xf0, 0x0f] : [0xff];
      return halves.reduce((n, half) => n | ((was[i] ^ now[i]) & half ? now[i] & half : v & half), 0);
    }),
  );
}

function effectOffset(id: number): number {
  if (id < 1 || id > MAX_EFFECT) throw new RangeError(`Effect ${id} has no parameters`);
  return CFG.effects + (id - 1) * 2;
}

/** The block the OEM "Reset" button writes (captures/…/05-reset). */
export function factoryConfig(): Config {
  return new Config(
    hexToBytes(
      '000303010000040407000b2000000100' +
        '00000100020100ff0a00000001000401' +
        '00'.repeat(24) +
        'ffff' +
        '0447'.repeat(16) +
        '0437'.repeat(4) +
        '07470747' +
        '0744'.repeat(7) +
        '04'.repeat(10) +
        '5aa5',
    ),
  );
}

// ── Palette (512 bytes): 7 colours for each effect ──────────────────────────

export const PALETTE_SLOTS = 7;
export const PALETTE_TRAILER = 0x1fa;

export const DEFAULT_PALETTE: readonly RGB[] = [
  [255, 0, 0],
  [0, 255, 0],
  [0, 0, 255],
  [255, 255, 0],
  [255, 0, 255],
  [0, 255, 255],
  [255, 255, 255],
];

export class Palette {
  readonly bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = Uint8Array.from(bytes);
  }

  static isValid(b: Uint8Array): boolean {
    return b.length === PALETTE_SIZE && sealed(b, PALETTE_TRAILER);
  }

  static factory(): Palette {
    const p = new Palette(new Uint8Array(PALETTE_SIZE));
    for (let effect = 1; effect <= 13; effect++) {
      DEFAULT_PALETTE.forEach((c, slot) => p.set(effect, slot, c));
    }
    seal(p.bytes, PALETTE_TRAILER);
    return p;
  }

  clone(): Palette {
    return new Palette(this.bytes);
  }

  get(effect: number, slot: number): RGB {
    const at = paletteOffset(effect, slot);
    return [this.bytes[at], this.bytes[at + 1], this.bytes[at + 2]];
  }

  set(effect: number, slot: number, c: RGB): void {
    this.bytes.set(c, paletteOffset(effect, slot));
  }
}

function paletteOffset(effect: number, slot: number): number {
  return effect * PALETTE_SLOTS * 3 + slot * 3;
}

// ── Per-key colours (384 bytes): R, G and B planes of 126 ───────────────────

export const PLANE = 126;

export function encodeKeyColors(colors: ReadonlyMap<number, RGB>): Uint8Array {
  const out = new Uint8Array(KEY_COLORS_SIZE);
  for (const [index, [r, g, b]] of colors) {
    if (index < 0 || index >= PLANE) continue;
    out[index] = r;
    out[PLANE + index] = g;
    out[PLANE * 2 + index] = b;
  }
  return out;
}

export function decodeKeyColors(block: Uint8Array, indices: Iterable<number>): Map<number, RGB> {
  const out = new Map<number, RGB>();
  for (const i of indices) out.set(i, [block[i], block[PLANE + i], block[PLANE * 2 + i]]);
  return out;
}

// ── Key matrix (512 bytes): 4 bytes per key ─────────────────────────────────

/** A key's 4-byte assignment, big-endian, as written in the OEM KB.ini. */
export type KeyCode = number;

export const MATRIX_KEYS = 127;
export const MATRIX_TRAILER = 0x1fe;

export function encodeMatrix(keys: ReadonlyMap<number, KeyCode>): Uint8Array {
  const out = new Uint8Array(MATRIX_SIZE);
  const view = new DataView(out.buffer);
  for (const [index, code] of keys) {
    if (index >= 0 && index < MATRIX_KEYS) view.setUint32(index * 4, code >>> 0);
  }
  seal(out, MATRIX_TRAILER);
  return out;
}

export function isValidMatrix(b: Uint8Array): boolean {
  return b.length === MATRIX_SIZE && sealed(b, MATRIX_TRAILER);
}

/** Returns only the keys that have an assignment. */
export function decodeMatrix(block: Uint8Array): Map<number, KeyCode> {
  const view = new DataView(block.buffer, block.byteOffset, block.byteLength);
  const out = new Map<number, KeyCode>();
  for (let i = 0; i < MATRIX_KEYS; i++) {
    const code = view.getUint32(i * 4);
    if (code !== 0) out.set(i, code);
  }
  return out;
}

// ── Macros ──────────────────────────────────────────────────────────────────

export type MacroEventType = 'key' | 'button' | 'moveX' | 'moveY' | 'wheel';

export interface MacroEvent {
  type: MacroEventType;
  /** HID usage for keys, bit mask for buttons, signed distance otherwise. */
  code: number;
  /** Only keys and buttons can be released. */
  release?: boolean;
  /** Milliseconds to wait after this event. */
  delay: number;
}

export interface Macro {
  name: string;
  events: MacroEvent[];
}

const MACRO_TYPES: readonly MacroEventType[] = ['key', 'button', 'moveX', 'moveY', 'wheel'];
export const MACRO_MAX_DELAY = 0xfffff;
export const MACRO_NAME_CHARS = 30;

export function encodeMacros(macros: readonly Macro[]): Uint8Array {
  const bodies = macros.map(encodeMacro);
  const directory = macros.length * 4;
  const total = bodies.reduce((n, b) => n + b.length, directory);
  if (total > MACRO_MAX_SIZE) {
    throw new RangeError(`Macros need ${total} bytes, the keyboard holds ${MACRO_MAX_SIZE}`);
  }
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  let at = directory;
  bodies.forEach((body, i) => {
    view.setUint16(i * 4, at, true);
    view.setUint16(i * 4 + 2, body.length, true);
    out.set(body, at);
    at += body.length;
  });
  return out;
}

/** Bytes in use, according to the directory in the first block. Null if it makes no sense. */
export function macrosLength(first: Uint8Array): number | null {
  const view = new DataView(first.buffer, first.byteOffset, first.byteLength);
  const directory = view.getUint16(0, true);
  if (directory === 0) return 0;
  if (directory % 4 || directory > first.length) return null;
  let end = directory;
  for (let at = 0; at < directory; at += 4) {
    if (view.getUint16(at, true) !== end) return null;
    end += view.getUint16(at + 2, true);
  }
  return end <= MACRO_MAX_SIZE ? end : null;
}

/** The reverse of `encodeMacros`. Null if the data is damaged. */
export function decodeMacros(b: Uint8Array): Macro[] | null {
  const length = b.length ? macrosLength(b.subarray(0, MACRO_BLOCK_SIZE)) : 0;
  if (length === null || length > b.length) return null;
  if (length === 0) return [];
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const macros: Macro[] = [];
  for (let i = 0; i < view.getUint16(0, true); i += 4) {
    const at = view.getUint16(i, true);
    const end = at + view.getUint16(i + 2, true);
    const events = at + 1 + b[at];
    if (b[at] % 2 || events > end || (end - events) % 4) return null;
    let name = '';
    for (let c = at + 1; c < events; c += 2) name += String.fromCharCode(view.getUint16(c, true));
    const macro: Macro = { name, events: [] };
    for (let e = events; e < end; e += 4) {
      const type = MACRO_TYPES[((b[e] >> 4) & 7) - 1];
      if (!type) return null;
      const signed = type !== 'key' && type !== 'button';
      macro.events.push({
        type,
        code: signed ? view.getInt8(e + 3) : b[e + 3],
        ...(b[e] & 0x80 && { release: true }),
        delay: ((b[e] & 0x0f) << 16) | (b[e + 1] << 8) | b[e + 2],
      });
    }
    macros.push(macro);
  }
  return macros;
}

function encodeMacro(m: Macro): Uint8Array {
  const name = m.name.slice(0, MACRO_NAME_CHARS);
  const out = new Uint8Array(1 + name.length * 2 + m.events.length * 4);
  out[0] = name.length * 2;
  for (let i = 0; i < name.length; i++) {
    const c = name.charCodeAt(i);
    out[1 + i * 2] = c & 0xff;
    out[2 + i * 2] = c >> 8;
  }
  m.events.forEach((e, i) => {
    const delay = clamp(Math.round(e.delay), 0, MACRO_MAX_DELAY);
    const type = MACRO_TYPES.indexOf(e.type) + 1;
    const release = e.release && type <= 2 ? 0x80 : 0;
    const at = 1 + name.length * 2 + i * 4;
    out[at] = release | (type << 4) | (delay >> 16);
    out[at + 1] = (delay >> 8) & 0xff;
    out[at + 2] = delay & 0xff;
    out[at + 3] = e.code & 0xff;
  });
  return out;
}

/** Bytes these macros take on the keyboard. */
export function macrosSize(macros: readonly Macro[]): number {
  return macros.reduce((n, m) => n + 5 + Math.min(m.name.length, MACRO_NAME_CHARS) * 2 + m.events.length * 4, 0);
}

// ── Notifications ───────────────────────────────────────────────────────────

export type Notification =
  | { type: 'online' }
  /** Asleep, or talking to another device. */
  | { type: 'offline' }
  | { type: 'battery'; percent: number }
  | { type: 'applied' }
  | { type: 'unknown'; data: Uint8Array };

/** Decodes the payload of an unsolicited 0x0A frame. */
export function parseNotification(data: Uint8Array): Notification {
  switch (data[0]) {
    case 0x02:
      return { type: data[1] ? 'online' : 'offline' };
    case 0x05:
      return { type: 'battery', percent: clamp(data[1], 0, 100) };
    case 0x07:
      return { type: 'applied' };
    default:
      return { type: 'unknown', data };
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────────

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function hexToBytes(hex: string): Uint8Array {
  return Uint8Array.from({ length: hex.length / 2 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16));
}

export function bytesToHex(b: ArrayLike<number>, sep = ''): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(sep);
}
