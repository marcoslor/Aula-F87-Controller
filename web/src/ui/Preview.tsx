'use client';

import { useEffect, useRef } from 'react';
import { EffectSim, GhostTyper, STRIP_LEDS, StripSim, effectInfo, type Lighting, type StripShow } from '@/lib/effects';
import type { RGB } from '@/lib/hid/protocol';
import { BOARD_H, BOARD_W, KEYS } from '@/lib/layout';
import { lightOnScreen, type Tone } from '@/lib/tone';
import { useCalm } from './hooks';
import { useTone } from './tone';

/** Every preview shares one animation loop. */
const running = new Set<(dt: number) => void>();
let last = 0;
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  running.forEach((draw) => draw(dt));
  if (running.size) requestAnimationFrame(loop);
}
function animate(draw: (dt: number) => void) {
  if (!running.size) {
    last = performance.now();
    requestAnimationFrame(loop);
  }
  running.add(draw);
  return () => void running.delete(draw);
}

/** An LED in the dark: never quite black, so the shape stays visible. */
const seen = new Float32Array(KEYS.length * 3);
const led = (tone: Tone, rgb: Float32Array, i: number) => {
  lightOnScreen(tone, rgb, seen, i * 3);
  return `rgb(${30 + seen[i * 3] * 225} ${34 + seen[i * 3 + 1] * 221} ${46 + seen[i * 3 + 2] * 209})`;
};

function useDrawing<T>(value: T, start: () => (ctx: CanvasRenderingContext2D, value: T, dt: number) => void) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(value);
  const begin = useRef(start);
  const calm = useCalm();
  // Without motion, redraw only when the settings change.
  const still = calm ? JSON.stringify(value) : null;

  useEffect(() => {
    current.current = value;
  });
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    const paint = begin.current();
    for (let i = 0; i < 45; i++) paint(ctx, current.current, 0.033);
    if (calm) return;
    return animate((dt) => paint(ctx, current.current, dt));
  }, [calm, still]);
  return canvas;
}

/** What each cell of a small picture of the board shows: the key there, or the nearest. */
const COLS = 19;
const ROWS = 6;
const CELLS = Array.from({ length: COLS * ROWS }, (_, i) => {
  const x = ((i % COLS) + 0.5) * (BOARD_W / COLS);
  const y = Math.floor(i / COLS);
  const off = KEYS.map((k) => Math.max(0, k.x - x, x - k.x - k.w) + Math.abs(k.y - y) * 1.5);
  return off.indexOf(Math.min(...off));
});
/** Unlit letters still have to be read. */
const FLOOR = [84, 100, 122];
const cell = new Float32Array(3);
function fillCell(image: ImageData, i: number, tone: Tone, rgb: ArrayLike<number>, from: number) {
  for (let c = 0; c < 3; c++) cell[c] = rgb[from * 3 + c];
  lightOnScreen(tone, cell, cell);
  // The brighter the light, the less it needs, so full colours stay full.
  const dark = 1 - 0.8 * Math.max(cell[0], cell[1], cell[2]);
  for (let c = 0; c < 3; c++) image.data[i * 4 + c] = FLOOR[c] * dark + cell[c] * (255 - FLOOR[c] * dark);
  image.data[i * 4 + 3] = 255;
}

/** Light alone, to glow around something: where there's less of it, more of what's behind shows. */
function glowCell(image: ImageData, i: number, tone: Tone, rgb: ArrayLike<number>, from: number) {
  for (let c = 0; c < 3; c++) cell[c] = rgb[from * 3 + c];
  lightOnScreen(tone, cell, cell);
  const most = Math.max(cell[0], cell[1], cell[2]);
  for (let c = 0; c < 3; c++) image.data[i * 4 + c] = most ? (cell[c] / most) * 255 : 0;
  image.data[i * 4 + 3] = most * 255;
}

