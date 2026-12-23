/** The colour versions AULA sells, and the interface palette each one brings. */

import type { Tone } from './layout';
import type { Model, ModelId } from './models';

export type ColorwayId = 'sky' | 'salt' | 'cool' | 'sea' | 'dusk' | 'frost' | 'iris' | 'paper' | 'glacier' | 'graphite';

/** Two colours, like a print: everything is ink on the field, or cut out of ink. */
interface UiPalette {
  /** The room around the keyboard. */
  field: string;
  /** Words, and whatever is chosen. */
  ink: string;
  /** Things to press that need a shape of their own. */
  well: string;
  /** The giant readout behind the keyboard. */
  ghost: string;
}

export interface Colorway {
  id: ColorwayId;
  name: string;
  /** The keyboards sold in it. */
  on: readonly ModelId[];
  /**
   * Letters on the tops are a second plastic or dye, and never let light through.
   * Those on the fronts are clear, and glow in the colour of the LED.
   */
  caps: Record<Tone, { cap: string; legend: string }>;
  /** Caps that fade from row to row: the colour of each row, far to near. Replaces `cap`. */
  fade?: readonly string[];
  /** Legends on the front of the caps let the LED through; the tops are blank. */
  frontPrint?: boolean;
  /** `top` is the part around the keys, `bottom` the rest of it. */
  case: { top: string; bottom: string; plate: string; badge: string; logo: string; bar: string; /** How much light gets out through it, 0–1. */ leak: number };
  knob?: { ring: string; cap: string };
  /** A dark case, which needs more light to be seen in a dark room. */
  dark?: boolean;
  /** How much LED light passes through the plastic, 0–1. */
  translucency: number;
  lit: UiPalette;
  dim: UiPalette;
}

