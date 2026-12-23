import { expect, test } from 'bun:test';
import { MODELS } from '../models';
import device from './__fixtures__/device.json';
import { Keyboard, PARTS, WrongKeyboardError } from './keyboard';
import {
  CMD,
  Config,
  FRAME_DATA,
  Palette,
  Reassembler,
  buildFrame,
  buildWiredReport,
  bytesToHex,
  checksum,
  encodeKeyColors,
  encodeMatrix,
  factoryConfig,
  hexToBytes,
  packetCount,
  parseFrame,
  type Notification,
} from './protocol';
import { BluetoothTransport, WiredTransport, WirelessTransport, type HidPort } from './transport';

const FACTORY_LAYERS = MODELS.f87pro.factory;
const F87_PRO = MODELS.f87pro.codes[0];
const SIZES: Record<number, number> = { 1: 512, 2: 384, 3: 512, 4: 128, 9: 512 };

interface Faults {
  /** Repeat this packet of every reply, as the real dongle does. */
  repeat?: number;
  /** Lose this packet of the first reply. */
  loseOnce?: number;
  /** Reject every nth write packet as corrupt. */
  rejectEvery?: number;
  /** Don't echo every nth write packet. */
  muteEvery?: number;
  /** Ignore reads of these commands. */
  unsupported?: number[];
  /** Fall asleep on this write packet, for this many frames. */
  sleepAt?: number;
  sleepFor?: number;
  /** Lose most of every reply, as Bluetooth does: only the newest packet at each pick-up survives. */
  bluetooth?: boolean;
  /** Say this when asked for the model; null doesn't answer. */
  model?: readonly number[] | null;
}

/** A dongle that keeps blocks in memory. */
class FakeDongle implements HidPort {
  readonly blocks = new Map<string, Uint8Array>();
  readonly writes: number[] = [];
  private listeners = new Set<(e: HIDInputReportEvent) => void>();
  private incoming: Reassembler | null = null;
  private count = 0;
  asleep = 0;

  constructor(private readonly faults: Faults = {}) {
    this.blocks.set('4:0', factoryConfig().bytes);
    this.blocks.set('9:0', Palette.factory().bytes);
    this.blocks.set('10:0', Uint8Array.from([82, 1, ...new Array(12).fill(0)]));
    this.blocks.set('2:0', encodeKeyColors(new Map()));
    for (let i = 0; i < 8; i++) this.blocks.set(`3:${i}`, new Uint8Array(512));
    FACTORY_LAYERS.forEach((l, i) => this.blocks.set(`1:${i}`, encodeMatrix(l)));
  }

  /** The real keyboard leaves out the unused end of these. */
  private packets(cmd: number, block: Uint8Array): number {
    return { 1: 36, 2: 27, 9: 35 }[cmd] ?? packetCount(block.length);
  }

  addEventListener(_: 'inputreport', fn: (e: HIDInputReportEvent) => void) {
    this.listeners.add(fn);
  }
  removeEventListener(_: 'inputreport', fn: (e: HIDInputReportEvent) => void) {
    this.listeners.delete(fn);
  }
  async sendFeatureReport() {
    throw new Error('not wired');
  }
  async receiveFeatureReport(): Promise<DataView> {
    throw new Error('not wired');
  }

  emit(frame: Uint8Array) {
    const data = new DataView(Uint8Array.from(frame.subarray(1)).buffer);
    const e = { reportId: frame[0], data } as HIDInputReportEvent;
    queueMicrotask(() => this.listeners.forEach((fn) => fn(e)));
  }

