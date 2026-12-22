/** The colour versions AULA sells, and the interface palette each one brings. */

import type { Tone } from './layout';

export type ColorwayId = 'sky' | 'salt' | 'cool';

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
  caps: Record<Tone, { cap: string; legend: string }>;
  /** Caps that fade from row to row: the colour of each row, far to near. Replaces `cap`. */
  fade?: readonly string[];
  /** Legends on the front of the caps let the LED through; the tops are blank. */
  frontPrint?: boolean;
  case: { top: string; bottom: string; plate: string; badge: string; logo: string; bar: string; /** How much light gets out through it, 0–1. */ leak: number };
  /** How much LED light passes through the plastic, 0–1. */
  translucency: number;
  lit: UiPalette;
  dim: UiPalette;
}

export const COLORWAYS: Record<ColorwayId, Colorway> = {
  sky: {
    id: 'sky',
    name: 'Blue Gradient',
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
};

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
