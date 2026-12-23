/** An 8051, with the wide multiply and divide of the SinoWealth core the keyboards use. */

const signed = (v: number) => (v << 24) >> 24;

/** Bytes per instruction. */
const LENGTH = new Uint8Array(256).fill(1);
for (let o = 0; o < 256; o++) {
  const lo = o & 15;
  const hi = o >> 4;
  if (lo === 1) LENGTH[o] = 2;
  else if (lo >= 6) LENGTH[o] = [7, 8, 10].includes(hi) ? 2 : hi === 11 ? 3 : hi === 13 && lo >= 8 ? 2 : 1;
}
for (const o of [0x02, 0x10, 0x12, 0x20, 0x30, 0x43, 0x53, 0x63, 0x75, 0x85, 0x90, 0xb4, 0xb5, 0xd5]) LENGTH[o] = 3;
for (const o of [
  0x05, 0x15, 0x24, 0x25, 0x34, 0x35, 0x40, 0x42, 0x44, 0x45, 0x50, 0x52, 0x54, 0x55, 0x60, 0x62, 0x64, 0x65, 0x70, 0x72, 0x74, 0x80, 0x82,
  0x92, 0x94, 0x95, 0xa0, 0xa2, 0xb0, 0xb2, 0xc0, 0xc2, 0xc5, 0xd0, 0xd2, 0xe5, 0xf5,
])
  LENGTH[o] = 2;

export class Cpu {
  readonly ram = new Uint8Array(256);
  readonly sfr = new Uint8Array(256);
  readonly xram = new Uint8Array(65536);
  pc = 0;
  /** Called after a special register changes, for whatever hangs off it. */
  onSfr: ((address: number, value: number) => void) | null = null;
  private seed = 1;

  constructor(readonly flash: Uint8Array) {
    this.sfr[0x81] = 0xc0;
  }

  /** Runs a routine until it returns. */
  call(address: number, watch?: (pc: number) => void, limit = 5e6): void {
    const depth = this.sfr[0x81];
    this.push(0xff);
    this.push(0xff);
    this.run(address, 0xffff, watch, limit);
    if (this.sfr[0x81] !== depth) throw new Error('The stack is off after a call');
  }

  run(from: number, to: number, watch?: (pc: number) => void, limit = 5e6): void {
    this.pc = from;
    for (let n = 0; this.pc !== to; n++) {
      if (n > limit) throw new Error(`Stuck at ${this.pc.toString(16)}`);
      watch?.(this.pc);
      this.step();
    }
  }

  private get a() {
    return this.sfr[0xe0];
  }
  private set a(v: number) {
    this.sfr[0xe0] = v;
  }
  private get c() {
    return this.sfr[0xd0] >> 7;
  }
  private set c(v: number) {
    this.sfr[0xd0] = (this.sfr[0xd0] & 0x7f) | (v ? 0x80 : 0);
  }
  private get dptr() {
    return (this.sfr[0x83] << 8) | this.sfr[0x82];
  }
  private set dptr(v: number) {
    this.sfr[0x83] = v >> 8;
    this.sfr[0x82] = v;
  }
  private read(at: number): number {
    if (at < 128) return this.ram[at];
    // The timers. The firmware stirs them into its random numbers.
    if ((at >= 0x8a && at <= 0x8d) || (at >= 0xca && at <= 0xcd)) return (this.seed = (this.seed * 48271) % 0x7fffffff) & 255;
    return this.sfr[at];
  }
  private write(at: number, v: number): void {
    if (at < 128) this.ram[at] = v;
    else {
      this.sfr[at] = v;
      this.onSfr?.(at, v & 255);
    }
  }
  private where(bit: number): [number, number] {
    return bit < 128 ? [(bit >> 3) + 0x20, bit & 7] : [bit & 0xf8, bit & 7];
  }
  private bit(b: number): number {
    const [at, n] = this.where(b);
    return (this.read(at) >> n) & 1;
  }
  private setBit(b: number, v: number): void {
    const [at, n] = this.where(b);
    const old = at < 128 ? this.ram[at] : this.sfr[at];
    this.write(at, v ? old | (1 << n) : old & ~(1 << n));
  }
  private push(v: number): void {
    this.ram[++this.sfr[0x81]] = v;
  }
  private pop(): number {
    return this.ram[this.sfr[0x81]--];
  }
  private flags(carry: boolean, half: boolean, overflow: number): void {
    this.sfr[0xd0] = (this.sfr[0xd0] & 0x3b) | (carry ? 0x80 : 0) | (half ? 0x40 : 0) | (overflow ? 4 : 0);
  }
  private add(v: number, carry: number): void {
    const a = this.a;
    const r = a + v + carry;
    this.flags(r > 255, (a & 15) + (v & 15) + carry > 15, ~(a ^ v) & (a ^ r) & 0x80);
    this.a = r;
  }
  private subtract(v: number): void {
    const a = this.a;
    const c = this.c;
    const r = a - v - c;
    this.flags(r < 0, (a & 15) - (v & 15) - c < 0, (a ^ v) & (a ^ r) & 0x80);
    this.a = r;
  }

