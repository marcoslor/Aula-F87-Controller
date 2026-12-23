'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { LAYERS, describe } from '@/lib/actions';
import { COLORWAYS } from '@/lib/colorways';
import { EFFECT_OFF, STRIP, type StripId } from '@/lib/hid/protocol';
import { gaugeOf } from '@/lib/effects';
import type { Key } from '@/lib/layout';
import { MODELS, type Model, type ModelId } from '@/lib/models';
import { NO_STRIP, TEST_EFFECT, targetAt, testColors } from '@/lib/tone';
import { BoardScene, UNDER, type Part, type SceneEvents, type SceneState, type View } from '@/scene/board-scene';
import { swapKeys } from '@/state/draft';
import { NO_KEYS, isPainting, useStore, type Mode, type Zone } from '@/state/store';
import { useCalm } from './hooks';
import { MATCH_STEPS, openStep } from './MatchPanel';
import { paintKey, pickKey, underBrush } from './paint';
import { anchorTo } from './anchor';
import { layerLabels, lightingOf } from './selectors';
import { useTone } from './tone';

const VIEWS: Record<Mode, View> = { light: 'light', keys: 'work', macros: 'work', board: 'board' };

/** In Light, the board turns to whichever LEDs are being set. */
const viewOf = (mode: Mode, zone: Zone, coloring: boolean, painting: boolean): View =>
  painting ? 'work' : mode !== 'light' ? VIEWS[mode] : zone === 'badge' || zone === 'edge' ? zone : coloring ? 'color' : 'light';

/** What the keyboard shows while its colours are matched. */
const testLighting = (model: Model) => ({ effect: TEST_EFFECT, params: { brightness: 4, speed: 2, slot: 0 }, color: [255, 255, 255] as const, keyColors: testColors(model) });

const matchKeys = (model: Model, step: number): ReadonlySet<number> => {
  const { target } = MATCH_STEPS[step];
  return new Set(model.keys.map((k) => k.index).filter((i) => targetAt(model, i) === target || (target === 'violet' && targetAt(model, i) === 'grey')));
};

/** Keys in Paint take colour; in Keys and Macros they are selected. */
const partOf = (zone: Zone): Part | null => (zone === 'paint' ? 'keys' : zone === 'looks' ? null : zone);
const partName = (model: Model, part: Part) => (part === 'keys' ? 'Keys' : model.strips[part]);

/** A key picked up in Keys, and the one it's over. */
let carried: { from: number; to: number | null } | null = null;

const events: Omit<SceneEvents, 'onHover' | 'onPartHover'> = {
  onKeyDown(index, add) {
    const s = useStore.getState();
    if (s.matching) {
      const step = MATCH_STEPS.findIndex((m) => m.target === targetAt(MODELS[s.model], index));
      openStep(step < 0 ? MATCH_STEPS.length - 1 : step);
    } else if (isPainting(s)) {
      if (s.tool === 'picker') pickKey(index);
      else paintKey(index);
    } else if (s.mode === 'keys' && !add && s.selection.size === 1 && s.selection.has(index)) {
      // The key in hand: dragged onto another they trade places, and let go it's put down.
      carried = { from: index, to: null };
    } else if (s.mode === 'keys' || s.mode === 'macros') {
      const next = new Set(add ? s.selection : []);
      if (s.selection.has(index) && (add || s.selection.size === 1)) next.delete(index);
      else next.add(index);
      s.set({ selection: next });
    }
  },
  onKeyEnter(index) {
    const s = useStore.getState();
    if (isPainting(s) && s.tool !== 'picker') paintKey(index);
    else if (carried) {
      carried.to = index === carried.from ? null : index;
      s.set({ hinted: new Set([index]), trying: carried.to === null ? null : swapKeys(s.draft, s.layer, carried.from, index) });
    } else if (s.mode === 'keys') s.set({ selection: new Set(s.selection).add(index) });
  },
  onKeyUp() {
    const s = useStore.getState();
    s.endStroke();
    if (!carried) return;
    const { from, to } = carried;
    carried = null;
    if (to !== null) s.edit((d) => swapKeys(d, s.layer, from, to));
    s.set({ trying: null, hinted: NO_KEYS, selection: new Set(to === null ? [] : [to]) });
  },
  onAnchor: anchorTo,
  onPart(part) {
    const s = useStore.getState();
    // In Paint a click on a key means that key.
    if (s.mode === 'light' && !s.matching && partOf(s.zone) !== part) s.set({ zone: part, coloring: false, trying: null });
  },
};

