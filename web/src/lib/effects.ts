/**
 * The keyboard's lighting effects, one LED at a time.
 *
 * A port of the firmware's effect code: same grid, tables, random generator and
 * timers, including how long each step keeps its processor busy. Names, ids and
 * which options each effect takes are the OEM's. See docs/PROTOCOL.md.
 */

import { COLORFUL, DEFAULT_PALETTE, EFFECT_OFF, EFFECT_PER_KEY, LEVELS, STRIP, clamp, type EffectParams, type RGB, type Strip } from './hid/protocol';
import { ANGLE, BAND, BREATH, FALL, PERIOD, RING, RISE, WHEEL } from './firmware-tables';
import { F87_LAYOUT, type Layout } from './layout';

export interface EffectInfo {
  id: number;
  name: string;
  about: string;
  /** Takes a colour. The others are always multicoloured. */
  color: boolean;
  speed: boolean;
  /** Responds to key presses. */
  reactive?: boolean;
  /** Can run the other way. The OEM app never offers this. */
  reversible?: boolean;
}

/** In the order Fn + Insert goes through them. After the last come the painted keys, then Off. */
export const EFFECTS: readonly EffectInfo[] = [
  { id: 1, name: 'Steady', about: 'Every key, one constant light', color: true, speed: false },
  { id: 2, name: 'Breathe', about: 'The whole board fades in and out', color: true, speed: true },
  { id: 3, name: 'Rainbow', about: 'The whole board drifts through the spectrum', color: false, speed: true },
  { id: 4, name: 'Flash', about: 'Each press shoots light along its row', color: true, speed: true, reactive: true },
  { id: 5, name: 'Rain', about: 'Random keys light and fade', color: true, speed: true },
  { id: 7, name: 'Ripples', about: 'Each press sends out a ring', color: true, speed: true, reactive: true },
  { id: 8, name: 'Stars', about: 'Keys twinkle gently', color: true, speed: true },
  { id: 10, name: 'Snake', about: 'A trail winds through every row', color: true, speed: true },
  { id: 11, name: 'Stream', about: 'Bands of colour flow across the board', color: true, speed: true, reversible: true },
  { id: 12, name: 'React', about: 'Each key you press lights, then fades', color: true, speed: true, reactive: true },
  { id: 13, name: 'Sine', about: 'A wave ripples along the rows', color: true, speed: true },
  { id: 15, name: 'Windmill', about: 'Coloured blades turn around the centre', color: false, speed: true, reversible: true },
  { id: 16, name: 'Waterfall', about: 'Colour pours down from the top row', color: false, speed: true, reversible: true },
  { id: 17, name: 'Blossom', about: 'Rings open outward from the centre', color: false, speed: true },
];

export const OFF: EffectInfo = { id: EFFECT_OFF, name: 'Off', about: 'No lighting', color: false, speed: false };
export const PER_KEY: EffectInfo = {
  id: EFFECT_PER_KEY,
  name: 'Per-key',
  about: 'Your own colour on every key',
  color: false,
  speed: false,
};

export function effectInfo(id: number): EffectInfo {
  return (
    [...EFFECTS, OFF, PER_KEY].find((e) => e.id === id) ?? {
      id,
      name: `Effect ${id}`,
      about: 'Not one this keyboard advertises',
      color: true,
      speed: true,
    }
  );
}

// ── The key grid ────────────────────────────────────────────────────────────

/** Six rows, by as many columns as the keyboard's matrix has. */
const ROWS = 6;
/** The middle of the board in the firmware's tables, which are for the F87's 17 columns. */
const MIDDLE = 8;

interface Grid {
  cols: number;
  /** The cell of each key, in the layout's order. */
  cells: readonly number[];
  cellOf: ReadonlyMap<number, number>;
  /** Each cell's ring around the centre, and its place on Windmill's circle. */
  ring: readonly number[];
  angle: readonly number[];
}

const grids = new WeakMap<Layout, Grid>();
/**
 * The grid the firmware draws on. Row 5's letters sit one place right of their
 * wiring. The F87's comes from its firmware; for the others the same tables are
 * moved to their middle, and go on past the edge where the board is wider.
 */
