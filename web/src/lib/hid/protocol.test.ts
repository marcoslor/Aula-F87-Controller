import { describe, expect, test } from 'bun:test';
import fixture from './__fixtures__/oem.json';
import { macroCode, parseMacroCode } from '../actions';
import { MODELS } from '../models';
import {
  STRIP,
  CMD,
  COLORFUL,
  CONFIG_SIZE,
  Config,
  EFFECT_PER_KEY,
  FRAME_SIZE,
  Palette,
  Reassembler,
  buildWiredReport,
  bytesToHex,
  decodeMatrix,
  encodeKeyColors,
  encodeMacros,
  encodeMatrix,
  factoryConfig,
  hexToBytes,
  isValidMatrix,
  macrosSize,
  packetize,
  parseFrame,
  parseNotification,
  type RGB,
} from './protocol';

/**
 * The fixtures are frames the OEM driver exchanged with a real keyboard, taken
 * from /captures. `read` is what the keyboard answered, `config`, `palette` and
 * `colors` are what the driver then sent.
 */
interface Transaction {
  name: string;
  read: string;
  config: string;
  palette?: string;
  colors?: string;
}
const transactions = fixture.tx as Transaction[];
const tx = (name: string) => {
  const t = transactions.find((x) => x.name.startsWith(name));
  if (!t) throw new Error(`No capture ${name}`);
  return t;
};

const split = (hex: string) => {
  const b = hexToBytes(hex);
  return Array.from({ length: b.length / FRAME_SIZE }, (_, i) => b.slice(i * FRAME_SIZE, (i + 1) * FRAME_SIZE));
};
const reassemble = (hex: string, cmd: number, size: number) => {
  const r = new Reassembler(cmd, size);
  for (const f of split(hex)) r.push(parseFrame(f)!);
  expect(r.done).toBe(true);
  return r.result();
};
const wire = (frames: Uint8Array[]) => frames.map((f) => bytesToHex(f)).join('');
const readConfig = (t: Transaction) => new Config(reassemble(t.read, CMD.getConfig, CONFIG_SIZE));
const sendConfig = (c: Config) => wire(packetize(CMD.setConfig, 0, c.bytes));

