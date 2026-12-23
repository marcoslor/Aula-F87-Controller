'use client';

import { useEffect, useRef } from 'react';
import { EffectSim, GhostTyper, STRIP_LEDS, StripSim, effectInfo, type Lighting, type StripShow } from '@/lib/effects';
import type { RGB } from '@/lib/hid/protocol';
import type { Layout } from '@/lib/layout';
import { MODELS, type ModelId } from '@/lib/models';
import { lightOnScreen, type Tone } from '@/lib/tone';
import type { Draft } from '@/state/draft';
import { useCalm } from './hooks';
import { lightingOf } from './selectors';
import { useTone } from './tone';

/** Every preview shares one animation loop. */
const running = new Set<(dt: number) => void>();
let last = 0;
function loop(now: number) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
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
const one = new Float32Array(3);
const seen = new Float32Array(3);
const led = (tone: Tone, rgb: Float32Array, i: number) => {
  for (let c = 0; c < 3; c++) one[c] = rgb[i * 3 + c];
  lightOnScreen(tone, one, seen);
  return `rgb(${30 + seen[0] * 225} ${34 + seen[1] * 221} ${46 + seen[2] * 209})`;
};

function useDrawing<T>(model: ModelId | null, value: T, start: () => (ctx: CanvasRenderingContext2D, value: T, dt: number) => void) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(value);
  const begin = useRef(start);
  const calm = useCalm();
  // Without motion, redraw only when the settings change.
  const still = calm ? JSON.stringify(value) : null;

  useEffect(() => {
    current.current = value;
    begin.current = start;
  });
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    const paint = begin.current();
    for (let i = 0; i < 45; i++) paint(ctx, current.current, 0.033);
    if (calm) return;
    return animate((dt) => paint(ctx, current.current, dt));
  }, [calm, still, model]);
  return canvas;
}

/** What each cell of a small picture of the board shows: the key there, or the nearest. */
const COLS = 19;
const ROWS = 6;
const cells = new WeakMap<Layout, readonly number[]>();
function cellsOf(layout: Layout): readonly number[] {
  const kept = cells.get(layout);
  if (kept) return kept;
  const made = Array.from({ length: COLS * ROWS }, (_, i) => {
    const x = ((i % COLS) + 0.5) * (layout.width / COLS);
    const row = Math.floor(i / COLS);
    const off = layout.keys.map((k) => Math.max(0, k.x - x, x - k.x - k.w) + Math.max(0, k.row - row, row - k.row - k.h + 1) * 1.5);
    return off.indexOf(Math.min(...off));
  });
  cells.set(layout, made);
  return made;
}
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
export function EffectLight({ model, lighting, seed, glow }: { model: ModelId; lighting: Lighting; seed: number; glow?: boolean }) {
  const fill = glow ? glowCell : fillCell;
  const canvas = useDrawing(model, { l: lighting, tone: useTone() }, () => {
    const sim = new EffectSim(MODELS[model], seed * 7919);
    const typist = new GhostTyper(seed);
    return (ctx, { l, tone }, dt) => {
      if (effectInfo(l.effect).reactive) {
        const key = typist.step(dt, l.effect);
        if (key !== null) sim.press(key);
      }
      const rgb = sim.step(dt, l);
      const image = ctx.createImageData(COLS, ROWS);
      cellsOf(MODELS[model]).forEach((key, i) => fill(image, i, tone, rgb, key));
      ctx.putImageData(image, 0, 0);
    };
  });
  return <canvas ref={canvas} width={COLS} height={ROWS} aria-hidden />;
}

/** The same for paint, as LED levels. */
export function PaintLight({ model, colors }: { model: ModelId; colors: ReadonlyMap<number, RGB> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tone = useTone();
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    const image = ctx.createImageData(COLS, ROWS);
    const { keys } = MODELS[model];
    cellsOf(MODELS[model]).forEach((key, i) => fillCell(image, i, tone, (colors.get(keys[key].index) ?? [0, 0, 0]).map((c) => c / 255), 0));
    ctx.putImageData(image, 0, 0);
  }, [model, colors, tone]);
  return <canvas ref={canvas} width={COLS} height={ROWS} aria-hidden />;
}

