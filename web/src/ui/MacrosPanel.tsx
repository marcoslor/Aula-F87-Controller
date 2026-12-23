'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { LAYERS, macroCode, parseMacroCode, type LayerId, type MacroMode } from '@/lib/actions';
import { MACRO_MAX_DELAY, MACRO_MAX_SIZE, MACRO_NAME_CHARS, clamp, macrosSize, type Macro, type MacroEvent } from '@/lib/hid/protocol';
import { barsOf } from '@/lib/macro-bars';
import { typeText } from '@/lib/macro-text';
import type { ModelId } from '@/lib/models';
import { assign, type Draft } from '@/state/draft';
import { useStore } from '@/state/store';
import { keyName } from './Board';
import { Button, Pick } from './controls';
import { Icon } from './Icon';
import { MenuButton, OwnTabs, RemovedNote } from './Owned';
import { useRecorder } from './recorder';

const pair = (type: 'key' | 'button', code: number): MacroEvent[] => [
  { type, code, delay: 20 },
  { type, code, release: true, delay: 20 },
];

/** Below this, how full the memory is doesn't matter to anyone. */
const NEARLY_FULL = 0.75;

export function MacrosPanel() {
  const { draft, macro: id, set, edit, deleteMacro } = useStore();
  const [recording, setRecording] = useState(false);
  const [timing, setTiming] = useState<'real' | 'even'>('real');
  const [text, setText] = useState('');
  const typing = useRef<HTMLInputElement>(null);
  const macro = draft.macros[id] as Macro | undefined;
  const full = macrosSize(draft.macros) / MACRO_MAX_SIZE;

  const change = (i: number, patch: Partial<Macro>, stroke?: string) => edit((d) => ({ ...d, macros: d.macros.map((m, j) => (j === i ? { ...m, ...patch } : m)) }), stroke);
  const append = (events: MacroEvent[]) => macro && change(id, { events: [...macro.events, ...events] });
  const add = (from?: Macro) => {
    edit((d) => ({ ...d, macros: [...d.macros, from ?? { name: `Macro ${d.macros.length + 1}`, events: [] }] }));
    set({ macro: draft.macros.length });
    setRecording(false);
  };

  useRecorder(recording && Boolean(macro), timing);

  if (!macro) {
    return (
      <div className="panel">
        <div className="panel-head">
          <RemovedNote />
        </div>
        <section className="welcome">
          <h2>Keys, clicks and pauses, played back from a single press.</h2>
          <div className="buttons">
            <Button main onClick={() => (add(), setRecording(true))}>
              <Icon name="record" size={16} />
              Record a macro
            </Button>
            <Button onClick={() => (add(), requestAnimationFrame(() => typing.current?.focus()))}>Type out some text</Button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <OwnTabs
          label="Macros"
          value={id}
          items={draft.macros.map((m, i) => ({ id: i, name: m.name }))}
          longest={MACRO_NAME_CHARS}
          menu={(i) => [
            {
              name: 'Duplicate',
              icon: 'plus',
              onClick: () => add({ ...draft.macros[i], name: `${draft.macros[i].name} copy`.slice(0, MACRO_NAME_CHARS) }),
            },
          ]}
          onPick={(i) => (set({ macro: i }), setRecording(false))}
          onName={(i, name) => change(i, { name })}
          onDelete={(i) => (setRecording(false), deleteMacro(i))}
        />
        <Button onClick={() => add()}>
          <Icon name="plus" size={16} /> New
        </Button>
        {full >= NEARLY_FULL && (
          <p className="gauge" role="status">
            {full > 1 ? 'Too much for the keyboard’s memory' : `Macro memory ${Math.round(full * 100)}% full`}
          </p>
        )}
        <RemovedNote />
      </div>

      <div className="macro">
        <section className="macro-edit" aria-label="Steps">
          <div className="macro-bar">
            <Button main on={recording} onClick={() => setRecording(!recording)}>
              <Icon name="record" size={16} />
              {recording ? 'Stop' : 'Record'}
            </Button>
            <span title="Off, every step waits 20 ms">
              <Button on={timing === 'real'} onClick={() => setTiming(timing === 'real' ? 'even' : 'real')}>
                Keep pauses
              </Button>
            </span>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                append(typeText(text));
                setText('');
              }}
            >
              <input ref={typing} className="field" placeholder="Text to type out" aria-label="Text to type out" value={text} onChange={(e) => setText(e.target.value)} />
              <Button type="submit" disabled={!text}>
                Add
              </Button>
            </form>
            <MenuButton
              items={[
                { name: 'Left click', onClick: () => append(pair('button', 1)) },
                { name: 'Right click', onClick: () => append(pair('button', 2)) },
                { name: 'Scroll up', onClick: () => append([{ type: 'wheel', code: 1, delay: 20 }]) },
                { name: 'Scroll down', onClick: () => append([{ type: 'wheel', code: -1, delay: 20 }]) },
              ]}
            >
              Mouse
            </MenuButton>
          </div>
          {macro.events.length ? (
            <Track key={id} events={macro.events} live={recording} onChange={(events, stroke) => change(id, { events }, stroke)} />
          ) : (
            <p className="macro-empty">{recording ? 'Type now' : 'Nothing in it yet'}</p>
          )}
        </section>
        <Trigger key={id} id={id} />
      </div>
    </div>
  );
}

/** Wide enough for the name in the bar's own letters. */
const roomFor = (name: string) => 26 + name.length * 9.5;
const LANE = 44;

