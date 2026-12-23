/** The keyboard's settings as the app edits them, and what differs from the device. */

import { macroCode, parseMacroCode, type LayerId, type LayerMap } from '@/lib/actions';
import type { Changes, Snapshot } from '@/lib/hid/keyboard';
import { STRIP_MODES, effectInfo } from '@/lib/effects';
import { DEFAULT_MODEL, MODELS, isModelId, stripsOf, type ModelId } from '@/lib/models';
import { paintsOf } from '@/lib/paints';
import type { Scene } from '@/lib/scenes';
import {
  COLORFUL,
  CONFIG_SIZE,
  Config,
  EFFECT_OFF,
  EFFECT_PER_KEY,
  LEVELS,
  MAX_EFFECT,
  PALETTE_SLOTS,
  Palette,
  bytesToHex,
  decodeKeyColors,
  decodeMatrix,
  encodeKeyColors,
  encodeMatrix,
  factoryConfig,
  followKeyboard,
  hexToBytes,
  isValidMatrix,
  type KeyCode,
  type Macro,
  type RGB,
  type StripId,
} from '@/lib/hid/protocol';
import { NO_STRIP, TEST_EFFECT, levelsFor, look, testColors, type Tone } from '@/lib/tone';

/** Treated as immutable: every edit makes a new one, which is what undo keeps. */
export interface Draft {
  /** The keyboard it is for. Another one keeps its keys in other places. */
  model: ModelId;
  config: Config;
  palette: Palette;
  keyColors: ReadonlyMap<number, RGB>;
  layers: readonly LayerMap[];
  macros: readonly Macro[];
  /** Which saved paint and setup this came from. Part of it, so that undo brings them back too. */
  paint?: string;
  setup?: string;
}

export function factoryDraft(id: ModelId, macros: readonly Macro[] = []): Draft {
  const { factory, levels, settings } = MODELS[id];
  const config = factoryConfig();
  if (settings) {
    config.debounce = settings.debounce;
    config.sleep = settings.sleep;
  }
  for (let effect = 1; effect <= MAX_EFFECT; effect++) {
    const p = config.effectParams(effect);
    config.setEffectParams(effect, { ...p, brightness: levels === LEVELS ? p.brightness : levels - 1, speed: settings && p.speed ? settings.speed : p.speed });
  }
  return {
    model: id,
    config,
    palette: Palette.factory(),
    keyColors: new Map(),
    layers: factory,
    macros,
  };
}

/** Fills whatever the keyboard wouldn't report from what we last knew. */
export function draftFromSnapshot(s: Snapshot, known: Draft): Draft {
  return {
    model: known.model,
    config: s.config,
    palette: s.palette ?? known.palette,
    keyColors: s.keyColors ? withoutBlack(s.keyColors) : known.keyColors,
    layers: s.layers.map((l, i) => l ?? known.layers[i]),
    macros: s.macros ?? known.macros,
    paint: !s.keyColors || sameColors(withoutBlack(s.keyColors), known.keyColors) ? known.paint : undefined,
    setup: known.setup,
  };
}

/**
 * Moves edits made on `from` onto `to`, so that connecting with changes pending
 * doesn't also replace everything else on the keyboard with what we assumed.
 */
export function carryEdits(from: Draft, draft: Draft, to: Draft): Draft {
  const bytes = (a: Uint8Array, b: Uint8Array, c: Uint8Array) => c.map((v, i) => (a[i] === b[i] ? v : b[i]));
  const map = <T>(a: ReadonlyMap<number, T>, b: ReadonlyMap<number, T>, c: ReadonlyMap<number, T>) => {
    const out = new Map(c);
    for (const { index } of MODELS[to.model].keys) {
      const v = b.get(index);
      if (String(a.get(index)) === String(v)) continue;
      if (v === undefined) out.delete(index);
      else out.set(index, v);
    }
    return out;
  };
  return {
    model: to.model,
    config: new Config(bytes(from.config.bytes, draft.config.bytes, to.config.bytes)),
    palette: new Palette(bytes(from.palette.bytes, draft.palette.bytes, to.palette.bytes)),
    keyColors: map(from.keyColors, draft.keyColors, to.keyColors),
    layers: to.layers.map((l, i) => map(from.layers[i], draft.layers[i], l)),
    macros: sameMacros(from.macros, draft.macros) ? to.macros : draft.macros,
    paint: draft.paint,
    setup: draft.setup,
  };
}

