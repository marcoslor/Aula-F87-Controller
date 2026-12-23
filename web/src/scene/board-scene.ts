/** The 3D keyboard. Owns its canvas and render loop; the app only sets state. */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Colorway } from '@/lib/colorways';
import { EffectSim, GhostTyper, STRIP_LEDS, StripSim, effectInfo, type Lighting, type StripShow } from '@/lib/effects';
import type { StripId } from '@/lib/hid/protocol';
import type { Layout } from '@/lib/layout';
import { stripsOf, type Model } from '@/lib/models';
import { light, lightOnScreen, type Tone } from '@/lib/tone';
import { BAR, PLATE_Y, badgeGeometry, caseOf, keycapGeometry, knobGeometry, lightBarGeometry, pillGeometry, type CaseShape } from './geometry';
import { BADGE, legendCanvas, paintBadge, paintFronts, paintLegends, type CapLabel } from './legends';

/** What the board turns to show. */
export type View = 'light' | 'color' | 'work' | 'badge' | 'edge' | 'board';

/**
 * Radians: yaw around the board, positive looking from the right, and pitch
 * above the desk. The board turns about its own middle and stays the same size,
 * except for its two light strips, which are too small to judge from there.
 */
interface Pose {
  yaw: number;
  pitch: number;
  /** What to look at, in keys from the middle of the board. */
  x: number;
  z: number;
  /** Distance, as a share of the one that shows the whole board. */
  near: number;
}

const whole = (yaw: number, pitch: number): Pose => ({ yaw, pitch, x: 0, z: 0, near: 1 });

type Poses = Record<View, Pose>;
const POSES: Omit<Poses, StripId> = {
  // Mostly from above, where an effect's pattern is easiest to follow.
  light: whole(0, 1.08),
  // Where the LEDs shine through: legends on the tops, or on the fronts (below).
  color: whole(0, 1.24),
  work: whole(0, 1.12),
  board: whole(0, 0.8),
};

/** Lower, to face legends printed on the fronts of the caps. */
const FRONT_POSES: Partial<Record<View, Pose>> = {
  color: whole(0, 0.98),
  work: whole(0, 0.98),
};

/** The badge on the F87, under Page Down. */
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

/** The board turns about this point. */
const MIDDLE = new THREE.Vector3(0, -0.2, 0);

export interface SceneState {
  colorway: Colorway;
  /** True when the room is dark and the LEDs are the main light. */
  dim: boolean;
  view: View;
  lighting: Lighting;
  /** What the LEDs' levels look like. */
  tone: Tone;
  strips: Record<StripId, StripShow>;
  selection: ReadonlySet<number>;
  /** Shown as if pointed at. */
  hinted: ReadonlySet<number>;
  labels: ReadonlyMap<number, CapLabel> | null;
  /** Keys are being edited, so legends are drawn to be read and dragging works on keys. */
  editing: boolean;
  /** Dragging never moves the board, so it can't get in the way of a brush stroke. */
  fixed: boolean;
  /** 0–1: how strongly each LED also tints its own cap, for reading colours. */
  tint: number;
  /** Space to leave around the board, in CSS pixels. */
  insets: { top: number; right: number; bottom: number; left: number };
}

export interface SceneEvents {
  /** Pointer went down on a key; `add` when a modifier is held. */
  onKeyDown(index: number, add: boolean): void;
  /** Pointer dragged onto another key. */
  onKeyEnter(index: number): void;
  onKeyUp(): void;
  /** With where to hang a label over the key, in CSS pixels from the canvas corner. */
  onHover(index: number | null, at: [number, number]): void;
  /** While nothing is edited: the pointer is on another light, in CSS pixels from the canvas corner. */
  onPartHover(part: Part | null, at: [number, number]): void;
  onPart(part: Part): void;
  /** Where the strip in view is now, each time the picture changes. */
  onAnchor(at: [number, number]): void;
}

/** What lights up on its own. */
export type Part = 'keys' | StripId;

/** Light on a plane, as a small texture: every LED drawn as a soft spot. */
class LightMap {
  readonly x0: number;
  readonly z0: number;
  readonly w: number;
  readonly h: number;
  readonly texture: THREE.DataTexture;
  private readonly sum: Float32Array;
  // Half floats, because not every GPU can smooth between full ones.
  private readonly half: Uint16Array<ArrayBuffer>;
  private readonly splats: readonly Splat[];

  /** Covers the board and `margin` keys around it, with `px` texels to a key. */
  constructor(layout: Layout, margin: number, px: number, sigma: number, least: number) {
    this.x0 = this.z0 = -margin;
    this.w = layout.width + margin * 2;
    this.h = layout.height + margin * 2;
    const w = Math.round(this.w * px);
    const h = Math.round(this.h * px);
    this.sum = new Float32Array(w * h * 4);
    this.half = new Uint16Array(w * h * 4);
    this.texture = new THREE.DataTexture(this.half, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.splats = splatsOf(layout, this, w, h, sigma, least);
  }

  /** Adds up every LED's light. */
  cast(leds: Float32Array): void {
    const { sum, half } = this;
    sum.fill(0);
    for (const { key, texel, weight } of this.splats) {
      const l = key * 4;
      const g = texel * 4;
      sum[g] += leds[l] * weight;
      sum[g + 1] += leds[l + 1] * weight;
      sum[g + 2] += leds[l + 2] * weight;
    }
    for (let i = 0; i < sum.length; i++) half[i] = THREE.DataUtils.toHalfFloat(sum[i]);
    this.texture.needsUpdate = true;
  }
}

const TRAVEL = 0.2;
const LIFT = 0.16;
/** The furthest a hand can lean the board from its view, in radians. */
const LEAN = { yaw: 0.5, pitch: 0.26 };
/** Pixels of pull that get it halfway there. More pull gives less and less. */
const STIFF = 260;
/** The spring that holds the board to its view and snaps it back. */
const ANCHOR = 190;
const DAMPING = 17;
/** Pixels before pressing a key becomes dragging the board. */
const SLIP = 5;
/** Keys rest down inside the opening, so only a hairline shows around them. */
const CAP_Y = -0.15;
const DUSK = new THREE.Color('#a9c4ff');
const TOP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.9);

type Add = (g: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number) => THREE.Mesh;

