/** Keycap and case shapes. One unit is one key (19.05 mm). */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Key } from '@/lib/layout';
import type { Model } from '@/lib/models';

const CORNER = 5;
const SPAN = 8;

/**
 * The shape of a cap in each row, measured from a photo of the side: height,
 * tilt of the top (radians, + leans toward the typist), and how far the top
 * sits in from the front and the back of the base. The front slopes more than
 * the back, so it can be seen from above.
 */
const PROFILE = [
  { h: 0.58, tilt: 0.01, front: 0.198, back: 0.142 },
  { h: 0.58, tilt: -0.005, front: 0.213, back: 0.132 },
  { h: 0.48, tilt: -0.044, front: 0.16, back: 0.11 },
  { h: 0.44, tilt: -0.107, front: 0.179, back: 0.077 },
  { h: 0.455, tilt: -0.215, front: 0.228, back: 0.057 },
  { h: 0.455, tilt: -0.22, front: 0.244, back: 0.051 },
];

/** How far the top sits in from the sides. */
const SIDE_INSET = 0.142;
/** The edge around the top is crisp. The corners are round. */
const FILLET = 0.016;
const TOP_CORNER = 0.092;
const FOOT_CORNER = 0.03;
/** The top is hollowed from side to side: a shallow U, seen from the front. */
const DISH = 0.045;
/** The top face that legends are laid out for. Real ones are fitted onto it. */
const LEGEND_FACE = { inset: 0.098, d: 0.372, back: -0.048 };

/**
 * The rings of a cap, and the points of each, that are drawn. The others only
 * shape the normals, so the light falls as on the full shape for 40% of the triangles.
 */
const DRAWN = { rings: [0, 2, 4, 7, 8, 9, 10, 11, 12, 14, 17], span: 2 };
/** Enough of them to tell what the pointer is on. */
const FELT = { rings: [0, 11, 17], span: 4, corner: CORNER };

type Point = [x: number, z: number];

/** A rounded rectangle, always with the same number of points. */
function ring(hw: number, hd: number, r: number): Point[] {
  const points: Point[] = [];
  const corners: [number, number, number][] = [
    [hw - r, -hd + r, -Math.PI / 2],
    [hw - r, hd - r, 0],
    [-hw + r, hd - r, Math.PI / 2],
    [-hw + r, -hd + r, Math.PI],
  ];
  corners.forEach(([cx, cz, start], i) => {
    for (let s = 0; s <= CORNER; s++) {
      const a = start + (s / CORNER) * (Math.PI / 2);
      points.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
    const end = points[points.length - 1];
    const [nx, nz, na] = corners[(i + 1) % 4];
    const next: Point = [nx + Math.cos(na) * r, nz + Math.sin(na) * r];
    for (let s = 1; s < SPAN; s++) {
      const t = s / SPAN;
      points.push([end[0] + (next[0] - end[0]) * t, end[1] + (next[1] - end[1]) * t]);
    }
  });
  return points;
}

/** Triangles between some of the rings, through every `corner`th point of the corners and `span`th of the edges. */
function skin(n: number, { rings, span, corner = 1 }: { rings: number[]; span: number; corner?: number }): number[] {
  const side = CORNER + SPAN;
  const points = Array.from({ length: n }, (_, i) => i).filter((i) => (i % side <= CORNER ? (i % side) % corner === 0 : ((i % side) - CORNER) % span === 0));
  const index: number[] = [];
  for (let r = 0; r < rings.length - 1; r++) {
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      const [a, b] = [rings[r] * n, rings[r + 1] * n];
      index.push(a + p, b + p, a + q, a + q, b + p, b + q);
    });
  }
  return index;
}

/** A cap around the middle of its key, with the bottom edge at y = 0. */
interface CapShape {
  position: Float32Array;
  normal: Float32Array;
  /** Where each point falls on the legend, in keys from the middle. */
  face: Float32Array;
  /** Height 0–1, and 1 on the rounded top edge. */
  info: Float32Array;
  index: number[];
  /** Its rough shape, to find what the pointer is on. */
  felt: THREE.BufferGeometry;
}

/** A keyboard has about 15 different ones. */
const shapes = new Map<string, CapShape>();
function capShape(key: Key): CapShape {
  const id = [key.row, key.w, key.h, key.code === 'Space'].join();
  const kept = shapes.get(id) ?? sculpt(key);
  shapes.set(id, kept);
  return kept;
}