function gridOf(layout: Layout): Grid {
  const kept = grids.get(layout);
  if (kept) return kept;
  const cols = Math.max(...layout.keys.map(({ index }) => Math.floor(index / ROWS))) + 1;
  const cells = layout.keys.map(({ index }) => {
    const row = index % ROWS;
    const col = Math.floor(index / ROWS);
    return row * cols + (row === 4 && col > 0 && col < 12 ? col + 1 : col);
  });
  const shift = MIDDLE - (cols - 1) / 2;
  const table = <T>(at: (row: number, col: number, past: number) => T) =>
    Array.from({ length: ROWS * cols }, (_, i) => {
      const col = (i % cols) + shift;
      const near = Math.max(0, Math.min(RING[0].length - 1, col));
      return at(Math.floor(i / cols), near, Math.abs(col - near));
    });
  const grid: Grid = {
    cols,
    cells,
    cellOf: new Map(layout.keys.map((k, i) => [k.index, cells[i]])),
    ring: table((row, col, past) => {
      // Places without a key on the F87 take after their neighbour.
      let at = col;
      while (RING[row][at] === '-') at--;
      return parseInt(RING[row][at], 16) + past;
    }),
    angle: table((row, col) => ANGLE[row * RING[0].length + col]),
  };
  grids.set(layout, grid);
  return grid;
}

const HUES = 192;
/** Two channels at a time, on the firmware's own curve rather than a straight line. */
const HUE: readonly RGB[] = Array.from({ length: HUES }, (_, i) => {
  const up = RISE[i % 32];
  const down = FALL[i % 32];
  const six: RGB[] = [[255, up, 0], [down, 255, 0], [0, 255, up], [0, down, 255], [up, 0, 255], [255, 0, down]];
  return six[i >> 5];
});
const wrap = (n: number, size: number) => ((n % size) + size) % size;
const hue = (n: number): RGB => HUE[wrap(n, HUES)];
const swap = ([r, g, b]: RGB): RGB => [b, g, r];
const dim = ([r, g, b]: RGB, level: number, full: number): RGB => [Math.floor((r * level) / full), Math.floor((g * level) / full), Math.floor((b * level) / full)];

// ── Timing ──────────────────────────────────────────────────────────────────

/** A key that has just lit. Each fade takes one away (two in Sine). */
const LIT = 32;

/**
 * What one step costs the keyboard's processor, in milliseconds. It is often
 * more than the wait the effect asks for, and then it sets the real speed.
 * Counted from the firmware, scaled to a filmed keyboard (Waterfall: 15.6 ms).
 */
const STEP_COST: Record<number, number> = { 1: 10.5, 2: 19.4, 3: 15, 4: 2.7, 5: 2.1, 7: 5.5, 8: 1.5, 10: 0.5, 11: 17.9, 12: 31.9, 13: 8, 15: 26.6, 16: 15.4, 17: 18.9 };
const FADE_COST = 32.2;
/** Stream in one colour also dims each column. */
const costOf = ({ effect, params }: Running) => (STEP_COST[effect] ?? 0) + (effect === 11 && params.slot !== COLORFUL ? 2.1 : 0);
const LOOP_COST = 0.2;

type Running = Pick<Lighting, 'effect' | 'params'>;

/** Milliseconds between fades. A fade that takes longer runs back to back. */
const FADE_WAIT: Record<number, number> = { 4: 16, 5: 11, 7: 16, 8: 16, 10: 16, 13: 3 };
/** These start counting to the next step before they draw; the others, after. */
const EARLY = new Set([16, 17]);
/** Steady opens ring by ring, then holds. */
const RINGS = 11;
const RING_WAIT = 40;

const waitFor = ({ effect, params }: Running) => PERIOD[effect]?.[clamp(params.speed, 0, 4)] ?? RING_WAIT;

/** How often a strip gets its turn: the strips wait while the keys are being drawn. */
export function stripWait(wait: number, keys?: Running): number {
  if (!keys || keys.effect === 1 || !STEP_COST[keys.effect]) return wait;
  const step = costOf(keys);
  const period = waitFor(keys);
  let busy = step;
  let cycle = EARLY.has(keys.effect) ? Math.max(period, step) : period + step;
  if (FADE_WAIT[keys.effect]) {
    busy = FADE_COST + step * Math.min(1, FADE_COST / cycle);
    cycle = busy;
  }
  // Shorter than a draw: a turn after each one, plus any that fit between. Longer: sometimes late.
  return busy > wait ? cycle / (1 + Math.floor((cycle - busy) / wait)) : wait + busy ** 2 / (2 * cycle);
}

