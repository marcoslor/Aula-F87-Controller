/** Everything about one keyboard that the scene can put in place of another's. */

import * as THREE from 'three';
import { EffectSim } from '@/lib/effects';
import type { StripId } from '@/lib/hid/protocol';
import { stripsOf, type Model } from '@/lib/models';
import { BAR, badgeGeometry, capsGeometry, caseOf, feltGeometry, knobGeometry, lightBarGeometry, pillGeometry, type CaseShape } from './geometry';
import { BADGE } from './legends';
import { LightMap } from './light-map';

/**
 * Radians: yaw around the board, positive looking from the right, and pitch
 * above the desk. The board turns about its own middle and stays the same size,
 * except for its two light strips, which are too small to judge from there.
 */
export interface Pose {
  yaw: number;
  pitch: number;
  /** What to look at, in keys from the middle of the board. */
  x: number;
  z: number;
  /** Distance, as a share of the one that shows the whole board. */
  near: number;
}

/** Slots for LEDs and keys in every texture. */
export const SLOTS = 128;
/** How far a light bar reaches across the desk, in keys. */
const REACH = 3.6;
const BADGE_AT = { x: 15.25 + (3 - BADGE.w) / 2, z: 3.5 + BADGE.h / 2 };
const SLOT_W = 0.095;
/** Words about a slot stand on whichever side of the board is nearer. */
export const slotSide = ({ slot, width }: Model): 'left' | 'right' => (slot && slot.x < width / 2 ? 'left' : 'right');

/** Where one of its light strips is. All in key units from the middle of the board. */
interface StripPlace {
  pose: Pose;
  /** Its middle. */
  at: THREE.Vector3;
  /** Where a line to it starts: its end nearest the open space. */
  end: THREE.Vector3;
}

/** The strips of a keyboard. Those it doesn't have get a place too, which nothing looks at. */
function stripPlaces(model: Model, shape: CaseShape): Record<StripId, StripPlace> {
  const { width, height, slot } = model;
  if (slot) {
    const at = new THREE.Vector3(slot.x - width / 2, 0, slot.y - height / 2);
    const side = slotSide(model) === 'left' ? -1 : 1;
    // The line runs over bare case: behind the keys, or between two rows of them.
    const over = slot.y < 1 ? slot.y - slot.h / 2 : 1.18;
    const place = {
      pose: { yaw: 0, pitch: 1.2, x: at.x + (side < 0 ? 0.2 : 1.2), z: at.z + 0.4, near: 0.42 },
      at,
      end: new THREE.Vector3(at.x + side * SLOT_W * 0.6, 0, over - height / 2),
    };
    return { badge: place, edge: place };
  }
  const badge = new THREE.Vector3(16.75 - width / 2, 0, BADGE_AT.z - height / 2);
  const edge = new THREE.Vector3(shape.x1 - width / 2, -0.72, (BAR.front + BAR.back) / 2 - height / 2);
  return {
    badge: { pose: { yaw: 0, pitch: 1.2, x: badge.x, z: 3.45 - height / 2, near: 0.4 }, at: badge, end: badge.clone().add(new THREE.Vector3(1.1, 0, -0.107)) },
    // The light bars are tucked under the shell, so this looks from low down. Of the two, it shows the right one.
    edge: { pose: { yaw: 1.08, pitch: 0.2, x: 7.2, z: 0.5, near: 0.56 }, at: edge, end: edge.clone().add(new THREE.Vector3(0, -0.1, -1.2)) },
  };
}

export interface BodyMaterials {
  /** The flat part of the top, and its edge. The same plastic, but only the edge changes shape. */
  deck: THREE.Material;
  top: THREE.Material;
  bottom: THREE.Material;
  /** The same plastic as the bottom, for what keeps its shape. */
  back: THREE.Material;
  caseShadow: THREE.Material;
  badge: THREE.Material;
  badgeStrip: THREE.Material;
  edgeStrip: THREE.Material;
  ring: THREE.Material;
  disc: THREE.Material;
  lens: THREE.Material;
  capsLock: THREE.Material;
  numLock: THREE.Material;
  spill: THREE.Material;
}

/** Something set into the case. */
interface Fitting {
  mesh: THREE.Mesh;
  y: number;
  /** A knob goes down into the case. Anything else shrinks away. */
  sinks: number;
}

