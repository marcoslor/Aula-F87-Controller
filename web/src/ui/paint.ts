import { EFFECT_PER_KEY, type RGB } from '@/lib/hid/protocol';
import type { Layout } from '@/lib/layout';
import { MODELS } from '@/lib/models';
import { paintsOf } from '@/lib/paints';
import { paintIn, useStore } from '@/state/store';
import { mix } from './color';
import { toLevels, toScreen, toneNow } from './tone';

/** The colour the current tool leaves on a key; null rubs it out. */
function inkFor(index: number): RGB | null {
  const { tool, brush, brush2, model } = useStore.getState();
  if (tool === 'eraser') return null;
  if (tool !== 'gradient') return brush;
  const { byIndex, width } = MODELS[model];
  const k = byIndex.get(index)!;
  return mix(brush, brush2, (k.x + k.w / 2) / width);
}

/** Painting on a ready-made one leaves that alone and starts a paint of one's own. */
function ownPaint(): string {
  const s = useStore.getState();
  const now = paintIn(s.draft, s.paints, toneNow(s));
  if (now && s.paints.some((p) => p.id === now)) return now;
  const from = paintsOf(MODELS[s.model]).find((p) => p.id === now);
  return s.addPaint(from ? `My ${from.name}` : 'Yours', s.draft.keyColors);
}

export function paintKeys(indices: readonly number[], stroke?: string): void {
  const paint = ownPaint();
  useStore.getState().edit((d) => {
    const keyColors = new Map(d.keyColors);
    const tone = toneNow(useStore.getState());
    for (const i of indices) {
      const ink = inkFor(i);
      if (ink) keyColors.set(i, toLevels(tone, ink));
      else keyColors.delete(i);
    }
    const config = d.config.clone();
    config.effect = EFFECT_PER_KEY;
    return { ...d, keyColors, config, paint };
  }, stroke);
}

/** How far each size reaches from the middle of a key, in keys. The first is one key. */
export const BRUSH_SIZES = [0, 1.15, 2.1, 3.2];

/** The keys the brush covers when it's on one. */
export function underBrush({ keys, byIndex }: Layout, index: number, size: number): number[] {
  const at = byIndex.get(index)!;
  const middle = at.x + at.w / 2;
  // Wide keys count by their nearest part, not their middle.
  return keys.filter((k) => k.index === index || Math.hypot(Math.max(0, Math.abs(k.x + k.w / 2 - middle) - (k.w - 1) / 2), k.row - at.row) <= BRUSH_SIZES[size]).map((k) => k.index);
}

/** One key of a drag; the whole drag undoes together. */
export function paintKey(index: number): void {
  const { model, size } = useStore.getState();
  paintKeys(underBrush(MODELS[model], index, size), 'paint');
}

export function pickKey(index: number): void {
  const s = useStore.getState();
  const c = s.draft.keyColors.get(index);
  if (c) s.set({ brush: toScreen(toneNow(s), c), tool: 'brush' });
}