export class BoardScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(20, 1, 1, 300);
  private readonly board = new THREE.Group();
  private readonly desk = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly sim: EffectSim;
  private readonly shape: CaseShape;
  private readonly places: Record<StripId, StripPlace>;
  private readonly poses: Poses;
  /** The board's corners, for working out how far back to stand. */
  private readonly corners: readonly THREE.Vector3[];
  private readonly typist = new GhostTyper();

  private readonly caps: THREE.Mesh[] = [];
  // Two sets of legends, to fade from one to the other.
  private readonly tops: readonly THREE.CanvasTexture<HTMLCanvasElement>[];
  private readonly fronts: readonly THREE.CanvasTexture<HTMLCanvasElement>[];
  private printing = 0;
  private readonly badgeCanvas = document.createElement('canvas');
  private readonly badgeTexture = new THREE.CanvasTexture(this.badgeCanvas);

  /** Under the keys. */
  private readonly glow: LightMap;
  /** What leaks out of the case and bounces off the desk: the same light, spread wide. */
  private readonly bounce: LightMap;
  private readonly ledData = new Float32Array(128 * 4);
  private readonly lit = new Float32Array(128 * 3);
  private readonly ledTexture = new THREE.DataTexture(this.ledData, 128, 1, THREE.RGBAFormat, THREE.FloatType);
  /** Per key: hover, selection. */
  private readonly keyData = new Float32Array(128 * 4);
  private readonly keyTexture = new THREE.DataTexture(this.keyData, 128, 1, THREE.RGBAFormat, THREE.FloatType);

  private readonly uniforms = {
    uGlow: { value: null as THREE.Texture | null },
    uBounce: { value: null as THREE.Texture | null },
    uLeak: { value: 0 },
    uEdge: { value: null as THREE.Texture | null },
    uIdle: { value: 0 },
    uLeds: { value: this.ledTexture },
    uKeys: { value: this.keyTexture },
    uGain: { value: 1 },
    uTrans: { value: 0.3 },
    uTint: { value: 0 },
    uTop1: { value: null as THREE.Texture | null },
    uFront0: { value: null as THREE.Texture | null },
    uFront1: { value: null as THREE.Texture | null },
    uPrint: { value: 0 },
    uInk: { value: 0 },
    uSet: { value: 0 },
    uMark: { value: new THREE.Color('#ffffff') },
  };

  private readonly materials = {
    cap: new THREE.MeshPhysicalMaterial({ roughness: 0.62, clearcoat: 0.08, clearcoatRoughness: 0.6 }),
    top: new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.35 }),
    bottom: new THREE.MeshPhysicalMaterial({ roughness: 0.55 }),
    plate: new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25 }),
    badge: new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 0.6 }),
    badgeStrip: new THREE.MeshBasicMaterial(),
    edgeStrip: new THREE.MeshBasicMaterial(),
    ring: new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.55 }),
    disc: new THREE.MeshPhysicalMaterial({ roughness: 0.5 }),
    lens: new THREE.MeshPhysicalMaterial({ roughness: 0.4 }),
  };
  /** Each strip's LEDs as a small texture, smoothed along its length. */
  private readonly strips = {
    badge: { sim: new StripSim(), data: new Uint8Array(STRIP_LEDS * 4), texture: null as unknown as THREE.DataTexture },
    edge: { sim: new StripSim(), data: new Uint8Array(STRIP_LEDS * 4), texture: null as unknown as THREE.DataTexture },
  };
  private readonly spill = spillMaterial();
  private readonly pool = poolMaterial();

  private readonly key = new THREE.DirectionalLight('#ffffff', 2.4);
  private readonly fill = new THREE.HemisphereLight('#ffffff', '#ffffff', 0.6);
  private readonly groundShadow: THREE.ShaderMaterial;

  private state: SceneState | null = null;
  private font = 'sans-serif';
  private pose: Pose = { ...POSES.light };
  /** How far a hand has leaned the board from its view, and how fast it moves. */
  private lean = { yaw: 0, pitch: 0 };
  private swing = { yaw: 0, pitch: 0 };
  /** Where the hand is pulling it to. Zero once let go. */
  private pull = { yaw: 0, pitch: 0 };
  private insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private room = 0;
  private hovered: number | null = null;
  private readonly held = new Set<number>();
  private readonly ghosts = new Map<number, number>();
  private readonly capY = new Float32Array(128).fill(CAP_Y);
  private velocity: Pose = { yaw: 0, pitch: 0, x: 0, z: 0, near: 0 };
  private pointer: { mode: 'key' | 'lean'; x: number; y: number; last: number | null } | null = null;
  /** Where the pointer went down, until it moves: then it's a drag, not a click. */
  private click: { x: number; y: number } | null = null;
  private part: Part | null = null;
  private frame = 0;
  private previous = 0;
  private dirty = true;
  private readonly resize: ResizeObserver;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly events: SceneEvents,
    private readonly calm: boolean,
    private readonly model: Model,
  ) {
    const { width, height } = model;
    this.sim = new EffectSim(model);
    const shape = (this.shape = caseOf(model));
    this.places = stripPlaces(model, shape);
    this.poses = { ...POSES, badge: this.places.badge.pose, edge: this.places.edge.pose };
    this.corners = [shape.x0 - width / 2, shape.x1 - width / 2].flatMap((x) =>
      [-1.1, 0.5].flatMap((y) => [shape.z0 - height / 2 - 0.25, shape.z1 - height / 2 + 0.25].map((z) => new THREE.Vector3(x, y, z).sub(MIDDLE))),
    );
    const canvases = () => [0, 1].map(() => new THREE.CanvasTexture(legendCanvas(model)));
    this.tops = canvases();
    this.fronts = canvases();
    this.glow = new LightMap(model, 0.75, 8, 0.34, 0.02);
    this.bounce = new LightMap(model, 4, 2, 1.05, 0.03);
    this.groundShadow = groundShadowMaterial(shape, model);
    const u = this.uniforms;
    u.uGlow.value = this.glow.texture;
    u.uBounce.value = this.bounce.texture;
    u.uTop1.value = this.tops[1];
    [u.uFront0.value, u.uFront1.value] = this.fronts;

    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.05).texture;
    room.dispose();
    pmrem.dispose();

    for (const t of [this.badgeTexture, ...this.tops, ...this.fronts]) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    }
    this.pool.uniforms.uBounce.value = this.bounce.texture;

    this.patchGlow(this.materials.cap, 'cap');
    this.patchGlow(this.materials.plate, 'plate');
    this.patchGlow(this.materials.top, 'case');
    this.patchGlow(this.materials.bottom, 'base');

    this.materials.cap.map = this.tops[0];
    this.materials.badge.map = this.badgeTexture;
    for (const strip of Object.values(this.strips)) {
      strip.texture = new THREE.DataTexture(strip.data, STRIP_LEDS, 1);
      strip.texture.colorSpace = THREE.SRGBColorSpace;
      strip.texture.minFilter = strip.texture.magFilter = THREE.LinearFilter;
    }
    this.materials.badgeStrip.map = this.strips.badge.texture;
    this.materials.edgeStrip.map = this.strips.edge.texture;
    this.spill.uniforms.uStrip.value = this.uniforms.uEdge.value = this.strips.edge.texture;

    this.buildBoard();
    this.scene.add(this.board, this.fill, this.key, this.key.target);

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.radius = 3;
    this.key.shadow.bias = -0.0012;
    this.key.shadow.normalBias = 0.05;
    const s = this.key.shadow.camera;
    s.left = -11;
    s.right = 11;
    s.top = 7;
    s.bottom = -7;
    s.near = 1;
    s.far = 50;

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 28), this.groundShadow);
    ground.rotation.x = -Math.PI / 2;
    // The desk slopes away from the plane the keys are in.
    this.desk.position.y = shape.desk.y;
    this.desk.rotation.x = -Math.atan(shape.desk.slope);
    this.scene.add(this.desk);
    this.desk.add(ground);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(this.bounce.w, this.bounce.h), this.pool);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.005;
    pool.renderOrder = 1;
    this.desk.add(pool);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerLeave);

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(canvas);
    this.fit();
    this.previous = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onPointerDown);
    c.removeEventListener('pointermove', this.onPointerMove);
    c.removeEventListener('pointerup', this.onPointerUp);
    c.removeEventListener('pointercancel', this.onPointerUp);
    c.removeEventListener('pointerleave', this.onPointerLeave);
    this.scene.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    Object.values(this.materials).forEach((m) => m.dispose());
    this.groundShadow.dispose();
    this.spill.dispose();
    this.pool.dispose();
    Object.values(this.strips).forEach((s) => s.texture.dispose());
    [this.badgeTexture, ...this.tops, ...this.fronts, this.glow.texture, this.bounce.texture, this.ledTexture, this.keyTexture].forEach((t) => t.dispose());
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }

  setFont(font: string): void {
    this.font = font;
    this.paint();
  }

  update(next: SceneState): void {
    const prev = this.state;
    this.state = next;
    if (!prev) {
      this.pose = { ...this.poseOf(next) };
      this.insets = { ...next.insets };
      this.room = next.dim ? 1 : 0;
      this.paint();
    } else if (prev.colorway !== next.colorway || prev.editing !== next.editing) this.paint();
    else if (prev.labels !== next.labels) this.fadeLegends();
    this.point();

    this.dirty = true;
  }

  private poseOf({ view, colorway }: SceneState): Pose {
    return (colorway.frontPrint && FRONT_POSES[view]) || this.poses[view];
  }

  /** A point just over the back edge of a key, in CSS pixels. */
  private above(index: number): [number, number] {
    const k = this.model.byIndex.get(index)!;
    return this.onScreen(new THREE.Vector3(k.x + k.w / 2 - this.model.width / 2, 0.62, k.y - this.model.height / 2));
  }

  private onScreen(at: THREE.Vector3): [number, number] {
    const p = at.clone().project(this.camera);
    return [((p.x + 1) / 2) * this.canvas.clientWidth, ((1 - p.y) / 2) * this.canvas.clientHeight];
  }

  /** A key on a real keyboard went down or up. */
  press(index: number, down: boolean): void {
    if (down) {
      if (this.held.has(index)) return;
      this.held.add(index);
      this.sim.press(index);
      this.typist.hush();
    } else {
      this.held.delete(index);
    }
    this.dirty = true;
  }

  releaseAll(): void {
    this.held.clear();
    this.dirty = true;
  }

  // ── Building ──────────────────────────────────────────────────────────────

  private buildBoard(): void {
    const { model, shape } = this;
    this.board.position.set(-model.width / 2, 0, -model.height / 2);
    model.keys.forEach((key, slot) => {
      const mesh = new THREE.Mesh(keycapGeometry(key, slot, model), this.materials.cap);
      mesh.position.set(key.x + key.w / 2, CAP_Y, key.y + key.h / 2);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.index = key.index;
      this.caps.push(mesh);
      this.board.add(mesh);
    });

    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      this.board.add(mesh);
      return mesh;
    };
    for (const g of shape.top) add(g, this.materials.top);
    for (const g of shape.bottom) add(g, this.materials.bottom);

    const plate = new THREE.PlaneGeometry(shape.x1 - shape.x0 - 0.3, shape.z1 - shape.z0 - 0.3);
    plate.rotateX(-Math.PI / 2);
    add(plate, this.materials.plate, (shape.x0 + shape.x1) / 2, PLATE_Y, (shape.z0 + shape.z1) / 2).castShadow = false;

    if (model.slot) this.buildTray(model.slot, add);
    else this.buildF87(add);
  }

  /** What stands out on the F75 and F99: a light slot between the keys, lock lights, and a knob. */
  private buildTray(slot: { x: number; y: number; h: number }, add: Add): void {
    const { model, materials } = this;
    const lens = materials[stripsOf(model)[0] === 'badge' ? 'badgeStrip' : 'edgeStrip'];
    add(pillGeometry(SLOT_W + 0.022, slot.h + 0.022), materials.lens, slot.x, 0.003, slot.y).castShadow = false;
    add(pillGeometry(SLOT_W, slot.h), lens, slot.x, 0.006, slot.y).castShadow = false;
    // The receiver, kept in the back.
    const receiver = new THREE.BoxGeometry(0.72, 0.24, 0.3);
    add(receiver, materials.bottom, model.id === 'f99' ? 5.45 : 5.05, -0.36, this.shape.z0 - 0.02);
    const caps = model.byCode.get('CapsLock')!;
    add(pillGeometry(0.075, 0.16), materials.lens, -0.16, 0.004, caps.y + 0.49).castShadow = false;
    const num = model.byCode.get('NumLock');
    if (num) add(pillGeometry(0.16, 0.075), materials.lens, num.x + 0.5, 0.004, num.y - 0.18).castShadow = false;
    if (!model.knob) return;
    const { ring, cap } = knobGeometry();
    add(ring, materials.ring, model.knob.x, 0, model.knob.y);
    add(cap, materials.disc, model.knob.x, 0, model.knob.y).castShadow = false;
  }

  private buildF87(add: Add): void {
    const { model, shape } = this;
    const badge = add(badgeGeometry(BADGE.w, BADGE.h), this.materials.badge, BADGE_AT.x, 0.006, BADGE_AT.z);
    badge.castShadow = false;
    add(badgeGeometry(1.6, 0.075), this.materials.badgeStrip, badge.position.x + 1.14, 0.012, badge.position.z - 0.107).castShadow = false;

    // The light bar in each side, and its light on the desk.
    for (const side of [-1, 1]) {
      const x = side < 0 ? shape.x0 : shape.x1;
      add(lightBarGeometry(shape, side), this.materials.edgeStrip).castShadow = false;

      const pool = new THREE.Mesh(new THREE.PlaneGeometry(REACH, BAR.front - BAR.back + 3), this.spill);
      pool.rotation.x = -Math.PI / 2;
      if (side < 0) pool.scale.x = -1;
      pool.position.set(x - model.width / 2 + side * (REACH / 2 - 0.35), 0.01, (BAR.front + BAR.back) / 2 - model.height / 2);
      pool.renderOrder = 1;
      this.desk.add(pool);
    }
  }

  /** Adds LED light to a standard material. */
  private patchGlow(material: THREE.MeshStandardMaterial, kind: 'cap' | 'plate' | 'case' | 'base'): void {
    const { shape, glow, bounce } = this;
    const halfW = this.model.width / 2;
    const halfH = this.model.height / 2;
    const bars = !this.model.slot;
    const barAlong = `(at.z - ${(BAR.back - halfH).toFixed(3)}) / ${(BAR.front - BAR.back).toFixed(3)}`;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          ${kind === 'cap' ? 'attribute vec4 aInfo; varying vec4 vInfo;' : ''}
          varying vec2 vBoard;
          varying vec3 vWide;
          varying vec3 vAt;
          varying float vUp;
          varying float vFacing;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          ${kind === 'cap' ? 'vInfo = aInfo;' : ''}
          vec4 onBoard = modelMatrix * vec4(position, 1.0);
          vBoard = vec2(
            (onBoard.x + ${(halfW - glow.x0).toFixed(3)}) / ${glow.w.toFixed(3)},
            (onBoard.z + ${(halfH - glow.z0).toFixed(3)}) / ${glow.h.toFixed(3)}
          );
          vWide = vec3(
            (onBoard.x + ${(halfW - bounce.x0).toFixed(3)}) / ${bounce.w.toFixed(3)},
            (onBoard.z + ${(halfH - bounce.z0).toFixed(3)}) / ${bounce.h.toFixed(3)},
            onBoard.y - (${shape.desk.y.toFixed(3)} + ${shape.desk.slope.toFixed(4)} * onBoard.z)
          );
          vAt = onBoard.xyz;
          vUp = normal.y;
          vFacing = normal.z;`,
        );
      const light = {
        // Every LED sits right on it, so it shows their colour even in daylight.
        plate: 'totalEmissiveRadiance += (texture2D(uGlow, vBoard).rgb + fromSides(vAt)) * mix(vec3(1.0), diffuseColor.rgb, 0.5) * (0.7 + 1.3 * uGain);',
        // Only the walls around the keys catch it. The outside of the case stays dark.
        case: `
          float inside = step(abs(vAt.x), ${(halfW + 0.15).toFixed(3)}) * step(abs(vAt.z), ${(halfH + 0.15).toFixed(3)});
          float well = inside * smoothstep(-0.02, ${PLATE_Y.toFixed(2)}, vAt.y);
          totalEmissiveRadiance += (texture2D(uGlow, vBoard).rgb + fromSides(vAt)) * diffuseColor.rgb * well * (0.35 + 0.9 * uGain);`,
        // Light gets through the case and off the desk, most of all low down.
        base: `
          float under = smoothstep(0.6, 0.05, vWide.z);
          totalEmissiveRadiance += texture2D(uBounce, vWide.xy).rgb * uGain * uLeak * (0.3 + 0.9 * under);
${
            bars
              ? `
          // And the light bar shines on the plastic around it.
          float along = ${barAlong.replace('at.z', 'vAt.z')};
          float off = abs(vAt.y + 0.68 + 0.0514 * (${(shape.z1 - halfH).toFixed(3)} - vAt.z));
          vec4 bar = texture2D(uEdge, vec2(along, 0.5));
          float near = smoothstep(${(shape.x1 - halfW - 0.35).toFixed(3)}, ${(shape.x1 - halfW - 0.12).toFixed(3)}, abs(vAt.x))
            * smoothstep(-0.06, 0.04, along) * smoothstep(1.06, 0.96, along) * exp(-off * 6.0);
          totalEmissiveRadiance += bar.rgb * bar.a * near * (0.2 + 0.35 * uGain);`
              : ''
          }`,
        cap: `
          vec3 around = texture2D(uGlow, vBoard).rgb;
          vec3 own = texelFetch(uLeds, ivec2(int(vInfo.x + 0.5), 0), 0).rgb;
          float up = clamp(vInfo.y, 0.0, 1.0);
          float edge = clamp(vInfo.z, 0.0, 1.0);
          float low = pow(1.0 - up, 1.7);
          vec3 plastic = mix(vec3(1.0), diffuseColor.rgb, 0.65);
          // Black plastic hardly lets any through.
          float clear = 0.2 + 0.8 * smoothstep(0.01, 0.25, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
          totalEmissiveRadiance += around * plastic * uGain * (low * 1.25 + uTrans * (1.0 - 0.55 * up)) * clear;
          // A bright line where the cap meets the plate, washed out like a real LED up close.
          float foot = pow(1.0 - up, 9.0);
          totalEmissiveRadiance += fromSides(vAt) * plastic * low * (0.3 + 0.5 * uGain);
          totalEmissiveRadiance += mix(around, vec3(max(around.r, max(around.g, around.b))), 0.18) * uGain * foot * 0.9;
          diffuseColor.rgb *= 1.0 - 0.8 * uTint * max(own.r, max(own.g, own.b));
          totalEmissiveRadiance += own * uTint * (0.35 + 0.65 * up) * mix(vec3(1.0), diffuseColor.rgb, 0.25);
          float face = 1.0 - vInfo.y / 0.9;
          vec2 at = vec2(vMapUv.x, 1.0 - (vInfo.w + face) / ${(halfH * 2).toFixed(3)});
          float print = mix(texture2D(uFront0, at).a, texture2D(uFront1, at).a, uSet);
          float front = uPrint * step(0.0, face) * smoothstep(0.55, 0.8, vFacing);
          // Blurred copies of the legend stand in for light scattering in the cap around it.
          float halo = mix(textureLod(uFront0, at, 4.5).a, textureLod(uFront1, at, 4.5).a, uSet) * front;
          print *= front;
          float shine = max(own.r, max(own.g, own.b));
          // Lit by the LED, or in plain ink that contrasts with the cap while editing.
          float bright = dot(own, vec3(0.3, 0.6, 0.1)) * uTint;
          vec3 ink = mix(vec3(0.95, 0.98, 1.0) * uGain * 0.75, vec3(0.0), max(step(uInk, 1.5), step(0.22, bright)));
          vec3 paper = mix(vec3(0.96, 0.98, 1.0) * (1.0 - 0.85 * shine), vec3(0.012, 0.045, 0.1), step(0.5, uInk));
          // A picked cap swaps cap and legend colors outright.
          float picked = key.y * uPrint * step(0.5, uInk);
          float pale = step(0.5, uMark.r);
          diffuseColor.rgb = mix(diffuseColor.rgb, uMark, picked);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, uMark * pale * 0.5, picked);
          paper = mix(paper, vec3(1.0 - pale), picked);
          ink = mix(ink, vec3(0.45 * (1.0 - pale)), picked);
          vec3 through = mix(own, vec3(shine), 0.12) * (1.1 + 0.5 * uGain) + uIdle * (1.0 - shine);
          totalEmissiveRadiance += own * halo * uGain * step(uInk, 0.5) * 0.55;
          diffuseColor.rgb = mix(diffuseColor.rgb, paper, print);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, uInk > 0.5 ? ink : through, print);
          diffuseColor.rgb = mix(diffuseColor.rgb, uMark, key.y * smoothstep(0.1, 0.6, edge));
          totalEmissiveRadiance += uMark * (key.y * edge * 0.9 + key.x * (0.05 + 0.25 * edge));`,
      }[kind];
      // The keys stand close together, so little of the room's light gets down between them.
      const shade = {
        plate: '0.2',
        case: 'mix(1.0, 0.22, well)',
        cap: `mix(0.4, 1.0, smoothstep(${CAP_Y.toFixed(2)}, ${(CAP_Y + 0.34).toFixed(2)}, vAt.y))`,
        base: null,
      }[kind];
      const room = (share: string) => `
          float open = ${share};
          reflectedLight.directDiffuse *= open; reflectedLight.directSpecular *= open;
          reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open;`;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uGlow; uniform sampler2D uBounce; uniform float uLeak; uniform sampler2D uEdge; uniform float uIdle; uniform sampler2D uLeds; uniform sampler2D uKeys;
          uniform float uGain; uniform float uTrans; uniform float uTint; uniform vec3 uMark;
          uniform sampler2D uTop1; uniform sampler2D uFront0; uniform sampler2D uFront1;
          uniform float uPrint; uniform float uInk; uniform float uSet;
          ${kind === 'cap' ? 'varying vec4 vInfo;' : ''}
          varying vec2 vBoard;
          varying vec3 vWide;
          varying vec3 vAt;
          varying float vUp;
          varying float vFacing;
          // The light bars shine inward too, onto the plate at both ends of the board.
          vec3 fromSides(vec3 at) {
            ${bars ? '' : 'return vec3(0.0);'}
            float along = ${barAlong};
            vec4 bar = texture2D(uEdge, vec2(clamp(along, 0.0, 1.0), 0.5));
            float ends = smoothstep(-0.25, 0.08, along) * smoothstep(1.25, 0.92, along);
            return bar.rgb * bar.a * ends * exp(-max(0.0, ${halfW.toFixed(3)} - abs(at.x)) * 1.7);
          }`,
        )
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${light}`)
        .replace('#include <aomap_fragment>', shade ? `#include <aomap_fragment>\n${room(shade)}` : '#include <aomap_fragment>');
      if (kind === 'cap') {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `vec4 key = texelFetch(uKeys, ivec2(int(vInfo.x + 0.5), 0), 0);
          diffuseColor *= mix(texture2D(map, vMapUv), texture2D(uTop1, vMapUv), uSet);`,
        );
      }
    };
    material.customProgramCacheKey = () => kind;
  }

  /** Repaints everything at once. */
  private paint(): void {
    if (!this.state) return;
    const { colorway } = this.state;
    this.print(this.printing);
    this.uniforms.uSet.value = this.printing;
    this.uniforms.uPrint.value = colorway.frontPrint ? 1 : 0;
    paintBadge(this.badgeCanvas, colorway);
    this.badgeTexture.dispose();
    this.badgeTexture.needsUpdate = true;
    this.materials.top.color.set(colorway.case.top);
    this.materials.bottom.color.set(colorway.case.bottom);
    this.materials.plate.color.set(colorway.case.plate);
    this.materials.lens.color.set(colorway.case.bar);
    if (colorway.knob) {
      this.materials.ring.color.set(colorway.knob.ring);
      this.materials.disc.color.set(colorway.knob.cap);
    }
    this.dirty = true;
  }

  private print(set: number): void {
    const { labels, editing, colorway } = this.state!;
    paintLegends(this.tops[set].image, this.model, colorway, this.font, labels);
    this.tops[set].needsUpdate = true;
    if (!colorway.frontPrint) return;
    paintFronts(this.fronts[set].image, this.model, this.font, labels, editing);
    this.fronts[set].needsUpdate = true;
  }

  /** Shows new legends in place of the old ones. */
  private fadeLegends(): void {
    if (this.calm) return this.paint();
    this.printing = 1 - this.printing;
    this.print(this.printing);
  }

  // ── Frame ─────────────────────────────────────────────────────────────────

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    // A frame can be stamped earlier than the clock was read, and time must not run backwards.
    const dt = Math.min(0.05, Math.max(0, (now - this.previous) / 1000));
    this.previous = now;
    if (!this.state) return;

    let moving = this.stepLights(dt);
    moving = this.stepKeys(dt) || moving;
    moving = this.stepCamera(dt) || moving;
    moving = this.stepRoom(dt) || moving;
    if (!moving && !this.dirty) return;
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
    const { view: at } = this.state;
    if (at === 'badge' || at === 'edge') this.events.onAnchor(this.onScreen(this.places[at].end));
  };

  private stepLights(dt: number): boolean {
    const { lighting } = this.state!;
    if (effectInfo(lighting.effect).reactive && !this.calm) {
      const ghost = this.typist.step(dt, lighting.effect);
      if (ghost !== null) {
        this.ghosts.set(ghost, 0.11);
        this.sim.press(ghost);
      }
    }
    const rgb = this.sim.step(this.calm ? dt * 0.3 : dt, lighting);

    const { tone } = this.state!;
    let changed = false;
    for (let i = 0; i < this.model.keys.length; i++) {
      light(tone, rgb, this.lit, i * 3);
      for (let c = 0; c < 3; c++) {
        const v = this.lit[i * 3 + c];
        if (Math.abs(this.ledData[i * 4 + c] - v) > 0.0015) changed = true;
        this.ledData[i * 4 + c] = v;
      }
    }

    const strips = this.stepStrips(dt);
    if (!changed) return strips;
    this.glow.cast(this.ledData);
    this.bounce.cast(this.ledData);
    this.ledTexture.needsUpdate = true;
    return true;
  }

  private stepStrips(dt: number): boolean {
    const { strips, colorway, tone, lighting } = this.state!;
    let changed = false;
    for (const id of stripsOf(this.model)) {
      const { sim, data, texture } = this.strips[id];
      const rgb = sim.step(this.calm ? dt * 0.3 : dt, strips[id], lighting);
      // An unlit strip is a piece of plastic: grey in the badge or its slot, smoked in the sides.
      const flat = id === 'badge' || !!this.model.slot;
      const off = OFF.set(flat ? colorway.case.bar : SMOKE);
      const lights = flat ? 1 : 0.35 + 0.65 * (1 - this.room);
      for (let i = 0; i < STRIP_LEDS; i++) {
        const on = Math.min(1, Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]) * 1.6);
        lightOnScreen(tone, rgb, this.lit, i * 3);
        [off.r, off.g, off.b].forEach((plastic, c) => {
          const v = Math.round(255 * Math.min(1, linear(plastic) * lights * (1 - on) + this.lit[i * 3 + c]));
          if (data[i * 4 + c] !== v) changed = true;
          data[i * 4 + c] = v;
        });
        data[i * 4 + 3] = Math.round(255 * on);
      }
      if (changed) texture.needsUpdate = true;
    }
    this.spill.uniforms.uGain.value = 0.25 + 0.6 * this.room;
    return changed;
  }

  private stepKeys(dt: number): boolean {
    let moved = false;
    let marked = false;
    for (const [k, left] of this.ghosts) {
      if (left <= dt) this.ghosts.delete(k);
      else this.ghosts.set(k, left - dt);
    }
    const { selection, hinted } = this.state!;
    this.model.keys.forEach((key, i) => {
      const down = this.held.has(key.index) || this.ghosts.has(key.index);
      const selected = selection.has(key.index);
      const target = CAP_Y + (selected ? LIFT : 0) - (down ? TRAVEL : 0);
      const y = this.calm ? target : approach(this.capY[i], target, dt, down ? 40 : 18);
      if (Math.abs(y - this.capY[i]) > 0.0003) moved = true;
      this.capY[i] = y;
      this.caps[i].position.y = y;

      const hover = approach(this.keyData[i * 4], this.hovered === key.index || hinted.has(key.index) ? 1 : 0, dt, 20);
      const mark = approach(this.keyData[i * 4 + 1], selected ? 1 : 0, dt, 16);
      if (Math.abs(hover - this.keyData[i * 4]) + Math.abs(mark - this.keyData[i * 4 + 1]) > 0.002) marked = true;
      this.keyData[i * 4] = hover;
      this.keyData[i * 4 + 1] = mark;
    });
    if (marked) this.keyTexture.needsUpdate = true;
    if (moved) this.renderer.shadowMap.needsUpdate = true;
    const { uSet } = this.uniforms;
    const fading = uSet.value !== this.printing;
    uSet.value = approach(uSet.value, this.printing, dt, 14);
    return moved || marked || fading;
  }

  private stepRoom(dt: number): boolean {
    const { dim, tint, editing, fixed, colorway } = this.state!;
    const room = this.calm ? Number(dim) : approach(this.room, dim ? 1 : 0, dt, 5);
    const moving = Math.abs(room - this.room) > 0.0005;
    this.room = room;
    const lit = 1 - room;
    const dark = colorway.dark ? 2.3 : 1;
    this.key.intensity = 0.1 * dark + lit * 1.75;
    this.fill.intensity = 0.08 * dark + lit * 0.3;
    this.fill.color.set('#ffffff').lerp(DUSK, room);
    this.key.color.set('#ffffff').lerp(DUSK, room);
    this.fill.groundColor.set(colorway.lit.field);
    this.scene.environmentIntensity = 0.07 * dark + lit * 0.34;
    this.groundShadow.uniforms.uOpacity.value = 0.62 - lit * 0.3;
    this.uniforms.uGain.value = 0.22 + room * 1.25;
    this.uniforms.uTrans.value = colorway.translucency * (0.6 + 0.6 * room);
    this.uniforms.uTint.value = approach(this.uniforms.uTint.value, tint, dt, 6);
    this.uniforms.uMark.value.set(dim || colorway.dark ? '#ffffff' : '#062a5c');
    // 0: lit by the LEDs. 1: dark ink, in daylight. 2: white or dark, whichever shows.
    // Painting shows colours, so there the legends stay lit, with a floor for the unlit ones.
    const glowing = fixed && colorway.frontPrint;
    this.uniforms.uInk.value = !editing ? 0 : !dim ? 1 : glowing ? 0 : 2;
    this.uniforms.uIdle.value = glowing && dim ? 0.3 : 0;
    this.uniforms.uLeak.value = colorway.case.leak;
    this.pool.uniforms.uGain.value = (0.05 + 0.42 * room) * colorway.case.leak;
    if (moving) this.renderer.shadowMap.needsUpdate = true;
    return moving || Math.abs(this.uniforms.uTint.value - tint) > 0.002;
  }

  private stepCamera(dt: number): boolean {
    const state = this.state!;
    const target = this.poseOf(state);
    const ease = (a: number, b: number, k: number) => (this.calm ? b : approach(a, b, dt, k));
    const now = () => [...Object.values(this.pose), this.lean.yaw, this.lean.pitch, ...Object.values(this.insets)];
    const before = now();

    // Sprung, so the board arrives with a little weight behind it.
    for (const axis of ['yaw', 'pitch', 'x', 'z', 'near'] as const) {
      if (this.calm) {
        this.pose[axis] = target[axis];
        continue;
      }
      this.velocity[axis] += ((target[axis] - this.pose[axis]) * 34 - this.velocity[axis] * 9) * dt;
      this.pose[axis] += this.velocity[axis] * dt;
    }
    this.stepLean(dt);
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      this.insets[side] = ease(this.insets[side], state.insets[side], 5);
    }

    const after = now();
    const moving = after.some((v, i) => Math.abs(v - before[i]) > 0.0002);
    if (moving || this.dirty) this.aim();
    return moving;
  }

  /** Pulls against the spring, and snaps back with a little give. */
  private stepLean(dt: number): void {
    for (const axis of ['yaw', 'pitch'] as const) {
      if (this.calm) {
        this.lean[axis] = this.pull[axis];
        continue;
      }
      // Two short steps, because a stiff spring overshoots at low frame rates.
      for (let i = 0; i < 2; i++) {
        this.swing[axis] += ((this.pull[axis] - this.lean[axis]) * ANCHOR - this.swing[axis] * DAMPING) * (dt / 2);
        this.lean[axis] += this.swing[axis] * (dt / 2);
      }
    }
  }

  /** Turns the camera around the middle of the board. */
  private aim(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h || !this.state) return;
    const { top, right, bottom, left } = this.insets;
    const cam = this.camera;
    const facing = view(this.pose.yaw + this.lean.yaw, THREE.MathUtils.clamp(this.pose.pitch + this.lean.pitch, 0.1, 1.54));
    const at = new THREE.Vector3(this.pose.x, 0, this.pose.z).add(MIDDLE);
    cam.position.copy(at).addScaledVector(facing.toward, this.distance() * this.pose.near);
    cam.lookAt(at);
    // Slides the picture, not the camera, so the board stays centred in the free space.
    cam.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h);
    cam.updateMatrixWorld();
    this.key.position.set(-7, 15, -6);
    this.key.target.position.set(0, 0, 0);
  }

  /** As close as every view of the whole board allows. It depends on the window, never on the view. */
  private distance(): number {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const { top, right, bottom, left } = this.insets;
    const halfW = Math.max(30, (w - left - right) / 2);
    const halfH = Math.max(30, (h - top - bottom) / 2);
    const focal = h / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    let far = 0;
    for (const { yaw, pitch, near } of [...Object.values(this.poses), ...Object.values(FRONT_POSES)]) {
      if (near < 1) continue;
      const { toward, sideways, upward } = view(yaw, pitch);
      for (const c of this.corners) {
        const across = Math.max(Math.abs(c.dot(sideways)) / halfW, Math.abs(c.dot(upward)) / halfH);
        far = Math.max(far, across * focal + c.dot(toward));
      }
    }
    return far;
  }

  private fit(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;
    this.dirty = true;
    this.aim();
    if (this.state) this.renderer.render(this.scene, this.camera);
  }

  // ── Pointer ───────────────────────────────────────────────────────────────

  private pick(e: PointerEvent | MouseEvent): number | null {
    const r = this.canvas.getBoundingClientRect();
    const at = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    this.raycaster.setFromCamera(at, this.camera);
    const hit = this.raycaster.intersectObjects(this.caps, false)[0];
    return hit ? (hit.object.userData.index as number) : null;
  }

  /** Which light is there. The side bars hide under the case, so the desk they shine on counts too. */
  private partAt(e: PointerEvent): Part | null {
    if (this.pick(e) !== null) return 'keys';
    const at = new THREE.Vector3();
    const { ray } = this.raycaster;
    const { places, shape, model } = this;
    const near = places.badge.at;
    const reach = model.slot ? { x: 0.3, z: model.slot.h / 2 + 0.15 } : { x: BADGE.w / 2, z: 0.32 };
    if (ray.intersectPlane(TOP, at) && Math.abs(at.x - near.x) < reach.x && Math.abs(at.z - near.z) < reach.z) return model.slot ? stripsOf(model)[0] : 'badge';
    if (model.slot) return null;
    const hit = this.raycaster.intersectObject(this.board, true)[0]?.point ?? ray.intersectPlane(FLOOR, at);
    const outside = hit ? Math.abs(hit.x) - shape.x1 + model.width / 2 : -1;
    return hit && outside > -0.1 && outside < 2.4 && Math.abs(hit.z - places.edge.at.z) < 3 ? 'edge' : null;
  }

  private setPart(part: Part | null, e?: PointerEvent): void {
    if (part === null && this.part === null) return;
    this.part = part;
    const r = this.canvas.getBoundingClientRect();
    this.events.onPartHover(part, e ? [e.clientX - r.left, e.clientY - r.top] : [0, 0]);
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.click = { x: e.clientX, y: e.clientY };
    this.setPart(null);
    this.canvas.setPointerCapture(e.pointerId);
    const key = this.pick(e);
    this.pointer = { mode: 'key', x: e.clientX, y: e.clientY, last: key };
    if (key === null) return this.state!.fixed ? undefined : this.grab(e);
    this.press(key, true);
    this.events.onKeyDown(key, e.shiftKey || e.metaKey || e.ctrlKey);
  };

  private onPointerMove = (e: PointerEvent) => {
    const held = this.pointer;
    if (this.click && Math.hypot(e.clientX - this.click.x, e.clientY - this.click.y) > SLIP) this.click = null;
    if (held?.mode === 'lean') return this.drag(e);
    if (held && !this.state!.editing) {
      // Keys do nothing here when dragged over, so the whole board is a handle.
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > SLIP) this.grab(e);
      return;
    }
    if (!held && !this.state!.editing && e.pointerType === 'mouse') this.setPart(this.partAt(e), e);
    const key = this.pick(e);
    this.setHover(e.pointerType === 'mouse' ? key : null);
    if (held && key !== null && key !== held.last) {
      if (held.last !== null) this.press(held.last, false);
      held.last = key;
      this.press(key, true);
      this.events.onKeyEnter(key);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const part = this.click && e.type === 'pointerup' && !this.state!.editing ? this.partAt(e) : null;
    this.click = null;
    if (part) this.events.onPart(part);
    if (this.pointer?.mode === 'key') this.letGoOfKey();
    this.pull = { yaw: 0, pitch: 0 };
    this.pointer = null;
  };

  private letGoOfKey(): void {
    if (this.pointer?.last == null) return;
    this.press(this.pointer.last, false);
    this.events.onKeyUp();
  }

  private grab(e: PointerEvent): void {
    this.letGoOfKey();
    this.setHover(null);
    this.pointer = { mode: 'lean', x: e.clientX, y: e.clientY, last: null };
  }

  private drag(e: PointerEvent): void {
    const { x, y } = this.pointer!;
    const give = (pixels: number, most: number) => (most * pixels) / (STIFF + Math.abs(pixels));
    this.pull = { yaw: give(x - e.clientX, LEAN.yaw), pitch: give(e.clientY - y, LEAN.pitch) };
  }

  private onPointerLeave = () => {
    this.setHover(null);
    this.setPart(null);
  };

  /** The hand only shows where the board can be taken hold of. */
  private point(): void {
    const { fixed, editing } = this.state!;
    this.canvas.style.cursor = this.hovered !== null && editing ? (fixed ? 'crosshair' : 'pointer') : fixed ? 'default' : '';
  }

  private setHover(key: number | null): void {
    if (key === this.hovered) return;
    this.hovered = key;
    this.point();
    this.events.onHover(key, key === null ? [0, 0] : this.above(key));
    this.dirty = true;
  }
}

