'use client';

import { useEffect, useMemo } from 'react';
import { differences, summary } from '@/state/draft';
import { useStore } from '@/state/store';
import { useNarrow } from './hooks';
import { Icon } from './Icon';

/**
 * What changed, and what to do about it. With nothing to save there is no bar.
 */
export function SaveBar() {
  const { base, draft, device, notice, matching, discard, write, giveUp, set } = useStore();
  // While matching, what's on the keyboard is only borrowed.
  const changed = useMemo(() => (matching ? [] : differences(base, draft)), [base, draft, matching]);
  const saving = device.status === 'writing';
  const reading = device.status === 'connecting';
  const asleep = notice?.kind === 'asleep';
  const failed = notice?.kind === 'error';
  const saved = notice?.kind === 'done' && !changed.length;
  const narrow = useNarrow();

  useEffect(() => {
    if (notice?.kind !== 'done') return;
    const t = setTimeout(() => set({ notice: null }), 2600);
    return () => clearTimeout(t);
  }, [notice, set]);

  if (!changed.length && !asleep && !failed && !saved) return null;

  return (
    <div className="save-bar" data-kind={notice?.kind}>
      {(asleep || failed || saved) && <p role={saved ? 'status' : 'alert'}>{notice.text}</p>}
      {asleep && (
        <button type="button" className="save-link" onClick={giveUp}>
          Stop
        </button>
      )}
      {failed && (
        <div className="icons">
          <button type="button" aria-label="Dismiss" title="Dismiss" onClick={() => set({ notice: null })}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      {changed.length > 0 && !asleep && (
        <>
          {!failed && (
            <>
              <p className="save-what">{summary(changed)}</p>
              <button type="button" className="save-link" onClick={discard} disabled={saving || reading}>
                Discard
              </button>
            </>
          )}
          <button
            type="button"
            className="save-button"
            title="Save to your keyboard"
            disabled={saving || reading}
            data-busy={saving || undefined}
            style={{ '--progress': device.progress } as React.CSSProperties}
            onClick={() => void write()}
          >
            <Icon name="disk" />
            <span>{saving ? 'Saving…' : device.status === 'none' && !narrow ? 'Connect and save' : 'Save'}</span>
          </button>
        </>
      )}
    </div>
  );
}