/** Everything the app holds, after the keyboard's own shortcuts changed its settings to `fresh`. */
export function follow<S extends { base: Draft; draft: Draft; past: Draft[]; future: Draft[] }>(s: S, fresh: Config) {
  const base = { ...s.base, config: fresh };
  const onto = (d: Draft): Draft => (d === s.base ? base : { ...d, config: followKeyboard(s.base.config, d.config, fresh) });
  const draft = onto(s.draft);
  // Undo mustn't bring back what the shortcut replaced, nor stop at a step that no longer does anything.
  const steps = (list: Draft[]) => {
    const out: Draft[] = [];
    let next = draft;
    for (const d of list.map(onto).reverse()) {
      if (Object.keys(changesBetween(d, next)).length === 0) continue;
      out.unshift(d);
      next = d;
    }
    return out;
  };
  return { base, draft, past: steps(s.past), future: steps(s.future) };
}

function withoutBlack(colors: ReadonlyMap<number, RGB>): Map<number, RGB> {
  return new Map([...colors].filter(([, c]) => c[0] || c[1] || c[2]));
}

// ── Comparing ───────────────────────────────────────────────────────────────

export interface Difference {
  id: 'effect' | 'strips' | 'colors' | 'keys' | 'macros' | 'settings';
  label: string;
}

const STRIPS: readonly StripId[] = ['badge', 'edge'];
const same = (a: Uint8Array, b: Uint8Array) => a.every((v, i) => v === b[i]);
const sameLayer = (a: LayerMap, b: LayerMap) => same(encodeMatrix(a), encodeMatrix(b));
export const sameColors = (a: Draft['keyColors'], b: Draft['keyColors']) => same(encodeKeyColors(a), encodeKeyColors(b));
const sameMacros = (a: readonly Macro[], b: readonly Macro[]) => a === b || JSON.stringify(a) === JSON.stringify(b);

function lightingDiffers(a: Draft, b: Draft): boolean {
  if (a.config.effect !== b.config.effect || !same(a.palette.bytes, b.palette.bytes)) return true;
  for (let id = 1; id <= 20; id++) {
    const p = a.config.effectParams(id);
    const q = b.config.effectParams(id);
    if (p.brightness !== q.brightness || p.speed !== q.speed || p.slot !== q.slot || p.reverse !== q.reverse) return true;
  }
  return false;
}

/** What there is to save, in as few words as say it. A scene changes every light at once. */
export function summary(changes: readonly Difference[]): string {
  const isLight = ({ id }: Difference) => id === 'effect' || id === 'colors' || id === 'strips';
  const lights = changes.filter(isLight);
  return [...(lights.length > 1 ? ['Lighting'] : lights.map((c) => c.label)), ...changes.filter((c) => !isLight(c)).map((c) => c.label)].join(', ');
}

/** What one edit did, in a few words, for the history. `named` knows what paints and profiles are called. */
export function stepName(from: Draft, to: Draft, named: (id: string) => string | undefined = () => undefined): string {
  const [a, b] = [from.config, to.config];
  const model = MODELS[to.model];
  if (to.setup !== from.setup) return `Profile: ${(to.setup && named(to.setup)) || 'none'}`;
  const [what] = differences(from, to);
  if (what?.id === 'keys' || what?.id === 'macros') {
    const count = to.layers.reduce((n, layer, i) => n + changedKeys(to, from.layers[i], layer), 0);
    return count ? `Reassigned ${count === 1 ? '1 key' : `${count} keys`}` : 'Macros';
  }
  for (const id of stripsOf(model)) {
    const [p, q] = [a.strip(id), b.strip(id)];
    const name = model.strips[id];
    if (p.mode !== q.mode) return q.mode ? `${name}: ${STRIP_MODES[q.mode].name}` : `${name} off`;
    if (p.brightness !== q.brightness) return `${name} brightness`;
    if (p.speed !== q.speed) return `${name} speed`;
    if (p.color !== q.color) return `${name} colour`;
  }
  if (a.effect !== b.effect && b.effect !== EFFECT_PER_KEY) return b.effect === EFFECT_OFF ? 'Key lights off' : effectInfo(b.effect).name;
  if (b.effect >= 1 && b.effect <= MAX_EFFECT && lightingDiffers(from, to)) {
    const [p, q] = [a.effectParams(b.effect), b.effectParams(b.effect)];
    const name = effectInfo(b.effect).name;
    if (p.brightness !== q.brightness) return `${name} brightness`;
    if (p.speed !== q.speed) return `${name} speed`;
    if (p.reverse !== q.reverse) return `${name} direction`;
    return `${name} colour`;
  }
  if (a.paintBrightness !== b.paintBrightness) return 'Paint brightness';
  const painted = model.keys.filter((k) => String(from.keyColors.get(k.index)) !== String(to.keyColors.get(k.index))).length;
  const paint = to.paint && named(to.paint);
  if (a.effect !== b.effect || (painted && to.paint !== from.paint)) return paint ? `Paint: ${paint}` : 'Paint';
  if (painted) return `Painted ${painted === 1 ? '1 key' : `${painted} keys`}`;
  if (a.sleep !== b.sleep) return 'Sleep time';
  return a.debounce !== b.debounce ? 'Debounce' : 'Settings';
}