/** An effect as a small blurred picture, to shine through letters or, with `glow`, around something. */
export function EffectLight({ lighting, seed, glow }: { lighting: Lighting; seed: number; glow?: boolean }) {
  const fill = glow ? glowCell : fillCell;
  const canvas = useDrawing({ l: lighting, tone: useTone() }, () => {
    const sim = new EffectSim(seed * 7919);
    const typist = new GhostTyper(seed);
    return (ctx, { l, tone }, dt) => {
      if (effectInfo(l.effect).reactive) {
        const key = typist.step(dt, l.effect);
        if (key !== null) sim.press(key);
      }
      const rgb = sim.step(dt, l);
      const image = ctx.createImageData(COLS, ROWS);
      CELLS.forEach((key, i) => fill(image, i, tone, rgb, key));
      ctx.putImageData(image, 0, 0);
    };
  });
  return <canvas ref={canvas} width={COLS} height={ROWS} aria-hidden />;
}

/** The same for paint, as LED levels. */
export function PaintLight({ colors }: { colors: ReadonlyMap<number, RGB> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tone = useTone();
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    const image = ctx.createImageData(COLS, ROWS);
    CELLS.forEach((key, i) => fillCell(image, i, tone, (colors.get(KEYS[key].index) ?? [0, 0, 0]).map((c) => c / 255), 0));
    ctx.putImageData(image, 0, 0);
  }, [colors, tone]);
  return <canvas ref={canvas} width={COLS} height={ROWS} aria-hidden />;
}

/** The same for a strip. */
export function StripLight({ strip, glow }: { strip: StripShow; glow?: boolean }) {
  const fill = glow ? glowCell : fillCell;
  const canvas = useDrawing({ s: strip, tone: useTone() }, () => {
    const sim = new StripSim();
    return (ctx, { s, tone }, dt) => {
      const rgb = sim.step(dt, s);
      const image = ctx.createImageData(STRIP_LEDS, 1);
      for (let i = 0; i < STRIP_LEDS; i++) fill(image, i, tone, rgb, i);
      ctx.putImageData(image, 0, 0);
    };
  });
  return <canvas ref={canvas} width={STRIP_LEDS} height={1} aria-hidden />;
}

const PIC_W = 288;
const PIC_H = 120;
/** Pixels between one light and the next. */
const PITCH = 14.8;
const DOT = 9.6;

/** The board in the dark: one dot of light per key, as long as the key is wide, and the glow around them. */
function drawDots(ctx: CanvasRenderingContext2D, color: (key: number) => string) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, PIC_W, PIC_H);
  const x0 = (PIC_W - BOARD_W * PITCH) / 2;
  const y0 = (PIC_H - BOARD_H * PITCH) / 2;
  const dots = () => KEYS.forEach((k, i) => {
    ctx.fillStyle = color(i);
    ctx.beginPath();
    ctx.roundRect(x0 + k.x * PITCH + (PITCH - DOT) / 2, y0 + k.y * PITCH + (PITCH - DOT) / 2, (k.w - 1) * PITCH + DOT, DOT, DOT / 2);
    ctx.fill();
  });
  dots();
  // One blur of the whole picture rather than a shadow for each dot, which go back on top in their own colours.
  ctx.filter = 'blur(6px) brightness(1.3)';
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.filter = 'none';
  dots();
}

/** The board running one effect. */
export function EffectPreview({ lighting, seed }: { lighting: Lighting; seed: number }) {
  const canvas = useDrawing({ l: lighting, tone: useTone() }, () => {
    const sim = new EffectSim(seed * 7919);
    const typist = new GhostTyper(seed);
    return (ctx, { l, tone }, dt) => {
      if (effectInfo(l.effect).reactive) {
        const key = typist.step(dt, l.effect);
        if (key !== null) sim.press(key);
      }
      const rgb = sim.step(dt, l);
      drawDots(ctx, (i) => led(tone, rgb, i));
    };
  });
  return <canvas ref={canvas} width={PIC_W} height={PIC_H} aria-hidden />;
}

