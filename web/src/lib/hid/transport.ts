/** Reliable block reads and writes over the dongle, Bluetooth or the USB cable. */

import {
  CMD,
  FRAME_SIZE,
  Reassembler,
  WIRED_REPORT_ID,
  WIRED_REPORT_SIZE,
  WIRELESS_REPORT_ID,
  buildFrame,
  buildWiredReport,
  bytesToHex,
  packetize,
  parseFrame,
  parseNotification,
  type Notification,
  type ParsedFrame,
} from './protocol';

/** The part of HIDDevice we use, so tests can stand in for a keyboard. */
export interface HidPort {
  sendReport(id: number, data: BufferSource): Promise<void>;
  sendFeatureReport(id: number, data: BufferSource): Promise<void>;
  receiveFeatureReport(id: number): Promise<DataView>;
  addEventListener(type: 'inputreport', fn: (e: HIDInputReportEvent) => void): void;
  removeEventListener(type: 'inputreport', fn: (e: HIDInputReportEvent) => void): void;
}

export interface LogEntry {
  at: number;
  dir: 'tx' | 'rx' | 'note';
  text: string;
}

export interface TransportOptions {
  log?: (e: LogEntry) => void;
  /** Multiplies every delay; tests use 0. */
  pace?: number;
}

export class HidError extends Error {}

/** Not a word from the keyboard. Over the air, that nearly always means it went to sleep. */
export class AsleepError extends HidError {
  constructor() {
    super('Your keyboard is asleep. Press any key on it, then try again. Your changes are still here.');
  }
}

export type Link = 'wireless' | 'bluetooth' | 'wired';

export interface Transport {
  readonly kind: Link;
  read(cmd: number, arg: number, size: number, attempts?: number): Promise<Uint8Array>;
  write(cmd: number, arg: number, block: Uint8Array, onSent?: (fraction: number) => void): Promise<void>;
  onNotification: ((n: Notification) => void) | null;
  close(): void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ── 2.4 GHz dongle ──────────────────────────────────────────────────────────

/** The OEM driver waits this long before every packet. */
const PACKET_GAP = 15;
const ECHO_TIMEOUT = 250;
const READ_IDLE_TIMEOUT = 300;
const ATTEMPTS = 5;

export class WirelessTransport implements Transport {
  readonly kind: Link = 'wireless';
  onNotification: ((n: Notification) => void) | null = null;

  protected waiting: ((f: ParsedFrame) => void) | null = null;
  protected readonly pace: number;

  constructor(
    private readonly port: HidPort,
    private readonly options: TransportOptions = {},
  ) {
    this.pace = options.pace ?? 1;
    port.addEventListener('inputreport', this.onReport);
  }

  close(): void {
    this.port.removeEventListener('inputreport', this.onReport);
    this.waiting = null;
  }

  async read(cmd: number, arg: number, size: number, attempts = ATTEMPTS): Promise<Uint8Array> {
    // Packets that did arrive are kept between attempts, so a retry only has to
    // fill the gaps.
    const block = new Reassembler(cmd, size, arg);
    for (let i = 0; i < attempts && !block.done; i++) {
      if (i > 0) this.note(`Read 0x${cmd.toString(16)}: got ${block.received} packets, asking again`);
      await sleep(PACKET_GAP * this.pace);
      await this.collect(block, buildFrame(cmd, 1, 0, arg));
    }
    if (!block.received) throw new AsleepError();
    if (!block.done) throw new HidError('Part of the keyboard’s answer got lost. Move closer and try again.');
    return block.result();
  }

  private async collect(block: Reassembler, request: Uint8Array): Promise<void> {
    let last = performance.now();
    this.waiting = (f) => {
      block.push(f);
      last = performance.now();
    };
    try {
      await this.send(request);
      last = performance.now();
      while (!block.done && performance.now() - last < READ_IDLE_TIMEOUT * Math.max(this.pace, 0.05)) await sleep(2);
    } finally {
      this.waiting = null;
    }
  }

