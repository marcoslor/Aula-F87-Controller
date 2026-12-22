'use client';

import { useEffect, useEffectEvent } from 'react';
import { usageOf } from '@/lib/actions';
import { MACRO_MAX_DELAY, clamp, type MacroEvent } from '@/lib/hid/protocol';
import { useStore } from '@/state/store';

/** Records real key presses into the current macro while active. */
export function useRecorder(active: boolean, timing: 'real' | 'even') {
  const keepPauses = useEffectEvent(() => timing === 'real');

  useEffect(() => {
    if (!active) return;
    let last = 0;
    const on = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const code = usageOf(e.code);
      if (code === null || e.repeat) return;
      const now = performance.now();
      // A step's delay is the wait after it, known only once the next one comes.
      const wait = last && keepPauses() ? clamp(Math.round(now - last), 1, MACRO_MAX_DELAY) : null;
      last = now;
      const step: MacroEvent = { type: 'key', code, delay: 20, ...(e.type === 'keyup' ? { release: true } : {}) };
      const { macro: id, edit } = useStore.getState();
      edit((d) => {
        const macros = d.macros.map((m, i) => {
          if (i !== id) return m;
          const before = m.events.map((x, j) => (wait !== null && j === m.events.length - 1 ? { ...x, delay: wait } : x));
          return { ...m, events: [...before, step] };
        });
        return { ...d, macros };
      }, 'record');
    };
    window.addEventListener('keydown', on, true);
    window.addEventListener('keyup', on, true);
    return () => {
      window.removeEventListener('keydown', on, true);
      window.removeEventListener('keyup', on, true);
      useStore.getState().endStroke();
    };
  }, [active]);
}
