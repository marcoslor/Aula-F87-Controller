/** Ready-made scenes: the keys and the light strips, chosen to go together. A strip that a keyboard doesn't have is left out. */

import { EFFECTS } from './effects';
import { STRIP, type RGB, type Strip } from './hid/protocol';

/** Strips have these colours and no others, in the order the keyboard keeps them. */
const INK = { red: 0, green: 1, blue: 2, yellow: 3, magenta: 4, cyan: 5, white: 6 } as const;

export interface Scene {
  id: string;
  name: string;
  keys: { paint: string } | { effect: number; speed: number; color: RGB | null; reverse?: boolean };
  badge: Strip;
  edge: Strip;
}

const effect = (name: string, speed: number, color: RGB | null = null, reverse?: boolean): Scene['keys'] => ({ effect: EFFECTS.find((e) => e.name === name)!.id, speed, color, reverse });
const paint = (id: string): Scene['keys'] => ({ paint: id });
const lit = (mode: keyof typeof STRIP, color: keyof typeof INK = 'white', speed = 1, brightness = 4): Strip => ({ mode: STRIP[mode], color: INK[color], speed, brightness });

const LIST: readonly [string, Scene['keys'], Strip, Strip][] = [
  ['Golden hour', paint('sunset'), lit('steady', 'yellow'), lit('breathe', 'red', 0)],
  ['Deep sea', paint('deep-sea'), lit('steady', 'cyan'), lit('breathe', 'blue', 0)],
  ['Aurora', paint('aurora'), lit('wave', 'white', 0), lit('steady', 'green')],
  ['Neon city', paint('vapor'), lit('steady', 'cyan'), lit('steady', 'magenta')],
  ['Full spectrum', effect('Stream', 2), lit('wave'), lit('wave')],
  ['Ember', paint('ember'), lit('steady', 'red'), lit('breathe', 'red', 0)],
  ['Focus', paint('soft-white'), lit('off'), lit('off')],
  ['Ice cave', effect('Breathe', 1, [120, 220, 255]), lit('steady', 'white'), lit('steady', 'cyan')],
  ['Hacker', effect('Rain', 2, [0, 255, 65]), lit('steady', 'green'), lit('breathe', 'green')],
  ['Arcade', paint('wasd'), lit('cycle', 'white', 2), lit('wave', 'white', 2)],
  ['Starlight', effect('Stars', 1, [255, 255, 255]), lit('breathe', 'white', 0), lit('breathe', 'blue', 0)],
  ['Typewriter', effect('React', 2, [255, 190, 120]), lit('off'), lit('steady', 'yellow', 1, 2)],
];

export const SCENES: readonly Scene[] = LIST.map(([name, keys, badge, edge]) => ({ id: name.toLowerCase().replaceAll(' ', '-'), name, keys, badge, edge }));
