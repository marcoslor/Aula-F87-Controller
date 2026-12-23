'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FN, LAYERS, actionGroups, describe, macroCode, type Action } from '@/lib/actions';
import type { KeyCode } from '@/lib/hid/protocol';
import { MODELS } from '@/lib/models';
import { assign, editConfig, type Draft } from '@/state/draft';
import { useStore } from '@/state/store';
import { keyName } from './Board';
import { useKeyCapture } from './capture';
import { Button, Pick } from './controls';
import { Icon } from './Icon';
import { useTry } from './trying';

const TAP = 3;
const TAP_DEFAULT = 200;
const TAP_TIMES = [0, 100, 140, 200, 260, 300];

export function KeysPanel() {
  const { draft, layer, selection, edit, set, device } = useStore();
  const [query, setQuery] = useState('');
  const model = MODELS[draft.model];
  const groups = useMemo(() => actionGroups(model), [model]);
  const [group, setGroup] = useState(groups[0].id);
  const chips = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** Going to a group, so the ones passed on the way don't count. */
  const going = useRef(false);
  const [listening, setListening] = useState(false);

  const keys = [...selection];
  const codes = new Set(keys.map((k) => draft.layers[layer].get(k) ?? 0));
  const current = codes.size === 1 ? describe([...codes][0], draft.macros, model.strips) : null;
  const factory = keys.every((k) => (draft.layers[layer].get(k) ?? 0) === (model.factory[layer].get(k) ?? 0));
  const noFn = ![...draft.layers[0].values()].includes(FN);
  const anyChanged = [...new Set([...draft.layers[layer].keys(), ...model.factory[layer].keys()])].some(
    (k) => (draft.layers[layer].get(k) ?? 0) !== (model.factory[layer].get(k) ?? 0),
  );

  const does = !current
    ? 'Different actions'
    : !current.code
      ? layer
        ? `Nothing on ${LAYERS[layer].name}`
        : 'Turned off'
      : layer === 0
        ? factory
          ? 'Not changed'
          : `Now ${current.name}`
        : current.name;

  const put = (code: KeyCode | 'factory') =>
    keys.length &&
    edit((d) => {
      const next = assign(d, layer, keys, code);
      // The keyboard ignores the tap layer until it has a time to tell taps from holds.
      return layer === TAP && code && !d.config.tapTime ? editConfig(next, (c) => (c.tapTime = TAP_DEFAULT)) : next;
    });
  const capturing = listening && keys.length > 0;
  useKeyCapture(capturing, (code) => {
    put(code);
    setListening(false);
  });

  const macros = {
    id: 'macros',
    name: 'Macros',
    actions: draft.macros.map((m, i): Action => ({ code: macroCode({ macro: i, mode: 'count', count: 1 }), name: m.name, cap: m.name })),
  };
  const all = [...groups, ...(macros.actions.length ? [macros] : [])];
  const words = query.trim().toLowerCase();
  const shown = all
    .map((g) => ({
      ...g,
      actions: words
        ? g.actions.filter((a) => a.name.toLowerCase().includes(words) || g.name.toLowerCase().includes(words))
        : g.actions,
    }))
    .filter((g) => g.actions.length);

  useEffect(() => {
    const row = chips.current!;
    const chip = row.querySelector<HTMLElement>('[aria-pressed=true]');
    if (!chip) return;
    // Only sideways: the page itself stays where it is.
    const [from, to] = [chip.offsetLeft - row.offsetLeft - 40, chip.offsetLeft - row.offsetLeft + chip.offsetWidth + 40 - row.clientWidth];
    if (row.scrollLeft > from) row.scrollTo({ left: from });
    else if (row.scrollLeft < to) row.scrollTo({ left: to });
  }, [group]);

  const goTo = (id: string) => {
    setGroup(id);
    setQuery('');
    going.current = true;
    // After the search has let go of the list.
    requestAnimationFrame(() => document.getElementById(`actions-${id}`)?.scrollIntoView({ block: 'start' }));
  };
  const spy = () => {
    const el = list.current!;
    if (going.current || words) return;
    const top = el.getBoundingClientRect().top;
    const seen = [...el.children].findLast((g) => g.getBoundingClientRect().top <= top + 24);
    if (seen?.id) setGroup(seen.id.slice('actions-'.length));
  };
  const mine = () => (going.current = false);

  const { tapTime } = draft.config;
  const times = TAP_TIMES.includes(tapTime) ? TAP_TIMES : [...TAP_TIMES, tapTime].sort((a, b) => a - b);

  return (
    <div className="panel">
      <div className="panel-head">
        <Pick label="Layer" value={layer} options={LAYERS} onChange={(id) => set({ layer: id })} />
        {layer === TAP && (
          <div className="tap">
            <em>Tap if under</em>
            <Pick
              label="Longest tap"
              value={tapTime}
              options={times.map((t) => ({ id: t, name: t ? String(t) : 'Off' }))}
              onChange={(t) => edit((d) => editConfig(d, (c) => (c.tapTime = t)))}
            />
            <em>ms</em>
          </div>
        )}
        <label className="search">
          <Icon name="search" size={18} />
          <input type="search" placeholder="Search actions" aria-label="Search actions" value={query} onChange={(e) => (mine(), setGroup(all[0].id), setQuery(e.target.value))} />
        </label>
      </div>

      <div className="keys">
        <section className="assign" aria-label="Selected key">
          <p className="assign-now" aria-live="polite">
            {keys.length ? (
              <>
                <strong>{keys.length === 1 ? keyName(draft.model, keys[0]) : `${keys.length} keys`}</strong>
                <span>{does}</span>
              </>
            ) : (
              <>
                <strong>Pick a key</strong>
                <span>{layer ? LAYERS[layer].hint : 'Drag across keys for several'}</span>
              </>
            )}
          </p>
          {keys.length > 0 ? (
            <div className="buttons">
              <Button main on={capturing} onClick={() => setListening(!listening)}>
                {capturing ? 'Press it now' : 'Press a key to assign'}
              </Button>
              <Button disabled={codes.has(0) && codes.size === 1} onClick={() => put(0)}>
                Turn off
              </Button>
              <Button disabled={factory} onClick={() => put('factory')}>
                Reset
              </Button>
            </div>
          ) : (
            anyChanged && <Button onClick={() => edit((d) => ({ ...d, layers: d.layers.map((l, i) => (i === layer ? model.factory[i] : l)) }))}>Reset every {LAYERS[layer].name} key</Button>
          )}
          {device.unread.includes('key assignments') && (
            <p className="note">The keyboard didn’t report its keys, so this shows what the browser last wrote.</p>
          )}
          {noFn && <p className="note">No key is set to Fn, so none of the Fn shortcuts will work.</p>}
          {layer === TAP && !tapTime && draft.layers[TAP].size > 0 && (
            <p className="note">Taps are off on this keyboard. Choose a time above to use this layer.</p>
          )}
        </section>

        <section className="catalogue" aria-label="Actions" data-off={!keys.length || undefined}>
          <div ref={chips} className="chips" role="group" aria-label="Go to">
            {all.map((g) => (
              <button key={g.id} type="button" aria-pressed={!words && g.id === group} onClick={() => goTo(g.id)}>
                {g.name}
              </button>
            ))}
          </div>
          <div ref={list} className="catalogue-list scroll" onScroll={spy} onWheel={mine} onPointerDown={mine} onKeyDown={mine}>
            {shown.map((g) => (
              <div key={g.id} id={`actions-${g.id}`} className="action-group">
                <h2>{g.name}</h2>
                <div className="actions">
                  {g.actions.map((a) => (
                    <ActionButton
                      key={`${a.code}-${a.name}`}
                      name={a.name}
                      disabled={!keys.length}
                      on={keys.length > 0 && codes.size === 1 && codes.has(a.code)}
                      onClick={() => put(a.code)}
                      onTry={() => assign(draft, layer, keys, a.code)}
                    />
                  ))}
                </div>
              </div>
            ))}
            {!shown.length && <p className="note">Nothing matches “{query}”. For a plain key or combination, use “Press a key to assign”.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}

/** Pointed at, it shows on the keys that are picked. */
function ActionButton({ name, disabled, on, onClick, onTry }: { name: string; disabled: boolean; on: boolean; onClick: () => void; onTry: () => Draft }) {
  const { stop, ...hover } = useTry(disabled ? undefined : onTry);
  return (
    <button type="button" disabled={disabled} aria-pressed={on} onClick={() => (stop(), onClick())} {...hover}>
      {name}
    </button>
  );
}
