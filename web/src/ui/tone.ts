import type { RGB } from '@/lib/hid/protocol';
import { UNMATCHED, levelsFor, look, toneOf, type Tone } from '@/lib/tone';
import { useStore } from '@/state/store';

// The app keeps LED levels, as the keyboard does. People pick and see screen
// colours, so they are converted here, on the way in and on the way out.

type Matched = Pick<ReturnType<typeof useStore.getState>, 'matching' | 'calibrations' | 'calibration'>;

/** How the LEDs look: by the match being made, or the one in use. */
export const toneNow = ({ matching, calibrations, calibration }: Matched): Tone =>
  toneOf(matching?.match ?? calibrations.find((c) => c.id === calibration) ?? UNMATCHED);

export const useTone = () => useStore(toneNow);

/** Colours people asked for, by the levels they became. Levels are coarse, so this keeps the exact one. */
const asked = new WeakMap<Tone, Map<string, RGB>>();

export function toLevels(tone: Tone, screen: RGB): RGB {
  const levels = levelsFor(tone, screen);
  let kept = asked.get(tone);
  if (!kept) asked.set(tone, (kept = new Map()));
  if (kept.size > 4000) kept.clear();
  kept.set(String(levels), screen);
  return levels;
}

export const toScreen = (tone: Tone, levels: RGB): RGB => asked.get(tone)?.get(String(levels)) ?? look(tone, levels);