/** The board in still colours, as LED levels. Drawn only when they change, as there can be dozens. */
export function PaintPreview({ colors }: { colors: ReadonlyMap<number, RGB> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tone = useTone();
  useEffect(() => {
    const one = new Float32Array(3);
    drawDots(
      canvas.current!.getContext('2d')!,
      (i) => {
        const c = colors.get(KEYS[i].index);
        for (let n = 0; n < 3; n++) one[n] = c ? c[n] / 255 : 0;
        return led(tone, one, 0);
      },
    );
  }, [colors, tone]);
  return <canvas ref={canvas} width={PIC_W} height={PIC_H} aria-hidden />;
}

/** A light strip's five LEDs, running one mode. */
export function StripPreview({ strip }: { strip: StripShow }) {
  const canvas = useDrawing({ s: strip, tone: useTone() }, () => {
    const sim = new StripSim();
    return (ctx, { s, tone }, dt) => {
      const rgb = sim.step(dt, s);
      const glow = ctx.createLinearGradient(0, 0, 200, 0);
      for (let i = 0; i < STRIP_LEDS; i++) glow.addColorStop((i + 0.5) / STRIP_LEDS, led(tone, rgb, i));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.roundRect(0, 0, 200, 20, 10);
      ctx.fill();
    };
  });
  return <canvas ref={canvas} width={200} height={20} aria-hidden />;
}

/** Pixels per key in a small keyboard, and the case around the keys. */
const SCALE = 24;
const RIM = 14;
/** Room for the side lights to shine past the case. */
const SPILL = 16;
const SCENE_W = BOARD_W * SCALE + 2 * (RIM + SPILL);
const SCENE_H = BOARD_H * SCALE + 2 * RIM;

/** The whole keyboard, small: the keys, the strip on its badge and the light from its sides. */
export function ScenePreview({ lighting, badge, edge, seed }: { lighting: Lighting; badge: StripShow; edge: StripShow; seed: number }) {
  const canvas = useDrawing({ l: lighting, badge, edge, tone: useTone() }, () => {
    const sim = new EffectSim(seed * 7919);
    const typist = new GhostTyper(seed);
    const strips = [new StripSim(), new StripSim()];
    return (ctx, now, dt) => {
      const { l, tone } = now;
      if (effectInfo(l.effect).reactive) {
        const key = typist.step(dt, l.effect);
        if (key !== null) sim.press(key);
      }
      ctx.clearRect(0, 0, SCENE_W, SCENE_H);
      const along = (from: [number, number], to: [number, number], rgb: Float32Array) => {
        const fill = ctx.createLinearGradient(...from, ...to);
        for (let i = 0; i < STRIP_LEDS; i++) fill.addColorStop((i + 0.5) / STRIP_LEDS, led(tone, rgb, i));
        return fill;
      };
      const box = (x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
        ctx.fill();
      };

      const sides = strips[1].step(dt, now.edge);
      if (now.edge.mode) {
        // Fainter the further out, on both sides.
        const light = along([0, SCENE_H], [0, 0], sides);
        for (const [out, alpha] of [[SPILL, 0.28], [SPILL * 0.6, 0.5], [SPILL * 0.3, 1]]) {
          ctx.globalAlpha = alpha;
          box(SPILL - out, 12 - out / 2, SCENE_W - 2 * (SPILL - out), SCENE_H - 24 + out, 16 + out, light);
        }
        ctx.globalAlpha = 1;
      }
      box(SPILL, 0, SCENE_W - 2 * SPILL, SCENE_H, 18, CASE);

      const rgb = sim.step(dt, l);
      const [x0, y0] = [SPILL + RIM, RIM];
      KEYS.forEach((k, i) => box(x0 + k.x * SCALE + 1.2, y0 + k.y * SCALE + 1.2, k.w * SCALE - 2.4, SCALE - 2.4, 4, led(tone, rgb, i)));

      // Between Page Down and the arrows, as on the real one.
      const bar = strips[0].step(dt, now.badge);
      const bx = x0 + (BOARD_W - 3) * SCALE + 3;
      const by = y0 + 3 * SCALE + 6;
      const bw = 3 * SCALE - 6;
      box(bx, by, bw, SCALE - 12, 6, now.badge.mode ? along([bx, 0], [bx + bw, 0], bar) : '#1e222e');
    };
  });
  return <canvas ref={canvas} width={SCENE_W} height={SCENE_H} aria-hidden />;
}
/** The case with the room lights off. */
const CASE = '#4a5462';