export const COLORWAYS: Record<ColorwayId, Colorway> = {
  sky: {
    id: 'sky',
    name: 'Blue Gradient',
    on: ['f87pro'],
    caps: {
      alpha: { cap: '#a6cfec', legend: '#1f5586' },
      mod: { cap: '#a6cfec', legend: '#1f5586' },
      accent: { cap: '#a6cfec', legend: '#1f5586' },
    },
    // Sampled from the maker's top-down photo.
    fade: ['#dcf2fd', '#c5e4f8', '#b3d7f1', '#9ac5e6', '#86b4db', '#73a9d6'],
    frontPrint: true,
    case: { top: '#f6f7f9', bottom: '#eceef1', plate: '#c3c6cc', badge: '#8e9195', logo: '#17191b', bar: '#5a5e63', leak: 0.6 },
    translucency: 0.34,
    lit: { field: '#2a6cb3', ink: '#ffffff', well: '#1e5897', ghost: '#4a8cd2' },
    dim: { field: '#071722', ink: '#d9eefb', well: '#112c3e', ghost: '#16384d' },
  },
  salt: {
    id: 'salt',
    name: 'Salt White Blue',
    on: ['f87pro', 'f87'],
    caps: {
      alpha: { cap: '#f1efe9', legend: '#6ea9ea' },
      mod: { cap: '#b9d8ee', legend: '#ffffff' },
      accent: { cap: '#649fe2', legend: '#ffffff' },
    },
    case: { top: '#f4f5f7', bottom: '#e6e9ed', plate: '#c3c6cc', badge: '#8d9196', logo: '#4d5156', bar: '#24272b', leak: 0.6 },
    translucency: 0.42,
    lit: { field: '#83b9f3', ink: '#0b2947', well: '#a6d0fa', ghost: '#ffffff' },
    dim: { field: '#0a1a2c', ink: '#d6e8fb', well: '#16324e', ghost: '#1c3b5c' },
  },
  cool: {
    id: 'cool',
    name: 'Cool Black',
    on: ['f87pro', 'f87'],
    dark: true,
    caps: {
      alpha: { cap: '#262c4c', legend: '#f3b52c' },
      mod: { cap: '#1e1f22', legend: '#f3b52c' },
      accent: { cap: '#f0a724', legend: '#1f1a10' },
    },
    case: { top: '#303135', bottom: '#1b1c1f', plate: '#17181a', badge: '#232427', logo: '#f1f1f1', bar: '#5d6b78', leak: 0.06 },
    translucency: 0.1,
    lit: { field: '#f2ab2a', ink: '#1b1509', well: '#f9c862', ghost: '#1b1509' },
    dim: { field: '#0b0c15', ink: '#f7e3b8', well: '#1d203a', ghost: '#2a2513' },
  },
  // The F75, sampled from reviewers' photos.
  sea: {
    id: 'sea',
    name: 'Sea Salt Blue',
    on: ['f75'],
    caps: {
      alpha: { cap: '#f0f0ed', legend: '#9dc0ea' },
      mod: { cap: '#b4d3e4', legend: '#f8fcfe' },
      accent: { cap: '#83acdc', legend: '#f8fcfe' },
    },
    case: { top: '#f2f0eb', bottom: '#aed3e8', plate: '#cfd0d0', badge: '#8d9196', logo: '#4d5156', bar: '#3a3d42', leak: 0.35 },
    knob: { ring: '#9dbccd', cap: '#f4f2ee' },
    translucency: 0.36,
    lit: { field: '#8fb3ec', ink: '#10244a', well: '#b1ccf6', ghost: '#ffffff' },
    dim: { field: '#0b1527', ink: '#dbe7fb', well: '#182a47', ghost: '#20365c' },
  },
  frost: {
    id: 'frost',
    name: 'White, Grey and Navy',
    on: ['f75'],
    caps: {
      alpha: { cap: '#f4f4f3', legend: '#10151f' },
      mod: { cap: '#c2d0d8', legend: '#10182a' },
      accent: { cap: '#131b2d', legend: '#f5f5f5' },
    },
    case: { top: '#f5f5f4', bottom: '#f0f0ee', plate: '#cfd0d0', badge: '#8d9196', logo: '#4d5156', bar: '#33363b', leak: 0.45 },
    knob: { ring: '#c6c9cc', cap: '#f6f6f6' },
    translucency: 0.36,
    lit: { field: '#c3d5df', ink: '#101a2d', well: '#dbe7ee', ghost: '#ffffff' },
    dim: { field: '#0b1119', ink: '#dfe9ef', well: '#1a2632', ghost: '#253443' },
  },
  dusk: {
    id: 'dusk',
    name: 'Navy and Yellow',
    on: ['f75'],
    dark: true,
    caps: {
      alpha: { cap: '#2a2b39', legend: '#d3943f' },
      mod: { cap: '#18191b', legend: '#c99a58' },
      accent: { cap: '#f0a127', legend: '#1d160a' },
    },
    case: { top: '#1f1f21', bottom: '#19191b', plate: '#b9bbbd', badge: '#232427', logo: '#f1f1f1', bar: '#333438', leak: 0.05 },
    knob: { ring: '#595c60', cap: '#151516' },
    translucency: 0.08,
    lit: { field: '#f2ab2a', ink: '#1b1509', well: '#f9c862', ghost: '#1b1509' },
    dim: { field: '#0b0c15', ink: '#f7e3b8', well: '#1d203a', ghost: '#2a2513' },
  },
  // The F99, sampled from its shop and review photos.
  iris: {
    id: 'iris',
    name: 'White, Blue and Purple',
    on: ['f99'],
    caps: {
      alpha: { cap: '#f4f2f3', legend: '#43c0e6' },
      mod: { cap: '#8ab7ea', legend: '#ffffff' },
      accent: { cap: '#a79de4', legend: '#ffffff' },
    },
    case: { top: '#f5f5f5', bottom: '#f3f3f3', plate: '#cfd0d0', badge: '#8d9196', logo: '#4d5156', bar: '#4f5457', leak: 0.45 },
    translucency: 0.36,
    lit: { field: '#a7a1ec', ink: '#181443', well: '#c3bff6', ghost: '#ffffff' },
    dim: { field: '#0f0d21', ink: '#e4e1fb', well: '#221e42', ghost: '#2f2a5a' },
  },
  paper: {
    id: 'paper',
    name: 'White, Grey and Black',
    on: ['f99'],
    caps: {
      alpha: { cap: '#f5f4f2', legend: '#141414' },
      mod: { cap: '#cdcac6', legend: '#1a1a1a' },
      accent: { cap: '#232423', legend: '#f4f4f4' },
    },
    case: { top: '#ebeae7', bottom: '#e8e7e4', plate: '#cfd0d0', badge: '#8d9196', logo: '#4d5156', bar: '#33363b', leak: 0.45 },
    translucency: 0.34,
    lit: { field: '#d9d6d1', ink: '#191918', well: '#eceae6', ghost: '#ffffff' },
    dim: { field: '#0f0f0f', ink: '#ecebe8', well: '#242423', ghost: '#302f2e' },
  },
  glacier: {
    id: 'glacier',
    name: 'Black and Ice Blue',
    on: ['f99'],
    dark: true,
    caps: {
      alpha: { cap: '#f2f0f3', legend: '#2c2e34' },
      mod: { cap: '#2f3034', legend: '#7fd3e2' },
      accent: { cap: '#a8cdf0', legend: '#2a3a4b' },
    },
    case: { top: '#2b2b2e', bottom: '#242427', plate: '#b9bbbd', badge: '#232427', logo: '#f1f1f1', bar: '#4a4d52', leak: 0.05 },
    translucency: 0.3,
    lit: { field: '#a1ccf0', ink: '#0d1620', well: '#c1def7', ghost: '#ffffff' },
    dim: { field: '#0a0f14', ink: '#d8ebfb', well: '#17222d', ghost: '#213242' },
  },
  graphite: {
    id: 'graphite',
    name: 'Graphite Gradient',
    on: ['f99'],
    dark: true,
    caps: {
      alpha: { cap: '#6b6b6b', legend: '#ffffff' },
      mod: { cap: '#6b6b6b', legend: '#ffffff' },
      accent: { cap: '#6b6b6b', legend: '#ffffff' },
    },
    fade: ['#949492', '#7c7c7a', '#6f6f6e', '#616263', '#434849', '#363b3d'],
    frontPrint: true,
    case: { top: '#3d4042', bottom: '#2a2e30', plate: '#b9bbbd', badge: '#232427', logo: '#f1f1f1', bar: '#4a4d52', leak: 0.05 },
    translucency: 0.1,
    lit: { field: '#8e9297', ink: '#0e1012', well: '#abafb3', ghost: '#c0c4c8' },
    dim: { field: '#0b0c0e', ink: '#e6e8ea', well: '#1d2023', ghost: '#2a2e32' },
  },
};

/** What a keyboard is sold in, the best known first. */
export const colorwaysOf = ({ id }: Pick<Model, 'id'>): readonly Colorway[] => Object.values(COLORWAYS).filter((c) => c.on.includes(id));

/** The cap colour at a depth in key rows, 0 at the back edge and 6 at the front. */
export function fadeAt(fade: readonly string[], y: number): [number, number, number] {
  const at = Math.min(fade.length - 1, Math.max(0, y - 0.5));
  const i = Math.min(fade.length - 2, Math.floor(at));
  const part = (hex: string, n: number) => parseInt(hex.slice(1 + n * 2, 3 + n * 2), 16);
  return [0, 1, 2].map((n) => {
    const a = part(fade[i], n);
    return a + (part(fade[i + 1], n) - a) * (at - i);
  }) as [number, number, number];
}
