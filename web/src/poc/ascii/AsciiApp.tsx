'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { LAYERS, describe, type LayerId } from '@/lib/actions';
import { COLORWAYS } from '@/lib/colorways';
import { effectInfo } from '@/lib/effects';
import { COLORFUL, EFFECT_PER_KEY } from '@/lib/hid/protocol';
import { MODELS } from '@/lib/models';
import { assign, editConfig, type Draft } from '@/state/draft';
import { useStore } from '@/state/store';
import { useCalm } from '@/ui/hooks';
import { lightingOf } from '@/ui/selectors';
import { useSession } from '@/ui/session';
import { rgbToHex } from '@/ui/color';
import { AsciiBoard } from './board';
import { ascii, assignmentLine, diff, nameKeys, nameOf, read, sleepText, type Command, type Suggestion } from './command';

/** This one only draws the F87 Pro. */
const { keys: KEYS, byCode: KEY_BY_CODE, byIndex: KEY_BY_INDEX, factory: FACTORY_LAYERS } = MODELS.f87pro;

const RULE = '-'.repeat(400);

export function AsciiApp() {
  useSession();
  useEffect(() => useStore.getState().useModel('f87pro'), []);
  const { draft, base, device, notice, edit, set } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [line, setLine] = useState('');
  const [active, setActive] = useState(-1);
  const [view, setView] = useState<LayerId>(0);
  const [said, setSaid] = useState('type a command, or click a key to start one');
  const [history, setHistory] = useState<string[]>([]);
  const [back, setBack] = useState(-1);
  const [hover, setHover] = useState<number | null>(null);

  const reading = useMemo(() => read(line, draft), [line, draft]);
  const list = reading.suggestions;
  const chosen = list[active] ? read(list[active].text, draft) : reading;
  // The board shows the result before Enter, whether typed or only pointed at.
  const preview = useMemo(() => chosen.command?.edit?.(draft) ?? draft, [chosen.command, draft]);
  const layer = chosen.layer ?? view;
  // Once keys have a color, seeing it matters more than seeing which they are.
  const marked = useMemo(() => new Set(chosen.command && chosen.layer === null ? [] : chosen.keys), [chosen]);

  const type = (text: string) => {
    setLine(text);
    setActive(-1);
  };

  const run = (command: Command, text: string) => {
    const s = useStore.getState();
    if (command.edit) edit(command.edit);
    else if (command.verb === 'write') void (s.device.status === 'ready' ? s.write() : s.connect());
    else if (command.verb) void s[command.verb]();
    const linked = s.device.status === 'ready';
    setSaid(command.verb === 'write' && !linked ? 'choose your keyboard first, then write again' : `ok. ${command.edit ? command.says : command.verb}`);
    setHistory((h) => [text, ...h.filter((x) => x !== text)].slice(0, 50));
    setBack(-1);
    type('');
  };

  const choose = (s: Suggestion) => {
    const r = read(s.text, draft);
    if (!s.open && r.command) run(r.command, s.text);
    else type(s.text);
    input.current?.focus();
  };

  const submit = () => {
    if (active >= 0 && list[active]) return choose(list[active]);
    if (reading.command) return run(reading.command, line.trim());
    if (line && list[0] && !reading.problem) type(list[0].text);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (e.key === 'ArrowUp' && active < 0) {
        const next = Math.min(history.length - 1, back + 1);
        if (history[next]) {
          setBack(next);
          setLine(history[next]);
        }
      } else setActive(Math.max(-1, Math.min(list.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Tab' && line && list.length) {
      e.preventDefault();
      type((list[active] ?? list[0]).text);
    } else if (e.key === 'Escape') {
      type('');
      set({ notice: null });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  };

  // Typing anywhere goes to the prompt.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return;
      if (e.key.length === 1) input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** Clicking keys writes the line for you. */
  const pick = (index: number, add: boolean) => {
    const key = nameOf(KEY_BY_INDEX.get(index)!);
    const waiting = /^(.* =) *$/.exec(line);
    if (waiting) type(`${waiting[1]} ${key}`);
    else {
      const onlyKeys = reading.keys.length > 0 && !reading.command && !line.includes('=');
      const keys = new Set(add && onlyKeys ? reading.keys : []);
      if (add && keys.has(index)) keys.delete(index);
      else keys.add(index);
      const prefix = view ? `${LAYERS[view].name.toLowerCase()}+` : '';
      type(keys.size ? `${prefix}${nameKeys(keys)} ` : '');
    }
    input.current?.focus();
  };

  const word = notice?.text ?? reading.problem ?? (chosen.command && line ? chosen.command.says : said);
  const bad = notice?.kind === 'error' || Boolean(reading.problem);

  return (
    <div className="asc">
      <header className="asc-top">
        <h1>aula f87 pro</h1>
        <div role="group" aria-label="Layer shown on the keys" className="asc-layers">
          {LAYERS.map((l) => (
            <button key={l.id} type="button" aria-pressed={layer === l.id} title={l.hint} onClick={() => setView(l.id)}>
              {layer === l.id ? `[${l.name.toLowerCase()}]` : ` ${l.name.toLowerCase()} `}
            </button>
          ))}
        </div>
        <p className="asc-hover" aria-hidden>
          {hover !== null && assignmentLine(preview, layer, hover, preview.layers[layer].get(hover) ?? 0)}
        </p>
        <Link device={device} />
      </header>

      <Board draft={preview} layer={layer} marked={marked} onPick={pick} onHover={setHover} />

      <form
        className="asc-prompt"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label htmlFor="asc-line">&gt;</label>
        <div className="asc-line">
          <input
            id="asc-line"
            ref={input}
            autoFocus
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            role="combobox"
            aria-label="Command"
            aria-expanded={list.length > 0}
            aria-controls="asc-list"
            aria-activedescendant={active >= 0 ? `asc-${active}` : undefined}
            value={line}
            onChange={(e) => type(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <span className="asc-ghost" aria-hidden>
            <i>{line}</i>
            {list[active]?.text.startsWith(line) ? list[active].text.slice(line.length) : line && list[0]?.text.startsWith(line) ? list[0].text.slice(line.length) : ''}
          </span>
        </div>
        <p role="status" data-bad={bad || undefined}>
          {ascii(word)}
        </p>
      </form>

      <div className="asc-cols">
        <section aria-label="Suggestions">
          <Rule>{line ? 'complete' : 'try'}</Rule>
          <ul id="asc-list" role="listbox" aria-label="Suggestions" onPointerLeave={() => setActive(-1)}>
            {list.map((s, i) => (
              <li
                key={s.text}
                id={`asc-${i}`}
                role="option"
                aria-selected={i === active}
                ref={(el) => {
                  if (i === active) el?.scrollIntoView({ block: 'nearest' });
                }}
                onPointerMove={() => i !== active && setActive(i)}
                onClick={() => choose(s)}
              >
                <b>{i === active ? '>' : ' '}</b>
                {s.color && <em style={{ color: rgbToHex(s.color) }}>###</em>}
                <span>{s.text}</span>
                <small>{s.hint}</small>
              </li>
            ))}
          </ul>
        </section>
        <Settings draft={preview} type={(t) => (type(t), input.current?.focus())} />
        <Unsaved base={base} draft={preview} />
      </div>
    </div>
  );
}

function Rule({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="asc-rule">
      <span aria-hidden>--</span> {children} <span aria-hidden>{RULE}</span>
    </h2>
  );
}

function Link({ device }: { device: ReturnType<typeof useStore.getState>['device'] }) {
  const connect = useStore((s) => s.connect);
  if (device.status === 'none') {
    return (
      <button type="button" className="asc-link" onClick={() => void connect()}>
        [ connect keyboard ]
      </button>
    );
  }
  const done = Math.round(device.progress * 10);
  if (device.status !== 'ready') {
    return (
      <p className="asc-link" role="status">
        {device.status === 'writing' ? 'writing' : 'reading'} [{'#'.repeat(done)}
        {'.'.repeat(10 - done)}]
      </p>
    );
  }
  const cells = Math.round((device.battery ?? 0) / 10);
  return (
    <p className="asc-link" role="status">
      {{ wired: 'usb cable', wireless: '2.4 ghz', bluetooth: 'bluetooth' }[device.link ?? 'wireless']}
      {device.battery !== null && ` [${'#'.repeat(cells)}${'.'.repeat(10 - cells)}] ${device.battery}%`}
    </p>
  );
}

// ── The board ───────────────────────────────────────────────────────────────

function Board({
  draft,
  layer,
  marked,
  onPick,
  onHover,
}: {
  draft: Draft;
  layer: LayerId;
  marked: ReadonlySet<number>;
  onPick: (index: number, add: boolean) => void;
  onHover: (index: number | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const board = useRef<AsciiBoard | null>(null);
  const handlers = useRef({ onPick, onHover });
  const calm = useCalm();
  const colorway = COLORWAYS[useStore((s) => s.colorway)];

  useEffect(() => {
    handlers.current = { onPick, onHover };
  });

  useEffect(() => {
    const b = new AsciiBoard(
      canvas.current!,
      {
        onKey: (i, add) => handlers.current.onPick(i, add),
        onDrag: (i) => handlers.current.onPick(i, true),
        onHover: (i) => handlers.current.onHover(i),
      },
      calm,
    );
    board.current = b;
    const font = getComputedStyle(canvas.current!).fontFamily;
    void document.fonts.load(`600 12px ${font}`).then(() => board.current === b && b.setFont(font));
    const press = (e: KeyboardEvent, down: boolean) => {
      const key = KEY_BY_CODE.get(e.code);
      if (key && !e.repeat) b.press(key.index, down);
    };
    const down = (e: KeyboardEvent) => press(e, true);
    const up = (e: KeyboardEvent) => press(e, false);
    const release = () => b.releaseAll();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
      board.current = null;
      b.dispose();
    };
  }, [calm]);

  const labels = useMemo(() => {
    const out = new Map<number, { text: string; changed: boolean }>();
    for (const k of KEYS) {
      const code = draft.layers[layer].get(k.index) ?? 0;
      const changed = code !== (FACTORY_LAYERS[layer].get(k.index) ?? 0);
      if (layer === 0 && !changed) continue;
      out.set(k.index, { text: code ? ascii(describe(code, draft.macros).cap) : changed ? 'x' : '', changed });
    }
    return out;
  }, [draft, layer]);

  useEffect(() => {
    board.current?.update({ colorway, lighting: lightingOf(draft), marked, labels });
  }, [colorway, draft, marked, labels, calm]);

  return <canvas ref={canvas} className="asc-board" role="img" aria-label="Your keyboard, drawn in characters. Commands below do everything clicking it does." />;
}

// ── The settings as a page of text ──────────────────────────────────────────

function Settings({ draft, type }: { draft: Draft; type: (line: string) => void }) {
  const edit = useStore((s) => s.edit);
  const id = draft.config.effect;
  const info = effectInfo(id);
  const params = id >= 1 && id <= 20 ? draft.config.effectParams(id) : null;
  const setParam = (patch: { brightness?: number; speed?: number }) =>
    edit((d) => editConfig(d, (c) => c.setEffectParams(id, { ...c.effectParams(id), ...patch })));
  const color = params && (params.slot === COLORFUL ? null : draft.palette.get(id, params.slot));

  const remaps = LAYERS.flatMap((l) =>
    KEYS.filter((k) => (draft.layers[l.id].get(k.index) ?? 0) !== (FACTORY_LAYERS[l.id].get(k.index) ?? 0)).map((k) => ({ layer: l.id as LayerId, key: k.index })),
  );

  return (
    <section aria-label="Settings">
      <Rule>settings</Rule>
      <dl>
        <Row name="effect">
          <button type="button" onClick={() => type('effect ')}>
            {info.name.toLowerCase()}
          </button>
        </Row>
        {params && (
          <Row name="brightness">
            <Bar label="Brightness" value={params.brightness} onChange={(brightness) => setParam({ brightness })} />
          </Row>
        )}
        {params && info.speed && (
          <Row name="speed">
            <Bar label="Speed" value={params.speed} onChange={(speed) => setParam({ speed })} />
          </Row>
        )}
        {params && info.color && (
          <Row name="color">
            <button type="button" onClick={() => type('color ')}>
              {color ? (
                <>
                  <span style={{ color: rgbToHex(color) }}>###</span> {rgbToHex(color).toLowerCase()}
                </>
              ) : (
                'all'
              )}
            </button>
          </Row>
        )}
        {id === EFFECT_PER_KEY && (
          <Row name="painted">
            <button type="button" onClick={() => type('all ')}>
              {draft.keyColors.size} of {KEYS.length} keys
            </button>
          </Row>
        )}
        <Row name="sleep">
          <button type="button" onClick={() => type('sleep ')}>
            {sleepText(draft.config.sleep)}
          </button>
        </Row>
        <Row name="debounce">
          <Bar label="Debounce" value={draft.config.debounce - 1} onChange={(v) => edit((d) => editConfig(d, (c) => (c.debounce = v + 1)))} unit="ms" />
        </Row>
      </dl>
      {remaps.length > 0 && (
        <ul className="asc-remaps" aria-label="Remapped keys">
          {remaps.map(({ layer, key }) => (
            <li key={`${layer}-${key}`}>
              <span>{assignmentLine(draft, layer, key, draft.layers[layer].get(key) ?? 0)}</span>
              <button type="button" aria-label="Back to default" title="Back to default" onClick={() => edit((d) => assign(d, layer, [key], 'factory'))}>
                [x]
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Bar({ label, value, unit, onChange }: { label: string; value: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <span className="asc-bar" role="group" aria-label={label}>
      <span aria-hidden>[</span>
      {[0, 1, 2, 3, 4].map((i) => (
        <button key={i} type="button" aria-label={`${label} ${i + 1}`} aria-pressed={i === value} onClick={() => onChange(i)}>
          {i <= value ? '##' : '..'}
        </button>
      ))}
      <span aria-hidden>]</span> {value + 1}
      {unit && ` ${unit}`}
    </span>
  );
}

// ── What a write would change ───────────────────────────────────────────────

function Unsaved({ base, draft }: { base: Draft; draft: Draft }) {
  const { device, write, connect, discard, undo, past } = useStore();
  const lines = useMemo(() => diff(base, draft), [base, draft]);
  const busy = device.status === 'writing' || device.status === 'connecting';
  const connected = device.status === 'ready';

  return (
    <section aria-label="Not on the keyboard yet">
      <Rule>not on the keyboard yet</Rule>
      {lines.length ? (
        <ul className="asc-diff">
          {lines.map((l, i) => (
            <li key={i} data-sign={l.sign}>
              {l.sign} {l.text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="asc-none">{connected ? 'nothing. the keyboard has it all.' : 'no changes yet.'}</p>
      )}
      <p className="asc-acts">
        <button type="button" className="asc-write" disabled={busy || (connected && !lines.length)} onClick={() => void (connected ? write() : connect())}>
          {busy ? '[ wait... ]' : connected ? '[ write ]' : '[ connect to write ]'}
        </button>
        <button type="button" disabled={!past.length} onClick={undo}>
          [ undo ]
        </button>
        <button type="button" disabled={!lines.length || busy} onClick={discard}>
          [ discard ]
        </button>
      </p>
    </section>
  );
}
