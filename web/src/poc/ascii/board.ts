/** The keyboard as a small software renderer: solid shapes in, characters out. */

import { fadeAt, type Colorway } from '@/lib/colorways';
import { EffectSim, GhostTyper, effectInfo, type Lighting } from '@/lib/effects';
import { MODELS } from '@/lib/models';
import { nameOf } from './command';

/** Darkest to brightest. */
const RAMP = ' .:-=+*#%@';
const FRAME = 0.72;
const CAP_H = 0.52;
const TRAVEL = 0.26;
const FPS = 30;

const enum Part {
  None,
  Top,
  Front,
  Side,
  Case,
  Gap,
  Wall,
}

type V3 = [number, number, number];

export interface AsciiState {
  colorway: Colorway;
  lighting: Lighting;
  /** Keys the current line talks about. */
  marked: ReadonlySet<number>;
  /** What keys do where that isn't printed on them. */
  labels: ReadonlyMap<number, { text: string; changed: boolean }>;
}

export interface AsciiEvents {
  onKey(index: number, add: boolean): void;
  onDrag(index: number): void;
  onHover(index: number | null): void;
}

const { keys: KEYS, width: BOARD_W, height: BOARD_H } = MODELS.f87pro;
const inside = (x: number, z: number, m: number) => KEYS.some((k) => x > k.x - m && x < k.x + k.w + m && z > k.y - m && z < k.y + 1 + m);
const LEGENDS = KEYS.map((k) => (k.code === 'Space' ? '' : nameOf(k).replace(/^[lr](shift|ctrl|alt)$/, '$1').replace('equals', '=').replace('backspace', '<--')));

export class AsciiBoard {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sim = new EffectSim(MODELS.f87pro);
  private readonly typist = new GhostTyper();
  private state: AsciiState | null = null;

  private font = 'monospace';
  private cw = 6;
  private ch = 12;
  private cols = 0;
  private rows = 0;
  private part = new Uint8Array(0);
  private slot = new Int16Array(0);
  private depth = new Float32Array(0);
  private u = new Float32Array(0);
  private v = new Float32Array(0);
  /** For cells between the caps: which LEDs reach them, and how much. */
  private reach: { cell: number; key: number; w: number }[] = [];
  private glow = new Float32Array(0);
  private text: (string | undefined)[] = [];
  private textKind = new Uint8Array(0);

