/** One connected keyboard: reads its state, writes changes, checks they stuck. */

import type { LayerMap } from '../actions';
import { MODEL_CODE_SIZE, modelOf, type Model } from '../models';
import {
  CMD,
  CONFIG_SIZE,
  FRAME_DATA,
  Config,
  KEY_COLORS_SIZE,
  MACRO_BLOCK_SIZE,
  MATRIX_SIZE,
  MATRIX_TRAILER,
  PALETTE_SIZE,
  PALETTE_TRAILER,
  PLANE,
  Palette,
  type Reassembler,
  complete,
  decodeKeyColors,
  decodeMacros,
  decodeMatrix,
  encodeKeyColors,
  encodeMacros,
  encodeMatrix,
  macrosLength,
  type Macro,
  type RGB,
} from './protocol';
import { AsleepError, BLUETOOTH_READS, BluetoothTransport, HidError, WiredTransport, WirelessTransport, type Transport, type TransportOptions } from './transport';

export const WIRELESS_ID = { vendorId: 0x3554, productId: 0xfa09 };
export const BLUETOOTH_ID = { vendorId: 0x3554, productId: 0xfa07 };
export const WIRED_ID = { vendorId: 0x258a, productId: 0x010c };

/** The bytes we need of each block: seven colours for effects 0–20, and 126 keys. */
const PALETTE_USED = 21 * 21;
const COLORS_USED = PLANE * 3;
const MATRIX_USED = PLANE * 4;

/** How long to wait for someone to press a key, in milliseconds. */
const WAKE_TIMEOUT = 180_000;

export const HID_FILTERS: HIDDeviceFilter[] = [
  { ...WIRELESS_ID, usagePage: 0xff02 },
  { ...BLUETOOTH_ID, usagePage: 0xff02 },
  { ...WIRED_ID, usagePage: 0xff00 },
];

/** The interfaces that take commands, likeliest first: one device shows up as several. */
export function interfaces(devices: readonly HIDDevice[]): HIDDevice[] {
  const has = (d: HIDDevice, page: number) => d.collections.some((c) => c.usagePage === page);
  const find = (id: { vendorId: number; productId: number }, page: number) =>
    devices.find((d) => d.vendorId === id.vendorId && d.productId === id.productId && has(d, page));
  // Bluetooth first: it's only listed while the keyboard is on it, and a plugged-in dongle always is.
  return [find(BLUETOOTH_ID, 0xff02), find(WIRELESS_ID, 0xff02), find(WIRED_ID, 0xff00)].filter((d) => d !== undefined);
}

export const isBluetooth = (d: HIDDevice) => d.vendorId === BLUETOOTH_ID.vendorId && d.productId === BLUETOOTH_ID.productId;

export function transportFor(device: HIDDevice, options?: TransportOptions): Transport {
  if (device.vendorId === WIRED_ID.vendorId) return new WiredTransport(device, options);
  return new (device.productId === BLUETOOTH_ID.productId ? BluetoothTransport : WirelessTransport)(device, options);
}

/** Everything the keyboard reported. Optional parts are null if it wouldn't say. */
export interface Snapshot {
  config: Config;
  palette: Palette | null;
  keyColors: Map<number, RGB> | null;
  layers: (LayerMap | null)[];
  macros: Macro[] | null;
}

/** What the app believes the large blocks hold. */
export interface Expected {
  palette: Palette;
  keyColors: ReadonlyMap<number, RGB>;
  layers: readonly LayerMap[];
  macros: readonly Macro[];
}

/** What Bluetooth checks afterwards, soonest useful first. */
export const PARTS = ['palette', 'keyColors', 'layer0', 'layer1', 'layer2', 'layer3', 'macros'] as const;
export type Part = (typeof PARTS)[number];

/** What to write. Leave a part out to keep what is on the keyboard. */
export interface Changes {
  /** Applied on top of a fresh read; `base` is the config the edit started from. */
  config?: { base: Config; next: Config };
  palette?: Palette;
  keyColors?: ReadonlyMap<number, RGB>;
  layers?: { id: number; keys: LayerMap }[];
  macros?: readonly Macro[];
}

/** AULA's keyboards share their USB IDs, but each keeps its keys and settings its own way. */
export class WrongKeyboardError extends HidError {
  constructor(name?: string) {
    super(`${name ? `This is an AULA ${name}, which` : 'This keyboard'} doesn’t work here yet, so nothing was changed on it.`);
  }
}

export class Keyboard {
  private queue: Promise<unknown> = Promise.resolve();
  private queued = 0;
  /** Told when the keyboard falls asleep in the middle of something, and when it is back. */
  onAsleep: ((asleep: boolean) => void) | null = null;
  private gaveUp = false;
  private known: Model | null = null;
  private closed = false;

