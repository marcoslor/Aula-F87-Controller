/**
 * The one-line language of the ASCII interface.
 *
 *   rain                     an effect
 *   speed 3                  one of its settings
 *   wasd red                 paint keys
 *   all blue -> pink         paint a gradient
 *   caps = esc               remap a key
 *   fn+j = down              remap it on another layer
 *   f12 = "hello"            type text (a macro)
 */

import { ACTION_GROUPS, LAYERS, MODS, comboCode, describe, macroCode, parseMacroCode, type LayerId } from '@/lib/actions';
import { EFFECTS, OFF, PER_KEY, effectInfo } from '@/lib/effects';
import { COLORFUL, EFFECT_PER_KEY, MACRO_NAME_CHARS, type KeyCode, type RGB } from '@/lib/hid/protocol';
import type { Key } from '@/lib/layout';
import { MODELS } from '@/lib/models';
import { typeText } from '@/lib/macro-text';
import { assign, editConfig, type Draft } from '@/state/draft';
import { hexToRgb, mix, rgbToHex } from '@/ui/color';

const { keys: KEYS, byIndex: KEY_BY_INDEX, width: BOARD_W, groups: GROUPS } = MODELS.f87pro;

export type Verb = 'write' | 'connect' | 'undo' | 'redo' | 'discard';

export interface Command {
  /** What it will do, in words. */
  says: string;
  /** Changes the settings. */
  edit?: (d: Draft) => Draft;
  /** Does something else. */
  verb?: Verb;
  keys?: number[];
  layer?: LayerId;
}

export interface Suggestion {
  /** The whole line, once chosen. */
  text: string;
  hint: string;
  /** Still needs more typing. */
  open?: boolean;
  color?: RGB;
}

export interface Reading {
  command: Command | null;
  /** Why it can't run, when it is more than unfinished. */
  problem?: string;
  suggestions: Suggestion[];
  keys: number[];
  layer: LayerId | null;
}

// ── Names ───────────────────────────────────────────────────────────────────

/** Everything on screen is one of the 95 printable ASCII characters. */
export function ascii(s: string): string {
  const swaps: Record<string, string> = { '−': '-', '↑': '^', '↓': 'v', '←': '<-', '→': '->', '×': 'x', '↵': 'ent', '…': '...', '·': '.', '’': "'", '☰': 'menu', '–': '-' };
  return [...s].map((c) => swaps[c] ?? c).join('').replace(/[^\x20-\x7e]/g, '?').toLowerCase().replaceAll('colour', 'color');
}

export const COLORS: Record<string, RGB> = {
  red: [255, 0, 0],
  orange: [255, 90, 0],
  amber: [255, 170, 0],
  yellow: [255, 230, 0],
  lime: [140, 255, 0],
  green: [0, 255, 0],
  mint: [0, 255, 130],
  cyan: [0, 255, 255],
  sky: [60, 170, 255],
  blue: [0, 40, 255],
  violet: [130, 0, 255],
  magenta: [255, 0, 255],
  pink: [255, 45, 130],
  white: [255, 255, 255],
  warm: [255, 160, 70],
};

const NAMES: Record<string, string> = {
  Escape: 'esc', PrintScreen: 'print', ScrollLock: 'scroll', PageUp: 'pgup', PageDown: 'pgdn', CapsLock: 'caps',
  ShiftLeft: 'lshift', ShiftRight: 'rshift', ControlLeft: 'lctrl', ControlRight: 'rctrl', MetaLeft: 'win',
  AltLeft: 'lalt', AltRight: 'ralt', Fn: 'fn', ContextMenu: 'menu', ArrowUp: 'up', ArrowDown: 'down',
  ArrowLeft: 'left', ArrowRight: 'right', Equal: 'equals', Backspace: 'backspace', Delete: 'delete',
};
const ALIASES: Record<string, string> = {
  escape: 'Escape', capslock: 'CapsLock', shift: 'ShiftLeft', ctrl: 'ControlLeft', control: 'ControlLeft', alt: 'AltLeft',
  bksp: 'Backspace', del: 'Delete', ins: 'Insert', return: 'Enter', spacebar: 'Space', minus: 'Minus', super: 'MetaLeft', prtsc: 'PrintScreen',
};

export const nameOf = (k: Key): string => NAMES[k.code] ?? k.legend.toLowerCase().replace(/^$/, k.code.toLowerCase());

