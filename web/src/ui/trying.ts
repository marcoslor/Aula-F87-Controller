import { useEffect, useRef } from 'react';
import type { Draft } from '@/state/draft';
import { useStore } from '@/state/store';

/** Long enough that crossing something on the way elsewhere doesn't set it off. */
const SETTLE_MS = 90;

/** Plays something on the board for as long as the pointer rests on it. Nothing is changed. */
export function useTry(make: (() => Draft) | undefined) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mine = useRef<Draft | null>(null);
  const stop = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const { trying, set } = useStore.getState();
    if (mine.current && trying === mine.current) set({ trying: null });
    mine.current = null;
  };
  useEffect(() => stop, []);
  if (!make) return { stop };
  return {
    stop,
    // Not on enter: that also fires when the page moves under a resting pointer.
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType !== 'mouse' || timer.current || mine.current) return;
      timer.current = setTimeout(() => {
        timer.current = undefined;
        mine.current = make();
        useStore.getState().set({ trying: mine.current });
      }, SETTLE_MS);
    },
    onPointerLeave: stop,
  };
}