  constructor(
    readonly transport: Transport,
    /** Milliseconds between checks on a sleeping keyboard. */
    private readonly nap = 400,
  ) {}

  close(): void {
    this.closed = true;
    this.transport.close();
  }

  /** Stops waiting for a sleeping keyboard; what was going on fails. */
  giveUp(): void {
    this.gaveUp = true;
  }

  /**
   * Runs one block transfer. If the keyboard falls asleep, waits for it to wake
   * and starts the block over, since it may have forgotten the first half.
   */
  private async patiently<T>(run: () => Promise<T>): Promise<T> {
    for (let i = 0; ; i++) {
      try {
        return await run();
      } catch (e) {
        if (!(e instanceof AsleepError) || this.transport.kind === 'wired') throw e;
        // Awake after all: a bad patch of radio, or something it doesn't support.
        if (await this.answers()) {
          if (i >= 1) throw e;
        } else await this.wake();
      }
    }
  }

  private async answers(): Promise<boolean> {
    try {
      await this.transport.read(CMD.getConfig, 0, CONFIG_SIZE, 1);
      return true;
    } catch (e) {
      if (e instanceof AsleepError) return false;
      if (e instanceof HidError) return true;
      throw e;
    }
  }

  private async wake(): Promise<void> {
    this.onAsleep?.(true);
    try {
      const until = Date.now() + WAKE_TIMEOUT;
      while (!this.closed) {
        if (this.gaveUp || Date.now() > until) throw new AsleepError();
        await new Promise((r) => setTimeout(r, this.nap));
        if (!this.closed && (await this.answers())) return;
      }
      throw new HidError('The keyboard was disconnected.');
    } finally {
      this.onAsleep?.(false);
    }
  }

  /** Commands must never interleave, so everything goes through one queue. */
  private exclusive<T>(run: () => Promise<T>): Promise<T> {
    this.queued++;
    const start = () => {
      this.queued--;
      this.gaveUp = false;
      return run();
    };
    const next = this.queue.then(start, start);
    this.queue = next.catch(() => {});
    return next;
  }

  /** Asks which keyboard it is. Throws if the app doesn't know it, and nothing is written before that. */
  private async recognise(): Promise<Model> {
    if (this.known) return this.known;
    // The OEM driver asks with a 1 over the cable and a 0 over the air.
    const arg = this.transport.kind === 'wired' ? 1 : 0;
    let says: Uint8Array;
    try {
      says = await this.patiently(() => this.transport.read(CMD.identify, arg, MODEL_CODE_SIZE));
    } catch (e) {
      // It answers other questions but not this one.
      if (e instanceof AsleepError && !this.gaveUp && !this.closed && (await this.answers())) throw new WrongKeyboardError();
      throw e;
    }
    const model = modelOf(says);
    if (!model || typeof model === 'string') throw new WrongKeyboardError(model ?? undefined);
    return (this.known = model);
  }

  private async readConfig(): Promise<Config> {
    for (let i = 0; i < 3; i++) {
      const bytes = await this.patiently(() => this.transport.read(CMD.getConfig, 0, CONFIG_SIZE));
      if (Config.isValid(bytes)) return new Config(bytes);
    }
    throw new HidError('The keyboard returned settings that don’t make sense, so nothing was written.');
  }

  /** The settings as they are now, or null if it doesn't answer. Never waits for it to wake up. */
  peek(base?: Config, onChange?: (now: Config) => void): Promise<Config | null> {
    return this.exclusive(async () => {
      try {
        if (this.transport instanceof BluetoothTransport) {
          // It takes a moment to get everything, so changes are passed on as they come in.
          const seen = (block: Reassembler) => {
            const now = base && block.over(base.bytes);
            if (now && Config.isValid(now) && !block.agrees(base.bytes, CONFIG_SIZE)) onChange?.(new Config(now));
          };
          // Anything else the person asks for goes first.
          const block = await this.transport.sample(CMD.getConfig, 0, CONFIG_SIZE, BLUETOOTH_READS, seen, () => this.queued > 0 || this.closed);
          return block.done && Config.isValid(block.result()) ? new Config(block.result()) : null;
        }
        const bytes = await this.transport.read(CMD.getConfig, 0, CONFIG_SIZE, 2);
        return Config.isValid(bytes) ? new Config(bytes) : null;
      } catch {
        return null;
      }
    });
  }

  /** Which keyboard it is. */
  identify(): Promise<Model> {
    return this.exclusive(() => this.recognise());
  }

  /** Whether it is there right now. */
  answersNow(): Promise<boolean> {
    return this.exclusive(async () => (await this.answers()) || (await this.answers()));
  }