function sculpt(key: Key): CapShape {
  // Tall ones are shaped like the row they start in, but stand level.
  const { h, tilt: lean, front, back: rear } = PROFILE[key.row];
  const tilt = key.h > 1 ? lean / 2 : lean;
  const space = key.code === 'Space';
  const hw = key.w / 2 - 0.028;
  const hd = key.h / 2 - 0.028;
  const topW = hw - SIDE_INSET;
  const topD = hd - (front + rear) / 2;
  const back = -(front - rear) / 2;

  const surface = (x: number, z: number) => {
    const across = Math.min(1, Math.abs(x) / topW);
    const along = Math.min(1, Math.abs(z) / topD);
    const dish = space ? 0.03 * (1 - along * along) : -DISH * (1 - across * across);
    return h - z * Math.tan(tilt) + dish;
  };

  const rings: { points: Point[]; y: (x: number, z: number) => number; height: number; edge: number; inset: number }[] = [];

  // Skirt, very slightly bowed.
  const SIDE = 7;
  for (let i = 0; i <= SIDE; i++) {
    const t = i / SIDE;
    const inset = t * 0.94 + t * t * 0.06;
    const points = ring(
      hw + (topW + FILLET * 0.4 - hw) * inset,
      hd + (topD + FILLET * 0.4 - hd) * inset,
      FOOT_CORNER + (TOP_CORNER - FOOT_CORNER) * t,
    ).map(([x, z]): Point => [x, z + back * inset]);
    rings.push({ points, y: (x, z) => t * (surface(x, z - back) - FILLET), height: t * 0.9, edge: 0, inset });
  }
  // Rounded edge.
  for (let i = 1; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    const out = FILLET * 0.4 - FILLET * (1 - Math.cos(a));
    const points = ring(topW + out, topD + out, TOP_CORNER).map(([x, z]): Point => [x, z + back]);
    const drop = FILLET * (1 - Math.sin(a));
    rings.push({ points, y: (x, z) => surface(x, z - back) - drop, height: 0.9 + 0.1 * (i / 4), edge: Math.sin((i / 4) * Math.PI) ** 0.5, inset: 1 });
  }
  // Top, shrinking onto the key's centre line.
  const spine = Math.max(0, topW - topD);
  const ridge = Math.max(0, topD - topW);
  const rim = ring(topW - FILLET * 0.6, topD - FILLET * 0.6, TOP_CORNER - 0.01);
  for (const s of [0.97, 0.86, 0.66, 0.44, 0.22, 0]) {
    const points = rim.map(([x, z]): Point => {
      const cx = Math.max(-spine, Math.min(spine, x));
      const cz = Math.max(-ridge, Math.min(ridge, z));
      return [cx + (x - cx) * s, cz + (z - cz) * s + back];
    });
    rings.push({ points, y: (x, z) => surface(x, z - back), height: 1, edge: 0, inset: 1 });
  }

  const n = rings[0].points.length;
  const position: number[] = [];
  const face: number[] = [];
  const info: number[] = [];
  const faceD = LEGEND_FACE.d + (key.h - 1) / 2;
  for (const r of rings) {
    const fit = (from: number, to: number) => 1 + (to / from - 1) * r.inset;
    for (const [x, z] of r.points) {
      position.push(x, r.y(x, z), z);
      face.push(x * fit(topW, hw - LEGEND_FACE.inset), (z - back * r.inset) * fit(topD, faceD) + LEGEND_FACE.back * r.inset);
      info.push(r.height, r.edge);
    }
  }
  const full = new THREE.BufferGeometry();
  full.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  full.setIndex(skin(n, { rings: rings.map((_, i) => i), span: 1 }));
  full.computeVertexNormals();
  const normal = full.getAttribute('normal').array;

  // Only the points in use.
  const drawn = skin(n, DRAWN);
  const used = [...new Set(drawn)];
  const place = new Map(used.map((v, i) => [v, i]));
  const pack = (from: ArrayLike<number>, size: number) => Float32Array.from({ length: used.length * size }, (_, i) => from[used[Math.floor(i / size)] * size + (i % size)]);
  const felt = new THREE.BufferGeometry();
  felt.setAttribute('position', full.getAttribute('position'));
  felt.setIndex(skin(n, FELT));
  return { position: pack(position, 3), normal: pack(normal, 3), face: pack(face, 2), info: pack(info, 2), index: drawn.map((v) => place.get(v)!), felt };
}

