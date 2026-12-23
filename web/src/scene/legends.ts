/** Paints every keycap's colour and legend into one texture laid over the board. */

import type { Colorway } from '@/lib/colorways';
import type { Icon, Key, Layout } from '@/lib/layout';
import type { Model } from '@/lib/models';

/** Every keyboard's legends go on a sheet of the same size. One wider than 4096 doesn't fit in every GPU. */
export const SHEET = { w: 4096, h: 1424 };
/** Pixels to a key. */
export const pxOf = ({ width, height }: Layout) => Math.min(224, Math.floor(SHEET.w / width), Math.floor(SHEET.h / height));

/** Replaces a key's printed legend, e.g. with what it does on the Fn layer. */
export interface CapLabel {
  text: string;
  /** Unassigned on this layer: leave the cap blank. */
  blank?: boolean;
  /** Changed from the factory assignment. */
  changed?: boolean;
}

/** Where legends start, in key units from the cell's top left. */
const LEFT = 0.19;
const TOP = 0.16;

export function legendCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SHEET.w;
  canvas.height = SHEET.h;
  return canvas;
}

/** Paints the cap tops. Front-printed colourways keep theirs blank. */
export function paintLegends(
  canvas: HTMLCanvasElement,
  model: Model,
  colorway: Colorway,
  font: string,
  labels?: ReadonlyMap<number, CapLabel> | null,
): void {
  const ctx = canvas.getContext('2d')!;
  const px = pxOf(model);
  const print = model.slot ? printedMiddle : printed;
  const { fade, frontPrint } = colorway;
  let shade: CanvasGradient | null = null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (fade) {
    shade = ctx.createLinearGradient(0, 0, 0, model.height * px);
    // A colour for the middle of each row, blended in between.
    fade.forEach((c, row) => shade!.addColorStop((model.keys.find((k) => k.row === row)!.y + 0.5) / model.height, c));
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  for (const key of model.keys) {
    const { cap, legend } = colorway.caps[key.tone];
    ctx.save();
    ctx.setTransform(px, 0, 0, px, key.x * px, key.y * px);
    if (!shade) {
      ctx.fillStyle = cap;
      ctx.fillRect(0, 0, key.w, key.h);
    }
    ctx.beginPath();
    ctx.rect(0, 0, key.w, key.h);
    ctx.clip();
    ctx.fillStyle = legend;
    ctx.strokeStyle = legend;
    const label = labels?.get(key.index);
    if (frontPrint) {
      // Nothing: the front says it.
    } else if (!label || label.blank) {
      // Faint where the layer does nothing, so the key can still be found.
      if (label) ctx.globalAlpha = FAINT;
      print(ctx, key, font);
    } else {
      ctx.fillStyle = legible(cap, legend);
      assigned(ctx, key, label, font);
    }
    if (key.code === 'KeyF' || key.code === 'KeyJ') homingBar(ctx);
    ctx.restore();
  }
}

const ARROWS: Partial<Record<Icon, string>> = { up: '↑', down: '↓', left: '←', right: '→', backspace: '←' };
const SHORT: Record<string, string> = { CapsLock: 'Caps', ContextMenu: '☰' };

/** The printed colour, unless it's too close to the cap to read a new label in. */
function legible(cap: string, legend: string): string {
  const light = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return (0.3 * (n >> 16) + 0.6 * ((n >> 8) & 255) + 0.1 * (n & 255)) / 255;
  };
  if (Math.abs(light(cap) - light(legend)) > 0.4) return legend;
  return light(cap) > 0.5 ? '#0d2036' : '#fff';
}

/** The F99's are in capitals, and shorter. */
const FRONT_F99: Record<string, string> = {
  Delete: 'DEL', Home: 'HM', PageUp: 'PU', PageDown: 'PD', NumLock: 'NUM', Backspace: '←', Enter: '↵', NumpadEnter: '↵', Space: '—',
  ArrowUp: '▲', ArrowDown: '▼', ArrowLeft: '◀', ArrowRight: '▶', NumpadDivide: '/', NumpadMultiply: '*', NumpadSubtract: '-',
};

/** What front-printed caps say, on one line. */
function frontLegend(key: Key, model: Model): string {
  if (model.id === 'f99') return FRONT_F99[key.code] ?? (SHORT[key.code] ?? (key.upper ? `${key.legend} ${key.upper}` : key.legend)).toUpperCase();
  const arrow = key.icon && ARROWS[key.icon];
  if (arrow) return arrow;
  return SHORT[key.code] ?? (key.upper ? `${key.legend} ${key.upper}` : key.legend);
}

