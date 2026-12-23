import { expect, test } from 'bun:test';
import { macroCode } from '@/lib/actions';
import { EFFECT_PER_KEY } from '@/lib/hid/protocol';
import { MODELS } from '@/lib/models';
import { SCENES } from '@/lib/scenes';
import { UNMATCHED, toneOf } from '@/lib/tone';
import { sceneDraft, summary, stepName, swapKeys, withLook, lookOf, assign, carryEdits, changesBetween, differences, editConfig, factoryDraft, follow, loadDraft, removeMacro, saveDraft } from './draft';

const FACTORY_LAYERS = MODELS.f87pro.factory;
const base = factoryDraft('f87pro');

test('no edits, nothing to write', () => {
  expect(differences(base, { ...base })).toEqual([]);
  expect(changesBetween(base, { ...base })).toEqual({});
});

test('an effect change sends the config and palette, not the keys', () => {
  const d = editConfig(base, (c) => (c.effect = 7));
  expect(Object.keys(changesBetween(base, d)).sort()).toEqual(['config', 'palette']);
  expect(differences(base, d).map((x) => x.label)).toEqual(['Ripples effect']);
});

test('switching to per-key colours sends them even if they were painted before', () => {
  const d = editConfig(base, (c) => (c.effect = EFFECT_PER_KEY));
  expect(Object.keys(changesBetween(base, d)).sort()).toEqual(['config', 'keyColors']);
});

test('colours changed for an effect are sent even while painted keys show', () => {
  const painted = editConfig(base, (c) => (c.effect = EFFECT_PER_KEY));
  const palette = painted.palette.clone();
  palette.set(4, 0, [1, 2, 3]);
  expect(Object.keys(changesBetween(painted, { ...painted, palette }))).toEqual(['palette']);
  expect(differences(base, { ...painted, palette }).map((d) => d.label)).toEqual(['Painted keys']);
});

test('only what the keys will show is named, never an effect and paint together', () => {
  const paint = (d: typeof base) => ({ ...d, keyColors: new Map([[3, [255, 0, 0] as const]]) });
  const labels = (from: typeof base, to: typeof base) => differences(from, to).map((d) => d.label);
  const stream = editConfig(base, (c) => (c.effect = 7));
  expect(labels(base, paint(stream))).toEqual(['Ripples effect']);
  expect(labels(base, paint(base))).toEqual([]);
  expect(labels(stream, paint(editConfig(stream, (c) => (c.effect = EFFECT_PER_KEY))))).toEqual(['Painted keys']);
});

test('sleep on its own only touches the config', () => {
  const d = editConfig(base, (c) => (c.sleep = 0));
  expect(Object.keys(changesBetween(base, d))).toEqual(['config']);
});

test('only edited layers are sent, and undoing an edit clears it', () => {
  const d = assign(base, 1, [3], 0x29);
  expect(changesBetween(base, d).layers!.map((l) => l.id)).toEqual([1]);
  expect(differences(base, d)).toEqual([{ id: 'keys', label: '1 key' }]);
  expect(changesBetween(base, assign(d, 1, [3], 'factory'))).toEqual({});
});

test('deleting a macro repairs the keys that used macros', () => {
  const macros = ['a', 'b', 'c'].map((name) => ({ name, events: [] }));
  const run = (macro: number) => macroCode({ macro, mode: 'count', count: 1 });
  let d = { ...factoryDraft('f87pro', macros) };
  d = assign(d, 0, [0], run(0));
  d = assign(d, 0, [3], run(1));
  d = assign(d, 0, [9], run(2));
  d = removeMacro(d, 1);
  expect(d.layers[0].get(0)).toBe(run(0));
  expect(d.layers[0].get(3)).toBe(FACTORY_LAYERS[0].get(3));
  expect(d.layers[0].get(9)).toBe(run(1));
  expect(d.macros.map((m) => m.name)).toEqual(['a', 'c']);
});

test('profiles survive a round trip and bad ones are refused', () => {
  let d = assign(base, 0, [3], 0x29);
  d = { ...d, keyColors: new Map([[9, [1, 2, 3] as const]]), macros: [{ name: 'x', events: [{ type: 'key', code: 4, delay: 5 }] }] };
  const saved = JSON.parse(JSON.stringify(saveDraft(d)));
  expect(changesBetween(d, loadDraft(saved))).toEqual({});
  expect(() => loadDraft({ hello: 1 })).toThrow('isn’t a keyboard profile');
  expect(() => loadDraft({ ...saved, config: saved.config.slice(4) })).toThrow('damaged');
});

test('edits made before connecting don’t replace what is on the keyboard', () => {
  const assumed = factoryDraft('f87pro');
  const edited = assign(editConfig(assumed, (c) => (c.effect = 7)), 0, [3], 0x29);
  const real = assign(editConfig(factoryDraft('f87pro'), (c) => (c.sleep = 60)), 1, [13], 0x01010100);
  const merged = carryEdits(assumed, edited, real);
  expect([merged.config.effect, merged.config.sleep]).toEqual([7, 60]);
  expect(merged.layers[0].get(3)).toBe(0x29);
  expect(merged.layers[1].get(13)).toBe(0x01010100);
  expect(differences(real, merged).map((d) => d.label)).toEqual(['Ripples effect', '1 key']);
});