/**
 * All the caps of a keyboard as one shape, each around its own middle: the
 * shader puts them in place. `aFace` is the place on the legend and `aInfo`
 * the key's slot, the height 0–1, and 1 on the rounded top edge.
 */
export function capsGeometry(keys: readonly Key[]): THREE.BufferGeometry {
  const all = keys.map(capShape);
  const count = all.reduce((n, c) => n + c.position.length / 3, 0);
  const [position, normal, face, info] = [3, 3, 2, 3].map((size) => new Float32Array(count * size));
  const index: number[] = [];
  let at = 0;
  all.forEach((c, slot) => {
    position.set(c.position, at * 3);
    normal.set(c.normal, at * 3);
    face.set(c.face, at * 2);
    const n = c.position.length / 3;
    for (let i = 0; i < n; i++) info.set([slot, c.info[i * 2], c.info[i * 2 + 1]], (at + i) * 3);
    for (const v of c.index) index.push(at + v);
    at += n;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aFace', new THREE.BufferAttribute(face, 2));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
  g.setIndex(index);
  return g;
}

/** Shared by all caps of that shape. */
export const feltGeometry = (key: Key): THREE.BufferGeometry => capShape(key).felt;
/** How tall caps of a row are, to grow from one into another. */
export const capHeight = (key: Key): number => PROFILE[key.row].h;

// ── Case ────────────────────────────────────────────────────────────────────

const M = 0.02;

/**
 * The openings the keys sit in, as corners. On the F87 the F row shares the main
 * block's opening; on the others it has its own, with a bar of case between.
 */
const WELLS: Record<Model['id'], Point[][]> = (() => {
  const box = (x0: number, z0: number, x1: number, z1: number, m = 0.035): Point[] => [[x0 - m, z0 - m], [x1 + m, z0 - m], [x1 + m, z1 + m], [x0 - m, z1 + m]];
  const f87: Point[][] = [
    [
      [-M, -M],
      [1 + M, -M],
      [1 + M, 1 - M],
      [2 - M, 1 - M],
      [2 - M, -M],
      [6 + M, -M],
      [6 + M, 1 - M],
      [6.5 - M, 1 - M],
      [6.5 - M, -M],
      [10.5 + M, -M],
      [10.5 + M, 1 - M],
      [11 - M, 1 - M],
      [11 - M, -M],
      [15 + M, -M],
      [15 + M, 6 + M],
      [-M, 6 + M],
    ],
    box(15.25, 0, 18.25, 3, M),
    [
      [16.25 - M, 4 - M],
      [17.25 + M, 4 - M],
      [17.25 + M, 5 - M],
      [18.25 + M, 5 - M],
      [18.25 + M, 6 + M],
      [15.25 - M, 6 + M],
      [15.25 - M, 5 - M],
      [16.25 - M, 5 - M],
    ],
  ];
  const m = 0.035;
  const f75: Point[][] = [
    box(0, 0, 1, 1),
    box(2, 0, 6, 1),
    box(6.31, 0, 10.31, 1),
    box(10.62, 0, 14.62, 1),
    // A tongue of case comes up between Ctrl and the left arrow.
    [
      [-m, 1.33 - m],
      [16 + m, 1.33 - m],
      [16 + m, 6.33 + m],
      [13 - m, 6.33 + m],
      [13 - m, 5.33 + m],
      [12.5 + m, 5.33 + m],
      [12.5 + m, 6.33 + m],
      [-m, 6.33 + m],
    ],
  ];
  const f99: Point[][] = [
    box(0, 0, 1, 1),
    box(1.26, 0, 5.26, 1),
    box(5.5, 0, 9.5, 1),
    box(9.74, 0, 13.74, 1),
    box(14, 0, 15, 1),
    box(15.45, 0, 19.45, 1),
    [
      [-m, 1.35 - m],
      [15 + m, 1.35 - m],
      [15 + m, 4.35 + m],
      [14 + m, 4.35 + m],
      [14 + m, 5.35 + m],
      [13 + m, 5.35 + m],
      [13 + m, 6.35 + m],
      [-m, 6.35 + m],
    ],
    [
      [14.23 - m, 4.49 - m],
      [15.23 + m, 4.49 - m],
      [15.23 + m, 5.49 - m],
      [16.23 + m, 5.49 - m],
      [16.23 + m, 6.49 + m],
      [13.23 - m, 6.49 + m],
      [13.23 - m, 5.49 - m],
      [14.23 - m, 5.49 - m],
    ],
    [
      [15.45 - m, 1.35 - m],
      [19.45 + m, 1.35 - m],
      [19.45 + m, 6.35 + m],
      [16.45 - m, 6.35 + m],
      [16.45 - m, 5.35 + m],
      [15.45 - m, 5.35 + m],
    ],
  ];
  return { f87pro: f87, f87, f75, f99 };
})();

const WELL_CORNER = 0.07;
/** How deep the plate under the keys is. */
export const PLATE_Y = -0.5;
/** How far the base sits in from the shell, on the F87. */
const BASE_INSET = 0.1;

/** The desk under the board: `y = desk.y + desk.slope * z`, with z from the middle of the board. */
export interface Desk {
  y: number;
  slope: number;
}

/** The outside of the case, in key units from the top left key. */
export interface CaseShape {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  radius: number;
  desk: Desk;
  /** The flat part around the keys, and how far in from the outside it starts. */
  deck: THREE.BufferGeometry;
  deckInset: number;
  /** Its edge, and the rest of the case. They can have different colours. Both are outlines on top of each other. */
  top: THREE.BufferGeometry;
  bottom: THREE.BufferGeometry;
}

/** An opening with its corners rounded off. */
function hole(points: Point[]): THREE.Path {
  const at = points.map(([x, z]) => new THREE.Vector2(x, -z));
  const path = new THREE.Path();
  at.forEach((corner, i) => {
    const toward = (other: THREE.Vector2) => other.clone().sub(corner).setLength(WELL_CORNER).add(corner);
    const from = toward(at[(i + at.length - 1) % at.length]);
    const to = toward(at[(i + 1) % at.length]);
    if (i) path.lineTo(from.x, from.y);
    else path.moveTo(from.x, from.y);
    path.quadraticCurveTo(corner.x, corner.y, to.x, to.y);
  });
  path.closePath();
  return path;
}

type Outside = Pick<CaseShape, 'x0' | 'x1' | 'z0' | 'z1' | 'radius'>;

/** The top of the case with its openings, `inset` keys in. Shapes are drawn with y pointing away from the typist, then laid flat. */
function plateau(out: Outside, inset: number, wells: Point[][]): THREE.BufferGeometry {
  const x0 = out.x0 + inset;
  const x1 = out.x1 - inset;
  const y0 = -out.z1 + inset;
  const y1 = -out.z0 - inset;
  const r = Math.max(0.05, out.radius - inset);
  const s = new THREE.Shape();
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0);
  s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - r);
  s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y1);
  s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r);
  s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  s.holes.push(...wells.map(hole));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.52, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelOffset: -0.005, bevelSegments: 1, curveSegments: 20 });
  g.computeBoundingBox();
  g.translate(0, 0, -g.boundingBox!.max.z);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** The outline of the case, `inset` keys in, with points close enough to follow the F87's step. */