const KEY_NAMES = new Map<string, number>([
  ...KEYS.map((k): [string, number] => [nameOf(k), k.index]),
  ...Object.entries(ALIASES).map(([alias, code]): [string, number] => [alias, KEYS.find((k) => k.code === code)!.index]),
]);
const GROUP_NAMES = new Map(GROUPS.map((g) => [g.id, [...g.keys]]));

/** Names a set of keys as briefly as it can. */
export function nameKeys(keys: Iterable<number>): string {
  const list = [...keys];
  const group = GROUPS.find((g) => g.keys.length === list.length && list.every((k) => g.keys.includes(k)));
  if (group) return group.id;
  return list.map((i) => nameOf(KEY_BY_INDEX.get(i)!)).join(' ');
}

/** One word to keys: a name, a group, a range like f1-f4, or a run like wasd. */
function keysOf(word: string): number[] | null {
  const one = KEY_NAMES.get(word);
  if (one !== undefined) return [one];
  const group = GROUP_NAMES.get(word);
  if (group) return group;
  const range = /^(\w+)-(\w+)$/.exec(word);
  if (range) {
    const [a, b] = [KEY_NAMES.get(range[1]), KEY_NAMES.get(range[2])];
    if (a === undefined || b === undefined) return null;
    const [from, to] = [KEY_BY_INDEX.get(a)!, KEY_BY_INDEX.get(b)!].sort((p, q) => p.x - q.x);
    return from.y === to.y ? KEYS.filter((k) => k.y === from.y && k.x >= from.x && k.x <= to.x).map((k) => k.index) : null;
  }
  const letters = [...word].map((c) => KEY_NAMES.get(c));
  return /^([a-z]+|\d+)$/.test(word) && new Set(word).size === word.length && letters.every((k) => k !== undefined) ? (letters as number[]) : null;
}

const LAYER_WORDS = new Map(LAYERS.map((l) => [l.name.toLowerCase(), l.id as LayerId]));

/** Keys, with an optional layer in front: "fn+h j k l". */
function target(words: string[]): { keys: number[]; layer: LayerId | null } | null {
  let layer: LayerId | null = null;
  const keys: number[] = [];
  for (const [i, word] of words.entries()) {
    const at = word.indexOf('+');
    let name = word;
    if (i === 0 && at > 0 && LAYER_WORDS.has(word.slice(0, at))) {
      layer = LAYER_WORDS.get(word.slice(0, at))!;
      name = word.slice(at + 1);
    }
    const found = keysOf(name);
    if (!found) return null;
    keys.push(...found);
  }
  return keys.length ? { keys: [...new Set(keys)], layer } : null;
}

function colorOf(word: string): RGB | null {
  if (COLORS[word]) return COLORS[word];
  return word.startsWith('#') ? hexToRgb(word) : null;
}

// ── Actions ─────────────────────────────────────────────────────────────────

const ACTIONS = ACTION_GROUPS.flatMap((g) => g.actions.map((a) => ({ code: a.code, name: ascii(a.name), cap: ascii(a.cap), group: g.name })));

/** "esc", "play / pause" or "ctrl+shift+t" to a key code. */
function actionOf(text: string): KeyCode | null {
  const known = ACTIONS.find((a) => a.name === text) ?? ACTIONS.find((a) => a.cap === text);
  if (known) return known.code;
  const key = KEY_NAMES.get(text);
  if (key !== undefined) return KEY_BY_INDEX.get(key)!.base;
  const parts = text.split('+').map((p) => p.trim());
  if (parts.length < 2) return null;
  let mods = 0;
  for (const p of parts.slice(0, -1)) {
    const m = MODS.find((x) => x.name.toLowerCase() === p);
    if (!m) return null;
    mods |= m.bit;
  }
  const last = parts[parts.length - 1];
  const usage = last ? actionOf(last) : null;
  return usage !== null && usage > 0 && usage < 0x100 ? comboCode(mods, usage) : null;
}

/** Keeps a text macro and puts it on keys, reusing one that types the same. */
function assignText(d: Draft, layer: LayerId, keys: number[], text: string): Draft {
  const events = typeText(text);
  const same = d.macros.findIndex((m) => JSON.stringify(m.events) === JSON.stringify(events));
  const macros = same >= 0 ? d.macros : [...d.macros, { name: text.slice(0, MACRO_NAME_CHARS), events }];
  const macro = same >= 0 ? same : d.macros.length;
  return assign({ ...d, macros }, layer, keys, macroCode({ macro, mode: 'count', count: 1 }));
}