/** A soft shadow under the case, falling away from the light. */
function groundShadowMaterial({ x0, x1, z0, z1 }: CaseShape, { width, height }: Layout): THREE.ShaderMaterial {
  // The plane is laid flat, so its y points away from the typist.
  const center = [(x0 + x1 - width) / 2, (height - z0 - z1) / 2];
  const vec = (x: number, y: number) => `vec2(${x.toFixed(3)}, ${y.toFixed(3)})`;
  const half = [(x1 - x0) / 2 - 0.145, (z1 - z0) / 2 - 0.11];
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uOpacity: { value: 0.3 } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vAt;
      uniform float uOpacity;
      float box(vec2 p, vec2 half_, float r) {
        vec2 q = abs(p) - half_ + r;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }
      void main() {
        float contact = 1.0 - smoothstep(-0.5, 0.45, box(vAt - ${vec(center[0] + 0.05, center[1] - 0.06)}, ${vec(half[0], half[1])}, 0.6));
        float thrown = 1.0 - smoothstep(-1.6, 1.9, box(vAt - ${vec(center[0] + 0.55, center[1] - 0.54)}, ${vec(half[0], half[1] + 0.05)}, 1.4));
        gl_FragColor = vec4(0.0, 0.02, 0.06, uOpacity * max(contact, thrown * 0.75));
      }`,
  });
}

/** How far a light bar reaches across the desk, in keys. */
const REACH = 3.6;
/** The light bar when it's off. */
const SMOKE = '#4c4a49';
const OFF = new THREE.Color();
const linear = (v: number) => Math.pow(v, 1 / 2.2);

/** The side strip's light on the desk, brightest at the case. */
function spillMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uStrip: { value: null }, uGain: { value: 0 } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vAt;
      uniform sampler2D uStrip;
      uniform float uGain;
      void main() {
        vec4 lit = texture2D(uStrip, vec2(1.0 - vAt.y, 0.5));
        float ends = smoothstep(0.0, 0.32, vAt.y) * smoothstep(1.0, 0.68, vAt.y);
        float out_ = pow(1.0 - vAt.x, 2.2);
        // Past the front corner nothing hides the inner edge, so it fades out there.
        float inner = mix(smoothstep(0.0, 0.3, vAt.x), 1.0, smoothstep(0.1, 0.24, vAt.y));
        vec3 light = lit.rgb * lit.a * ends * inner * out_ * uGain;
        // The canvas is see-through, so it must only cover the page as much as it lights it.
        float a = max(max(light.r, light.g), max(light.b, 0.0001));
        gl_FragColor = vec4(light / a, a);
      }`,
  });
}