function plan(out: Outside, inset: number): Point[] {
  const r = Math.max(0.05, out.radius - inset);
  const x0 = out.x0 + inset;
  const x1 = out.x1 - inset;
  const z0 = out.z0 + inset;
  const z1 = out.z1 - inset;
  const points: Point[] = [];
  const corner = (cx: number, cz: number, start: number) => {
    for (let i = 0; i <= 14; i++) {
      const a = start + (i / 14) * (Math.PI / 2);
      points.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
  };
  const line = (to: Point, n: number) => {
    const [x, z] = points[points.length - 1];
    for (let i = 1; i < n; i++) points.push([x + ((to[0] - x) * i) / n, z + ((to[1] - z) * i) / n]);
  };
  corner(x1 - r, z0 + r, -Math.PI / 2);
  line([x1, z1 - r], 90);
  corner(x1 - r, z1 - r, 0);
  line([x0 + r, z1], 40);
  corner(x0 + r, z1 - r, Math.PI / 2);
  line([x0, z0 + r], 90);
  corner(x0 + r, z0 + r, Math.PI);
  line([x1 - r, z0], 40);
  return points;
}

type Level = [inset: number, y: (z: number) => number];

/** Walls through a stack of outlines. Separate stacks meet in a hard edge. */
function walls(out: Outside, stacks: Level[][]): THREE.BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  for (const stack of stacks) {
    const first = position.length / 3;
    let n = 0;
    for (const [inset, y] of stack) {
      const points = plan(out, inset);
      n = points.length;
      for (const [x, z] of points) position.push(x, y(z), z);
    }
    for (let r = 0; r < stack.length - 1; r++) {
      for (let i = 0; i < n; i++) {
        const a = first + r * n + i;
        const b = first + r * n + ((i + 1) % n);
        index.push(a, b, a + n, b, b + n, a + n);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Points in every outline of every case, so that one can turn into another. */
export const OUTLINE = 4 * 15 + 2 * 89 + 2 * 39;

/** A quarter turn from flat to upright: `n` steps, as how far in and how far down. */
const round = (n: number): Point[] => Array.from({ length: n + 1 }, (_, i) => [1 - Math.sin((i / n) * (Math.PI / 2)), 1 - Math.cos((i / n) * (Math.PI / 2))]);

export function caseOf(model: Model): CaseShape {
  return model.slot ? trayCase(model) : f87Case(model);
}

/**
 * The F75 and F99, measured from photos: a plain tray, thicker at the back, with
 * a rounded rim, and a frame around the keys standing a little proud of it.
 */
function trayCase(model: Model): CaseShape {
  const out = { x0: -0.47, x1: model.width + 0.45, z0: -0.47, z1: model.height + 0.45, radius: 0.36 };
  const frame = 0.19;
  const proud = 0.075;
  const slope = 0.057;
  const floor = (z: number) => -(0.98 + (out.z1 - z) * slope);
  const bend = round(6);
  const deckInset = frame + 0.05;
  const deck = plateau(out, deckInset, WELLS[model.id]);
  const top = walls(out, [[...bend.map(([inward, down]): Level => [frame + inward * 0.055, () => -down * proud]), [frame, () => -proud - 0.02]]]);
  const rim = -proud;
  const bottom = walls(out, [
    [
      [frame + 0.02, () => rim],
      [0.12, () => rim],
      // The rim is rounded generously, and the wall drops straight from it.
      ...bend.map(([inward, down]): Level => [inward * 0.12, () => rim - down * 0.13]),
      [0, (z) => floor(z) + 0.2],
      ...[...bend].reverse().map(([inward, down]): Level => [inward * 0.12, (z) => floor(z) + down * 0.16]),
      [0.4, floor],
    ],
  ]);
  const middle = model.height / 2;
  return { ...out, desk: { y: floor(middle) - 0.09, slope }, deck, deckInset, top, bottom };
}

// ── The F87's ───────────────────────────────────────────────────────────────

/**
 * The edge of the case, from the plate outward: a small step down, a narrow
 * ledge, a chamfer, then the wall. Every edge is sharp.
 */
const LIP = { step: 0.025, ledge: 0.08, out: 0.12, down: 0.11 };
const F87_FRONT = 6.62;

// Measured from a photo of the side. Seen from there the case is a wedge: the
// keys lean toward you, and the desk is further below them at the back.

/** How far a depth on the board is from the front edge of the case. */
const fromFront = (z: number) => F87_FRONT - z;

/** The lower edge of the upper shell, below the tops of the wells. It steps down near the back. */
function shellEdge(z: number): number {
  const s = fromFront(z);
  const straight = (s: number) => {
    if (s < 4.86) return 0.6 + s * 0.0514;
    if (s < 5.49) return 0.85 + ((s - 4.86) / 0.63) * 0.315;
    return 1.165 + (s - 5.49) * 0.058;
  };
  // Averaged over a short stretch, which rounds the two corners of the step.
  let sum = 0;
  for (let i = -4; i <= 4; i++) sum += straight(s + i * 0.045);
  return -sum / 9;
}

function f87Case(model: Model): CaseShape {
  const out = { x0: -0.42, x1: model.width + 0.42, z0: -0.5, z1: F87_FRONT, radius: 0.5 };
  const ledge = () => -LIP.step;
  const wall = () => -LIP.step - LIP.down;
  const floor = (z: number) => -(0.92 + fromFront(z) * 0.0911);
  const bevel = (z: number) => floor(z) + 0.17;
  const deckInset = LIP.ledge + LIP.out;
  return {
    ...out,
    desk: { y: -1.3, slope: 0.0911 },
    deck: plateau(out, deckInset, WELLS[model.id]),
    deckInset,
    top: walls(out, [
      [
        [deckInset + 0.02, ledge],
        [LIP.out, ledge],
      ],
      [
        [LIP.out, ledge],
        [0, wall],
      ],
      [
        [0, wall],
        [0, (z) => shellEdge(z) + 0.012],
        [0.012, shellEdge],
      ],
      [
        [0.012, shellEdge],
        [0.3, shellEdge],
      ],
    ]),
    // Under the shell, tapering at the bottom.
    bottom: walls(out, [
      [
        [BASE_INSET, (z) => shellEdge(z) + 0.05],
        [BASE_INSET, (z) => bevel(z) + 0.02],
        [BASE_INSET + 0.015, (z) => bevel(z) - 0.02],
        [BASE_INSET + 0.17, (z) => floor(z) + 0.02],
        [BASE_INSET + 0.22, floor],
      ],
    ]),
  };
}

/** The light bar in each side: a slot just under the shell, cut off by the step in it. */
export const BAR = { front: F87_FRONT - 0.51, back: F87_FRONT - 5.3, h: 0.13, gap: 0.015 };

/** `side` is -1 or 1. The texture runs from the back to the front. */
export function lightBarGeometry(shape: CaseShape, side: number): THREE.BufferGeometry {
  const x = (side < 0 ? shape.x0 : shape.x1) - side * (BASE_INSET - 0.004);
  // Straight along its length: the step hides the end.
  const top = (z: number) => -(0.6 + fromFront(z) * 0.0514) - BAR.gap;
  const p = ([z, down]: Point) => [x, top(z) - down * BAR.h, z];
  const { front, back } = BAR;
  const position = [[back, 0], [back, 1], [front, 1], [front, 0]].flatMap((c) => p(c as Point));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 1, 1], 2));
  g.setIndex(side < 0 ? [0, 1, 2, 0, 2, 3] : [2, 1, 0, 3, 2, 0]);
  g.computeVertexNormals();
  return g;
}

export function badgeGeometry(w: number, h: number): THREE.BufferGeometry {
  const r = h / 2;
  const s = new THREE.Shape();
  s.moveTo(r, 0);
  s.lineTo(w - r, 0);
  s.absarc(w - r, r, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(r, h);
  s.absarc(r, r, r, Math.PI / 2, Math.PI * 1.5, false);
  const g = new THREE.ShapeGeometry(s, 16);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w, p.getY(i) / h);
  g.rotateX(-Math.PI / 2);
  return g;
}

// ── The F75's knob ──────────────────────────────────────────────────────────

/** A turned metal ring with a bright bevel inside its edge, and the disc set into it. */
export function knobGeometry(): { ring: THREE.BufferGeometry; cap: THREE.BufferGeometry } {
  const p = (r: number, y: number) => new THREE.Vector2(r, y);
  // Lathed from separate runs, so that the edges between them stay hard.
  const runs = [
    [p(0.6, -0.1), p(0.6, 0.02), p(0.585, 0.04)],
    [p(0.585, 0.04), p(0.572, 0.54)],
    [p(0.572, 0.54), p(0.563, 0.562), p(0.545, 0.57)],
    [p(0.545, 0.57), p(0.425, 0.515)],
  ].map((run) => new THREE.LatheGeometry(run, 72));
  const cap = new THREE.CircleGeometry(0.43, 64);
  cap.rotateX(-Math.PI / 2);
  cap.translate(0, 0.507, 0);
  return { ring: mergeGeometries(runs), cap };
}

/** A flat pill lying on the case, centred. The texture runs along it. */
export function pillGeometry(w: number, h: number): THREE.BufferGeometry {
  if (w >= h) return badgeGeometry(w, h).translate(-w / 2, 0, h / 2);
  return pillGeometry(h, w).rotateY(Math.PI / 2);
}