test('an Fn shortcut updates the app and leaves other unsaved edits alone', () => {
  const start = editConfig(factoryDraft('f87pro'), (c) => {
    c.effect = 4;
    c.setEffectParams(4, { brightness: 4, speed: 2, slot: 1 });
  });
  const colour = editConfig(start, (c) => c.setEffectParams(4, { brightness: 4, speed: 2, slot: 5 }));
  const mine = editConfig(assign(colour, 0, [3], 0x29), (c) => (c.sleep = 60));
  const pressed = editConfig(start, (c) => {
    c.setEffectParams(4, { brightness: 3, speed: 3, slot: 1 });
    c.setStrip('badge', { ...c.strip('badge'), mode: 4 });
  });
  const s = follow({ base: start, draft: mine, past: [start, colour], future: [] }, pressed.config);
  expect(s.draft.config.effectParams(4)).toEqual({ brightness: 3, speed: 3, slot: 5, reverse: false });
  expect(s.draft.config.strip('badge').mode).toBe(4);
  expect(s.draft.config.sleep).toBe(60);
  expect(differences(s.base, s.draft).map((d) => d.label)).toEqual(['Flash effect', '1 key', 'Settings']);
  // Undoing everything lands on what the keyboard has now.
  expect(changesBetween(s.base, s.past[0])).toEqual({});
});

test('an effect picked with Fn replaces an unsaved one, per-key mode included', () => {
  const start = editConfig(factoryDraft('f87pro'), (c) => (c.effect = 4));
  const mine = editConfig(start, (c) => (c.effect = EFFECT_PER_KEY));
  const pressed = editConfig(start, (c) => (c.effect = 5));
  const s = follow({ base: start, draft: mine, past: [start], future: [] }, pressed.config);
  expect(differences(s.base, s.draft)).toEqual([]);
  expect(s.past).toEqual([]);
});

test('with nothing unsaved, the app and the keyboard stay the same thing', () => {
  const start = factoryDraft('f87pro');
  const s = follow({ base: start, draft: start, past: [], future: [] }, editConfig(start, (c) => (c.effect = 5)).config);
  expect(s.draft).toBe(s.base);
  expect(s.draft.config.effect).toBe(5);
});

test('painted keys reached with Fn + Insert count as painted', () => {
  const start = editConfig(factoryDraft('f87pro'), (c) => (c.effect = 17));
  const pressed = start.config.clone();
  pressed.bytes.set([1, 18, 0x20], 0x09);
  const s = follow({ base: start, draft: start, past: [], future: [] }, pressed);
  expect(s.draft.config.effect).toBe(EFFECT_PER_KEY);
  expect(differences(s.base, s.draft)).toEqual([]);
});

test('a look brings its lighting and leaves the rest', () => {
  const look = editConfig(base, (c) => {
    c.effect = 7;
    c.setStrip('edge', { ...c.strip('edge'), mode: 3 });
  });
  const mine = assign(editConfig(base, (c) => (c.sleep = 60)), 0, [3], 0x29);
  const lit = withLook(mine, look);
  expect(lookOf(lit)).toBe(lookOf(look));
  expect([lit.config.sleep, lit.layers[0].get(3)]).toEqual([60, 0x29]);
  expect(lookOf(mine)).not.toBe(lookOf(look));
});

test('steps in the history say what was done', () => {
  const set = (edit: (c: typeof base.config) => void, from = base) => editConfig(from, edit);
  expect(stepName(base, set((c) => (c.effect = 7)))).toBe('Ripples');
  expect(stepName(base, set((c) => (c.effect = 0)))).toBe('Key lights off');
  expect(stepName(base, set((c) => c.setStrip('badge', { ...c.strip('badge'), mode: 0 })))).toBe('Badge strip off');
  expect(stepName(base, set((c) => c.setStrip('edge', { ...c.strip('edge'), brightness: 1 })))).toBe('Side lights brightness');
  expect(stepName(base, set((c) => (c.sleep = 60)))).toBe('Sleep time');
  expect(stepName(base, assign(base, 0, [3], 0x29))).toBe('Reassigned 1 key');
  const paint = set((c) => (c.effect = EFFECT_PER_KEY));
  expect(stepName(paint, { ...paint, keyColors: new Map([[3, [1, 2, 3]]]) })).toBe('Painted 1 key');
});

test('ready-made scenes are all different, and leave the keys’ jobs alone', () => {
  const tone = toneOf(UNMATCHED);
  const mine = assign(base, 0, [3], 0x29);
  const looks = SCENES.map((s) => lookOf(sceneDraft(s, tone, 'f87pro')));
  expect(new Set(looks).size).toBe(SCENES.length);
  SCENES.forEach((s, i) => {
    const lit = withLook(mine, sceneDraft(s, tone, 'f87pro'));
    expect(lookOf(lit)).toBe(looks[i]);
    expect(lit.layers).toBe(mine.layers);
  });
});

test('swapping keys trades their jobs, and twice is back', () => {
  const start = assign(base, 0, [3], 0x29);
  const swapped = swapKeys(start, 0, 3, 13);
  expect(swapped.layers[0].get(13)).toBe(0x29);
  expect(swapped.layers[0].get(3)).toBe(start.layers[0].get(13));
  expect(changesBetween(start, swapKeys(swapped, 0, 3, 13))).toEqual({});
});

test('a scene is one change to save, not one for each light', () => {
  const lit = assign(withLook(base, sceneDraft(SCENES[0], toneOf(UNMATCHED), 'f87pro')), 0, [3], 0x29);
  expect(summary(differences(base, lit))).toBe('Lighting, 1 key');
  expect(summary(differences(base, editConfig(base, (c) => (c.effect = 7))))).toBe('Ripples effect');
});
