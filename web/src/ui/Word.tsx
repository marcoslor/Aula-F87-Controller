'use client';

import type { ReactNode } from 'react';
import type { Draft } from '@/state/draft';
import { useTry } from './trying';

interface WordProps {
  name: string;
  on: boolean;
  onClick: () => void;
  onTry?: () => Draft;
  children: ReactNode;
}

/**
 * Something to choose, as its name in letters made of its own light. Pointed at,
 * it plays on the board. The light is a tiny picture behind, seen through the letters.
 */
export function Word({ name, on, onClick, onTry, children }: WordProps) {
  const { stop, ...hover } = useTry(onTry);
  return (
    <button type="button" className="word" aria-pressed={on} onClick={() => (stop(), onClick())} {...hover}>
      {children}
      <span>{name}</span>
    </button>
  );
}