  step(): void {
    const { flash, ram, sfr, xram } = this;
    const at = this.pc;
    const op = flash[at];
    const b1 = flash[(at + 1) & 0xffff];
    const b2 = flash[(at + 2) & 0xffff];
    const word = (b1 << 8) | b2;
    const hi = op >> 4;
    const lo = op & 15;
    const bank = sfr[0xd0] & 0x18;
    this.pc = at + LENGTH[op];
    /** Every relative jump keeps its distance in the last byte. */
    const jump = () => (this.pc = (this.pc + signed(flash[this.pc - 1])) & 0xffff);
    const call = (to: number) => {
      this.push(this.pc);
      this.push(this.pc >> 8);
      this.pc = to;
    };

    if (lo === 1) {
      const to = ((at + 2) & 0xf800) | ((op >> 5) << 8) | b1;
      if (hi & 1) call(to);
      else this.pc = to;
      return;
    }

    // The half of the table that works on a register, or on what one points at.
    if (lo >= 6) {
      const r = lo >= 8 ? bank + (lo & 7) : ram[bank + (lo & 1)];
      switch (hi) {
        case 0x0: ram[r]++; return;
        case 0x1: ram[r]--; return;
        case 0x2: return this.add(ram[r], 0);
        case 0x3: return this.add(ram[r], this.c);
        case 0x4: this.a |= ram[r]; return;
        case 0x5: this.a &= ram[r]; return;
        case 0x6: this.a ^= ram[r]; return;
        case 0x7: ram[r] = b1; return;
        case 0x8: return this.write(b1, ram[r]);
        case 0x9: return this.subtract(ram[r]);
        case 0xa: ram[r] = this.read(b1); return;
        case 0xb:
          this.c = Number(ram[r] < b1);
          if (ram[r] !== b1) jump();
          return;
        case 0xc: [ram[r], this.a] = [this.a, ram[r]]; return;
        case 0xd:
          if (lo >= 8) {
            if (--ram[r]) jump();
          } else [ram[r], this.a] = [(ram[r] & 0xf0) | (this.a & 15), (this.a & 0xf0) | (ram[r] & 15)];
          return;
        case 0xe: this.a = ram[r]; return;
        case 0xf: ram[r] = this.a; return;
      }
    }

    const pointed = () => (sfr[0xa0] << 8) | ram[bank + (op & 1)];
    switch (op) {
      case 0x00: return;
      case 0x02: this.pc = word; return;
      case 0x12: return call(word);
      case 0x22: case 0x32: {
        const high = this.pop();
        this.pc = (high << 8) | this.pop();
        return;
      }
      case 0x73: this.pc = (this.a + this.dptr) & 0xffff; return;

      case 0x40: if (this.c) jump(); return;
      case 0x50: if (!this.c) jump(); return;
      case 0x60: if (!this.a) jump(); return;
      case 0x70: if (this.a) jump(); return;
      case 0x80: jump(); return;
      case 0x10:
        if (this.bit(b1)) {
          this.setBit(b1, 0);
          jump();
        }
        return;
      case 0x20: if (this.bit(b1)) jump(); return;
      case 0x30: if (!this.bit(b1)) jump(); return;
      case 0xb4: case 0xb5: {
        const v = op === 0xb4 ? b1 : this.read(b1);
        this.c = Number(this.a < v);
        if (this.a !== v) jump();
        return;
      }
      case 0xd5: {
        const v = (this.read(b1) - 1) & 255;
        this.write(b1, v);
        if (v) jump();
        return;
      }

      case 0x03: this.a = (this.a >> 1) | (this.a << 7); return;
      case 0x13: {
        const c = this.c;
        this.c = this.a & 1;
        this.a = (this.a >> 1) | (c << 7);
        return;
      }
      case 0x23: this.a = (this.a << 1) | (this.a >> 7); return;
      case 0x33: {
        const c = this.c;
        this.c = this.a >> 7;
        this.a = (this.a << 1) | c;
        return;
      }
      case 0xc4: this.a = (this.a << 4) | (this.a >> 4); return;
      case 0xe4: this.a = 0; return;
      case 0xf4: this.a = ~this.a; return;

      case 0x04: this.a++; return;
      case 0x14: this.a--; return;
      case 0x05: return this.write(b1, this.read(b1) + 1);
      case 0x15: return this.write(b1, this.read(b1) - 1);
      case 0x24: return this.add(b1, 0);
      case 0x25: return this.add(this.read(b1), 0);
      case 0x34: return this.add(b1, this.c);
      case 0x35: return this.add(this.read(b1), this.c);
      case 0x94: return this.subtract(b1);
      case 0x95: return this.subtract(this.read(b1));
      case 0x84: {
        const wide = sfr[0x86] & 8;
        const n = wide ? (sfr[0xf1] << 8) | this.a : this.a;
        const by = sfr[0xf0];
        this.c = 0;
        if (!by) return;
        if (wide) sfr[0xf1] = Math.floor(n / by) >> 8;
        this.a = Math.floor(n / by);
        sfr[0xf0] = n % by;
        return;
      }
      case 0xa4: {
        const wide = sfr[0x86] & 4;
        const n = (wide ? (sfr[0xf1] << 8) | this.a : this.a) * sfr[0xf0];
        this.a = n;
        sfr[0xf0] = n >> 8;
        if (wide) sfr[0xf1] = n >> 16;
        this.c = 0;
        return;
      }

      case 0x42: return this.write(b1, this.read(b1) | this.a);
      case 0x43: return this.write(b1, this.read(b1) | b2);
      case 0x44: this.a |= b1; return;
      case 0x45: this.a |= this.read(b1); return;
      case 0x52: return this.write(b1, this.read(b1) & this.a);
      case 0x53: return this.write(b1, this.read(b1) & b2);
      case 0x54: this.a &= b1; return;
      case 0x55: this.a &= this.read(b1); return;
      case 0x62: return this.write(b1, this.read(b1) ^ this.a);
      case 0x63: return this.write(b1, this.read(b1) ^ b2);
      case 0x64: this.a ^= b1; return;
      case 0x65: this.a ^= this.read(b1); return;

      case 0x72: this.c |= this.bit(b1); return;
      case 0x82: this.c &= this.bit(b1); return;
      case 0xa0: this.c |= this.bit(b1) ^ 1; return;
      case 0xb0: this.c &= this.bit(b1) ^ 1; return;
      case 0xa2: this.c = this.bit(b1); return;
      case 0x92: return this.setBit(b1, this.c);
      case 0xb2: return this.setBit(b1, this.bit(b1) ^ 1);
      case 0xb3: this.c ^= 1; return;
      case 0xc2: return this.setBit(b1, 0);
      case 0xc3: this.c = 0; return;
      case 0xd2: return this.setBit(b1, 1);
      case 0xd3: this.c = 1; return;

      case 0x74: this.a = b1; return;
      case 0x75: return this.write(b1, b2);
      case 0x85: return this.write(b2, this.read(b1));
      case 0xe5: this.a = this.read(b1); return;
      case 0xf5: return this.write(b1, this.a);
      case 0xc5: {
        const v = this.read(b1);
        this.write(b1, this.a);
        this.a = v;
        return;
      }
      case 0xc0: return this.push(this.read(b1));
      case 0xd0: return this.write(b1, this.pop());
      case 0x90: this.dptr = word; return;
      case 0xa3: this.dptr++; return;

      case 0x83: this.a = flash[(this.a + this.pc) & 0xffff]; return;
      case 0x93: this.a = flash[(this.a + this.dptr) & 0xffff]; return;
      case 0xe0: this.a = xram[this.dptr]; return;
      case 0xf0: xram[this.dptr] = this.a; return;
      case 0xe2: case 0xe3: this.a = xram[pointed()]; return;
      case 0xf2: case 0xf3: xram[pointed()] = this.a; return;
      default: throw new Error(`No such instruction: ${op.toString(16)} at ${at.toString(16)}`);
    }
  }
}
