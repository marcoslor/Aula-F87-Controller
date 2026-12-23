/**
 * The whole path from the app to the keyboard, with AULA's own firmware at the
 * other end: what the app writes, the firmware has to understand, act on, save
 * and give back.
 */

import { expect, test } from 'bun:test';
import { macroCode } from '@/lib/actions';
import { Keyboard } from '@/lib/hid/keyboard';
import { CMD, EFFECT_PER_KEY, STRIP, buildFrame, encodeMatrix, packetize, type Macro, type RGB } from '@/lib/hid/protocol';
import { WirelessTransport } from '@/lib/hid/transport';
import { MODELS } from '@/lib/models';
import { assign, changesBetween, draftFromSnapshot, editConfig, factoryDraft, type Draft } from '@/state/draft';
import { factoryReset } from '@/state/store';
import { FirmwareKeyboard, SETTINGS_FROM } from './keyboard';

const image = new Uint8Array(await Bun.file(new URL('f87.bin', import.meta.url)).arrayBuffer());
const F87 = MODELS.f87;
const keyOf = (code: string) => F87.byCode.get(code)!.index;

const talk = (firmware: FirmwareKeyboard) => new Keyboard(new WirelessTransport(firmware, { pace: 0 }), 1);
const read = async (firmware: FirmwareKeyboard): Promise<Draft> => draftFromSnapshot(await talk(firmware).readAll(), factoryDraft('f87'));

/** Saves an edit the way the app does, and gives back what the keyboard says after being switched off and on. */
async function save(firmware: FirmwareKeyboard, edit: (d: Draft) => Draft) {
  const base = await read(firmware);
  const next = edit(base);
  await talk(firmware).apply(changesBetween(base, next));
  return { next, after: await read(firmware.restart()) };
}

test('it says which keyboard it is', async () => {
  expect((await talk(new FirmwareKeyboard(image)).identify()).id).toBe('f87');
});

test('fresh from the factory, it holds what the app expects', async () => {
  const got = await read(new FirmwareKeyboard(image));
  const expected = factoryDraft('f87');
  F87.factory.forEach((layer, i) => expect(new Map([...got.layers[i]].filter(([key]) => F87.byIndex.has(key)))).toEqual(new Map(layer)));
  expect(got.macros).toEqual([]);
  expect([got.config.sleep, got.config.debounce]).toEqual([expected.config.sleep, expected.config.debounce]);
  for (let id = 1; id <= 20; id++) expect([id, got.config.effectParams(id)]).toEqual([id, expected.config.effectParams(id)]);
});

test('it answers every packet of a write with the same packet', () => {
  const firmware = new FirmwareKeyboard(image);
  for (const packet of packetize(CMD.setMatrix, 1, encodeMatrix(F87.factory[1]))) expect(firmware.exchange(packet)).toEqual([packet]);
});

test('an effect with its settings runs at once and survives being switched off', async () => {
  const firmware = new FirmwareKeyboard(image);
  const { after } = await save(firmware, (d) =>
    editConfig(d, (c) => {
      c.effect = 7;
      c.setEffectParams(7, { brightness: 2, speed: 1, slot: 3, reverse: false });
      c.sleep = 600;
      c.debounce = 5;
      c.setStrip('badge', { mode: STRIP.breathe, color: 2, brightness: 3, speed: 1 });
      c.setStrip('edge', { mode: STRIP.off, color: 0, brightness: 4, speed: 1 });
    }),
  );
  expect(firmware.effect).toBe(7);
  expect(after.config.effect).toBe(7);
  expect(after.config.effectParams(7)).toEqual({ brightness: 2, speed: 1, slot: 3, reverse: false });
  expect([after.config.sleep, after.config.debounce]).toEqual([600, 5]);
  expect(after.config.strip('badge')).toEqual({ mode: STRIP.breathe, color: 2, brightness: 3, speed: 1 });
  expect(after.config.strip('edge').mode).toBe(STRIP.off);
});