export function differences(base: Draft, draft: Draft): Difference[] {
  if (base === draft) return [];
  const out: Difference[] = [];
  const [a, b] = [base.config, draft.config];
  // The keys show one thing, so this names that.
  const paint = b.effect === EFFECT_PER_KEY;
  const effectDiffers = lightingDiffers(base, draft);
  const dimmed = a.paintBrightness !== b.paintBrightness;
  if (paint && (dimmed || a.effect !== b.effect || !sameColors(base.keyColors, draft.keyColors))) out.push({ id: 'colors', label: 'Painted keys' });
  else if (paint && effectDiffers) out.push({ id: 'effect', label: 'Effects, not in use' });
  else if (effectDiffers) out.push({ id: 'effect', label: b.effect === EFFECT_OFF ? 'Key lights off' : `${effectInfo(b.effect).name} effect` });
  else if (dimmed) out.push({ id: 'colors', label: 'Paint brightness' });
  const model = MODELS[draft.model];
  for (const id of stripsOf(model)) {
    if (JSON.stringify(a.strip(id)) !== JSON.stringify(b.strip(id))) out.push({ id: 'strips', label: model.strips[id]! });
  }

  const keys = draft.layers.reduce((n, layer, i) => n + changedKeys(draft, base.layers[i], layer), 0);
  if (keys) out.push({ id: 'keys', label: keys === 1 ? '1 key' : `${keys} keys` });
  if (!sameMacros(base.macros, draft.macros)) out.push({ id: 'macros', label: 'Macros' });

  if (a.sleep !== b.sleep || a.debounce !== b.debounce || a.tapTime !== b.tapTime) {
    out.push({ id: 'settings', label: 'Settings' });
  }
  return out;
}

function changedKeys({ model }: Draft, a: LayerMap, b: LayerMap): number {
  return MODELS[model].keys.filter((k) => (a.get(k.index) ?? 0) !== (b.get(k.index) ?? 0)).length;
}

/** Only what has to be sent. An effect always travels with its palette, as in the OEM app. */
export function changesBetween(base: Draft, draft: Draft): Changes {
  const changes: Changes = {};
  const palette = !same(base.palette.bytes, draft.palette.bytes);
  const colors = !sameColors(base.keyColors, draft.keyColors);
  const perKey = draft.config.effect === EFFECT_PER_KEY;

  if (!same(base.config.bytes, draft.config.bytes)) changes.config = { base: base.config, next: draft.config };
  if (palette || (lightingDiffers(base, draft) && !perKey)) changes.palette = draft.palette;
  // Paint that isn't in use stays in the browser until it is.
  if (perKey && (colors || base.config.effect !== EFFECT_PER_KEY)) changes.keyColors = draft.keyColors;

  const layers = draft.layers.flatMap((keys, id) => (sameLayer(base.layers[id], keys) ? [] : [{ id, keys }]));
  if (layers.length) changes.layers = layers;
  if (!sameMacros(base.macros, draft.macros)) changes.macros = draft.macros;
  return changes;
}

// ── Editing ─────────────────────────────────────────────────────────────────

export function editConfig(d: Draft, edit: (c: Config) => void): Draft {
  const config = d.config.clone();
  edit(config);
  return { ...d, config };
}