export function Board({ dim, insets }: { dim: boolean; insets: SceneState['insets'] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<BoardScene | null>(null);
  const calm = useCalm();
  const [hover, setHover] = useState<{ key: number; x: number; y: number } | null>(null);
  const [part, setPart] = useState<Part | null>(null);
  // It follows the pointer, so its place goes around React.
  const tag = useRef<HTMLDivElement>(null);
  const { colorway, mode, zone, coloring, draft: own, trying, tool, size, selection, hinted, layer, notice, matching, gauge, device } = useStore();
  const testing = matching !== null;
  const model = MODELS[own.model];
  // Whatever is pointed at plays here first.
  const draft = trying ?? own;
  const painting = useStore(isPainting) && !testing;
  const tone = useTone();
  // A sleeping keyboard is dark.
  const asleep = notice?.kind === 'asleep';
  const view = testing ? 'light' : viewOf(mode, asleep ? 'keys' : zone, coloring, painting);

  // Which keys to compare with.
  const compared = useMemo(() => (matching ? matchKeys(model, matching.step) : NO_KEYS), [matching, model]);

  const brushed = useMemo(() => (painting && hover && tool !== 'picker' && size ? new Set(underBrush(model, hover.key, size)) : null), [painting, hover, tool, size, model]);

  const labels = useMemo(() => (mode === 'keys' || mode === 'macros' ? layerLabels(draft, layer) : null), [mode, draft, layer]);
  const lighting = useMemo(
    () => (testing && !asleep ? testLighting(model) : lightingOf(draft, asleep ? EFFECT_OFF : undefined)),
    [draft, asleep, testing, model],
  );

  useEffect(() => {
    const s = new BoardScene(
      canvas.current!,
      {
        ...events,
        onHover: (key, [x, y]) => setHover(key === null ? null : { key, x, y }),
        onPartHover: (id, [x, y]) => {
          setPart(id);
          tag.current!.style.translate = `${x}px ${y - 14}px`;
        },
      },
      calm,
    );
    scene.current = s;
    const font = getComputedStyle(document.documentElement).getPropertyValue('--font-archivo');
    document.fonts.load(`800 40px ${font}`).then(() => scene.current === s && s.setFont(font));

    const down = (e: globalThis.KeyboardEvent) => press(e, true);
    const up = (e: globalThis.KeyboardEvent) => press(e, false);
    const press = (e: globalThis.KeyboardEvent, isDown: boolean) => {
      const key = MODELS[useStore.getState().draft.model].byCode.get(e.code);
      locks(e);
      if (!key || e.repeat) return;
      s.press(key.index, isDown);
      // A Mac says it goes down when it turns on, and up when it turns off.
      if (e.code === 'CapsLock' && isDown) setTimeout(() => s.press(key.index, false), 120);
    };
    // Any event says how the locks are, so the board is right even if they changed elsewhere.
    const locks = (e: globalThis.KeyboardEvent | PointerEvent) => {
      s.lock('capsLock', e.getModifierState('CapsLock'));
      s.lock('numLock', e.getModifierState('NumLock'));
    };
    const release = () => s.releaseAll();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    window.addEventListener('pointerover', locks);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
      window.removeEventListener('pointerover', locks);
      scene.current = null;
      s.dispose();
    };
  }, [calm]);

  useEffect(() => {
    const stripOf = (id: StripId) => (testing ? NO_STRIP : { ...draft.config.strip(id), ...(asleep && { mode: STRIP.off }) });
    scene.current?.update({
      model,
      colorway: COLORWAYS[colorway],
      dim,
      view,
      lighting,
      tone,
      strips: { badge: gauge === 'on' && !testing && !asleep ? gaugeOf(device.battery) : stripOf('badge'), edge: stripOf('edge') },
      selection,
      hinted: asleep ? NO_KEYS : testing ? compared : (brushed ?? hinted),
      labels,
      editing: mode === 'keys' || mode === 'macros' || painting,
      fixed: painting,
      // Front legends show the colour themselves. Blank or opaque tops need the cap to.
      tint: !painting ? 0 : COLORWAYS[colorway].frontPrint ? 0.25 : 0.75,
      insets: { ...insets, bottom: insets.bottom + UNDER },
    });
  }, [colorway, dim, mode, view, lighting, tone, testing, draft, selection, hinted, brushed, compared, asleep, labels, insets, calm, painting, gauge, device.battery, model]);

  // The cap says what the key does. When that isn't its own name, this adds which key it is.
  const label = hover && labels?.get(hover.key);
  const other = part && mode === 'light' && !testing && !painting && part !== partOf(zone) ? part : null;
  const editable = painting || mode === 'keys' || mode === 'macros';
  return (
    <>
      <canvas ref={canvas} className="board" data-close={view === 'badge' || view === 'edge' || undefined} data-link={(other && true) || undefined} aria-hidden />
      {hover && label && (
        <p key={hover.key} className="key-tag" style={{ left: hover.x, top: hover.y }} aria-hidden>
          {layer ? `${LAYERS[layer].name} + ` : ''}
          {keyName(model.id, hover.key)}
        </p>
      )}
      <div ref={tag} className="part-tag" aria-hidden>
        {other && <p className="key-tag">{partName(model, other)}</p>}
      </div>
      {editable && <KeyGrid />}
    </>
  );
}