test('every effect is one it knows', async () => {
  const firmware = new FirmwareKeyboard(image);
  for (let id = 1; id <= 20; id++) {
    await save(firmware, (d) => editConfig(d, (c) => (c.effect = id)));
    expect(firmware.effect).toBe(id);
  }
});

test('paint comes back on every key as it was sent', async () => {
  const colors = new Map<number, RGB>(F87.keys.map((k, i) => [k.index, [i * 2, 255 - i, (i * 37) % 256]]));
  const { after } = await save(new FirmwareKeyboard(image), (d) => ({ ...editConfig(d, (c) => (c.effect = EFFECT_PER_KEY)), keyColors: colors }));
  expect(after.config.effect).toBe(EFFECT_PER_KEY);
  expect(after.keyColors).toEqual(colors);
});

test('remapped keys, on every layer, and a macro on one of them', async () => {
  const macro: Macro = { name: 'Hi', events: [{ type: 'key', code: 0x0b, delay: 30 }, { type: 'key', code: 0x0c, delay: 50 }] as Macro['events'] };
  const { next, after } = await save(new FirmwareKeyboard(image), (d) => {
    let to: Draft = { ...d, macros: [macro] };
    to = assign(to, 0, [keyOf('CapsLock')], 0x29);
    to = assign(to, 1, [keyOf('KeyJ')], 0x51);
    to = assign(to, 2, [keyOf('KeyK')], 0x52);
    to = assign(to, 3, [keyOf('KeyL')], 0x01010100);
    return assign(to, 0, [keyOf('Pause')], macroCode({ macro: 0, mode: 'count', count: 1 }));
  });
  for (let i = 0; i < 4; i++) expect(after.layers[i]).toEqual(next.layers[i]);
  expect(after.macros).toEqual([macro]);
});

test('going back to factory settings gives back a factory keyboard', async () => {
  const firmware = new FirmwareKeyboard(image);
  const before = await read(firmware);
  await save(firmware, (d) => assign(editConfig(d, (c) => ((c.effect = 12), (c.sleep = 0))), 0, [keyOf('KeyA')], 0x05));
  const { after } = await save(firmware, factoryReset);
  expect(after.layers[0].get(keyOf('KeyA'))).toBe(4);
  expect([after.config.sleep, after.config.debounce]).toEqual([before.config.sleep, before.config.debounce]);
  // Bytes the app has no name for stay as this keyboard had them.
  const named = new Set([3, 9, 0x0a, 0x18, ...Array.from({ length: 12 }, (_, i) => 0x12 + i), ...Array.from({ length: 0x7e - 0x3a }, (_, i) => 0x3a + i), 0x1c, 0x1d, 0x1e, 0x1f]);
  before.config.bytes.forEach((b, i) => named.has(i) || expect([i, after.config.bytes[i]]).toEqual([i, b]));
});

test('nothing the app sends touches the program', async () => {
  const firmware = new FirmwareKeyboard(image);
  const colors = new Map<number, RGB>(F87.keys.map((k) => [k.index, [255, 0, 255]]));
  await save(firmware, (d) => ({ ...factoryReset(d), keyColors: colors, macros: [{ name: 'a', events: [{ type: 'key', code: 4, delay: 1 }] as Macro['events'] }] }));
  expect(firmware.touched.size).toBeGreaterThanOrEqual(3);
  expect(Math.min(...firmware.touched)).toBeGreaterThanOrEqual(SETTINGS_FROM);
  expect(firmware.flash.slice(0, SETTINGS_FROM)).toEqual(new FirmwareKeyboard(image).flash.slice(0, SETTINGS_FROM));
});

test('a damaged packet is turned down and changes nothing', () => {
  const firmware = new FirmwareKeyboard(image);
  const before = firmware.flash.slice();
  const packet = buildFrame(CMD.setConfig, 1, 0, 0, new Uint8Array(14).fill(1));
  expect(firmware.exchange(packet, 0x55)).not.toContainEqual(packet);
  expect(firmware.flash).toEqual(before);
});