  async sendReport(id: number, body: BufferSource) {
    const frame = new Uint8Array(20);
    frame[0] = id;
    frame.set(new Uint8Array(body as ArrayBuffer), 1);
    const f = parseFrame(frame);
    if (!f) throw new Error('corrupt frame sent');

    if (this.asleep > 0) {
      this.asleep--;
      return;
    }
    if (f.cmd === CMD.identify) {
      const model = this.faults.model === undefined ? F87_PRO : this.faults.model;
      // A real one sends four more bytes after the model.
      if (model) this.emit(buildFrame(CMD.identify, 1, 0, 0, Uint8Array.from([...model, 1, 0, 0, 0])));
      return;
    }
    if (f.cmd & 0x40) {
      const cmd = f.cmd & ~0x40;
      if (this.faults.unsupported?.includes(f.cmd)) return;
      const block = this.blocks.get(`${cmd}:${f.arg}`)!;
      const count = this.packets(cmd, block);
      const phase = Math.floor(Math.random() * 4);
      for (let i = 0; i < count; i++) {
        if (this.faults.bluetooth && i !== count - 1 && (i + phase) % 4) continue;
        if (this.faults.loseOnce === i) {
          this.faults.loseOnce = undefined;
          continue;
        }
        const reply = buildFrame(f.cmd, count, i, f.arg, block.subarray(i * FRAME_DATA, (i + 1) * FRAME_DATA));
        this.emit(reply);
        if (this.faults.repeat === i) this.emit(reply);
      }
      return;
    }

    this.count++;
    if (this.count === this.faults.sleepAt) {
      this.asleep = this.faults.sleepFor!;
      // Whatever it was in the middle of receiving is gone.
      this.incoming = null;
      return;
    }
    if (this.faults.muteEvery && this.count % this.faults.muteEvery === 0) return;
    if (this.faults.rejectEvery && this.count % this.faults.rejectEvery === 0) {
      frame[2] |= 0x80;
      frame[19] = checksum(frame);
      this.emit(frame);
      return;
    }
    if (f.index === 0) this.incoming = new Reassembler(f.cmd, SIZES[f.cmd], f.arg);
    this.incoming!.push(f);
    if (this.incoming!.done) {
      // A short write leaves the rest of the block as it was.
      const id = `${f.cmd}:${f.arg}`;
      const block = Uint8Array.from(this.blocks.get(id)!);
      block.set(this.incoming!.result());
      this.blocks.set(id, block);
      this.writes.push(f.cmd);
    }
    this.emit(frame);
  }
}

const open = (faults?: Faults) => {
  const port = new FakeDongle(faults);
  return { port, kb: new Keyboard(new WirelessTransport(port, { pace: 0 }), 1) };
};

const faultCases: [string, Faults][] = [
  ['a clean link', {}],
  ['a repeated packet', { repeat: 0 }],
  ['a lost packet', { loseOnce: 4 }],
  ['rejected packets', { rejectEvery: 5 }],
  ['missing echoes', { muteEvery: 9 }],
];

for (const [name, faults] of faultCases) {
  test(`read, change and write back over ${name}`, async () => {
    const { port, kb } = open(faults);
    const snap = await kb.readAll();
    expect(snap.config.bytes).toEqual(factoryConfig().bytes);
    expect(snap.layers.map((l) => l?.size)).toEqual(FACTORY_LAYERS.map((l) => l.size));

    const next = snap.config.clone();
    next.effect = 7;
    next.sleep = 600;
    const palette = snap.palette!.clone();
    palette.set(7, 0, [1, 2, 3]);
    const after = await kb.apply({
      config: { base: snap.config, next },
      palette,
      layers: [{ id: 0, keys: new Map([[3, 0x29]]) }],
    });

    expect(after!.effect).toBe(7);
    expect(port.blocks.get('4:0')).toEqual(next.bytes);
    expect(port.blocks.get('9:0')).toEqual(palette.bytes);
    expect(port.blocks.get('1:0')).toEqual(encodeMatrix(new Map([[3, 0x29]])));
    expect(port.writes).toEqual([CMD.setMatrix, CMD.setConfig, CMD.setPalette]);
  });
}

test('a keyboard that falls asleep during a write is waited for, and the block starts over', async () => {
  // The third packet of the settings, and long enough to miss every retry and some checks.
  const { port, kb } = open({ sleepAt: 3, sleepFor: 12 });
  const said: boolean[] = [];
  kb.onAsleep = (a) => said.push(a);
  const { config } = await kb.readAll();
  const next = config.clone();
  next.effect = 7;
  const after = await kb.apply({ config: { base: config, next } });
  expect(after!.effect).toBe(7);
  expect(port.blocks.get('4:0')).toEqual(next.bytes);
  expect(said).toEqual([true, false]);
});

test('connecting to a sleeping keyboard waits, until told not to', async () => {
  const { port, kb } = open();
  port.asleep = 12;
  expect((await kb.readAll()).palette).not.toBeNull();

  port.asleep = Infinity;
  kb.onAsleep = (a) => a && kb.giveUp();
  await expect(kb.readAll()).rejects.toThrow('asleep');
  // Giving up once doesn't spoil the next try.
  port.asleep = 0;
  expect((await kb.readAll()).config.effect).toBe(factoryConfig().effect);
});