describe('config writes match the OEM driver byte for byte', () => {
  const edits: [string, (c: Config) => void][] = [
    ['06-raindrops-b4-to-fixed-on-b4', (c) => (c.effect = 1)],
    ['12-from-fixed-b1-to-fixed-on-b0', (c) => c.setEffectParams(1, { ...c.effectParams(1), brightness: 0 })],
    ['10-from-sinewave-to-fixed-on-b2', (c) => {
      c.effect = 1;
      c.setEffectParams(1, { ...c.effectParams(1), brightness: 2 });
    }],
    ['17-respire-colorful-b4-s3', (c) => c.setEffectParams(2, { brightness: 4, speed: 3, slot: COLORFUL })],
    ['21-respire-colorful-b3-so', (c) => c.setEffectParams(2, { brightness: 3, speed: 0, slot: COLORFUL })],
    ['respire-brightness2-speed1', (c) => c.setEffectParams(2, { brightness: 2, speed: 1, slot: COLORFUL })],
    ['04-flash_away', (c) => (c.effect = 4)],
    ['05-raindrops', (c) => (c.effect = 5)],
    ['06-ripples', (c) => (c.effect = 7)],
    ['08-retro_snake', (c) => (c.effect = 10)],
    ['09-neon_stream', (c) => (c.effect = 11)],
    ['debounce-5-to-1#2', (c) => (c.debounce = 2)],
    ['debounce-5-to-1#3', (c) => (c.debounce = 1)],
  ];
  for (const [name, edit] of edits) {
    test(name, () => {
      const t = tx(name);
      const c = readConfig(t);
      expect(Config.isValid(c.bytes)).toBe(true);
      edit(c);
      expect(sendConfig(c)).toBe(t.config);
    });
  }

  test('every valid write in the captures decodes and re-encodes unchanged', () => {
    for (const t of transactions) {
      const c = new Config(reassemble(t.config, CMD.setConfig, CONFIG_SIZE));
      const copy = c.clone();
      copy.effect = c.effect;
      copy.debounce = c.debounce;
      copy.sleep = c.sleep;
      copy.tapTime = c.tapTime;
      copy.paintBrightness = c.paintBrightness;
      for (let e = 1; e <= 20; e++) copy.setEffectParams(e, c.effectParams(e));
      expect(sendConfig(copy)).toBe(t.config);
    }
  });

  test('light strips, reverse, paint brightness and tap time land where the firmware reads them', () => {
    const c = factoryConfig();
    expect(c.strip('badge')).toEqual({ mode: STRIP.wave, color: 0, brightness: 4, speed: 1 });
    c.setStrip('badge', { mode: STRIP.steady, color: 5, brightness: 3, speed: 2 });
    c.setStrip('edge', { mode: STRIP.breathe, color: 6, brightness: 1, speed: 0 });
    expect([...c.bytes.subarray(0x1c, 0x20)]).toEqual([3, 5, 3, 2]);
    expect([...c.bytes.subarray(0x12, 0x16)]).toEqual([4, 6, 1, 0]);

    c.setEffectParams(11, { ...c.effectParams(11), brightness: 3, reverse: true });
    expect(c.bytes[0x4e]).toBe(0x83);
    expect(c.effectParams(11)).toMatchObject({ brightness: 3, reverse: true });

    c.paintBrightness = 2;
    expect(c.bytes[0x75]).toBe(2);
    c.tapTime = 200;
    expect(c.bytes[0x16]).toBe(10);
    expect(Config.isValid(c.bytes)).toBe(true);
  });

  test('factory reset', () => {
    expect(sendConfig(factoryConfig())).toBe(tx('05-reset').config);
    expect(factoryConfig().sleep).toBe(300);
  });
});

describe('palette', () => {
  const cases: [string, number, RGB][] = [
    ['13-fixed-on-color-r255-g0-b0', 1, [255, 0, 0]],
    ['14-fixed-on-r0-b255-g0', 1, [0, 0, 255]],
    ['15-fixed-on-r0-b0-g255', 1, [0, 255, 0]],
    ['22-respire-r255-g255-b0-bright4-s0', 2, [255, 255, 0]],
  ];
  for (const [name, effect, color] of cases) {
    test(name, () => {
      const captured = tx(name);
      const p = Palette.factory();
      p.set(1, 0, reassembledSlot(captured, 1));
      p.set(effect, 0, color);
      expect(wire(packetize(CMD.setPalette, 0, p.bytes))).toBe(captured.palette!);
    });
  }
  const reassembledSlot = (t: Transaction, effect: number) =>
    new Palette(reassemble(t.palette!, CMD.setPalette, 512)).get(effect, 0);

  test('factory palette', () => {
    expect(wire(packetize(CMD.setPalette, 0, Palette.factory().bytes))).toBe(tx('05-reset').palette!);
  });
});

describe('per-key colours', () => {
  test('one red key', () => {
    const t = tx('04-a-red255');
    expect(wire(packetize(CMD.setKeyColors, 0, encodeKeyColors(new Map([[9, [255, 0, 0]]]))))).toBe(t.colors!);
    expect(new Config(reassemble(t.config, CMD.setConfig, CONFIG_SIZE)).effect).toBe(EFFECT_PER_KEY);
  });
  test('two keys, two colours', () => {
    const colors = new Map<number, RGB>([
      [0, [255, 0, 0]],
      [9, [0, 255, 0]],
    ]);
    expect(wire(packetize(CMD.setKeyColors, 0, encodeKeyColors(colors)))).toBe(tx('06-esc-r255').colors!);
  });
});

