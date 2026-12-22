'use client';

import { useSyncExternalStore } from 'react';

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', notify);
      return () => m.removeEventListener('change', notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The person asked their system for less motion. */
export const useCalm = () => useMedia('(prefers-reduced-motion: reduce)');

export const useNarrow = () => useMedia('(max-width: 860px)');