/** The outline of something flat, from the middle of the board. */
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export class Body {
  readonly shape: CaseShape;
  readonly places: Record<StripId, StripPlace>;
  readonly sim: EffectSim;
  /** The case and what's set into it, around the middle of the board. */
  readonly group = new THREE.Group();
  /** On the desk. */
  readonly pools = new THREE.Group();
  readonly deck: THREE.Mesh;
  readonly slab: Rect;
  readonly caps: THREE.BufferGeometry;
  /** Rough shapes of the caps, which are never drawn: they find the key under the pointer. */
  readonly felt: THREE.Mesh[];
  readonly ledData = new Float32Array(SLOTS * 4);
  readonly ledTexture = new THREE.DataTexture(this.ledData, SLOTS, 1, THREE.RGBAFormat, THREE.FloatType);
  /** Under the keys. */
  readonly glow: LightMap;
  /** What leaks out of the case and bounces off the desk: the same light, spread wide. */
  readonly bounce: LightMap;
  private readonly fittings: Fitting[] = [];

  constructor(
    readonly model: Model,
    private readonly materials: BodyMaterials,
  ) {
    const { width, height, keys } = model;
    const shape = (this.shape = caseOf(model));
    this.places = stripPlaces(model, shape);
    this.sim = new EffectSim(model);
    this.glow = new LightMap(model, 0.75, 8, 0.34, 0.02, this.ledTexture);
    this.bounce = new LightMap(model, 4, 2, 1.05, 0.03, this.ledTexture);
    this.caps = capsGeometry(keys);
    this.felt = keys.map((key) => {
      const mesh = new THREE.Mesh(feltGeometry(key), materials.lens);
      mesh.position.set(key.x + (key.w - width) / 2, 0, key.y + (key.h - height) / 2);
      mesh.userData.index = key.index;
      return mesh;
    });

    const part = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.Mesh(g.translate(-width / 2, 0, -height / 2), m);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    this.deck = part(shape.deck, materials.deck);
    part(shape.top, materials.top).customDepthMaterial = materials.caseShadow;
    part(shape.bottom, materials.bottom).customDepthMaterial = materials.caseShadow;
    const i = shape.deckInset;
    this.slab = { x0: shape.x0 + i - width / 2, x1: shape.x1 - i - width / 2, z0: shape.z0 + i - height / 2, z1: shape.z1 - i - height / 2 };

    if (model.slot) this.fitTray(model.slot);
    else this.fitF87();
    this.fitLocks();
  }

  get meshes(): THREE.Object3D[] {
    return this.group.children;
  }

  /** Sets something into the case, around its own middle. */
  private fit(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, { casts = false, sinks = 0 } = {}): void {
    g.computeBoundingBox();
    const middle = sinks ? new THREE.Vector3() : g.boundingBox!.getCenter(new THREE.Vector3());
    const mesh = new THREE.Mesh(g.translate(-middle.x, -middle.y, -middle.z), m);
    mesh.position.set(x - this.model.width / 2, y, z - this.model.height / 2).add(middle);
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.fittings.push({ mesh, y: mesh.position.y, sinks });
  }

  /** What stands out on the F75 and F99: a light slot between the keys, lock lights, and a knob. */
  private fitTray(slot: { x: number; y: number; h: number }): void {
    const { model, materials } = this;
    this.fit(pillGeometry(SLOT_W + 0.022, slot.h + 0.022), materials.lens, slot.x, 0.003, slot.y);
    this.fit(pillGeometry(SLOT_W, slot.h), materials[stripsOf(model)[0] === 'badge' ? 'badgeStrip' : 'edgeStrip'], slot.x, 0.006, slot.y);
    // The receiver, kept in the back.
    this.fit(new THREE.BoxGeometry(0.72, 0.24, 0.3), materials.back, model.id === 'f99' ? 5.45 : 5.05, -0.36, this.shape.z0 - 0.02, { casts: true });
    if (!model.knob) return;
    const { ring, cap } = knobGeometry();
    this.fit(ring, materials.ring, model.knob.x, 0, model.knob.y, { casts: true, sinks: 0.62 });
    this.fit(cap, materials.disc, model.knob.x, 0, model.knob.y, { sinks: 0.62 });
  }

  /** The lights for Caps Lock, beside it, and Num Lock, behind it. */
  private fitLocks(): void {
    const { model, materials } = this;
    const caps = model.byCode.get('CapsLock')!;
    /** A light in a dark rim, which still shows it on a white case. */
    const light = (w: number, h: number, m: THREE.Material, x: number, z: number) => {
      this.fit(pillGeometry(w, h), materials.lens, x, 0.003, z);
      this.fit(pillGeometry(w - 0.032, h - 0.032), m, x, 0.006, z);
    };
    light(0.095, 0.17, materials.capsLock, model.slot ? -0.16 : -0.17, caps.y + 0.49);
    const num = model.byCode.get('NumLock');
    if (num) light(0.17, 0.095, materials.numLock, num.x + 0.5, num.y - 0.18);
  }

  private fitF87(): void {
    const { model, shape, materials } = this;
    this.fit(badgeGeometry(BADGE.w, BADGE.h), materials.badge, BADGE_AT.x, 0.006, BADGE_AT.z);
    this.fit(badgeGeometry(1.6, 0.075), materials.badgeStrip, BADGE_AT.x + 1.14, 0.012, BADGE_AT.z - 0.107);

    // The light bar in each side, and its light on the desk.
    for (const side of [-1, 1]) {
      this.fit(lightBarGeometry(shape, side), materials.edgeStrip, 0, 0, 0);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(REACH, BAR.front - BAR.back + 3), materials.spill);
      pool.rotation.x = -Math.PI / 2;
      if (side < 0) pool.scale.x = -1;
      pool.position.set((side < 0 ? shape.x0 : shape.x1) - model.width / 2 + side * (REACH / 2 - 0.35), 0.01, (BAR.front + BAR.back) / 2 - model.height / 2);
      pool.renderOrder = 1;
      this.pools.add(pool);
    }
  }

  /** How much of what's set into the case is there, 0–1. */
  setFittings(share: number): void {
    for (const { mesh, y, sinks } of this.fittings) {
      mesh.visible = share > 0;
      if (sinks) mesh.position.y = y - sinks * (1 - share);
      else mesh.scale.setScalar(Math.max(0.001, share));
    }
  }

  /** Stretches the flat part of the top to an outline. */
  setSlab({ x0, x1, z0, z1 }: Rect): void {
    const { slab, deck } = this;
    deck.scale.set((x1 - x0) / (slab.x1 - slab.x0), 1, (z1 - z0) / (slab.z1 - slab.z0));
    deck.position.set(x0 - slab.x0 * deck.scale.x, 0, z0 - slab.z0 * deck.scale.z);
  }

  dispose(): void {
    for (const group of [this.group, this.pools]) group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    [this.caps, this.ledTexture, this.glow, this.bounce].forEach((x) => x.dispose());
  }
}
