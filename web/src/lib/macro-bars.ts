/** A macro drawn as time running to the right: every press is a bar, from down to up. */

import type { MacroEvent } from './hid/protocol';
import { eventName } from './macro-text';

export interface Bar {
  name: string;
  /** The step that starts it, and the one that ends it if it's a press that was let go. */
  from: number;
  to: number | null;
  x: number;
  width: number;
  lane: number;
}

/** Long waits are squeezed, so short presses stay visible. */
const along = (ms: number) => 4 + Math.min(110, Math.sqrt(ms) * 5);

/** `roomFor` is the least a bar needs to show its name. */
export function barsOf(events: readonly MacroEvent[], roomFor: (name: string) => number): { bars: Bar[]; lanes: number; width: number } {
  const bars: Bar[] = [];
  const held = new Map<string, Bar>();
  let x = 0;
  /** The first lane with nothing in it from here on. */
  const free = () => {
    const taken = new Set(bars.filter((b) => [...held.values()].includes(b) || b.x + b.width > x).map((b) => b.lane));
    let lane = 0;
    while (taken.has(lane)) lane++;
    return lane;
  };

  events.forEach((e, i) => {
    const name = eventName(e);
    const press = (e.type === 'key' || e.type === 'button') && !e.release;
    const down = held.get(name);
    if (down) {
      x = Math.max(x, down.x + roomFor(name));
      down.width = x - down.x;
      held.delete(name);
      if (e.release) down.to = i;
    }
    if (press) {
      const bar: Bar = { name, from: i, to: null, x, width: 0, lane: free() };
      bars.push(bar);
      held.set(name, bar);
    } else if (!down) {
      // A turn of the wheel, or the end of a press from before.
      const bar: Bar = { name, from: i, to: null, x, width: roomFor(name), lane: free() };
      bars.push(bar);
      x += bar.width;
    }
    x += along(e.delay);
  });
  for (const bar of held.values()) {
    bar.width = Math.max(roomFor(bar.name), x - bar.x);
    x = Math.max(x, bar.x + bar.width);
  }
  return { bars, lanes: Math.max(0, ...bars.map((b) => b.lane + 1)), width: Math.max(0, ...bars.map((b) => b.x + b.width)) };
}