function paint(d: Draft, keys: number[], from: RGB | null, to: RGB | null): Draft {
  const keyColors = new Map(d.keyColors);
  const xs = keys.map((i) => KEY_BY_INDEX.get(i)!).map((k) => k.x + k.w / 2);
  const [min, max] = [Math.min(...xs), Math.max(...xs)];
  keys.forEach((i, n) => {
    if (!from) keyColors.delete(i);
    else keyColors.set(i, to ? mix(from, to, max > min ? (xs[n] - min) / (max - min) : xs[n] / BOARD_W) : from);
  });
  return editConfig({ ...d, keyColors }, (c) => (c.effect = EFFECT_PER_KEY));
}

// ── Settings ────────────────────────────────────────────────────────────────

const ALL_EFFECTS = [...EFFECTS, PER_KEY, OFF];
const effectName = (id: number) => effectInfo(id).name.toLowerCase();
export const SLEEPS = [0, 60, 120, 300, 600, 900, 1800, 3600];

export function sleepText(s: number): string {
  if (!s) return 'never';
  return s % 60 ? `${s}s` : `${s / 60}m`;
}

function seconds(word: string): number | null {
  if (word === 'never') return 0;
  const m = /^(\d+)(s|m|h)?$/.exec(word);
  if (!m) return null;
  const s = Number(m[1]) * { s: 1, m: 60, h: 3600 }[(m[2] ?? 'm') as 'm'];
  return s >= 30 && s <= 7650 ? s : null;
}

const VERBS: Record<Verb, string> = {
  write: 'save everything to the keyboard',
  connect: 'choose your keyboard',
  undo: 'take back the last change',
  redo: 'put it back',
  discard: "drop everything that isn't saved",
};

// ── Reading a line ──────────────────────────────────────────────────────────

const starts = (s: string, q: string) => s.startsWith(q) || s.includes(` ${q}`);

export function read(line: string, d: Draft): Reading {
  const out: Reading = { command: null, suggestions: [], keys: [], layer: null };
  const raw = line.trimStart();
  const text = raw.trimEnd().toLowerCase();
  if (!text) return { ...out, suggestions: examples(d) };

  const eq = / =(?= |$)/.exec(raw.toLowerCase());
  if (eq) return readAssign(raw, eq.index, d, out);

  const words = text.split(/\s+/);
  const open = /\s$/.test(raw);
  const setting = readSetting(words, open, d, out);
  if (setting) return setting;

  if (words.length === 1 && !open) {
    const verb = words[0] as Verb;
    if (VERBS[verb]) return { ...out, command: { says: VERBS[verb], verb }, suggestions: [{ text: verb, hint: VERBS[verb] }] };
    const effect = ALL_EFFECTS.find((e) => e.name.toLowerCase() === text);
    if (effect) return { ...out, command: setEffect(effect.id), suggestions: effectList(text) };
  }

  const painted = readPaint(words, open, out);
  if (painted) return painted;
  const suggestions = firstWords(text);
  return { ...out, suggestions, problem: suggestions.length ? undefined : `"${words[0]}" isn't a key, an effect or a setting` };
}

function setEffect(id: number): Command {
  return { says: `${effectName(id)}: ${ascii(effectInfo(id).about)}`, edit: (d) => editConfig(d, (c) => (c.effect = id)) };
}

function effectList(q: string, prefix = ''): Suggestion[] {
  return ALL_EFFECTS.filter((e) => e.name.toLowerCase().startsWith(q)).map((e) => ({ text: prefix + e.name.toLowerCase(), hint: ascii(e.about) }));
}