/** The same keys as real buttons, for keyboards and screen readers. */
function KeyGrid() {
  const { mode, draft, layer, selection } = useStore();
  const model = MODELS[draft.model];
  const focus = [...selection][0] ?? model.keys[0].index;

  const move = (e: KeyboardEvent, from: Key) => {
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!dir) return;
    e.preventDefault();
    const to = nearest(model.keys, from, dir[0], dir[1]);
    if (to) document.getElementById(`key-${to.index}`)?.focus();
  };
  return (
    <div className="key-grid" role="group" aria-label="Keys. Arrow keys move between them">
      {model.keys.map((k) => (
        <button
          key={k.index}
          id={`key-${k.index}`}
          type="button"
          tabIndex={k.index === focus ? 0 : -1}
          aria-pressed={selection.has(k.index)}
          onKeyDown={(e) => move(e, k)}
          onClick={(e) => {
            events.onKeyDown(k.index, e.shiftKey || e.metaKey || e.ctrlKey);
            events.onKeyUp();
          }}
        >
          {k.name}
          {mode === 'keys' && `: ${describe(draft.layers[layer].get(k.index) ?? 0, draft.macros, model.strips).name}`}
        </button>
      ))}
    </div>
  );
}

function nearest(keys: readonly Key[], from: Key, dx: number, dy: number): Key | undefined {
  const center = (k: Key) => k.x + k.w / 2;
  // Keys can stand a little lower than their row.
  const down = (k: Key) => (Math.abs(k.y - from.y) < 0.5 ? 0 : k.y - from.y);
  const row = keys.filter((k) => (dx ? !down(k) && Math.sign(k.x - from.x) === dx : Math.sign(down(k)) === dy));
  return row.sort(
    (a, b) =>
      Math.abs(a.y - from.y) * 100 + Math.abs(center(a) - center(from)) -
      (Math.abs(b.y - from.y) * 100 + Math.abs(center(b) - center(from))),
  )[0];
}

export const keyName = (model: ModelId, index: number) => MODELS[model].byIndex.get(index)?.name ?? '';
