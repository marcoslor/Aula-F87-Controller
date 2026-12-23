'use client';

import { useMemo, useRef, useState } from 'react';
import { MODELS } from '@/lib/models';
import { paintsOf } from '@/lib/paints';
import { differences, loadDraft, stepName } from '@/state/draft';
import { useStore } from '@/state/store';
import { Icon } from './Icon';
import { EffectPreview } from './Preview';
import { lightingOf } from './selectors';

/**
 * Undo, redo, and everything they can reach. It sits above every section because
 * it covers all of them. Older saves carry on below where undo ends.
 */
export function HistoryMenu() {
  const { past, future, undo, redo, device, matching, removed, draft } = useStore();
  const [open, setOpen] = useState(false);
  const busy = device.status === 'writing' || matching !== null;
  return (
    <div className="history">
      <button type="button" aria-label="Undo" title="Undo" disabled={(!past.length && removed?.then !== draft) || busy} onClick={undo}>
        <Icon name="undo" />
      </button>
      <button type="button" aria-label="Redo" title="Redo" disabled={!future.length || busy} onClick={redo}>
        <Icon name="redo" />
      </button>
      <button type="button" aria-label="History" title="History" popoverTarget="history-menu" disabled={busy}>
        <Icon name="clock" />
      </button>
      <div id="history-menu" className="keyboard-menu history-menu" popover="auto" onToggle={(e) => setOpen(e.newState === 'open')}>
        {open && <Steps />}
      </div>
    </div>
  );
}

function Steps() {
  const { past, draft, future, base, jump, history, goBack, saveProfile, paints, profiles } = useStore();
  const list = useRef<HTMLDivElement>(null);
  const [kept, setKept] = useState<string | null>(null);
  const steps = useMemo(() => {
    const all = [...past, draft, ...[...future].reverse()];
    const named = (id: string) => [...paints, ...paintsOf(MODELS[draft.model]), ...profiles].find((x) => x.id === id)?.name;
    const there = all.findLastIndex((d) => differences(base, d).length === 0);
    return all.map((d, i) => ({ at: i - past.length, name: i ? stepName(all[i - 1], d, named) : 'Where you started', there: i === there })).reverse();
  }, [past, draft, future, base, paints, profiles]);
  const saves = useMemo(() => history.map((h) => ({ ...h, draft: loadDraft(h.data) })), [history]);

  return (
    <>
      <div ref={list} role="group" aria-label="Steps">
        {steps.map((s) => (
          <button key={s.at} type="button" aria-pressed={s.at === 0} data-ahead={s.at > 0 || undefined} onClick={() => jump(s.at)}>
            <span>{s.name}</span>
            {s.there && <small>On your keyboard</small>}
          </button>
        ))}
      </div>
      {saves.length > 0 && (
        <>
          <h2>Saved to your keyboard</h2>
          <div role="group" aria-label="Saved to your keyboard" className="history-saves">
            {saves.map((h, i) => (
              <div key={h.id}>
                <button type="button" onClick={() => goBack(h.id)}>
                  <EffectPreview model={h.draft.model} lighting={lightingOf(h.draft)} seed={i + 70} />
                  <span>
                    {h.name}
                    <small>{when(h.at)}</small>
                  </span>
                </button>
                <button
                  type="button"
                  className="history-keep"
                  aria-label={`Keep ${h.name} as a profile`}
                  title={kept === h.id ? 'Kept in Profiles' : 'Keep as a profile'}
                  disabled={kept === h.id}
                  onClick={() => (saveProfile(h.name, h.data), setKept(h.id))}
                >
                  <Icon name={kept === h.id ? 'tick' : 'plus'} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function when(at: number): string {
  const then = new Date(at);
  const time = then.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return then.toDateString() === new Date().toDateString() ? `Today ${time}` : `${then.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${time}`;
}