export interface Lighting {
  effect: number;
  params: EffectParams;
  color: RGB;
  keyColors: ReadonlyMap<number, RGB>;
  /** Steps of brightness, off included. Five unless it says otherwise. */
  levels?: number;
}

/** Colours are 0–1 per channel, in the layout's order: `out[i * 3 + channel]`. */
export class EffectSim {
  readonly out: Float32Array;
  private readonly grid: Grid;
  private readonly cols: number;
  /** Goes up whenever `out` may have changed, so nobody has to draw the same picture twice. */
  version = 0;
  private drawn = -1;
  /** The settings changed since the last step. */
  private fresh = true;
  private effect = -1;
  private l!: Lighting;
  private seed: number;

  /** Milliseconds: now, and when the two timers were last cleared. */
  private now = 0;
  private due = 0;
  private stepped = 0;
  private faded = 0;

  /** Per cell: the light it shows, the colour it was lit in, how much is left. */
  private shown: RGB[] = [];
  private ink: RGB[] = [];
  private readonly level: Uint8Array;
  private readonly rising: Uint8Array;

  private phase = 0;
  /** Fronts moving across the grid: a bit per row in each column. */
  private readonly left: Uint8Array;
  private readonly right: Uint8Array;
  private readonly up: Uint8Array;
  private readonly down: Uint8Array;
  private readonly drops: Int8Array;
  private snake = { row: 0, col: 0, right: true, down: true };
  private pressed: number[] = [];

  constructor(
    private readonly layout: Layout,
    seed = 0,
  ) {
    this.seed = seed;
    this.grid = gridOf(layout);
    const cols = (this.cols = this.grid.cols);
    this.out = new Float32Array(layout.keys.length * 3);
    this.level = new Uint8Array(ROWS * cols);
    this.rising = new Uint8Array(ROWS * cols);
    this.left = new Uint8Array(cols + 1);
    this.right = new Uint8Array(cols + 1);
    this.up = new Uint8Array(cols);
    this.down = new Uint8Array(cols);
    this.drops = new Int8Array(cols);
  }

  private at(row: number, col: number): number {
    return row * this.cols + col;
  }

  /** A key went down. `index` is its matrix index. */
  press(index: number): void {
    const cell = this.grid.cellOf.get(index);
    if (cell !== undefined && this.pressed.length < 10) this.pressed.push(cell);
  }

  /** Advances by `dt` seconds and fills `out`. */
  step(dt: number, l: Lighting): Float32Array {
    if (l !== this.l) {
      this.version++;
      this.fresh = true;
    }
    this.l = l;
    const { cells } = this.grid;
    if (l.effect !== this.effect) this.start(l.effect);
    if (l.effect !== EFFECT_OFF && l.effect !== EFFECT_PER_KEY) {
      this.now += Math.min(dt, 0.5) * 1000;
      while (this.due <= this.now) this.loop();
    }
    if (this.version === this.drawn) return this.out;
    this.drawn = this.version;
    if (l.effect === EFFECT_OFF) return this.out.fill(0);
    if (l.effect === EFFECT_PER_KEY) this.layout.keys.forEach((k, i) => (this.shown[cells[i]] = l.keyColors.get(k.index) ?? BLACK));
    const top = (l.levels ?? LEVELS) - 1;
    const bright = clamp(l.params.brightness, 0, top) / top;
    for (let i = 0; i < cells.length; i++) for (let c = 0; c < 3; c++) this.out[i * 3 + c] = (this.shown[cells[i]][c] / 255) * bright;
    return this.out;
  }

  /** Whether the picture stays as it is until the settings change. */
  get still(): boolean {
    return this.effect === EFFECT_OFF || this.effect === EFFECT_PER_KEY || (this.effect === 1 && this.phase === RINGS && !this.fresh);
  }

  private start(effect: number): void {
    this.effect = effect;
    this.version++;
    this.due = this.stepped = this.now;
    this.faded = -Infinity;
    this.shown = Array.from(this.level, () => BLACK);
    this.ink = this.shown.slice();
    this.level.fill(0);
    this.rising.fill(0);
    this.phase = 0;
    for (const front of [this.left, this.right, this.up, this.down]) front.fill(0);
    this.drops.fill(-1);
    this.snake = { row: 0, col: 0, right: true, down: true };
    this.pressed = [];
    if (effect === 13) for (const front of [this.left, this.right, this.up, this.down]) front[SINE_COL] = 1;
  }