/** How much taller a cell of the front texture is than the face it covers. */
const FRONT_STRETCH = 1.92;
/** Strength of a printed legend on a layer where the key does nothing. */
const FAINT = 0.4;

/**
 * Paints the front legends, white on clear, one cell per key. A label replaces
 * the printed legend; `large` is for reading while editing, not true to size.
 */
export function paintFronts(canvas: HTMLCanvasElement, model: Model, font: string, labels: ReadonlyMap<number, CapLabel> | null, large: boolean): void {
  const ctx = canvas.getContext('2d')!;
  const px = pxOf(model);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  for (const key of model.keys) {
    const label = labels?.get(key.index);
    const own = !label || label.blank;
    const text = own ? frontLegend(key, model) : label.text;
    if (!text) continue;
    ctx.globalAlpha = label?.blank ? FAINT : 1;
    // Near the top of the face, where the row in front doesn't hide it.
    const down = key.row === 0 ? 0.15 : large ? 0.2 : 0.17;
    ctx.setTransform(px, 0, 0, px * FRONT_STRETCH, (key.x + key.w / 2) * px, (key.y + down) * px);

    const room = key.w - 0.24;
    const measure = (lines: string[]) => Math.max(...lines.map((l) => ctx.measureText(l).width));
    // One character, or the two on a symbol key.
    const letter = /^.( .)?$/.test(text);
    let size = large ? (letter ? 0.22 : 0.19) : letter ? 0.19 : 0.165;
    let lines = [text];
    setFont(ctx, font, size, 700);
    if (large && text.includes(' ') && measure(lines) > room * 1.25) {
      lines = split(text);
      size = 0.17;
      setFont(ctx, font, size, 700);
    }
    let widest = measure(lines);
    if (widest > room) {
      size *= room / widest;
      widest = room;
      setFont(ctx, font, size, 700);
    }
    lines.forEach((l, i) => ctx.fillText(l, 0, size * (0.36 + (i - (lines.length - 1) / 2) * 1.02)));
    // Changed from the factory: underlined, like a note in the margin.
    if (label?.changed) {
      const w = widest * 0.5 + 0.03;
      ctx.fillRect(-w, size * (0.52 + (lines.length - 1) * 0.51), w * 2, 0.024);
    }
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'start';
}

/** Two lines, broken at the space nearest the middle. */
function split(text: string): string[] {
  const spaces = [...text.matchAll(/ /g)].map((m) => m.index);
  const at = spaces.sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0];
  return [text.slice(0, at), text.slice(at + 1)];
}

function setFont(ctx: CanvasRenderingContext2D, font: string, size: number, weight = 800, stretch: CanvasFontStretch = 'expanded') {
  ctx.fontStretch = stretch;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textBaseline = 'alphabetic';
}

/** Draws text with its cap height starting at `top`. */
function text(ctx: CanvasRenderingContext2D, s: string, x: number, top: number, size: number, font: string) {
  setFont(ctx, font, size);
  ctx.fillText(s, x, top + size * 0.69);
}

function printed(ctx: CanvasRenderingContext2D, key: Key, font: string) {
  const { icon, legend, upper } = key;
  if (icon === 'up' || icon === 'down' || icon === 'left' || icon === 'right') {
    return arrow(ctx, icon, LEFT + 0.16, TOP + 0.15, 0.3);
  }
  if (icon === 'tab') {
    tabArrow(ctx, LEFT, TOP + 0.045, -1);
    text(ctx, legend, LEFT, TOP + 0.13, 0.17, font);
    return tabArrow(ctx, LEFT, TOP + 0.35, 1);
  }
  if (icon === 'backspace') {
    arrow(ctx, 'left', LEFT + 0.09, TOP + 0.1, 0.19);
    return text(ctx, legend, LEFT + 0.25, TOP + 0.04, 0.17, font);
  }
  if (icon === 'enter') {
    enterArrow(ctx, LEFT, TOP + 0.1);
    return text(ctx, legend, LEFT + 0.45, TOP + 0.04, 0.17, font);
  }
  if (icon === 'shift') {
    shiftArrow(ctx, LEFT, TOP);
    return text(ctx, legend, LEFT + 0.33, TOP + 0.08, 0.17, font);
  }
  if (upper) {
    text(ctx, upper, LEFT, TOP - 0.01, 0.23, font);
    return text(ctx, legend, LEFT, TOP + 0.24, 0.23, font);
  }
  if (/^[A-Z]$/.test(legend)) return text(ctx, legend, LEFT, TOP, 0.31, font);
  const size = legend.length > 5 && key.w === 1 ? 0.145 : 0.165;
  text(ctx, legend, LEFT, TOP + 0.03, size, font);
}

