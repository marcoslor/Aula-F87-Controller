/**
 * One keyboard turning into another, in seconds from the start: the caps lift,
 * glide to their new places and drop in, while the case closes under them,
 * changes shape, and opens again. Everything starts from wherever it is, so
 * a change of mind halfway goes on from there.
 */

/** Where a cap is. `size` is its share of full size, for those that come and go. */
export interface CapAt {
  x: number;
  z: number;
  y: number;
  /** Its width and height, as shares of the new cap's. */
  wide: number;
  tall: number;
  size: number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** How much of the time from `a` to `b` has passed. */
const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (p: number) => p * p * (3 - 2 * p);
/** Starts and stops softer still. */
const glide = (p: number) => p * p * p * (p * (6 * p - 15) + 10);
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;

/** The same keys in the same places only need a hop. */
export const HOP = { height: 0.5, drop: 0.2, sweep: 0.1, over: 0.62 };
export const MOVE = { height: 1.2, drop: 0.42, sweep: 0.15, over: 0.88 };
export type Plan = typeof MOVE;

const RISE = 0.2;
const FALL = 0.15;
const GIVE = 0.12;

/** When a cap touches down. `across` is its place from the left, 0–1. */
export const landing = (plan: Plan, across: number) => plan.drop + plan.sweep * across + FALL;

/** How high a cap is, from where it was to where it rests. */
function height(plan: Plan, t: number, across: number, from: number, rest: number): number {
  const top = rest + plan.height;
  const start = 0.05 * across;
  const fall = t - plan.drop - plan.sweep * across;
  if (fall <= 0) return mix(from, top, 1 - (1 - part(t, start, start + RISE)) ** 3);
  // Falls faster and faster, then gives a little as it bottoms out.
  if (fall < FALL) return mix(top, rest, (fall / FALL) ** 2);
  const q = clamp((fall - FALL) / GIVE);
  return rest - 0.05 * Math.sin(Math.PI * q) * (1 - q);
}

/** A cap on its way. `from` is null if the old keyboard has none like it. */
export function capAt(plan: Plan, t: number, across: number, from: CapAt | null, to: CapAt): CapAt {
  const y = height(plan, t, across, from?.y ?? to.y + plan.height * 0.6, to.y);
  if (!from) return { ...to, y, size: smooth(part(t, 0.24, 0.42)) };
  const p = glide(part(t, 0.09, 0.48));
  return { x: mix(from.x, to.x, p), z: mix(from.z, to.z, p), y, wide: mix(from.wide, to.wide, p), tall: mix(from.tall, to.tall, p), size: mix(from.size, 1, smooth(part(t, 0, 0.2))) };
}

/** A cap that only the old keyboard has. */
export function capGone(t: number, across: number, from: CapAt, rest: number): CapAt {
  return { ...from, y: height(MOVE, Math.min(t, 0.3), across, from.y, rest), size: from.size * (1 - smooth(part(t, 0.05, 0.26))) };
}

/** The case changes hands here, when it's closed and halfway in shape. */
export const SWAP = 0.28;
/** How far the case is from the old one to the new one. */
export const reshaped = (t: number) => glide(part(t, SWAP - 0.23, SWAP + 0.23));
/** How closed the openings for the keys are. `from` is how closed they were. */
export const closed = (t: number, from: number) => (t < SWAP ? mix(from, 1, smooth(part(t, 0.03, 0.19))) : 1 - smooth(part(t, 0.36, 0.52)));
/** What's set into the case goes, and what the new one has comes. */
export const going = (t: number) => 1 - smooth(part(t, 0, 0.17));
export const coming = (t: number) => smooth(part(t, 0.38, 0.58));
/** The old lights go out at once. */
export const fading = (t: number) => 1 - smooth(part(t, 0, 0.15));
/** The new ones come up under each cap as it lands. */
export const rising = (plan: Plan, t: number, across: number) => smooth(part(t, landing(plan, across) - 0.05, landing(plan, across) + 0.16));
/** When the new legends start to show. */
export const REPRINT = 0.12;
