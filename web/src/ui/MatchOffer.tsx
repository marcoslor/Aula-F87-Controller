'use client';

import { useStore } from '@/state/store';
import { Button } from './controls';
import { Icon } from './Icon';

/** Someone chose a colour here, so they are about to compare it with their keyboard. */
export function colorTried(): void {
  const { matchHint, set } = useStore.getState();
  if (matchHint === 'new') set({ matchHint: 'tried' });
}

/** The way to Colour match from wherever colours are chosen. It says what it's for once, after the first colour. */
export function MatchOffer() {
  const { matchHint, calibrations, device, startMatching, set } = useStore();
  if (device.status !== 'ready' && device.status !== 'writing') return null;
  const hint = matchHint === 'tried' && !calibrations.length;
  return (
    <div className="offer" data-hint={hint || undefined}>
      {hint && <p role="status">Looks different on your keyboard?</p>}
      <Button main={hint} disabled={device.status === 'writing'} onClick={() => void startMatching()}>
        Colour match
      </Button>
      {hint && (
        <button type="button" className="offer-close" aria-label="Don’t suggest this again" title="Don’t suggest this again" onClick={() => set({ matchHint: 'done' })}>
          <Icon name="close" size={16} />
        </button>
      )}
    </div>
  );
}