function readSetting(words: string[], open: boolean, d: Draft, out: Reading): Reading | null {
  const [name, value = ''] = words;
  if (words.length === 1 && !open && !['effect', 'brightness', 'speed', 'color', 'sleep', 'debounce'].includes(name)) return null;
  if (words.length > 2) return null;
  const id = d.config.effect;
  const params = id >= 1 && id <= 20 ? d.config.effectParams(id) : null;
  const pick = (options: Suggestion[], command: Command | null, wrong: string): Reading => {
    const match = options.filter((o) => starts(o.text.slice(name.length + 1), value));
    return { ...out, command, suggestions: match.length ? match : options, problem: value && !command && !match.length ? wrong : undefined };
  };

  if (name === 'effect') {
    const e = ALL_EFFECTS.find((x) => x.name.toLowerCase() === value);
    return pick(effectList('', 'effect '), e ? setEffect(e.id) : null, `no effect called "${value}"`);
  }
  if (name === 'brightness' || name === 'speed') {
    if (!params) return { ...out, problem: `${effectName(id)} has no ${name}` };
    if (name === 'speed' && !effectInfo(id).speed) return { ...out, problem: `${effectName(id)} doesn't move, so it has no speed` };
    const n = /^[1-5]$/.test(value) ? Number(value) : null;
    const hints = name === 'speed' ? ['slowest', '', '', '', 'fastest'] : ['lowest', '', '', '', 'full'];
    return pick(
      hints.map((h, i) => ({ text: `${name} ${i + 1}`, hint: [`[${'#'.repeat(i + 1)}${'.'.repeat(4 - i)}]`, h].join(' ') })),
      n === null ? null : {
        says: `${name} ${n} of 5 for ${effectName(id)}`,
        edit: (x) => editConfig(x, (c) => c.setEffectParams(id, { ...c.effectParams(id), [name]: n - 1 })),
      },
      `${name} goes from 1 to 5`,
    );
  }
  if (name === 'color') {
    if (!params || !effectInfo(id).color) return { ...out, problem: `${effectName(id)} picks its own colors` };
    const c = colorOf(value);
    const slot = params.slot === COLORFUL ? 0 : params.slot;
    const command: Command | null =
      value === 'all'
        ? { says: `${effectName(id)} in every color`, edit: (x) => editConfig(x, (k) => k.setEffectParams(id, { ...k.effectParams(id), slot: COLORFUL })) }
        : c && {
            says: `${effectName(id)} in ${value}`,
            edit: (x) => {
              const palette = x.palette.clone();
              palette.set(id, slot, c);
              return editConfig({ ...x, palette }, (k) => k.setEffectParams(id, { ...k.effectParams(id), slot }));
            },
          };
    return pick([{ text: 'color all', hint: 'every color' }, ...colorList('color ')], command, `"${value}" isn't a color. try a name or #ff8800`);
  }
  if (name === 'sleep') {
    const s = seconds(value);
    return pick(
      SLEEPS.map((x) => ({ text: `sleep ${sleepText(x)}`, hint: x ? 'on battery, after this long idle' : 'stay awake' })),
      s === null ? null : { says: s ? `sleep after ${sleepText(s)} idle` : 'never sleep', edit: (x) => editConfig(x, (c) => (c.sleep = s)) },
      'sleep takes 30s to 127m, or never',
    );
  }
  if (name === 'debounce') {
    const ms = /^[1-5](ms)?$/.test(value) ? parseInt(value) : null;
    return pick(
      [1, 2, 3, 4, 5].map((n) => ({ text: `debounce ${n}`, hint: n === 1 ? 'fastest' : n === 5 ? 'if a key types twice' : `${n} ms` })),
      ms === null ? null : { says: `ignore switch bounce for ${ms} ms`, edit: (x) => editConfig(x, (c) => (c.debounce = ms)) },
      'debounce goes from 1 to 5 ms',
    );
  }
  return null;
}

function colorList(prefix: string): Suggestion[] {
  return Object.entries(COLORS).map(([name, color]) => ({ text: prefix + name, hint: rgbToHex(color).toLowerCase(), color }));
}

function readPaint(words: string[], open: boolean, out: Reading): Reading | null {
  // Keys come first. "red" could also mean r, e and d, but after a key it's a color.
  let n = words.findIndex((w, i) => i > 0 && (w === 'off' || colorOf(w)));
  if (n < 0) n = words.length;
  while (n && !target(words.slice(0, n))) n--;
  if (!n) return null;
  const { keys, layer } = target(words.slice(0, n))!;
  const rest = words.slice(n);
  const head = words.slice(0, n).join(' ');
  const base: Reading = { ...out, keys, layer };
  if (layer !== null) {
    return { ...base, suggestions: [{ text: `${head} = `, hint: 'give it something to do', open: true }] };
  }
  const colors = colorList(`${head} `);
  const others: Suggestion[] = [
    { text: `${head} = `, hint: keys.length === 1 ? 'remap it' : 'remap them', open: true },
    { text: `${head} off`, hint: 'no light' },
  ];
  if (!rest.length) return { ...base, suggestions: [...others, ...colors, ...(open || n > 1 ? [] : firstWords(words[0]).filter((s) => !s.open))] };

  const erase = rest[0] === 'off' && rest.length === 1;
  const from = colorOf(rest[0]);
  const to = rest[1] === '->' && rest[2] ? colorOf(rest[2]) : null;
  const done = erase || (from && (rest.length === 1 || (rest.length === 3 && to)));
  if (done) {
    const says = `paint ${head} ${rest.join(' ')}`;
    const command: Command = { says: erase ? `turn ${head} off` : says, keys, edit: (d) => paint(d, keys, from, to) };
    const more: Suggestion[] = from && rest.length === 1 ? [{ text: `${head} ${rest[0]} -> `, hint: 'blend into another color', open: true }] : [];
    return { ...base, command, suggestions: [{ text: words.join(' '), hint: command.says, color: from ?? undefined }, ...more] };
  }
  if (from && rest[1] === '->') {
    const q = rest[2] ?? '';
    return { ...base, suggestions: colorList(`${head} ${rest[0]} -> `).filter((s) => s.text.split('-> ')[1].startsWith(q)) };
  }
  if (from) return { ...base, suggestions: [{ text: `${head} ${rest[0]} -> `, hint: 'blend into another color', open: true }] };
  const match = [...others, ...colors].filter((s) => s.text.slice(head.length + 1).startsWith(rest[0]));
  return { ...base, suggestions: match, problem: match.length ? undefined : `"${rest[0]}" isn't a key or a color` };
}