  /** Percent, or null if it won't say. */
  battery(): Promise<number | null> {
    return this.exclusive(async () => {
      if (this.transport.kind === 'wired') return null;
      try {
        const [percent] = await this.transport.read(CMD.getBattery, 0, FRAME_DATA, 2);
        return percent <= 100 ? percent : null;
      } catch {
        return null;
      }
    });
  }

  /**
   * Over Bluetooth a large block takes seconds to arrive whole. So most of it is
   * held against what the app expects, and only read in full if it differs.
   * Returns null if it wouldn't say. Never waits for the keyboard to wake up.
   */
  check(part: Part, expected: () => Expected, colorGroup: number): Promise<Partial<Expected> | null> {
    return this.exclusive(async () => {
      const by = this.transport;
      if (!(by instanceof BluetoothTransport)) return null;
      const now = expected();
      const { keys: all } = await this.recognise();
      const holds = async (cmd: number, arg: number, size: number, block: Uint8Array, used: number) =>
        (await by.sample(cmd, arg, size, 2)).agrees(block, used);
      const whole = async (cmd: number, arg: number, size: number, used: number, trailer: number | null) => {
        try {
          return complete(await by.read(cmd, arg, size), size, used, trailer);
        } catch {
          return null;
        }
      };
      if (part === 'palette') {
        if (await holds(CMD.getPalette, 0, PALETTE_SIZE, now.palette.bytes, PALETTE_USED)) return {};
        const block = await whole(CMD.getPalette, 0, PALETTE_SIZE, PALETTE_USED, PALETTE_TRAILER);
        return block && { palette: new Palette(block) };
      }
      if (part === 'keyColors') {
        if (await holds(CMD.getKeyColors, colorGroup, KEY_COLORS_SIZE, encodeKeyColors(now.keyColors), COLORS_USED)) return {};
        const block = await whole(CMD.getKeyColors, colorGroup, KEY_COLORS_SIZE, COLORS_USED, null);
        return block && { keyColors: decodeKeyColors(block, all.map((k) => k.index)) };
      }
      if (part === 'macros') {
        const macros = now.macros.length ? encodeMacros(now.macros) : new Uint8Array(MACRO_BLOCK_SIZE);
        let same = true;
        for (let at = 0; same && at < macros.length; at += MACRO_BLOCK_SIZE) {
          const block = macros.subarray(at, at + MACRO_BLOCK_SIZE);
          same = await holds(CMD.getMacros, at / MACRO_BLOCK_SIZE, MACRO_BLOCK_SIZE, block, block.length);
        }
        if (same) return {};
        const read: Uint8Array[] = [];
        for (let length = 1; read.length * MACRO_BLOCK_SIZE < length; ) {
          const block = await whole(CMD.getMacros, read.length, MACRO_BLOCK_SIZE, MACRO_BLOCK_SIZE, null);
          if (!block) return null;
          read.push(block);
          const total: number | null = read.length === 1 ? macrosLength(block) : length;
          if (total === null) return null;
          length = total;
        }
        const all = new Uint8Array(read.length * MACRO_BLOCK_SIZE);
        read.forEach((block, i) => all.set(block, i * MACRO_BLOCK_SIZE));
        const decoded = decodeMacros(all);
        return decoded && { macros: decoded };
      }
      const id = Number(part.slice(-1));
      if (await holds(CMD.getMatrix, id, MATRIX_SIZE, encodeMatrix(now.layers[id]), MATRIX_USED)) return {};
      const block = await whole(CMD.getMatrix, id, MATRIX_SIZE, MATRIX_USED, MATRIX_TRAILER);
      const keys = block && decodeMatrix(block);
      if (!keys || (id === 0 && keys.size === 0)) return null;
      return { layers: now.layers.map((l, i) => (i === id ? keys : l)) };
    });
  }

  /** Only the settings, which is what Bluetooth can bring in soon enough to wait for. */
  readSettings(): Promise<Config> {
    return this.exclusive(async () => {
      await this.recognise();
      return this.readConfig();
    });
  }

  readAll(onProgress?: (fraction: number) => void): Promise<Snapshot> {
    return this.exclusive(async () => {
      const model = await this.recognise();
      const config = await this.readConfig();
      onProgress?.(0.1);

      // The OEM app never reads these back, so treat them as a bonus.
      const palette = await this.optional(CMD.getPalette, 0, PALETTE_SIZE, PALETTE_USED, PALETTE_TRAILER);
      onProgress?.(0.3);
      const colors = palette && (await this.optional(CMD.getKeyColors, config.colorGroup, KEY_COLORS_SIZE, COLORS_USED, null));
      onProgress?.(0.4);
      const layers: (LayerMap | null)[] = [];
      for (let id = 0; id < 4; id++) {
        const known = id === 0 || layers[0] !== null;
        const block = known ? await this.optional(CMD.getMatrix, id, MATRIX_SIZE, MATRIX_USED, MATRIX_TRAILER) : null;
        const keys = block && decodeMatrix(block);
        layers.push(id === 0 && keys?.size === 0 ? null : keys);
        onProgress?.(0.4 + (id + 1) * 0.13);
      }
      return {
        config,
        palette: palette && new Palette(palette),
        keyColors: colors && decodeKeyColors(colors, model.keys.map((k) => k.index)),
        layers,
        macros: await this.readMacros(),
      };
    });
  }

