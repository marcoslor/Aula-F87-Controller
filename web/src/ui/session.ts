'use client';

import { useEffect } from 'react';
import { isModelId } from '@/lib/models';
import { hidSupported, useStore } from '@/state/store';

/** What every interface needs once: saved state, the keyboard link and the shortcuts. */
export function useSession(): void {
  useEffect(() => {
    void useStore.persist.rehydrate();
    // Pages about one keyboard link here with its name. Used once, so it doesn't undo a later choice.
    const asked = new URLSearchParams(location.search).get('keyboard');
    if (isModelId(asked)) useStore.getState().useModel(asked);
    if (asked) history.replaceState(history.state, '', location.pathname);
    void useStore.getState().reconnect();
    if (!hidSupported()) return;
    const gone = (e: HIDConnectionEvent) => {
      const s = useStore.getState();
      s.disconnected(e.device);
      // Off Bluetooth, it may be on the dongle again.
      void s.reconnect();
    };
    const back = (e: HIDConnectionEvent) => void useStore.getState().reconnect(e.device);
    navigator.hid.addEventListener('disconnect', gone);
    navigator.hid.addEventListener('connect', back);
    // In case the keyboard changed while nobody was listening.
    const seen = () => document.visibilityState === 'visible' && void useStore.getState().refresh();
    document.addEventListener('visibilitychange', seen);
    return () => {
      navigator.hid.removeEventListener('disconnect', gone);
      navigator.hid.removeEventListener('connect', back);
      document.removeEventListener('visibilitychange', seen);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const s = useStore.getState();
      if (s.matching) return;
      const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range';
      if (e.code === 'KeyS') {
        e.preventDefault();
        void s.write();
      } else if (e.code === 'KeyZ' && !typing) {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
