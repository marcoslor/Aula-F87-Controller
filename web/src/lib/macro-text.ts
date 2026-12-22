/** Turning text into macro steps, and steps into words. */

import { usageName } from './actions';
import type { MacroEvent } from './hid/protocol';

const SHIFT = 0xe1;
const PLAIN = "abcdefghijklmnopqrstuvwxyz1234567890\n\t -=[]\\;'`,./";
const PLAIN_CODES = [
  ...Array.from({ length: 36 }, (_, i) => 4 + i),
  0x28, 0x2b, 0x2c, 0x2d, 0x2e, 0x2f, 0x30, 0x31, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38,
];
const SHIFTED = '!@#$%^&*()_+{}|:"~<>?';
const SHIFTED_CODES = [
  ...Array.from({ length: 10 }, (_, i) => 0x1e + i),
  0x2d, 0x2e, 0x2f, 0x30, 0x31, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38,
];

/** Key presses that type a piece of text on a US layout. */
export function typeText(text: string): MacroEvent[] {
  const out: MacroEvent[] = [];
  for (const ch of text) {
    const lower = PLAIN.indexOf(ch.toLowerCase());
    const upper = SHIFTED.indexOf(ch);
    const code = lower >= 0 ? PLAIN_CODES[lower] : SHIFTED_CODES[upper];
    if (code === undefined) continue;
    const shift = upper >= 0 || ch !== ch.toLowerCase();
    if (shift) out.push({ type: 'key', code: SHIFT, delay: 5 });
    out.push({ type: 'key', code, delay: 10 }, { type: 'key', code, release: true, delay: shift ? 5 : 10 });
    if (shift) out.push({ type: 'key', code: SHIFT, release: true, delay: 10 });
  }
  return out;
}

const BUTTONS: Record<number, string> = { 1: 'Left click', 2: 'Right click', 4: 'Middle click', 8: 'Back', 16: 'Forward' };

export function eventName(e: MacroEvent): string {
  switch (e.type) {
    case 'key':
      return usageName(e.code);
    case 'button':
      return BUTTONS[e.code] ?? 'Mouse button';
    case 'wheel':
      return e.code < 0 ? 'Scroll down' : 'Scroll up';
    default:
      return `Move ${e.type === 'moveX' ? 'x' : 'y'} ${e.code}`;
  }
}