/** Two keys trade what they do on a layer. */
export function swapKeys(d: Draft, layer: LayerId, a: number, b: number): Draft {
  const [x, y] = [a, b].map((k) => d.layers[layer].get(k) ?? 0);
  return x === y ? d : assign(assign(d, layer, [a], y), layer, [b], x);
}

export function assign(d: Draft, layer: LayerId, keys: Iterable<number>, code: KeyCode | 'factory'): Draft {
  const next = new Map(d.layers[layer]);
  for (const k of keys) {
    const value = code === 'factory' ? (MODELS[d.model].factory[layer].get(k) ?? 0) : code;
    if (value) next.set(k, value);
    else next.delete(k);
  }
  return { ...d, layers: d.layers.map((l, i) => (i === layer ? next : l)) };
}

/** Removes a macro. Keys that ran it go back to factory; later ones are renumbered. */
export function removeMacro(d: Draft, id: number): Draft {
  const layers = d.layers.map((layer, l) => {
    const next = new Map(layer);
    for (const [key, code] of layer) {
      const t = parseMacroCode(code);
      if (!t || t.macro < id) continue;
      const value = t.macro === id ? (MODELS[d.model].factory[l].get(key) ?? 0) : macroCode({ ...t, macro: t.macro - 1 });
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return next;
  });
  return { ...d, layers, macros: d.macros.filter((_, i) => i !== id) };
}

// ── Matching colours ────────────────────────────────────────────────────────

/** The same keyboard lit in test colours, with the strips off so they don't mix in. */
export function testDraft(d: Draft): Draft {
  const lit = editConfig(d, (c) => {
    c.effect = TEST_EFFECT;
    c.paintBrightness = MODELS[d.model].levels - 1;
    for (const id of STRIPS) c.setStrip(id, NO_STRIP);
  });
  return { ...lit, keyColors: testColors(MODELS[d.model]) };
}

/** Changes every colour so that it looks, by the new match, the way it did by the old one. */
export function matchedAnew(d: Draft, before: Tone, after: Tone): Draft {
  const redo = (c: RGB) => levelsFor(after, look(before, c));
  const palette = d.palette.clone();
  for (let effect = 1; effect <= MAX_EFFECT; effect++) {
    for (let slot = 0; slot < PALETTE_SLOTS; slot++) palette.set(effect, slot, redo(palette.get(effect, slot)));
  }
  return { ...d, palette, keyColors: new Map([...d.keyColors].map(([key, c]) => [key, redo(c)])) };
}

// ── Looks ───────────────────────────────────────────────────────────────────

/** What can be seen of the lighting. Two drafts with the same one look alike. */
export function lookOf(d: Draft): string {
  const { effect } = d.config;
  const params = effect >= 1 && effect <= MAX_EFFECT ? d.config.effectParams(effect) : null;
  const colors = params && Array.from({ length: PALETTE_SLOTS }, (_, slot) => d.palette.get(effect, slot));
  const paint = effect === EFFECT_PER_KEY ? [d.config.paintBrightness, bytesToHex(encodeKeyColors(d.keyColors))] : null;
  return JSON.stringify([effect, params, colors, paint, stripsOf(MODELS[d.model]).map((id) => d.config.strip(id))]);
}

/** Lights `d` the way `look` is. Everything else stays, other effects' settings too. */
export function withLook(d: Draft, look: Draft): Draft {
  const { effect } = look.config;
  const palette = d.palette.clone();
  const next = editConfig(d, (c) => {
    c.effect = effect;
    for (const id of STRIPS) c.setStrip(id, look.config.strip(id));
    if (effect === EFFECT_PER_KEY) c.paintBrightness = look.config.paintBrightness;
    if (effect < 1 || effect > MAX_EFFECT) return;
    c.setEffectParams(effect, look.config.effectParams(effect));
    for (let slot = 0; slot < PALETTE_SLOTS; slot++) palette.set(effect, slot, look.palette.get(effect, slot));
  });
  return { ...next, palette, ...(effect === EFFECT_PER_KEY && { keyColors: look.keyColors, paint: undefined }) };
}

/** The lighting of a draft for one keyboard, on another. Painted keys stay behind, as they are somewhere else there. */
export function carryLights(from: Draft, to: Draft): Draft {
  const { effect } = from.config;
  if (effect === EFFECT_PER_KEY) return to;
  const lit = withLook(to, from);
  if (effect < 1 || effect > MAX_EFFECT) return lit;
  const share = from.config.effectParams(effect).brightness / (MODELS[from.model].levels - 1);
  return editConfig(lit, (c) => c.setEffectParams(effect, { ...c.effectParams(effect), brightness: Math.round(share * (MODELS[to.model].levels - 1)) }));
}

/** A ready-made scene as a draft, on the switches it's matched to. Its colour goes in the first of the effect's. */
export function sceneDraft(scene: Scene, tone: Tone, id: ModelId): Draft {
  const d = factoryDraft(id);
  const model = MODELS[id];
  const brightness = model.levels - 1;
  const { keys } = scene;
  const paint = 'paint' in keys ? paintsOf(model).find((p) => p.id === keys.paint)! : null;
  const palette = d.palette.clone();
  if (!('paint' in keys) && keys.color) palette.set(keys.effect, 0, levelsFor(tone, keys.color));
  const lit = editConfig(d, (c) => {
    for (const strip of stripsOf(model)) c.setStrip(strip, scene[strip]);
    if ('paint' in keys) {
      c.effect = EFFECT_PER_KEY;
      c.paintBrightness = brightness;
    } else {
      c.effect = keys.effect;
      c.setEffectParams(keys.effect, { brightness, speed: keys.speed, slot: keys.color ? 0 : COLORFUL, reverse: keys.reverse ?? false });
    }
  });
  return { ...lit, palette, keyColors: paint ? new Map([...paint.colors].map(([key, c]) => [key, levelsFor(tone, c)])) : new Map() };
}

// ── Saving ──────────────────────────────────────────────────────────────────

/** A draft as plain JSON, for browser storage and exported files. */
export interface SavedDraft {
  /** From when the app only knew the F87 Pro. */
  format: 'aula-f87-pro';
  version: 1;
  /** An F87 Pro if it doesn't say. */
  model?: ModelId;
  config: string;
  palette: string;
  keyColors: string;
  layers: string[];
  macros: Macro[];
  paint?: string;
  setup?: string;
}

export function saveDraft(d: Draft): SavedDraft {
  return {
    format: 'aula-f87-pro',
    version: 1,
    model: d.model,
    config: bytesToHex(d.config.bytes),
    palette: bytesToHex(d.palette.bytes),
    keyColors: bytesToHex(encodeKeyColors(d.keyColors)),
    layers: d.layers.map((l) => bytesToHex(encodeMatrix(l))),
    macros: [...d.macros],
    ...(d.paint && { paint: d.paint }),
    ...(d.setup && { setup: d.setup }),
  };
}

/** Throws unless the data is a complete, valid profile. */
export function loadDraft(data: unknown): Draft {
  const s = data as SavedDraft;
  if (s?.format !== 'aula-f87-pro' || s.version !== 1) throw new Error('This file isn’t a keyboard profile.');
  const model = s.model ?? DEFAULT_MODEL;
  if (!isModelId(model)) throw new Error('This profile is for a keyboard this version doesn’t know. Reload the page and try again.');
  const broken = new Error('This profile is damaged and can’t be used.');
  try {
    const config = hexToBytes(s.config);
    const palette = hexToBytes(s.palette);
    const colors = hexToBytes(s.keyColors);
    const layers = s.layers.map(hexToBytes);
    const ok =
      config.length === CONFIG_SIZE &&
      Config.isValid(config) &&
      Palette.isValid(palette) &&
      colors.length === 384 &&
      layers.length === 4 &&
      layers.every(isValidMatrix) &&
      Array.isArray(s.macros) &&
      s.macros.every(isMacro);
    if (!ok) throw broken;
    return {
      model,
      config: new Config(config),
      palette: new Palette(palette),
      keyColors: withoutBlack(decodeKeyColors(colors, MODELS[model].keys.map((k) => k.index))),
      layers: layers.map(decodeMatrix),
      macros: s.macros,
      ...(typeof s.paint === 'string' && { paint: s.paint }),
      ...(typeof s.setup === 'string' && { setup: s.setup }),
    };
  } catch {
    throw broken;
  }
}

function isMacro(m: Macro): boolean {
  return (
    typeof m?.name === 'string' &&
    Array.isArray(m.events) &&
    m.events.every(
      (e) =>
        ['key', 'button', 'moveX', 'moveY', 'wheel'].includes(e.type) &&
        Number.isFinite(e.code) &&
        Number.isFinite(e.delay),
    )
  );
}