test('a real keyboard’s answers are understood', async () => {
  const { port, kb } = open();
  for (const [k, hex] of Object.entries(device.blocks)) {
    const block = new Uint8Array(SIZES[Number(k[0])]);
    block.set(hexToBytes(hex));
    port.blocks.set(k, block);
  }
  const snap = await kb.readAll();
  expect([snap.config.effect, snap.config.debounce, snap.config.sleep]).toEqual([1, 2, 2 * 30]);
  expect(bytesToHex(snap.config.bytes)).toBe(device.blocks['4:0']);
  expect(snap.palette!.get(1, 0)).toEqual([255, 89, 0]);
  // This one has Fn + 2 and the tap of 1 set to a left click.
  const changed = snap.layers.flatMap((l, i) =>
    [...l!].filter(([key, code]) => FACTORY_LAYERS[i].get(key) !== code).map(([key, code]) => [i, key, code]),
  );
  expect(changed).toEqual([
    [1, 13, 0x01010100],
    [3, 7, 0x01010100],
  ]);
  expect(FACTORY_LAYERS.flatMap((l, i) => [...l.keys()].filter((k) => !snap.layers[i]!.has(k)))).toEqual([]);
});

test('a setting changed on the keyboard meanwhile survives our write', async () => {
  const { port, kb } = open();
  const { config } = await kb.readAll();
  const onDevice = config.clone();
  onDevice.debounce = 5;
  port.blocks.set('4:0', onDevice.bytes);

  const next = config.clone();
  next.effect = 2;
  const after = await kb.apply({ config: { base: config, next } });
  expect([after!.effect, after!.debounce]).toEqual([2, 5]);
});

for (const [name, model] of [
  ['another model', [0x03, 0x00, 0x00, 0x00, 0x01, 0x0c]],
  ['a keyboard that won’t say what it is', null],
] as const) {
  test(`${name} is never written to`, async () => {
    for (const bluetooth of [false, true]) {
      const port = new FakeDongle({ model, bluetooth });
      const kb = new Keyboard(new (bluetooth ? BluetoothTransport : WirelessTransport)(port, { pace: 0 }), 1);
      expect(kb.readAll()).rejects.toThrow(WrongKeyboardError);
      expect(kb.readSettings()).rejects.toThrow(WrongKeyboardError);
      const base = factoryConfig();
      const next = base.clone();
      next.effect = 7;
      await expect(kb.apply({ config: { base, next }, layers: [{ id: 0, keys: new Map() }] })).rejects.toThrow(WrongKeyboardError);
      expect(port.writes).toEqual([]);
    }
  });
}

test('the model is asked for exactly as the OEM driver does', () => {
  expect(bytesToHex(buildFrame(CMD.identify, 1, 0, 0))).toBe('1305010000000000000000000000000000000019');
  expect([...buildWiredReport(CMD.identify, 1, null, F87_PRO.length).subarray(0, 8)]).toEqual([0x82, 1, 0, 1, 0, 6, 0, 0]);
});

test('a corrupt config is never written back', async () => {
  const { port, kb } = open();
  const broken = factoryConfig().bytes.slice();
  broken[126] = 0;
  port.blocks.set('4:0', broken);
  const base = factoryConfig();
  const next = base.clone();
  next.effect = 1;
  await expect(kb.apply({ config: { base, next } })).rejects.toThrow('nothing was written');
  expect(port.writes).toEqual([]);
});

test('a keyboard that won’t return its keys still connects', async () => {
  const { kb } = open({ unsupported: [CMD.getMatrix, CMD.getPalette, CMD.getKeyColors] });
  const snap = await kb.readAll();
  expect(snap.palette).toBeNull();
  expect(snap.layers).toEqual([null, null, null, null]);
});

test('macros longer than a block come back, and deleting the last one clears them', async () => {
  const { kb } = open();
  expect((await kb.readAll()).macros).toEqual([]);
  const events = Array.from({ length: 200 }, (_, i) => ({ type: 'key' as const, code: 4 + (i >> 1), ...(i % 2 && { release: true }), delay: i * 400 }));
  const macros = [{ name: 'Olá', events }, { name: '', events: [{ type: 'wheel' as const, code: -1, delay: 5 }] }];
  await kb.apply({ macros });
  expect((await kb.readAll()).macros).toEqual(macros);
  await kb.apply({ macros: [] });
  expect((await kb.readAll()).macros).toEqual([]);
});