  /** One turn of the firmware's main loop: take a key, fade if it's time, step if it's time. */
  private loop(): void {
    let t = this.due;
    const key = this.pressed.shift();
    if (key !== undefined && [4, 7, 12].includes(this.effect)) {
      this.stepped = this.faded = t;
      if (this.effect === 12) this.light(key);
      else this.open(key);
    }
    const fadeWait = FADE_WAIT[this.effect];
    if (fadeWait && ticks(this.faded, t) >= fadeWait) {
      this.faded = t;
      if (this.effect === 8) this.twinkle();
      else this.fade(this.effect === 13 ? 2 : 1);
      t += FADE_COST;
    }
    const wait = waitFor(this.l);
    if (ticks(this.stepped, t) >= wait) {
      const begun = t;
      this.advance();
      t += costOf(this.l);
      this.stepped = EARLY.has(this.effect) ? begun : t;
    }
    t += LOOP_COST;
    // Nothing happens until the next timer or key, so skip the empty turns.
    const next = Math.min(Math.floor(this.stepped) + wait, fadeWait ? Math.floor(this.faded) + fadeWait : Infinity);
    this.due = this.pressed.length ? t : Math.max(t, Math.min(next, Math.max(t, this.now + 0.001)));
  }

  private advance(): void {
    // Steady has nothing new to show once it's open.
    if (this.still) return;
    this.fresh = false;
    // What fades keeps count itself, because most of its steps light nothing.
    if (!FADE_WAIT[this.effect] && this.effect !== 12) this.version++;
    const { params, color } = this.l;
    const multi = params.slot === COLORFUL;
    const turn = params.reverse ? 1 : -1;
    switch (this.effect) {
      case 1:
        this.phase = Math.min(this.phase + 1, RINGS);
        return this.each((r, c) => this.grid.ring[this.at(r, c)] < this.phase && this.show(r, c, multi ? hue(this.grid.ring[this.at(r, c)] * 13) : color));
      case 2:
        this.turn(turn, BREATH.length);
        // The firmware reads red and blue the wrong way round here.
        return this.each((r, c) => this.show(r, c, dim(multi ? swap(hue(c * 11)) : color, BREATH[this.phase], 255)));
      case 3:
        this.turn(turn, HUES);
        return this.each((r, c) => this.show(r, c, hue(this.phase)));
      case 11:
        this.turn(turn * 2, multi ? HUES : BAND.length);
        return this.each((r, c) => this.show(r, c, multi ? hue(this.phase + c * 7) : dim(color, BAND[(this.phase + c * 10) % BAND.length], 255)));
      case 15:
        this.turn(turn, WHEEL[0].length);
        return this.each((r, c) => {
          const i = (this.grid.angle[this.at(r, c)] + this.phase) % WHEEL[0].length;
          this.show(r, c, [WHEEL[0][i], WHEEL[1][i], WHEEL[2][i]]);
        });
      case 16:
        this.turn(turn, HUES);
        return this.each((r, c) => this.show(r, c, hue(this.phase + r * 25)));
      case 17:
        this.turn(-2, HUES);
        return this.each((r, c) => this.show(r, c, hue(this.phase + this.grid.ring[this.at(r, c)] * 13)));
      case 4:
      case 7:
        return this.spread();
      case 13:
        this.spread();
        // Every six steps a new front starts, from the top and the bottom in turn.
        if (++this.phase % 6 === 0) {
          const bit = this.phase % 12 ? 1 << (ROWS - 1) : 1;
          for (const front of [this.left, this.right, this.up, this.down]) front[SINE_COL] |= bit;
        }
        return;
      case 5:
        return this.rain();
      case 8:
        return this.sow();
      case 10:
        return this.slither();
      case 12:
        return this.fade(1);
    }
  }

  /** Moves along a table; running off either end lands on the other. */
  private turn(by: number, size: number): void {
    this.phase += by;
    if (this.phase < 0) this.phase = size - 1;
    if (this.phase >= size) this.phase = 0;
  }

  // ── Effects that light keys and let them fade ─────────────────────────────