/** Every press as a bar, as long as it was held. A chosen one shows its waits below. */
function Track({ events, live, onChange }: { events: readonly MacroEvent[]; live: boolean; onChange: (e: MacroEvent[], stroke?: string) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const { bars, lanes, width } = useMemo(() => barsOf(events, roomFor), [events]);
  const box = useRef<HTMLDivElement>(null);
  const picked = bars.find((b) => b.from === open);
  const long = events.reduce((n, e) => n + e.delay, 0) / 1000;

  // Follows what is being typed.
  useEffect(() => {
    if (live) box.current!.scrollLeft = box.current!.scrollWidth;
  }, [live, events]);

  const wait = (i: number, delay: number) => onChange(events.map((e, j) => (j === i ? { ...e, delay } : e)), `wait-${i}`);
  const remove = () => {
    if (!picked) return;
    onChange(events.filter((_, i) => i !== picked.from && i !== picked.to));
    setOpen(null);
  };

  return (
    <>
      <div
        ref={box}
        className="track scroll"
        role="group"
        aria-label="Presses"
        onKeyDown={(e) => (e.key === 'Delete' || e.key === 'Backspace') && remove()}
      >
        <div style={{ width, height: lanes * LANE }}>
          {bars.map((b) => (
            <button
              key={b.from}
              type="button"
              aria-pressed={b.from === open}
              style={{ left: b.x, width: b.width, top: b.lane * LANE }}
              onClick={() => setOpen(b.from === open ? null : b.from)}
            >
              {b.name}
            </button>
          ))}
        </div>
      </div>
      <div className="waits">
        {picked ? (
          <>
            <strong>{picked.name}</strong>
            <Wait label={picked.to === null ? 'then wait' : picked.to === picked.from + 1 ? 'held for' : 'next step after'} value={events[picked.from].delay} onChange={(ms) => wait(picked.from, ms)} />
            {picked.to !== null && <Wait label="then wait" value={events[picked.to].delay} onChange={(ms) => wait(picked.to!, ms)} />}
            <Button onClick={remove}>
              <Icon name="bin" size={18} />
              Remove
            </Button>
          </>
        ) : (
          <>
            <span>
              {bars.length} {bars.length === 1 ? 'step' : 'steps'}, {long < 10 ? long.toFixed(1) : Math.round(long)} seconds
            </span>
            {!live && <Button onClick={() => onChange([])}>Clear</Button>}
          </>
        )}
      </div>
    </>
  );
}

function Wait({ label, value, onChange }: { label: string; value: number; onChange: (ms: number) => void }) {
  return (
    <label>
      {label}
      <input className="field" type="number" min={0} max={MACRO_MAX_DELAY} value={value} onChange={(e) => onChange(clamp(Number(e.target.value) || 0, 0, MACRO_MAX_DELAY))} />
      ms
    </label>
  );
}

const REPEAT: { id: MacroMode; name: string; hint: string }[] = [
  { id: 'count', name: 'Set times', hint: 'Plays, then stops' },
  { id: 'hold', name: 'While held', hint: 'Repeats until you let go' },
  { id: 'toggle', name: 'Until any key', hint: 'Repeats until you press any key' },
];

const nameOf = (model: ModelId, layer: LayerId, key: number) => (layer ? `${LAYERS[layer].name} + ${keyName(model, key)}` : keyName(model, key));

/** Which keys play it, and for how long. */
function Trigger({ id }: { id: number }) {
  const { draft, selection, layer, set, edit } = useStore();
  const keys = [...selection];
  const places = draft.layers.flatMap((l, li) =>
    [...l].flatMap(([key, code]) => {
      const plays = parseMacroCode(code);
      return plays?.macro === id ? [{ key, layer: li as LayerId, plays }] : [];
    }),
  );
  // Keys that play it already know how often. Before there are any, it's kept here.
  const [first, setFirst] = useState<{ mode: MacroMode; count: number }>({ mode: 'count', count: 1 });
  const { mode, count } = places[0]?.plays ?? first;

  const repeat = (next: { mode: MacroMode; count: number }) => {
    setFirst(next);
    if (!places.length) return;
    const code = macroCode({ macro: id, ...next });
    edit((d) => places.reduce<Draft>((all, p) => assign(all, p.layer, [p.key], code), d), `repeat-${id}`);
  };

  return (
    <section className="trigger scroll" aria-label="Where it plays">
      <div className="places">
        <h2>Plays from</h2>
        {places.map((p) => (
          <button key={`${p.layer}-${p.key}`} type="button" className="chip" aria-label={`Take it off ${nameOf(draft.model, p.layer, p.key)}`} title="Take it off this key" onClick={() => edit((d) => assign(d, p.layer, [p.key], 'factory'))}>
            {nameOf(draft.model, p.layer, p.key)}
            <Icon name="close" size={14} />
          </button>
        ))}
      </div>
      <div className="put">
        <Pick label="Layer" value={layer} options={LAYERS} onChange={(l) => set({ layer: l })} />
        <Button main disabled={!keys.length} onClick={() => (edit((d) => assign(d, layer, keys, macroCode({ macro: id, mode, count }))), set({ selection: new Set() }))}>
          {keys.length === 0 ? 'Pick a key above' : keys.length === 1 ? `Put on ${nameOf(draft.model, layer, keys[0])}` : `Put on ${keys.length} keys`}
        </Button>
      </div>
      <h2>Repeats</h2>
      <div className="repeat">
        <Pick label="Repeats" value={mode} options={REPEAT} onChange={(m) => repeat({ mode: m, count })} />
        {mode === 'count' && (
          <input className="field" aria-label="How many times" type="number" min={1} max={255} value={count} onChange={(e) => repeat({ mode, count: clamp(Number(e.target.value) || 1, 1, 255) })} />
        )}
      </div>
    </section>
  );
}