  async write(cmd: number, arg: number, block: Uint8Array, onSent?: (fraction: number) => void): Promise<void> {
    const frames = packetize(cmd, arg, block);
    for (const [i, frame] of frames.entries()) {
      await this.sendAcknowledged(frame);
      onSent?.((i + 1) / frames.length);
    }
  }

  private async sendAcknowledged(frame: Uint8Array): Promise<void> {
    let heard = false;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      await sleep(PACKET_GAP * this.pace);
      const echo = this.echoOf(frame);
      await this.send(frame);
      const result = await echo;
      if (result === 'ok') return;
      heard ||= result === 'rejected';
      this.note(`Packet ${frame[3]} ${result === 'rejected' ? 'was rejected' : 'got no echo'}, sending again`);
    }
    if (!heard) throw new AsleepError();
    throw new HidError('The signal is too weak to save. Move closer and try again. Your changes are still here.');
  }

  private echoOf(frame: Uint8Array): Promise<'ok' | 'rejected' | 'timeout'> {
    return new Promise((resolve) => {
      const finish = (r: 'ok' | 'rejected' | 'timeout') => {
        clearTimeout(timer);
        this.waiting = null;
        resolve(r);
      };
      const timer = setTimeout(() => finish('timeout'), ECHO_TIMEOUT * Math.max(this.pace, 0.05));
      this.waiting = (f) => {
        if (f.cmd === frame[1] && f.index === frame[3]) finish(f.rejected ? 'rejected' : 'ok');
      };
    });
  }

  protected async send(frame: Uint8Array): Promise<void> {
    this.options.log?.({ at: Date.now(), dir: 'tx', text: bytesToHex(frame, ' ') });
    await this.port.sendReport(WIRELESS_REPORT_ID, frame.slice(1));
  }

  private onReport = (e: HIDInputReportEvent) => {
    if (e.reportId !== WIRELESS_REPORT_ID) return;
    const bytes = new Uint8Array(FRAME_SIZE);
    bytes[0] = e.reportId;
    bytes.set(new Uint8Array(e.data.buffer, e.data.byteOffset, Math.min(e.data.byteLength, FRAME_SIZE - 1)), 1);
    this.options.log?.({ at: Date.now(), dir: 'rx', text: bytesToHex(bytes, ' ') });
    const f = parseFrame(bytes);
    if (!f) return;
    if (f.cmd === CMD.notify) this.onNotification?.(parseNotification(f.data));
    else this.waiting?.(f);
  };

  private note(text: string) {
    this.options.log?.({ at: Date.now(), dir: 'note', text });
  }
}

// ── Bluetooth ───────────────────────────────────────────────────────────────

/** The settings take about 3 and a key layer 9, on a real keyboard. */
export const BLUETOOTH_READS = 40;
/** The keyboard is done answering when this long passes without a packet. */
const BLUETOOTH_QUIET = 60;

/**
 * The same frames as over the dongle, and writes are confirmed just the same.
 * But the keyboard sends a reply faster than Bluetooth collects it, so most of
 * its packets are lost, and mostly the same ones, as the timing repeats. Asking
 * in bursts makes it start over at odd moments, and that brings them all in.
 */
export class BluetoothTransport extends WirelessTransport {
  override readonly kind = 'bluetooth';

  override async read(cmd: number, arg: number, size: number, attempts = BLUETOOTH_READS): Promise<Uint8Array> {
    const block = await this.sample(cmd, arg, size, attempts);
    if (!block.received) throw new AsleepError();
    if (!block.done) throw new HidError('Bluetooth lost part of the keyboard’s answer. Try again, or use the dongle.');
    return block.result();
  }