  /** A cell lights at full, in the effect's colour or a random one. */
  private light(cell: number): void {
    this.ink[cell] = this.shown[cell] = this.l.params.slot === COLORFUL ? hue(this.random()) : this.l.color;
    this.level[cell] = LIT;
    this.version++;
  }

  private fade(by: number): void {
    for (let i = 0; i < this.level.length; i++) {
      if (this.dark(i)) continue;
      this.shown[i] = dim(this.ink[i], this.level[i], LIT);
      this.level[i] = Math.max(0, this.level[i] - by);
      this.version++;
    }
  }

  /** Nothing left to fade. */
  private dark(cell: number): boolean {
    const [r, g, b] = this.shown[cell];
    return !this.level[cell] && !(r | g | b);
  }

  /** A press opens fronts to the left and right, and in Ripples up and down too. */
  private open(cell: number): void {
    const col = cell % this.cols;
    const bit = 1 << Math.floor(cell / this.cols);
    for (const front of this.effect === 7 ? [this.left, this.right, this.up, this.down] : [this.left, this.right]) front[col] |= bit;
  }

  /** Lights every front, then moves each one key on. Up and down fronts also spread sideways. */
  private spread(): void {
    const { left, right, up, down } = this;
    for (let c = 0; c < this.cols; c++) {
      const lit = left[c] | right[c] | up[c] | down[c];
      for (let r = 0; r < ROWS; r++) if ((lit >> r) & 1) this.light(this.at(r, c));
    }
    left.copyWithin(0, 1);
    right.copyWithin(1, 0);
    right[0] = 0;
    left[this.cols - 1] = right[this.cols] = 0;
    for (let c = 0; c < this.cols; c++) {
      up[c] >>= 1;
      down[c] = (down[c] << 1) & ((1 << ROWS) - 1);
      left[c] |= up[c] | down[c];
      right[c] |= up[c] | down[c];
    }
  }

  /** One random column starts a drop; every drop falls one row. */
  private rain(): void {
    const col = this.random(this.cols);
    if (this.drops[col] < 0) this.drops[col] = 0;
    for (let c = 0; c < this.cols; c++) {
      if (this.drops[c] < 0) continue;
      if (this.drops[c] < ROWS) this.light(this.at(this.drops[c]++, c));
      else this.drops[c] = -1;
    }
  }

  /** Stars: five tries at a dark key to start brightening. */
  private sow(): void {
    this.phase = (this.phase + 1) & 255;
    for (let i = 0; i < 5; i++) {
      const place = (this.random(0) + this.phase) % 132;
      if (place % 21 >= this.cols) continue;
      const color = hue(this.random());
      const cell = this.at(Math.floor(place / 21), place % 21);
      if (place >= 126 || this.level[cell] || this.rising[cell]) continue;
      this.rising[cell] = 1;
      this.ink[cell] = this.l.params.slot === COLORFUL ? color : this.l.color;
    }
  }

  private twinkle(): void {
    for (let i = 0; i < this.level.length; i++) {
      if (!this.rising[i] && this.dark(i)) continue;
      this.shown[i] = dim(this.ink[i], this.level[i], LIT);
      this.version++;
      if (!this.rising[i]) this.level[i] = Math.max(0, this.level[i] - 1);
      else if (this.level[i] < LIT) this.level[i]++;
      else this.rising[i] = 0;
    }
  }

  private slither(): void {
    const s = this.snake;
    this.light(this.at(s.row, s.col));
    s.col += s.right ? 1 : -1;
    if (s.col >= 0 && s.col < this.cols) return;
    s.col = s.right ? this.cols - 1 : 0;
    s.right = !s.right;
    s.row += s.down ? 1 : -1;
    if (s.row >= 0 && s.row < ROWS) return;
    s.row = s.down ? ROWS - 2 : 1;
    s.down = !s.down;
  }

  private each(fn: (row: number, col: number) => unknown): void {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < this.cols; c++) fn(r, c);
  }

  private show(row: number, col: number, rgb: RGB): void {
    this.shown[this.at(row, col)] = rgb;
  }

  /** The firmware's generator: a 32-bit shift register, sixteen turns a number. */
  private random(below = HUES): number {
    let x = this.seed >>> 0 || 0xa5a50000;
    for (let i = 0; i < 16; i++) x = x & 1 ? ((x >>> 1) ^ 0xcc4c4ece) >>> 0 : x >>> 1;
    this.seed = x;
    return below ? (x & 0x7fff) % below : x & 0x7fff;
  }
}