/** Light from under the board on the desk around it. */
function poolMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uBounce: { value: null }, uGain: { value: 0 } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vAt;
      uniform sampler2D uBounce;
      uniform float uGain;
      void main() {
        vec3 light = texture2D(uBounce, vAt).rgb * uGain;
        float a = max(max(light.r, light.g), max(light.b, 0.0001));
        gl_FragColor = vec4(light / a, a);
      }`,
  });
}

/** The directions of a camera looking at the board from an angle. */
function view(yaw: number, pitch: number) {
  const toward = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const sideways = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  return { toward, sideways, upward: new THREE.Vector3().crossVectors(toward, sideways) };
}

function approach(from: number, to: number, dt: number, rate: number): number {
  const v = from + (to - from) * (1 - Math.exp(-rate * dt));
  return Math.abs(v - to) < 0.0004 ? to : v;
}

interface Splat {
  key: number;
  texel: number;
  weight: number;
}

/** How much each LED adds to each texel of a grid laid over the board. */
function splatsOf(layout: Layout, grid: Pick<LightMap, 'x0' | 'z0' | 'w' | 'h'>, w: number, h: number, sigma: number, least: number): Splat[] {
  const out: Splat[] = [];
  // Wide spots overlap, so they add up to about one where every LED is on.
  const scale = Math.min(1, 1 / (2 * Math.PI * sigma * sigma));
  layout.keys.forEach((key, i) => {
    const cx = key.x + key.w / 2;
    // LEDs face the typist, so the pool of light sits toward the front.
    const cz = key.y + key.h / 2 + 0.26;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = grid.x0 + ((x + 0.5) / w) * grid.w - cx;
        const dz = grid.z0 + ((y + 0.5) / h) * grid.h - cz;
        const weight = Math.exp(-(dx * dx + dz * dz) / (2 * sigma * sigma));
        if (weight > least) out.push({ key: i, texel: y * w + x, weight: weight * scale });
      }
    }
  });
  return out;
}
