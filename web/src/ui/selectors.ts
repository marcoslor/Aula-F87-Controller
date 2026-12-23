import { describe, type LayerId } from '@/lib/actions';
import type { Lighting } from '@/lib/effects';
import { COLORFUL, EFFECT_OFF, EFFECT_PER_KEY } from '@/lib/hid/protocol';
import { MODELS } from '@/lib/models';
import type { CapLabel } from '@/scene/legends';
import type { Draft } from '@/state/draft';

/** What the LEDs do for a given effect in this draft. */
export function lightingOf(d: Draft, effect = d.config.effect): Lighting {
  const { levels } = MODELS[d.model];
  if (effect === EFFECT_OFF || effect === EFFECT_PER_KEY || effect > 20) {
    return { effect, params: { brightness: d.config.paintBrightness, speed: 2, slot: 0 }, color: [255, 255, 255], keyColors: d.keyColors, levels };
  }
  const params = d.config.effectParams(effect);
  return {
    effect,
    params,
    color: params.slot === COLORFUL ? [255, 255, 255] : d.palette.get(effect, params.slot),
    keyColors: d.keyColors,
    levels,
  };
}

/**
 * Legends for the keycaps while editing a layer. On the base layer only changed
 * keys get a new one; on the others every key shows what it does there.
 */
export function layerLabels(d: Draft, layer: LayerId): Map<number, CapLabel> {
  const out = new Map<number, CapLabel>();
  const { keys, factory, strips } = MODELS[d.model];
  for (const k of keys) {
    const code = d.layers[layer].get(k.index) ?? 0;
    const changed = code !== (factory[layer].get(k.index) ?? 0);
    if (layer === 0 && !changed) continue;
    out.set(k.index, { text: describe(code, d.macros, strips).cap || '–', blank: code === 0 && !changed, changed });
  }
  return out;
}