  /** Whatever arrives in this many tries. */
  async sample(cmd: number, arg: number, size: number, reads: number, onPart?: (block: Reassembler) => void, stop?: () => boolean): Promise<Reassembler> {
    const block = new Reassembler(cmd, size, arg);
    const ask = buildFrame(cmd, 1, 0, arg);
    // Answering something else first moves the reply a little more.
    const other = buildFrame(cmd === CMD.getBattery ? CMD.getConfig : CMD.getBattery, 1, 0, 0);
    const times = (n: number) => new Array<Uint8Array>(n).fill(ask);
    const ways = [[other, ...times(10)], times(10), [other, ...times(5)]];
    let silent = 0;
    // Silence is a keyboard asleep; there is no use in going on for long.
    for (let i = 0; i < reads && !block.done && silent < ATTEMPTS && !stop?.(); i++) {
      const before = block.received;
      let last = 0;
      let answered = false;
      this.waiting = (f) => {
        last = performance.now();
        answered ||= f.cmd === cmd;
        block.push(f);
      };
      try {
        for (const frame of ways[i % ways.length]) await this.send(frame);
        const start = performance.now();
        const wait = (ms: number) => ms * Math.max(this.pace, 0.05);
        // Even with everything in: it ignores new questions until it has finished.
        while (last ? performance.now() - last < wait(BLUETOOTH_QUIET) : performance.now() - start < wait(ECHO_TIMEOUT)) await sleep(2);
      } finally {
        this.waiting = null;
      }
      silent = answered ? 0 : silent + 1;
      if (block.received > before) onPart?.(block);
    }
    return block;
  }
}

// ── USB cable ───────────────────────────────────────────────────────────────

const WIRED_GAP = 20;
const WIRED_RETRY_GAP = 70;
const WIRED_ATTEMPTS = 3;
const WIRED_BLOCK = 512;

export class WiredTransport implements Transport {
  readonly kind = 'wired';
  onNotification: ((n: Notification) => void) | null = null;
  private readonly pace: number;

  constructor(
    private readonly port: HidPort,
    private readonly options: TransportOptions = {},
  ) {
    this.pace = options.pace ?? 1;
    port.addEventListener('inputreport', this.onReport);
  }

  close(): void {
    this.port.removeEventListener('inputreport', this.onReport);
  }

  private onReport = (e: HIDInputReportEvent) => {
    if (e.reportId !== WIRED_REPORT_ID) return;
    const bytes = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength);
    this.options.log?.({ at: Date.now(), dir: 'rx', text: `06 ${bytesToHex(bytes, ' ')}` });
    if (bytes[0] === CMD.notify) this.onNotification?.(parseNotification(bytes.subarray(1)));
  };

  async read(cmd: number, arg: number, size: number, attempts = WIRED_ATTEMPTS): Promise<Uint8Array> {
    return this.retry(attempts, async () => {
      await this.send(buildWiredReport(cmd, arg, null, size));
      await sleep(WIRED_GAP * this.pace);
      const view = await this.port.receiveFeatureReport(WIRED_REPORT_ID);
      const raw = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
      // Browsers disagree on whether the report ID is included.
      const body = raw.length >= WIRED_REPORT_SIZE || raw[0] === WIRED_REPORT_ID ? raw.subarray(1) : raw;
      this.options.log?.({ at: Date.now(), dir: 'rx', text: summary(body) });
      if (body.length < 7 + size) throw new HidError('The keyboard sent a short reply.');
      return body.slice(7, 7 + size);
    });
  }

  async write(cmd: number, arg: number, block: Uint8Array, onSent?: (fraction: number) => void): Promise<void> {
    if (block.length > WIRED_BLOCK) throw new RangeError('Wired blocks hold at most 512 bytes');
    await this.retry(WIRED_ATTEMPTS, () => this.send(buildWiredReport(cmd, arg, block)));
    onSent?.(1);
  }

  private async send(body: Uint8Array): Promise<void> {
    await sleep(WIRED_GAP * this.pace);
    this.options.log?.({ at: Date.now(), dir: 'tx', text: summary(body) });
    await this.port.sendFeatureReport(WIRED_REPORT_ID, Uint8Array.from(body));
  }

  private async retry<T>(attempts: number, run: () => Promise<T>): Promise<T> {
    for (let i = 1; ; i++) {
      try {
        return await run();
      } catch (e) {
        if (i >= attempts) throw e;
        await sleep(WIRED_RETRY_GAP * this.pace);
      }
    }
  }
}

/** Feature reports are 520 bytes; log the header and the start of the data. */
function summary(body: Uint8Array): string {
  return `06 ${bytesToHex(body.subarray(0, 39), ' ')} … (${body.length + 1} bytes)`;
}
