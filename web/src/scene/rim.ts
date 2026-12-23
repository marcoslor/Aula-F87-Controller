/**
 * The outside of a case as outlines on top of each other. Every case has the
 * same number of points in an outline, so one can turn into another.
 */

import * as THREE from 'three';
import { OUTLINE, type CaseShape } from './geometry';

export interface Rim {
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  /** How far down the side each outline is, 0–1. */
  at: number[];
}

const array = (g: THREE.BufferGeometry, name: string) => g.getAttribute(name).array as Float32Array;
const join = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const out = new Float32Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};

export function rimOf({ top, bottom }: CaseShape, colors: { top: THREE.Color; bottom: THREE.Color }): Rim {
  const position = join(array(top, 'position'), array(bottom, 'position'));
  const tops = top.getAttribute('position').count;
  const color = new Float32Array(position.length);
  for (let i = 0; i < position.length / 3; i++) (i < tops ? colors.top : colors.bottom).toArray(color, i * 3);

  // Down the middle of one side.
  const at = [0];
  const point = (level: number) => new THREE.Vector3().fromArray(position, (level * OUTLINE + 60) * 3);
  for (let l = 1; l < position.length / 3 / OUTLINE; l++) at.push(at[l - 1] + point(l).distanceTo(point(l - 1)));
  return { position, normal: join(array(top, 'normal'), array(bottom, 'normal')), color, at: at.map((v) => v / at[at.length - 1]) };
}

/** The same surface, with its outlines where another one has them. */
export function resample(rim: Rim, at: readonly number[]): Rim {
  const size = OUTLINE * 3;
  const out: Rim = { position: new Float32Array(at.length * size), normal: new Float32Array(at.length * size), color: new Float32Array(at.length * size), at: [...at] };
  let below = 1;
  at.forEach((v, level) => {
    while (below < rim.at.length - 1 && rim.at[below] < v) below++;
    const [a, b] = [rim.at[below - 1], rim.at[below]];
    const p = b > a ? Math.min(1, Math.max(0, (v - a) / (b - a))) : 1;
    for (const k of ['position', 'normal', 'color'] as const) {
      for (let i = 0; i < size; i++) out[k][level * size + i] = rim[k][(below - 1) * size + i] * (1 - p) + rim[k][below * size + i] * p;
    }
  });
  return out;
}

/** Something between two rims with outlines in the same places. */
export function between(a: Rim, b: Rim, p: number): Rim {
  const lerp = (k: 'position' | 'normal' | 'color') => a[k].map((v, i) => v + (b[k][i] - v) * p);
  return { position: lerp('position'), normal: lerp('normal'), color: lerp('color'), at: a.at };
}

const NAMES = { position: '', normal: 'Normal', color: 'Color' };

/** Tells a case where its outside comes from and goes to. The shader does the rest. */
export function setMorph({ top, bottom }: CaseShape, from: Rim, to: Rim): void {
  const tops = top.getAttribute('position').count * 3;
  for (const [side, rim] of [['aFrom', from], ['aTo', to]] as const) {
    for (const k of ['position', 'normal', 'color'] as const) {
      [top, bottom].forEach((g, i) => {
        const data = i ? rim[k].subarray(tops) : rim[k].subarray(0, tops);
        const name = side + NAMES[k];
        const has = g.getAttribute(name) as THREE.BufferAttribute | undefined;
        if (!has) return g.setAttribute(name, new THREE.BufferAttribute(data.slice(), 3));
        has.set(data);
        has.needsUpdate = true;
      });
    }
  }
}