const { keys: KEYS, factory: FACTORY_LAYERS } = MODELS.f87pro;

describe('key matrix', () => {
  test('all four factory layers match the OEM reset', () => {
    FACTORY_LAYERS.forEach((layer, i) => {
      const block = encodeMatrix(layer);
      expect(isValidMatrix(block)).toBe(true);
      expect(wire(packetize(CMD.setMatrix, i, block))).toBe((fixture.layers as Record<string, string>)[i]);
      expect([...decodeMatrix(block)].sort()).toEqual([...layer].sort());
    });
  });
  test('87 distinct keys', () => {
    expect(KEYS.length).toBe(87);
    expect(new Set(KEYS.map((k) => k.index)).size).toBe(87);
  });
});

describe('reassembly', () => {
  const frames = split(tx('06-raindrops').read).map((f) => parseFrame(f)!);

  test('repeated and reordered packets do not shift the block', () => {
    const r = new Reassembler(CMD.getConfig, CONFIG_SIZE);
    for (const f of [frames[0], frames[0], ...frames.slice(1).reverse()]) r.push(f);
    expect(r.done).toBe(true);
    expect(bytesToHex(r.result())).toBe(bytesToHex(readConfig(tx('06-raindrops')).bytes));
  });
  test('a lost packet is reported, not papered over', () => {
    const r = new Reassembler(CMD.getConfig, CONFIG_SIZE);
    for (const f of frames.slice(1)) r.push(f);
    expect(r.done).toBe(false);
    expect(r.received).toBe(9);
  });
  test('corrupt frames are ignored', () => {
    const f = split(tx('06-raindrops').read)[3];
    f[8] ^= 1;
    expect(parseFrame(f)).toBeNull();
  });
  test('a shifted config is rejected', () => {
    const good = readConfig(tx('06-raindrops')).bytes;
    const shifted = new Uint8Array(CONFIG_SIZE);
    shifted.set(good.subarray(0, 14));
    shifted.set(good.subarray(0, CONFIG_SIZE - 14), 14);
    expect(Config.isValid(shifted)).toBe(false);
  });
});

describe('macros', () => {
  test('directory, name and events', () => {
    const macros = [
      {
        name: 'Hi',
        events: [
          { type: 'key' as const, code: 0x0b, delay: 20 },
          { type: 'key' as const, code: 0x0b, release: true, delay: 70000 },
          { type: 'wheel' as const, code: -1, delay: 0 },
        ],
      },
      { name: '', events: [{ type: 'button' as const, code: 1, delay: 1 }] },
    ];
    const out = encodeMacros(macros);
    expect(out.length).toBe(macrosSize(macros));
    expect(bytesToHex(out)).toBe(
      '08001100' + '19000500' + '04' + '48006900' + '1000140b' + '9111700b' + '500000ff' + '00' + '20000101',
    );
  });
  test('triggers', () => {
    expect(macroCode({ macro: 2, mode: 'count', count: 5 })).toBe(0x03010502);
    expect(macroCode({ macro: 0, mode: 'hold', count: 9 })).toBe(0x03020100);
    expect(parseMacroCode(0x03040103)).toEqual({ macro: 3, mode: 'toggle', count: 1 });
    expect(parseMacroCode(0x00000004)).toBeNull();
  });
});

test('wired report header', () => {
  const r = buildWiredReport(CMD.setMatrix, 1, new Uint8Array(512).fill(7));
  expect(r.length).toBe(519);
  expect(bytesToHex(r.subarray(0, 8))).toBe('0301000100000207');
  expect(bytesToHex(buildWiredReport(CMD.getConfig, 0, null, 128).subarray(0, 8))).toBe('8400000100800000');
});

test('notifications', () => {
  expect(parseNotification(hexToBytes('056410'))).toEqual({ type: 'battery', percent: 100 });
  expect(parseNotification(hexToBytes('07000000'))).toEqual({ type: 'applied' });
});