function readAssign(raw: string, at: number, d: Draft, out: Reading): Reading {
  const left = raw.slice(0, at).trim().toLowerCase();
  const right = raw.slice(at + 2).trim();
  const t = target(left.split(/\s+/));
  if (!t) return { ...out, problem: `"${left}" isn't a key on this keyboard` };
  const layer = t.layer ?? 0;
  const base: Reading = { ...out, keys: t.keys, layer };
  const quoted = /^"([^"]*)"?$/.exec(right);
  const says = (what: string) => `${left} ${t.keys.length > 1 ? 'become' : 'becomes'} ${what}`;
  const put = (what: string, edit: (x: Draft) => Draft): Command => ({ says: says(what), edit, keys: t.keys, layer });

  if (quoted) {
    const typed = quoted[1];
    if (!typed) return { ...base, suggestions: [{ text: `${left} = "hello"`, hint: 'types whatever is in the quotes' }] };
    const command = put(`a macro that types "${typed}"`, (x) => assignText(x, layer, t.keys, typed));
    return { ...base, command, suggestions: [{ text: `${left} = "${typed}"`, hint: command.says }] };
  }
  const q = right.toLowerCase();
  const special: Suggestion[] = [
    { text: `${left} = default`, hint: 'as it left the factory' },
    { text: `${left} = nothing`, hint: 'switch it off' },
    { text: `${left} = "`, hint: 'type some text', open: true },
    { text: `${left} = ctrl+shift+`, hint: 'a combination', open: true },
  ];
  const seen = new Set<string>();
  const found = ACTIONS.filter((a) => starts(a.name, q) || a.cap === q)
    .filter((a) => !seen.has(a.name) && seen.add(a.name))
    .sort((a, b) => Number(b.name.startsWith(q)) - Number(a.name.startsWith(q)) || a.name.length - b.name.length)
    .map((a) => ({ text: `${left} = ${a.name}`, hint: a.group.toLowerCase() }));
  if (!q) return { ...base, suggestions: [...special, ...found.filter((f) => /media|mouse|apps|shortcuts|lighting/.test(f.hint))] };

  const code = q === 'default' ? 'factory' : q === 'nothing' ? 0 : actionOf(q);
  const suggestions = [...special.filter((s) => s.text.slice(left.length + 3).startsWith(q)), ...found];
  if (code === null) {
    return { ...base, suggestions, problem: suggestions.length || q.endsWith('+') ? undefined : `nothing called "${q}". for text, use quotes` };
  }
  const what = code === 'factory' ? 'what it was from the factory' : code === 0 ? 'nothing' : ascii(describe(code, d.macros).name);
  const command = put(what, (x) => assign(x, layer, t.keys, code));
  return { ...base, command, suggestions: suggestions.length ? suggestions : [{ text: `${left} = ${q}`, hint: command.says }] };
}

function firstWords(q: string): Suggestion[] {
  const settings: Suggestion[] = [
    { text: 'effect ', hint: 'choose a lighting effect', open: true },
    { text: 'brightness ', hint: '1 to 5', open: true },
    { text: 'speed ', hint: '1 to 5', open: true },
    { text: 'color ', hint: "the effect's color", open: true },
    { text: 'sleep ', hint: 'when idle', open: true },
    { text: 'debounce ', hint: '1 to 5 ms', open: true },
  ];
  const verbs = Object.entries(VERBS).map(([text, hint]) => ({ text, hint }));
  const names = [...GROUP_NAMES.keys(), ...KEYS.map(nameOf)].map((n) => ({ text: `${n} `, hint: GROUP_NAMES.has(n) ? 'a group of keys' : 'a key', open: true }));
  return [...ALL_EFFECTS.map((e) => ({ text: e.name.toLowerCase(), hint: ascii(e.about) })), ...settings, ...verbs, ...names].filter((s) => s.text.startsWith(q));
}