const BLACK: RGB = [0, 0, 0];
/** Sine's two waves cross at this column. */
const SINE_COL = 6;
/** Whole milliseconds the keyboard's clock counted between two moments. */
const ticks = (from: number, to: number) => Math.floor(to) - Math.floor(from);

// ── Light strips ────────────────────────────────────────────────────────────

export const STRIP_MODES = [
  { id: STRIP.off, name: 'Off', color: false, speed: false },
  { id: STRIP.wave, name: 'Wave', color: false, speed: true },
  { id: STRIP.cycle, name: 'Cycle', color: false, speed: true },
  { id: STRIP.steady, name: 'Steady', color: true, speed: false },
  { id: STRIP.breathe, name: 'Breathe', color: true, speed: true },
] as const;

export const STRIP_LEDS = 5;

/** What a strip shows: its settings, or the first `gauge` LEDs in green as the battery level. */
export type StripShow = Strip & { gauge?: number };
/** Whether it goes on changing by itself. */
export const stripMoves = ({ mode }: StripShow) => mode === STRIP.wave || mode === STRIP.cycle || mode === STRIP.breathe;
/** One LED for each fifth. Full if the level isn't known. */
export const gaugeOf = (percent: number | null): StripShow => ({
  mode: STRIP.off,
  color: 0,
  brightness: 4,
  speed: 0,
  gauge: Math.max(1, Math.ceil(((percent ?? 100) * STRIP_LEDS) / 100)),
});
const GREEN: RGB = [0, 1, 0];
/** How far apart neighbouring LEDs are on the hue circle. */
const HUE_GAP = 9;
/** Milliseconds between steps at each speed. */
const STRIP_PERIOD = [31, 16, 5];

const unit = ([r, g, b]: RGB): RGB => [r / 255, g / 255, b / 255];

/** A strip's five LEDs, as `out[led * 3 + channel]`, 0–1. */
export class StripSim {
  readonly out = new Float32Array(STRIP_LEDS * 3);
  private at = 0;

  /** `keys` is what the key lights are doing: a busy effect slows the strips. */
  step(dt: number, s: StripShow, keys?: Running): Float32Array {
    this.at = (this.at + (dt * 1000) / stripWait(STRIP_PERIOD[s.speed], keys)) % (HUES * BREATH.length);
    const level = s.brightness / 4;
    const fixed = DEFAULT_PALETTE[s.color];
    for (let i = 0; i < STRIP_LEDS; i++) {
      let rgb: RGB = [0, 0, 0];
      let v = level;
      if (s.gauge && i < s.gauge) rgb = GREEN;
      if (s.mode === STRIP.wave) rgb = unit(hue(i * HUE_GAP - Math.floor(this.at)));
      if (s.mode === STRIP.cycle) rgb = unit(hue(-Math.floor(this.at)));
      if (s.mode === STRIP.steady || s.mode === STRIP.breathe) rgb = unit(fixed);
      if (s.mode === STRIP.breathe) v *= BREATH[Math.floor(this.at) % BREATH.length] / 255;
      for (let c = 0; c < 3; c++) this.out[i * 3 + c] = rgb[c] * v;
    }
    return this.out;
  }
}

// ── Autoplay for reactive effects ───────────────────────────────────────────

/** Letters are wired the same way on every one of these keyboards. */
const PHRASE = [...'theaulakeyboardsings'].map((c) => F87_LAYOUT.byCode.get(`Key${c.toUpperCase()}`)!.index);

/** Seconds between presses in Flash and Ripples. */
const GAP: Record<number, number> = { 4: 0.9, 7: 1.8 };

/** Types by itself so reactive effects have something to react to. */
export class GhostTyper {
  private wait = 0.4;
  private i: number;

  constructor(start = 0) {
    this.i = start;
  }

  /** Returns the key to press now, if any. Waves that cross the board get time to pass. */
  step(dt: number, effect: number): number | null {
    this.wait -= dt;
    if (this.wait > 0) return null;
    const key = PHRASE[this.i++ % PHRASE.length];
    this.wait = GAP[effect] ?? (this.i % 4 === 0 ? 0.75 : 0.32);
    return key;
  }

  /** Someone is typing: stay quiet for a while. */
  hush(): void {
    this.wait = 4;
  }
}