  private yaw = 0;
  private pitch = 1.02;
  private aim = { yaw: 0, pitch: 1.02 };
  private scale = 1;
  private center = { x: 0, y: 0 };
  private readonly press01 = new Float32Array(KEYS.length);
  private readonly held = new Set<number>();
  private readonly ghosts = new Map<number, number>();
  private hovered: number | null = null;
  private drag: { mode: 'key' | 'turn'; x: number; y: number; last: number | null } | null = null;
  private shapeDirty = true;
  private raf = 0;
  private last = 0;
  private readonly resize: ResizeObserver;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly events: AsciiEvents,
    private readonly calm: boolean,
  ) {
    this.ctx = canvas.getContext('2d')!;
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
    canvas.addEventListener('pointerleave', this.leave);
    canvas.addEventListener('dblclick', this.reset);
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(canvas);
    this.raf = requestAnimationFrame(this.tick);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.resize.disconnect();
    this.canvas.removeEventListener('pointerdown', this.down);
    this.canvas.removeEventListener('pointermove', this.move);
    this.canvas.removeEventListener('pointerup', this.up);
    this.canvas.removeEventListener('pointercancel', this.up);
    this.canvas.removeEventListener('pointerleave', this.leave);
    this.canvas.removeEventListener('dblclick', this.reset);
  }

  setFont(font: string): void {
    this.font = font;
    this.fit();
  }

  update(state: AsciiState): void {
    if (this.state?.labels !== state.labels) this.shapeDirty = true;
    this.state = state;
  }

  press(index: number, down: boolean): void {
    if (down) {
      if (this.held.has(index)) return;
      this.held.add(index);
      this.sim.press(index);
      this.typist.hush();
    } else this.held.delete(index);
  }

  releaseAll(): void {
    this.held.clear();
  }

  // ── Shape ─────────────────────────────────────────────────────────────────

  private fit(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const size = Math.max(5, Math.min(10.5, w / 146));
    this.ctx.font = `600 ${size}px ${this.font}`;
    this.ctx.textBaseline = 'middle';
    this.cw = this.ctx.measureText('0'.repeat(100)).width / 100;
    this.ch = size * 1.12;
    this.cols = Math.floor(w / this.cw);
    this.rows = Math.floor(h / this.ch);
    const n = this.cols * this.rows;
    this.part = new Uint8Array(n);
    this.slot = new Int16Array(n);
    this.depth = new Float32Array(n);
    this.u = new Float32Array(n);
    this.v = new Float32Array(n);
    this.glow = new Float32Array(n * 3);
    this.textKind = new Uint8Array(n);
    this.shapeDirty = true;
  }

  /** Board space to camera space: x right, y up, z towards the eye. */
  private eye([x, y, z]: V3): V3 {
    const px = x - BOARD_W / 2;
    const pz = z - BOARD_H / 2;
    const rx = px * Math.cos(this.yaw) - pz * Math.sin(this.yaw);
    const rz = px * Math.sin(this.yaw) + pz * Math.cos(this.yaw);
    const up = y * Math.cos(this.pitch) - rz * Math.sin(this.pitch);
    const near = y * Math.sin(this.pitch) + rz * Math.cos(this.pitch);
    const f = 38 / (38 - near);
    return [rx * f, up * f, near];
  }

  private frame(): void {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const x of [-FRAME, BOARD_W + FRAME]) for (const y of [-1, 0.4]) for (const z of [-FRAME, BOARD_H + FRAME]) {
      const [ex, ey] = this.eye([x, y, z]);
      x0 = Math.min(x0, ex);
      x1 = Math.max(x1, ex);
      y0 = Math.min(y0, ey);
      y1 = Math.max(y1, ey);
    }
    this.scale = Math.min((this.cols * this.cw * 0.97) / (x1 - x0), (this.rows * this.ch * 0.97) / (y1 - y0));
    this.center = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  }

  private project(p: V3): V3 {
    const [x, y, near] = this.eye(p);
    return [
      ((x - this.center.x) * this.scale) / this.cw + this.cols / 2,
      ((this.center.y - y) * this.scale) / this.ch + this.rows / 2,
      near,
    ];
  }

  /** Corners run around the quad from u,v = 0,0 to 1,0 to 1,1 to 0,1. */
  private quad(corners: [V3, V3, V3, V3], part: Part, slot: number): void {
    const p = corners.map((c) => this.project(c));
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
      const [A, B, C] = [p[a], p[b], p[c]];
      const area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
      if (Math.abs(area) < 1e-6) continue;
      const left = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0])));
      const right = Math.min(this.cols - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
      const top = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1])));
      const bottom = Math.min(this.rows - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      for (let r = top; r <= bottom; r++) {
        for (let col = left; col <= right; col++) {
          const x = col + 0.5;
          const y = r + 0.5;
          const wb = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / area;
          const wc = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / area;
          const wa = 1 - wb - wc;
          if (wa < 0 || wb < 0 || wc < 0) continue;
          const d = wa * A[2] + wb * B[2] + wc * C[2];
          const i = r * this.cols + col;
          if (d <= this.depth[i]) continue;
          this.depth[i] = d;
          this.part[i] = part;
          this.slot[i] = slot;
          this.u[i] = wa * uv[a][0] + wb * uv[b][0] + wc * uv[c][0];
          this.v[i] = wa * uv[a][1] + wb * uv[b][1] + wc * uv[c][1];
        }
      }
    }
  }

  private shape(): void {
    this.frame();
    this.part.fill(Part.None);
    this.depth.fill(-Infinity);
    this.textKind.fill(0);
    this.text = [];
    const [x0, x1, z0, z1] = [-FRAME, BOARD_W + FRAME, -FRAME, BOARD_H + FRAME];
    this.quad([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], Part.Case, -1);
    this.quad([[x0, 0, z1], [x1, 0, z1], [x1, -0.9, z1], [x0, -0.9, z1]], Part.Wall, -1);
    this.quad([[x0, 0, z0], [x0, 0, z1], [x0, -0.9, z1], [x0, -0.9, z0]], Part.Wall, -2);
    this.quad([[x1, 0, z1], [x1, 0, z0], [x1, -0.9, z0], [x1, -0.9, z1]], Part.Wall, -2);

    KEYS.forEach((k, s) => {
      const y = 0.02 - this.press01[s] * TRAVEL;
      const [l, r, b, f] = [k.x + 0.05, k.x + k.w - 0.05, k.y + 0.04, k.y + 0.96];
      const [tl, tr, tb, tf] = [l + 0.1, r - 0.1, b + 0.03, f - 0.17];
      const h = y + CAP_H;
      this.quad([[tl, h, tb], [tr, h, tb], [tr, h, tf], [tl, h, tf]], Part.Top, s);
      this.quad([[tl, h, tf], [tr, h, tf], [r, y, f], [l, y, f]], Part.Front, s);
      this.quad([[tl, h, tb], [tl, h, tf], [l, y, f], [l, y, b]], Part.Side, s);
      this.quad([[tr, h, tf], [tr, h, tb], [r, y, b], [r, y, f]], Part.Side, s);
    });

    // The case is one sheet; near the keys it is the lit gap between them.
    this.reach = [];
    for (let i = 0; i < this.part.length; i++) {
      if (this.part[i] !== Part.Case) continue;
      const x = x0 + this.u[i] * (x1 - x0);
      const z = z0 + this.v[i] * (z1 - z0);
      if (!inside(x, z, 0.09)) continue;
      this.part[i] = Part.Gap;
      KEYS.forEach((k, s) => {
        const dx = Math.max(0, Math.abs(x - k.x - k.w / 2) - k.w / 2 + 0.3);
        const dz = z - k.y - 0.6;
        const w = Math.exp(-(dx * dx + dz * dz) / 0.34);
        if (w > 0.03) this.reach.push({ cell: i, key: s, w });
      });
    }
    this.letter();
  }

  /** Places words on the board: legends on cap fronts, assignments on tops. */
  private letter(): void {
    const labels = this.state?.labels;
    KEYS.forEach((k, s) => {
      const y = 0.02 - this.press01[s] * TRAVEL;
      const cx = k.x + k.w / 2;
      this.write(LEGENDS[s], [cx, y + CAP_H * 0.42, k.y + 0.87], 1, Part.Front, s);
      const label = labels?.get(k.index);
      if (label) this.write(label.text, [cx, y + CAP_H, k.y + 0.42], label.changed ? 3 : 2, Part.Top, s);
    });
    this.write('AULA', [15.95, 0, 3.62], 4);
    this.write('='.repeat(Math.max(3, Math.round((1.5 * this.scale) / this.cw))), [17.4, 0, 3.62], 5);
  }

  private write(word: string, at: V3, kind: number, part?: Part, slot?: number): void {
    if (!word) return;
    let [x, y] = this.project(at);
    let room = Infinity;
    if (part !== undefined) {
      // The row nearest the spot that shows the most of this face, and no more
      // letters than it has cells.
      let best = -Infinity;
      const middle = Math.floor(y);
      for (let r = Math.max(0, middle - 2); r <= Math.min(this.rows - 1, middle + 2); r++) {
        let [from, to] = [-1, -1];
        for (let c = Math.max(0, Math.floor(x) - 60); c < Math.min(this.cols, x + 60); c++) {
          const i = r * this.cols + c;
          if (this.part[i] !== part || this.slot[i] !== slot) continue;
          if (from < 0) from = c;
          to = c + 1;
        }
        if (from < 0) continue;
        const score = Math.min(to - from, word.length + 2) - Math.abs(r - middle) * 0.4;
        if (score <= best) continue;
        best = score;
        room = to - from;
        x = (from + to) / 2;
        y = r;
      }
      if (best === -Infinity) return;
    }
    const row = Math.floor(y);
    if (row < 0 || row >= this.rows) return;
    const s = word.slice(0, Math.max(0, room));
    const start = Math.round(x - s.length / 2);
    [...s].forEach((c, n) => {
      const i = row * this.cols + start + n;
      if (start + n < 0 || start + n >= this.cols) return;
      this.text[i] = c;
      this.textKind[i] = kind;
    });
  }

  // ── Frame ─────────────────────────────────────────────────────────────────

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    if (now - this.last < 1000 / FPS - 2) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.state || !this.cols) return;

    if (effectInfo(this.state.lighting.effect).reactive && !this.calm) {
      const ghost = this.typist.step(dt, this.state.lighting.effect);
      if (ghost !== null) {
        this.ghosts.set(ghost, 0.12);
        this.sim.press(ghost);
      }
    }
    for (const [k, left] of this.ghosts) {
      if (left <= dt) this.ghosts.delete(k);
      else this.ghosts.set(k, left - dt);
    }
    KEYS.forEach((k, s) => {
      const to = this.held.has(k.index) || this.ghosts.has(k.index) ? 1 : 0;
      if (this.press01[s] === to) return;
      const next = this.calm ? to : this.press01[s] + Math.sign(to - this.press01[s]) * dt * 14;
      this.press01[s] = Math.min(1, Math.max(0, next));
      this.shapeDirty = true;
    });
    const turn = this.calm ? 1 : 1 - Math.exp(-dt * 12);
    if (Math.abs(this.aim.yaw - this.yaw) + Math.abs(this.aim.pitch - this.pitch) > 0.001) {
      this.yaw += (this.aim.yaw - this.yaw) * turn;
      this.pitch += (this.aim.pitch - this.pitch) * turn;
      this.shapeDirty = true;
    }
    if (this.shapeDirty) {
      this.shapeDirty = false;
      this.shape();
    }
    this.draw(this.sim.step(this.calm ? dt * 0.3 : dt, this.state.lighting));
  };

  private draw(leds: Float32Array): void {
    const { ctx, cols, rows, cw, ch } = this;
    const { colorway, marked } = this.state!;
    ctx.clearRect(0, 0, cols * cw + cw, rows * ch + ch);
    this.glow.fill(0);
    for (const { cell, key, w } of this.reach) {
      for (let c = 0; c < 3; c++) this.glow[cell * 3 + c] += leds[key * 3 + c] * w;
    }

    const fade = colorway.fade;
    const caps = KEYS.map((k) => (fade ? null : hex(colorway.caps[k.tone].cap)));
    const shell = hex(colorway.case.top);
    let run = '';
    let runStart = 0;
    let ink = '';
    const flush = (row: number) => {
      if (run) {
        ctx.fillStyle = ink;
        ctx.fillText(run, runStart * cw, (row + 0.5) * ch);
      }
      run = '';
    };

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const i = row * cols + col;
        const part = this.part[i];
        let char = this.text[i] ?? '';
        if (part === Part.None && !char) {
          flush(row);
          continue;
        }
        const s = this.slot[i];
        let [r, g, b, level] = [0, 0, 0, 0];
        if (part === Part.Gap) {
          [r, g, b] = [this.glow[i * 3], this.glow[i * 3 + 1], this.glow[i * 3 + 2]];
          level = Math.min(1, Math.max(r, g, b) * 1.1);
          const peak = Math.max(r, g, b, 0.001);
          const on = Math.min(1, 0.25 + level);
          [r, g, b] = [(r / peak) * 255 * on, (g / peak) * 255 * on, (b / peak) * 255 * on];
          if (level < 0.06) [r, g, b, level] = [70, 84, 94, 0.12];
        } else if (part === Part.Case || part === Part.Wall) {
          const lum = part === Part.Case ? 0.62 : s === -1 ? 0.34 : 0.26;
          [r, g, b] = shell.map((x) => x * lum) as [number, number, number];
          level = part === Part.Case ? 0.2 : 0.31;
        } else if (part !== Part.None) {
          const k = KEYS[s];
          const [cr, cg, cb] = caps[s] ?? fadeAt(fade!, k.y + 0.15 + this.v[i] * 0.7);
          // Light from the upper left, as in the product photos.
          const lum = part === Part.Top ? 0.96 - 0.22 * this.u[i] - 0.1 * this.v[i] : part === Part.Front ? 0.34 : 0.2;
          const through = part === Part.Top ? 0.34 : 0.3 + 0.45 * this.v[i];
          const led = [leds[s * 3], leds[s * 3 + 1], leds[s * 3 + 2]];
          r = cr * lum + led[0] * 255 * through;
          g = cg * lum + led[1] * 255 * through;
          b = cb * lum + led[2] * 255 * through;
          level = part === Part.Top ? lum - 0.02 : part === Part.Front ? 0.3 : 0.12;
          if (this.hovered === k.index && part === Part.Top) level = Math.min(1, level + 0.25);
        }

        const isMarked = s >= 0 && part !== Part.None && part !== Part.Gap && marked.has(KEYS[s].index);
        if (isMarked && part !== Part.Side) {
          ctx.fillStyle = part === Part.Top ? '#f2fbff' : '#a9c4d6';
          ctx.fillRect(col * cw, row * ch, cw + 0.5, ch + 0.5);
          [r, g, b] = [10, 22, 32];
          level = 0;
        }
        const kind = this.textKind[i];
        if (char && !isMarked) {
          if (kind === 1) {
            const led = [leds[s * 3] ?? 0, leds[s * 3 + 1] ?? 0, leds[s * 3 + 2] ?? 0];
            const on = Math.max(...led);
            [r, g, b] = led.map((x) => 255 * (0.35 + x * 0.65) * on + 215 * (1 - on));
          } else if (kind === 4) [r, g, b] = [240, 248, 255];
          else if (kind === 5) [r, g, b] = [this.glow[i * 3] || 0.5, 0.66, 0.72].map((x) => x * 255);
          else [r, g, b] = kind === 3 ? [255, 255, 255] : [214, 236, 250];
        } else if (!char) {
          // Clear space around a word on a cap top, so it reads.
          const near = [i - 1, i + 1].some((n) => this.textKind[n] >= 2 && this.textKind[n] <= 3);
          char = near ? ' ' : RAMP[Math.min(RAMP.length - 1, Math.floor(level * RAMP.length))];
        }
        const style = `rgb(${quant(r)} ${quant(g)} ${quant(b)})`;
        if (style !== ink || !run) {
          flush(row);
          ink = style;
          runStart = col;
        }
        run += char;
      }
      flush(row);
    }
  }

  // ── Pointer ───────────────────────────────────────────────────────────────

  private pick(e: PointerEvent): number | null {
    const box = this.canvas.getBoundingClientRect();
    const col = Math.floor((e.clientX - box.left) / this.cw);
    const row = Math.floor((e.clientY - box.top) / this.ch);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return null;
    const i = row * this.cols + col;
    const part = this.part[i];
    return part === Part.Top || part === Part.Front || part === Part.Side ? KEYS[this.slot[i]].index : null;
  }

  private down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    const key = this.pick(e);
    this.drag = { mode: key === null ? 'turn' : 'key', x: e.clientX, y: e.clientY, last: key };
    if (key === null) return;
    this.press(key, true);
    this.events.onKey(key, e.shiftKey || e.metaKey || e.ctrlKey);
  };

  private move = (e: PointerEvent) => {
    if (this.drag?.mode === 'turn') {
      this.aim.yaw = Math.max(-0.7, Math.min(0.7, this.aim.yaw + (e.clientX - this.drag.x) * 0.004));
      this.aim.pitch = Math.max(0.5, Math.min(1.45, this.aim.pitch + (e.clientY - this.drag.y) * 0.004));
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      return;
    }
    const key = this.pick(e);
    if (key !== this.hovered) {
      this.hovered = key;
      this.canvas.style.cursor = key === null ? 'grab' : 'pointer';
      this.events.onHover(key);
    }
    if (this.drag && key !== null && key !== this.drag.last) {
      if (this.drag.last !== null) this.press(this.drag.last, false);
      this.drag.last = key;
      this.press(key, true);
      this.events.onDrag(key);
    }
  };

  private up = () => {
    if (this.drag?.last != null) this.press(this.drag.last, false);
    this.drag = null;
  };

  private leave = () => {
    this.hovered = null;
    this.events.onHover(null);
  };

  private reset = () => {
    this.aim = { yaw: 0, pitch: 1.02 };
  };
}

const quant = (v: number) => Math.min(255, Math.max(0, Math.round(v / 12) * 12));
const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as V3;