/** The F75's and F99's: words in the middle of the cap, in letters of normal width. */
function printedMiddle(ctx: CanvasRenderingContext2D, key: Key, font: string) {
  const { icon, legend, upper, minor, w } = key;
  const left = 0.17;
  /** With its capitals centred on `y`. */
  const put = (s: string, x: number, y: number, size: number, align: CanvasTextAlign = 'left') => {
    setFont(ctx, font, size, 700, 'semi-condensed');
    ctx.textAlign = align;
    ctx.fillText(s, x, y + size * 0.345);
    ctx.textAlign = 'left';
  };
  const word = 0.19;
  const middle = 0.4;
  if (icon === 'up' || icon === 'down' || icon === 'left' || icon === 'right') return arrow(ctx, icon, 0.42, middle, 0.31);
  if (icon === 'tab') {
    tabArrow(ctx, left, 0.2, -1);
    put(legend, left, 0.395, word);
    return tabArrow(ctx, left, 0.59, 1);
  }
  if (icon === 'backspace') {
    line(ctx, 0.045, [0.42, middle], [0.54, middle]);
    ctx.beginPath();
    ctx.moveTo(0.32, middle);
    ctx.lineTo(0.45, middle - 0.075);
    ctx.lineTo(0.45, middle + 0.075);
    ctx.fill();
    return put(legend, 0.59, middle, word);
  }
  if (key.code === 'NumpadEnter') {
    put(legend, 0.5, 0.88, word, 'center');
    return enterArrow(ctx, 0.3, 1.1);
  }
  if (icon === 'enter') {
    enterArrow(ctx, 0.3, middle + 0.02);
    return put(legend, 0.74, middle, word);
  }
  if (icon === 'shift') {
    shiftArrow(ctx, left, middle - 0.15);
    return put(legend, 0.55, middle, word);
  }
  if (upper) {
    put(upper, left, 0.27, 0.23);
    return put(legend, left, 0.54, 0.23);
  }
  if (/^Numpad[\dD]/.test(key.code) && key.code !== 'NumpadDivide') {
    put(legend, left, 0.27, 0.27);
    const way = Object.entries(ARROWS).find(([, sign]) => sign === minor)?.[0] as Icon | undefined;
    if (way === 'up' || way === 'down') arrow(ctx, way, 0.76, 0.5, 0.3);
    else if (way) arrow(ctx, way, 0.64, 0.61, 0.29);
    else if (minor) put(minor, 0.27, 0.62, 0.16);
    return;
  }
  // The signs around the number pad.
  if (legend.length === 1 && !/[A-Z]/.test(legend)) return put(legend, 0.42, key.h > 1 ? 0.9 : middle, 0.34, 'center');
  if (/^[A-Z]$/.test(legend)) return put(legend, left, 0.29, 0.3);
  // Longer ones nearly fill the top of the cap.
  if (w === 1 && legend.length > 4) return put(legend, 0.48, middle, 0.18, 'center');
  put(legend, left, middle, word);
}

/** The ridge that index fingers look for, in the plastic of the cap. */
function homingBar(ctx: CanvasRenderingContext2D) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgb(255 255 255 / 0.35)';
  ctx.fillRect(0.37, 0.685, 0.22, 0.016);
  ctx.fillStyle = 'rgb(0 0 0 / 0.22)';
  ctx.fillRect(0.37, 0.701, 0.22, 0.018);
}

