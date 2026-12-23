import { useMemo } from 'react';
import type { ModelId } from '@/lib/models';
import { SCENES } from '@/lib/scenes';
import type { Tone } from '@/lib/tone';
import { loadDraft, lookOf, sceneDraft, type Draft } from '@/state/draft';
import { useStore } from '@/state/store';
import { useTone } from './tone';

export interface AnyScene {
  id: string;
  name: string;
  draft: Draft;
  /** What it looks like, to compare with what's on the board. */
  look: string;
}

const ready = new WeakMap<Tone, Partial<Record<ModelId, AnyScene[]>>>();
function readyMade(tone: Tone, model: ModelId): AnyScene[] {
  const kept = ready.get(tone) ?? {};
  ready.set(tone, kept);
  return (kept[model] ??= SCENES.map((s) => {
    const draft = sceneDraft(s, tone, model);
    return { id: s.id, name: s.name, draft, look: lookOf(draft) };
  }));
}

/** Every scene there is: people's own, and the ready-made on the switches in use. */
export function useScenes(): { own: AnyScene[]; made: AnyScene[] } {
  const looks = useStore((s) => s.looks);
  const model = useStore((s) => s.model);
  const tone = useTone();
  const own = useMemo(
    () =>
      looks.map((l) => {
        const draft = loadDraft(l.data);
        return { id: l.id, name: l.name || 'Unnamed', draft, look: lookOf(draft) };
      }),
    [looks],
  );
  return { own, made: readyMade(tone, model) };
}