  private async readMacros(): Promise<Macro[] | null> {
    const blocks: Uint8Array[] = [];
    let length: number | null = MACRO_BLOCK_SIZE;
    while (blocks.length * MACRO_BLOCK_SIZE < length) {
      const block = await this.optional(CMD.getMacros, blocks.length, MACRO_BLOCK_SIZE, MACRO_BLOCK_SIZE, null);
      if (!block) return null;
      blocks.push(block);
      if (blocks.length === 1) length = macrosLength(block);
      if (length === null) return null;
    }
    const all = new Uint8Array(blocks.length * MACRO_BLOCK_SIZE);
    blocks.forEach((b, i) => all.set(b, i * MACRO_BLOCK_SIZE));
    return decodeMacros(all);
  }

  private async optional(
    cmd: number,
    arg: number,
    size: number,
    used: number,
    trailer: number | null,
  ): Promise<Uint8Array | null> {
    try {
      return complete(await this.patiently(() => this.transport.read(cmd, arg, size, 2)), size, used, trailer);
    } catch (e) {
      if (this.gaveUp || this.closed) throw e;
      return null;
    }
  }

  /**
   * Writes changes in the order the OEM driver uses (keys, macros, settings,
   * colours) and returns the config that is now on the keyboard.
   */
  apply(changes: Changes, onProgress?: (fraction: number) => void): Promise<Config | null> {
    return this.exclusive(async () => {
      await this.recognise();
      // With no macros left, an empty directory takes the place of the old one.
      const macros = changes.macros ? (changes.macros.length ? encodeMacros(changes.macros) : new Uint8Array(MACRO_BLOCK_SIZE)) : null;
      const macroBlocks = macros ? Math.ceil(macros.length / MACRO_BLOCK_SIZE) : 0;

      let sent = 0;
      const total =
        (changes.layers?.length ?? 0) * MATRIX_SIZE +
        (macros?.length ?? 0) +
        (changes.config ? CONFIG_SIZE : 0) +
        (changes.palette ? PALETTE_SIZE : 0) +
        (changes.keyColors ? KEY_COLORS_SIZE : 0);
      const write = async (cmd: number, arg: number, block: Uint8Array) => {
        await this.patiently(() => this.transport.write(cmd, arg, block, (f) => onProgress?.((sent + f * block.length) / total)));
        sent += block.length;
      };

      for (const { id, keys } of changes.layers ?? []) await write(CMD.setMatrix, id, encodeMatrix(keys));
      for (let i = 0; i < macroBlocks; i++) {
        await write(CMD.setMacros, i, macros!.subarray(i * MACRO_BLOCK_SIZE, (i + 1) * MACRO_BLOCK_SIZE));
        await new Promise((r) => setTimeout(r, 100));
      }

      let written: Config | null = null;
      if (changes.config) {
        // Fn shortcuts can change settings behind our back: keep whatever is on
        // the keyboard now for each byte the user didn't touch. Bluetooth is slow
        // to read, and there the app has followed those as they happened.
        const slow = this.transport.kind === 'bluetooth';
        written = slow ? changes.config.next : rebase(changes.config.base, changes.config.next, await this.readConfig());
        await write(CMD.setConfig, 0, written.bytes);
      }
      if (changes.palette) await write(CMD.setPalette, 0, changes.palette.bytes);
      if (changes.keyColors) {
        await write(CMD.setKeyColors, written?.colorGroup ?? 0, encodeKeyColors(changes.keyColors));
      }

      // Over Bluetooth, every packet having been confirmed has to do.
      if (changes.config && written && this.transport.kind !== 'bluetooth') {
        const now = await this.readConfig();
        const { base, next } = changes.config;
        const stuck = next.bytes.every((b, i) => b === base.bytes[i] || now.bytes[i] === b);
        if (!stuck) throw new HidError('The keyboard didn’t keep the new settings. Write again.');
        written = now;
      }
      return written;
    });
  }
}

export function rebase(base: Config, next: Config, fresh: Config): Config {
  return new Config(fresh.bytes.map((b, i) => (next.bytes[i] !== base.bytes[i] ? next.bytes[i] : b)));
}