test('notifications reach the app and don’t disturb a write', async () => {
  const { port, kb } = open();
  const seen: Notification[] = [];
  kb.transport.onNotification = (n) => seen.push(n);
  const { config } = await kb.readAll();
  const next = config.clone();
  next.effect = 1;
  port.emit(buildFrame(CMD.notify, 1, 0, 0, [0x05, 0x50, 0x01]));
  await kb.apply({ config: { base: config, next } });
  expect(seen).toEqual([{ type: 'battery', percent: 80 }]);
});

for (const withId of [true, false]) {
  test(`wired config round trip, ${withId ? 'with' : 'without'} the report ID in replies`, async () => {
    let block = factoryConfig().bytes;
    let asked = 0;
    const port: HidPort = {
      addEventListener() {},
      removeEventListener() {},
      sendReport: async () => {},
      async sendFeatureReport(id, body) {
        const b = new Uint8Array(body as ArrayBuffer);
        expect([id, b.length]).toEqual([6, 519]);
        asked = b[0];
        if (b[0] === 0x04) block = b.slice(7, 7 + 128);
      },
      async receiveFeatureReport() {
        const out = new Uint8Array(519);
        out[0] = asked;
        out.set(asked === 0x82 ? F87_PRO : block, 7);
        return new DataView((withId ? Uint8Array.from([6, ...out]) : out).buffer);
      },
    };
    const kb = new Keyboard(new WiredTransport(port, { pace: 0 }));
    const base = new Config(block);
    const next = base.clone();
    next.debounce = 4;
    const after = await kb.apply({ config: { base, next } });
    expect(after!.debounce).toBe(4);
  });
}

test('peeking at a sleeping keyboard gives up quietly', async () => {
  const { port, kb } = open();
  expect((await kb.peek())!.bytes).toEqual(port.blocks.get('4:0')!);
  let told = false;
  kb.onAsleep = () => (told = true);
  port.asleep = 99;
  expect(await kb.peek()).toBeNull();
  expect(told).toBe(false);
});

test('over the cable, the keyboard’s own messages arrive as report 6', () => {
  let say: (e: HIDInputReportEvent) => void = () => {};
  const port = { addEventListener: (_: string, fn: typeof say) => (say = fn) } as unknown as HidPort;
  const wired = new WiredTransport(port);
  const seen: Notification[] = [];
  wired.onNotification = (n) => seen.push(n);
  for (const data of [[0x0a, 7, 0], [0x0a, 5, 80, 1]]) say({ reportId: 6, data: new DataView(Uint8Array.from(data).buffer) } as HIDInputReportEvent);
  expect(seen).toEqual([{ type: 'applied' }, { type: 'battery', percent: 80 }]);
});

test('over Bluetooth the settings are read whole, and the large blocks held against what we know', async () => {
  const port = new FakeDongle({ bluetooth: true });
  const kb = new Keyboard(new BluetoothTransport(port, { pace: 0 }));
  const expected = { palette: Palette.factory(), keyColors: new Map(), layers: FACTORY_LAYERS, macros: [] };
  expect(await kb.battery()).toBe(82);
  expect((await kb.readSettings()).bytes).toEqual(port.blocks.get('4:0')!);
  for (const part of PARTS) expect(await kb.check(part, () => expected, 0)).toEqual({});

  port.blocks.set('1:1', encodeMatrix(new Map(Array.from({ length: 126 }, (_, i) => [i, 0x29]))));
  const found = await kb.check('layer1', () => expected, 0);
  expect(found!.layers![1].size).toBe(126);
  expect(found!.layers![0]).toBe(expected.layers[0]);
  port.asleep = 999;
  expect(await kb.check('layer1', () => expected, 0)).toBeNull();
});

test('over Bluetooth a save is confirmed packet by packet, and changes made with Fn arrive', async () => {
  const port = new FakeDongle({ bluetooth: true, rejectEvery: 4 });
  const kb = new Keyboard(new BluetoothTransport(port, { pace: 0 }));
  const base = factoryConfig();
  const next = base.clone();
  next.effect = 7;
  await kb.apply({ config: { base, next } });
  expect(port.blocks.get('4:0')!).toEqual(next.bytes);

  const pressed = next.clone();
  pressed.effect = 8;
  port.blocks.set('4:0', pressed.bytes);
  const seen: number[] = [];
  expect((await kb.peek(next, (c) => seen.push(c.effect)))!.effect).toBe(8);
  expect(seen[0]).toBe(8);
});