function assigned(ctx: CanvasRenderingContext2D, key: Key, label: CapLabel, font: string) {
  const room = key.w - LEFT * 2;
  let size = label.text.length === 1 ? 0.31 : 0.19;
  setFont(ctx, font, size);
  const lines = ctx.measureText(label.text).width > room ? label.text.split(' ') : [label.text];
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (widest > room) size = Math.max(0.09, (size * room) / widest);
  lines.forEach((l, i) => text(ctx, l, LEFT, TOP + 0.01 + i * size * 1.1, size, font));
  if (label.changed) {
    ctx.beginPath();
    ctx.arc(LEFT + 0.05, 0.68, 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
}

function line(ctx: CanvasRenderingContext2D, width: number, ...points: [number, number][]) {
  ctx.lineWidth = width;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function arrow(ctx: CanvasRenderingContext2D, dir: Icon, cx: number, cy: number, size: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[dir as 'up'] ?? 0);
  const h = size / 2;
  line(ctx, 0.035, [0, h], [0, -h + 0.03]);
  ctx.beginPath();
  ctx.moveTo(0, -h - 0.01);
  ctx.quadraticCurveTo(h * 0.25, -h * 0.55, h * 0.62, -h * 0.12);
  ctx.quadraticCurveTo(h * 0.25, -h * 0.35, 0, -h * 0.4);
  ctx.quadraticCurveTo(-h * 0.25, -h * 0.35, -h * 0.62, -h * 0.12);
  ctx.quadraticCurveTo(-h * 0.25, -h * 0.55, 0, -h - 0.01);
  ctx.fill();
  ctx.restore();
}

function tabArrow(ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1) {
  const w = 0.32;
  const tip = dir < 0 ? x + 0.03 : x + w - 0.03;
  const back = dir < 0 ? x + w : x;
  line(ctx, 0.028, [back, y], [tip, y]);
  line(ctx, 0.028, [tip - dir * 0.09, y - 0.055], [tip, y], [tip - dir * 0.09, y + 0.055]);
  const stop = dir < 0 ? x + 0.012 : x + w - 0.012;
  line(ctx, 0.026, [stop, y - 0.06], [stop, y + 0.06]);
}

function enterArrow(ctx: CanvasRenderingContext2D, x: number, y: number) {
  line(ctx, 0.03, [x + 0.37, y - 0.09], [x + 0.37, y + 0.02], [x + 0.03, y + 0.02]);
  line(ctx, 0.03, [x + 0.13, y - 0.045], [x + 0.03, y + 0.02], [x + 0.13, y + 0.085]);
}

function shiftArrow(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const p: [number, number][] = [
    [0.13, 0.01],
    [0.26, 0.15],
    [0.185, 0.15],
    [0.185, 0.29],
    [0.075, 0.29],
    [0.075, 0.15],
    [0, 0.15],
  ];
  ctx.lineWidth = 0.028;
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  p.forEach(([dx, dy], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
  ctx.closePath();
  ctx.stroke();
}

// ── Badge ───────────────────────────────────────────────────────────────────

export const BADGE = { w: 2.86, h: 0.29 };
const BADGE_PX = 256;

export function badgeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = BADGE.w * BADGE_PX;
  canvas.height = BADGE.h * BADGE_PX;
  return canvas;
}

export function paintBadge(canvas: HTMLCanvasElement, colors: { badge: string; logo: string; bar: string }): void {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(BADGE_PX, 0, 0, BADGE_PX, 0, 0);
  ctx.fillStyle = colors.badge;
  ctx.fillRect(0, 0, BADGE.w, BADGE.h);
  ctx.strokeStyle = colors.logo;
  aulaLogo(ctx, 0.17, 0.075, 0.14);
  ctx.fillStyle = colors.bar;
  ctx.beginPath();
  ctx.roundRect(1.14, 0.115, 1.6, 0.06, 0.03);
  ctx.fill();
}

/** The AULA wordmark: two barless As around a U and an L. */
function aulaLogo(ctx: CanvasRenderingContext2D, x: number, y: number, h: number) {
  const u = h;
  const b = y + h;
  line(ctx, h * 0.2, [x, b], [x + u * 0.75, y + h * 0.08], [x + u * 1.5, b]);
  const ux = x + u * 1.75;
  line(ctx, h * 0.2, [ux, y], [ux, b - h * 0.1], [ux + u * 1.05, b - h * 0.1], [ux + u * 1.05, y]);
  const lx = ux + u * 1.45;
  line(ctx, h * 0.2, [lx, y], [lx, b - h * 0.1], [lx + u * 0.95, b - h * 0.1]);
  const ax = lx + u * 1.05;
  line(ctx, h * 0.2, [ax, b], [ax + u * 0.75, y + h * 0.08], [ax + u * 1.5, b]);
}