/** Starting points that show off the language. */
function examples(d: Draft): Suggestion[] {
  const next = EFFECTS[(EFFECTS.findIndex((e) => e.id === d.config.effect) + 4) % EFFECTS.length];
  return [
    { text: next.name.toLowerCase(), hint: ascii(next.about) },
    { text: 'all blue -> pink', hint: 'paint a gradient' },
    { text: 'wasd red', hint: 'paint some keys' },
    { text: 'caps = esc', hint: 'remap a key' },
    { text: 'fn+j = down', hint: 'remap it on the fn layer' },
    { text: 'f12 = "hello"', hint: 'one key types text' },
    { text: 'sleep 10m', hint: 'save battery' },
  ];
}

// ── The settings as text ────────────────────────────────────────────────────

/** The draft as lines anyone could type back in, for showing what differs. */
export function toLines(d: Draft, id = d.config.effect): Map<string, string> {
  const out = new Map<string, string>();
  out.set('effect', `effect ${effectName(d.config.effect)}`);
  for (const e of EFFECTS) {
    const p = d.config.effectParams(e.id);
    const at = e.id === id ? '' : `${e.name.toLowerCase()}: `;
    out.set(`b${e.id}`, `${at}brightness ${p.brightness + 1}`);
    if (e.speed) out.set(`s${e.id}`, `${at}speed ${p.speed + 1}`);
    if (e.color) out.set(`c${e.id}`, `${at}color ${p.slot === COLORFUL ? 'all' : colorName(d.palette.get(e.id, p.slot))}`);
  }
  for (const k of KEYS) {
    const c = d.keyColors.get(k.index);
    out.set(`k${k.index}`, `${nameOf(k)} ${c ? colorName(c) : 'off'}`);
  }
  d.layers.forEach((l, i) => {
    for (const k of KEYS) out.set(`l${i}-${k.index}`, assignmentLine(d, i as LayerId, k.index, l.get(k.index) ?? 0));
  });
  out.set('sleep', `sleep ${sleepText(d.config.sleep)}`);
  out.set('debounce', `debounce ${d.config.debounce}`);
  return out;
}

export function assignmentLine(d: Draft, layer: LayerId, key: number, code: KeyCode): string {
  const macro = parseMacroCode(code);
  // Macro text keeps its capitals: they are what gets typed.
  const what = macro ? `"${d.macros[macro.macro]?.name ?? '?'}"` : ascii(describe(code, d.macros).name).replace(/ \+ /g, '+');
  return `${layer ? `${LAYERS[layer].name.toLowerCase()}+` : ''}${nameOf(KEY_BY_INDEX.get(key)!)} = ${what}`;
}

function colorName(c: RGB): string {
  return Object.entries(COLORS).find(([, x]) => x.every((v, i) => v === c[i]))?.[0] ?? rgbToHex(c).toLowerCase();
}

export interface DiffLine {
  sign: '-' | '+';
  text: string;
}

export function diff(base: Draft, draft: Draft): DiffLine[] {
  if (base === draft) return [];
  const a = toLines(base, draft.config.effect);
  const b = toLines(draft);
  const out: DiffLine[] = [];
  const painted: number[] = [];
  for (const [id, now] of b) {
    const was = a.get(id)!;
    if (was === now) continue;
    if (id[0] === 'k') {
      painted.push(Number(id.slice(1)));
      continue;
    }
    out.push({ sign: '-', text: was }, { sign: '+', text: now });
  }
  // One line per color beats one per key; a gradient becomes a count.
  const byColor = new Map<string, number[]>();
  for (const k of painted) {
    const c = draft.keyColors.get(k);
    const name = c ? colorName(c) : 'off';
    byColor.set(name, [...(byColor.get(name) ?? []), k]);
  }
  if (byColor.size > 6) out.push({ sign: '+', text: `${painted.length} keys in ${byColor.size} colors` });
  else for (const [name, keys] of byColor) out.push({ sign: '+', text: `${nameKeys(keys)} ${name}` });
  return out;
}