/** The same for a strip. */
export function StripLight({ strip, glow }: { strip: StripShow; glow?: boolean }) {
  const fill = glow ? glowCell : fillCell;
  const canvas = useDrawing(null, { s: strip, tone: useTone() }, () => {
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
/** Room for the glow around the lights. */
const PIC_RIM = 9;

/** The board in the dark: one dot of light per key, as long as the key is wide, and the glow around them. */
function drawDots(ctx: CanvasRenderingContext2D, { keys, width, height }: Layout, color: (key: number) => string) {
  // Pixels between one light and the next.
  const pitch = Math.min((PIC_W - 2 * PIC_RIM) / width, (PIC_H - 2 * PIC_RIM) / height);
  const dot = pitch * 0.65;
  const inset = (pitch - dot) / 2;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, PIC_W, PIC_H);
  const x0 = (PIC_W - width * pitch) / 2;
  const y0 = (PIC_H - height * pitch) / 2;
  const dots = () => keys.forEach((k, i) => {
    ctx.fillStyle = color(i);
    ctx.beginPath();
    ctx.roundRect(x0 + k.x * pitch + inset, y0 + k.y * pitch + inset, (k.w - 1) * pitch + dot, (k.h - 1) * pitch + dot, dot / 2);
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
export function EffectPreview({ model, lighting, seed }: { model: ModelId; lighting: Lighting; seed: number }) {
  const canvas = useDrawing(model, { l: lighting, tone: useTone() }, () => {
    const sim = new EffectSim(MODELS[model], seed * 7919);
    const typist = new GhostTyper(seed);
    return (ctx, { l, tone }, dt) => {
      if (effectInfo(l.effect).reactive) {
        const key = typist.step(dt, l.effect);
        if (key !== null) sim.press(key);
      }
      const rgb = sim.step(dt, l);
      drawDots(ctx, MODELS[model], (i) => led(tone, rgb, i));
    };
  });
  return <canvas ref={canvas} width={PIC_W} height={PIC_H} aria-hidden />;
}

/** The board in still colours, as LED levels. Drawn only when they change, as there can be dozens. */
export function PaintPreview({ model, colors }: { model: ModelId; colors: ReadonlyMap<number, RGB> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tone = useTone();
  useEffect(() => {
    const layout = MODELS[model];
    const rgb = new Float32Array(3);
    drawDots(
      canvas.current!.getContext('2d')!,
      layout,
      (i) => {
        const c = colors.get(layout.keys[i].index);
        for (let n = 0; n < 3; n++) rgb[n] = c ? c[n] / 255 : 0;
        return led(tone, rgb, 0);
      },
    );
  }, [model, colors, tone]);
  return <canvas ref={canvas} width={PIC_W} height={PIC_H} aria-hidden />;
}

/** A light strip's five LEDs, running one mode. */
export function StripPreview({ strip }: { strip: StripShow }) {
  const canvas = useDrawing(null, { s: strip, tone: useTone() }, () => {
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

/** The case around the keys, in small, and room for side lights to shine past it. */
const RIM = 14;
const SPILL = 16;
const SCENE_W = 498;
const SCENE_H = 172;
/** The case with the room lights off, and its strips when they are. */
const CASE = '#4a5462';
const DARK = '#1e222e';

/** The whole keyboard, small: its keys, its light strips and its knob. */
export function ScenePreview({ draft, seed }: { draft: Draft; seed: number }) {
  const { badge, edge } = { badge: draft.config.strip('badge'), edge: draft.config.strip('edge') };
  const canvas = useDrawing(draft.model, { l: lightingOf(draft), badge, edge, tone: useTone() }, () => {
    const model = MODELS[draft.model];
    const sim = new EffectSim(model, seed * 7919);
    const typist = new GhostTyper(seed);
    const strips = [new StripSim(), new StripSim()];
    const scale = Math.min((SCENE_W - 2 * (RIM + SPILL)) / model.width, (SCENE_H - 2 * RIM) / model.height);
    const caseW = model.width * scale + 2 * RIM;
    const caseX = (SCENE_W - caseW) / 2;
    const [x0, y0] = [caseX + RIM, (SCENE_H - model.height * scale) / 2];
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
      const bar = strips[0].step(dt, now.badge);
      if (now.edge.mode && !model.slot) {
        // Fainter the further out, on both sides.
        const light = along([0, SCENE_H], [0, 0], sides);
        for (const [out, alpha] of [[SPILL, 0.28], [SPILL * 0.6, 0.5], [SPILL * 0.3, 1]]) {
          ctx.globalAlpha = alpha;
          box(caseX - out, 12 - out / 2, caseW + 2 * out, SCENE_H - 24 + out, 16 + out, light);
        }
        ctx.globalAlpha = 1;
      }
      box(caseX, 0, caseW, SCENE_H, 18, CASE);

      const rgb = sim.step(dt, l);
      model.keys.forEach((k, i) => box(x0 + k.x * scale + 1.2, y0 + k.y * scale + 1.2, k.w * scale - 2.4, k.h * scale - 2.4, 4, led(tone, rgb, i)));

      if (model.slot) {
        const own = model.strips.badge ? now.badge : now.edge;
        const { x, y, h } = model.slot;
        const [top, bottom] = [y0 + (y - h / 2) * scale, y0 + (y + h / 2) * scale];
        box(x0 + x * scale - 2, top, 4, bottom - top, 2, own.mode ? along([0, bottom], [0, top], model.strips.badge ? bar : sides) : DARK);
      } else {
        // Between Page Down and the arrows, as on the real one.
        const bx = x0 + (model.width - 3) * scale + 3;
        const bw = 3 * scale - 6;
        box(bx, y0 + 3 * scale + 6, bw, scale - 12, 6, now.badge.mode ? along([bx, 0], [bx + bw, 0], bar) : DARK);
      }
      if (model.knob) {
        ctx.fillStyle = DARK;
        ctx.beginPath();
        ctx.arc(x0 + model.knob.x * scale, y0 + model.knob.y * scale, scale * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    };
  });
  return <canvas ref={canvas} width={SCENE_W} height={SCENE_H} aria-hidden />;
}
