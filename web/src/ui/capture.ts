'use client';

import { useEffect, useEffectEvent } from 'react';
import { MODS, comboCode, usageOf } from '@/lib/actions';
import type { KeyCode } from '@/lib/hid/protocol';

/**
 * While `active`, the next key or combination pressed is reported instead of
 * doing what it normally does. A modifier counts once it is released alone.
 */
export function useKeyCapture(active: boolean, onCapture: (code: KeyCode) => void): void {
  const report = useEffectEvent(onCapture);
  useEffect(() => {
    if (!active) return;
    let mods = 0;
    const bitOf = (code: string) => MODS.find((m) => m.code === code)?.bit ?? 0;
    const down = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const bit = bitOf(e.code);
      if (bit) {
        mods |= bit;
        return;
      }
      const usage = usageOf(e.code);
      if (usage !== null && !e.repeat) report(comboCode(mods, usage));
    };
    const up = (e: KeyboardEvent) => {
      const bit = bitOf(e.code);
      if (!bit || !(mods & bit)) return;
      report(comboCode(mods, 0));
      mods = 0;
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, [active]);
}
