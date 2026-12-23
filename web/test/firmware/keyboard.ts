/**
 * A keyboard made of AULA's own F87 firmware, running in an emulator.
 *
 * Reports go to the firmware the way its radio would hand them over, and what
 * it sends back is what a real one puts on the air. Settings are saved to the
 * emulated flash. Nothing here talks to hardware.
 */

import { Cpu } from './cpu';

/** Places in this build of the firmware. */
const AT = {
  reset: 0x9955,
  /** Interrupts go on here, and settings are loaded from flash. */
  ready: 0x8c0b,
  loadSettings: 0x9f67,
  /** A packet came in over the radio. */
  received: 0x0778,
  handled: 0x0f6a,
  /** Sends the next packet of a reply, if one is due. */
  reply: 0x3b9a,
  /** Hands a finished packet to the radio. */
  transmit: 0xa822,
  /** Waits for the radio before the echo of a write. */
  waiting: 0xacd4,
  /** The part of the main loop that takes up new settings. */
  apply: 0x8c71,
  applied: 0x8c91,
};
/** Variables in its external memory. */
const X = { radio: 0x0120, replying: 0x0d95, settings: 0x0309, effect: 0x009d };
/** Bit 1 is set while the radio is busy sending. */
const RADIO_FLAGS = 0x2c;
const PACKET = 0x35;
const PACKET_SIZE = 20;

const SECTOR = 512;
const ERASE = 0xe6;
const PROGRAM = 0x6e;
/** Everything from here up is settings. The rest is the program, which must never change. */
export const SETTINGS_FROM = 0xc600;

/** The part of HIDDevice the app uses. */
type Listener = (e: HIDInputReportEvent) => void;

export class FirmwareKeyboard {
  readonly flash = new Uint8Array(65536).fill(0xff);
  private readonly cpu: Cpu;
  private readonly listeners = new Set<Listener>();
  /** Where the firmware has erased or written, by sector. */
  readonly touched = new Set<number>();

  constructor(image: Uint8Array) {
    this.flash.set(image);
    this.cpu = new Cpu(this.flash);
    // The pin that says the radio is free.
    this.cpu.sfr[0xb0] = 0xff;
    this.cpu.onSfr = (at, value) => at === 0xf6 && value && this.store();
    this.cpu.run(AT.reset, AT.ready);
    this.cpu.sfr[0x81] = 0xc0;
    this.cpu.call(AT.loadSettings);
  }

  /** The settings it is working with now, as opposed to those it saved. */
  get running(): Uint8Array {
    return this.cpu.xram.slice(X.settings, X.settings + 128);
  }

  get effect(): number {
    return this.cpu.xram[X.effect];
  }

  /** Off and on again: only what is in flash survives. */
  restart(): FirmwareKeyboard {
    return new FirmwareKeyboard(this.flash);
  }

  /** The flash controller: erases a sector or writes a byte once it gets both keys. */
  private store(): void {
    const { sfr } = this.cpu;
    if (sfr[0xf5] !== 0x09 || sfr[0xf6] !== 0x06) return;
    const at = (sfr[0xf7] << 8) | sfr[0xfb];
    const sector = at - (at % SECTOR);
    if (sector < SETTINGS_FROM) throw new Error(`The firmware tried to change itself at ${at.toString(16)}`);
    this.touched.add(sector);
    if (sfr[0xf2] === ERASE) this.flash.fill(0xff, sector, sector + SECTOR);
    // Flash can only clear bits, so a missing erase shows up as wrong settings.
    else if (sfr[0xf2] === PROGRAM) this.flash[at] &= sfr[0xfc];
  }

  /** One report from the computer, and everything the keyboard says to it. `noise` is what the air does to its checksum. */
  exchange(report: Uint8Array, noise = 0): Uint8Array[] {
    const { xram, ram } = this.cpu;
    const out: Uint8Array[] = [];
    const listen = (pc: number) => {
      if (pc === AT.transmit) out.push(ram.slice(PACKET, PACKET + PACKET_SIZE));
      // Ours is never busy.
      if (pc === AT.waiting) ram[RADIO_FLAGS] &= ~2;
    };
    // The dongle adds a kind in front and a checksum behind.
    xram[X.radio] = 8;
    xram.set(report, X.radio + 1);
    let sum = 0;
    for (let i = 0; i <= PACKET_SIZE; i++) sum += xram[X.radio + i];
    xram[X.radio + PACKET_SIZE + 1] = (0x55 - sum) ^ noise;
    const run = (routine: number) => {
      ram[RADIO_FLAGS] &= ~2;
      this.cpu.call(routine, listen);
    };
    run(AT.received);
    while (xram[X.replying]) run(AT.reply);
    this.cpu.run(AT.apply, AT.applied);
    return out;
  }

  // ── HIDDevice ─────────────────────────────────────────────────────────────

  addEventListener(_: 'inputreport', fn: Listener): void {
    this.listeners.add(fn);
  }
  removeEventListener(_: 'inputreport', fn: Listener): void {
    this.listeners.delete(fn);
  }
  async sendFeatureReport(): Promise<void> {
    throw new Error('Only the radio is emulated');
  }
  async receiveFeatureReport(): Promise<DataView> {
    throw new Error('Only the radio is emulated');
  }
  async sendReport(id: number, body: BufferSource): Promise<void> {
    const bytes = ArrayBuffer.isView(body) ? new Uint8Array(body.buffer, body.byteOffset, body.byteLength) : new Uint8Array(body);
    for (const packet of this.exchange(Uint8Array.from([id, ...bytes]))) {
      const data = new DataView(packet.slice(1).buffer);
      queueMicrotask(() => this.listeners.forEach((fn) => fn({ reportId: packet[0], data } as HIDInputReportEvent)));
    }
  }
}
