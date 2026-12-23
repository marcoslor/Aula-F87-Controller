'use client';

import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { CODE_BADGE_MODE, CODE_BATTERY, LAYERS } from '@/lib/actions';
import { EFFECTS, STRIP_MODES, effectInfo, gaugeOf } from '@/lib/effects';
import { COLORFUL, DEFAULT_PALETTE, EFFECT_PER_KEY, PALETTE_SLOTS, STRIP, STRIP_SPEEDS, type EffectParams, type Strip, type StripId } from '@/lib/hid/protocol';
import { MODELS } from '@/lib/models';
import { paintsOf } from '@/lib/paints';
import { editConfig } from '@/state/draft';
import { levelsOf, shining, useStore } from '@/state/store';
import { keyName } from './Board';
import { rgbToHex } from './color';
import { Button } from './controls';
import { Brightness, Speed } from './Level';
import { MatchOffer, colorTried } from './MatchOffer';
import { Looks } from './Looks';
import { RemovedNote } from './Owned';
import { PaintShelf } from './PaintShelf';
import { LightMenu } from './LightMenu';
import { EffectLight, PaintLight, StripLight } from './Preview';
import { useCalm, useNarrow } from './hooks';
import { lightingOf } from './selectors';
import { Spectrum } from './Spectrum';
import { toLevels, toScreen, useTone } from './tone';
import { Word } from './Word';

export function LightPanel() {
  const { zone, draft } = useStore();
  const narrow = useNarrow();
  const { effect } = draft.config;
  const strip = zone === 'badge' || zone === 'edge' ? zone : null;
  const colored = strip ? STRIP_MODES[draft.config.strip(strip).mode].color : zone !== 'looks' && (effect === EFFECT_PER_KEY || effectInfo(effect).color);
  return (
    <div className="panel">
      <div className="panel-head">
        <LightMenu />
        <RemovedNote />
        {colored && <MatchOffer />}
      </div>
      {strip ? narrow && <StripLights key={strip} id={strip} /> : zone === 'looks' ? <Looks /> : <KeyLights />}
    </div>
  );
}

/** Two shelves, and what's on the open one. Opening a shelf changes nothing. */
function KeyLights() {
  const { zone, draft, set } = useStore();
  const { effect } = draft.config;
  const painted = effect === EFFECT_PER_KEY;
  const shelf = zone === 'paint' ? 'paint' : 'keys';
  const open = (zone: 'keys' | 'paint') => set({ zone, coloring: false });
  // The effects shelf shows the one in use, or the first.
  const shown = painted || !effect ? EFFECTS[0].id : effect;
  return (
    <div className="light">
      <div className="shelves" role="group" aria-label="Shelves">
        <Shelf name="Effects" on={shelf === 'keys'} lit={!painted && effect !== 0} onClick={() => open('keys')}>
          <EffectLight model={draft.model} lighting={lightingOf(draft, shown)} seed={99} />
        </Shelf>
        <PaintedShelf on={shelf === 'paint'} lit={painted} onOpen={() => open('paint')} />
      </div>
      {shelf === 'paint' ? <PaintShelf /> : <EffectShelf />}
    </div>
  );
}

/** One of the two, with a window onto its light. The one the keys are running shines out of it. */
function Shelf({ name, on, lit, children, ...rest }: { name: string; on: boolean; lit: boolean; children: ReactNode } & Pick<ComponentProps<'button'>, 'onClick' | 'onPointerEnter' | 'onPointerLeave'>) {
  return (
    <button type="button" aria-pressed={on} data-lit={lit || undefined} title={lit ? 'On your keys now' : undefined} {...rest}>
      {name}
      <i>
        {lit && children}
        {children}
      </i>
    </button>
  );
}

function EffectShelf() {
  const { draft, edit, set, endStroke } = useStore();
  const id = draft.config.effect;
  const info = effectInfo(id);
  const tone = useTone();
  const params = id >= 1 && id <= 20 ? draft.config.effectParams(id) : null;

  const setParams = (patch: Partial<EffectParams>) =>
    edit((d) => editConfig(d, (c) => c.setEffectParams(id, { ...c.effectParams(id), ...patch })), `params-${id}`);
  const choose = (effect: number) => {
    set({ coloring: false });
    if (effect !== id) edit((d) => editConfig(d, (c) => (c.effect = effect)));
  };
  const pickSlot = (slot: number) => {
    set({ coloring: slot !== COLORFUL });
    if (slot !== params?.slot) setParams({ slot });
  };

  return (
    <>
      <div className="words" role="group" aria-label="Effect">
        {EFFECTS.map((e, i) => (
          <Word key={e.id} name={e.name} on={e.id === id} onClick={() => choose(e.id)} onTry={() => editConfig(draft, (c) => (c.effect = e.id))}>
            <EffectLight model={draft.model} lighting={lightingOf(draft, e.id)} seed={i + 1} />
          </Word>
        ))}
      </div>
      <div className="tune" role="group" aria-label={`${info.name} settings`}>
        {params && (
          <div className="levels">
            <Brightness stops={MODELS[draft.model].levels} value={params.brightness} onChange={(brightness) => setParams({ brightness })} onDone={endStroke} />
            {info.speed && <Speed value={params.speed} onChange={(speed) => setParams({ speed })} onDone={endStroke} />}
          </div>
        )}
        {params && info.color && (
          <Spectrum
            key={id}
            pins={Array.from({ length: PALETTE_SLOTS }, (_, slot) => ({ id: slot, name: `Colour ${slot + 1}`, color: toScreen(tone, draft.palette.get(id, slot)) }))}
            active={params.slot === COLORFUL ? null : params.slot}
            onPick={pickSlot}
            onDone={endStroke}
            onChange={(slot, c) =>
              edit((d) => {
                const palette = d.palette.clone();
                palette.set(id, slot, toLevels(tone, c));
                return { ...d, palette };
              }, `palette-${id}-${slot}`)
            }
            lead={
              <Button on={params.slot === COLORFUL} onClick={() => pickSlot(COLORFUL)}>
                <i className="every" />
                All colours
              </Button>
            }
          >
            {info.reversible && <Reverse on={!!params.reverse} onChange={(reverse) => setParams({ reverse })} />}
          </Spectrum>
        )}
        {params && !info.color && info.reversible && <Reverse on={!!params.reverse} onChange={(reverse) => setParams({ reverse })} />}
      </div>
    </>
  );
}

/** How long each ready-made paint shows. */
const TURN_MS = 350;
/** Someone's own paint stays this long under the pointer before the ready-made ones play. */
const HOLD_MS = 1000;

/** What was painted. While that is nothing, and while pointed at, it goes through the ready-made paint. */
function PaintedShelf({ on, lit, onOpen }: { on: boolean; lit: boolean; onOpen: () => void }) {
  const { draft } = useStore();
  const tone = useTone();
  const calm = useCalm();
  const [over, setOver] = useState(false);
  const [turn, setTurn] = useState(0);
  const ready = paintsOf(MODELS[draft.model]);
  const [moving, setMoving] = useState(false);
  const blank = draft.keyColors.size === 0;
  const cycling = !calm && (blank || over);
  // With nothing painted it's playing already, and pointing at it changes nothing.
  const wait = blank ? TURN_MS : HOLD_MS;

  useEffect(() => {
    if (!cycling) return;
    let t = setTimeout(function next() {
      setMoving(true);
      setTurn((n) => (n + 1) % ready.length);
      t = setTimeout(next, TURN_MS);
    }, wait);
    return () => clearTimeout(t);
  }, [cycling, wait, ready]);

  const colors = blank || (over && moving) ? levelsOf(ready[turn], tone) : draft.keyColors;
  return (
    <Shelf name="Painted" on={on} lit={lit} onClick={onOpen} onPointerEnter={() => (setOver(true), setMoving(false))} onPointerLeave={() => setOver(false)}>
      <PaintLight model={draft.model} colors={colors} />
    </Shelf>
  );
}

function Reverse({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <Button on={on} onClick={() => onChange(!on)}>
      Reverse
    </Button>
  );
}

/** A strip's modes and settings. With room for it, they stand on the stage, by the strip itself. */
export function StripLights({ id }: { id: StripId }) {
  const { draft, edit, endStroke, gauge, set, device } = useStore();
  const strip = draft.config.strip(id);
  const info = STRIP_MODES[strip.mode];
  const tone = useTone();
  const badge = id === 'badge' && MODELS[draft.model].gauge;
  const battery = badge && gauge === 'on';
  const change = (patch: Partial<Strip>) => edit((d) => editConfig(d, (c) => c.setStrip(id, { ...c.strip(id), ...patch })), `strip-${id}`);

  return (
    <div className="strip-lights">
      <div className="words" role="group" aria-label="Mode">
        {STRIP_MODES.filter((m) => m.id !== STRIP.off).map((m) => {
          const lit = shining({ ...strip, mode: m.id });
          return (
            <Word
              key={m.id}
              name={m.name}
              on={!battery && m.id === strip.mode}
              onTry={() => editConfig(draft, (c) => c.setStrip(id, lit))}
              onClick={() => {
                if (battery) set({ gauge: 'left' });
                if (m.id !== strip.mode) change(lit);
              }}
            >
              <StripLight strip={lit} />
            </Word>
          );
        })}
        {badge && (
          <Word name="Battery" on={battery} onClick={() => set({ gauge: 'on' })}>
            <StripLight strip={gaugeOf(device.battery)} />
          </Word>
        )}
      </div>
      <div className="tune" role="group" aria-label={`${battery ? 'Battery' : info.name} settings`}>
        {battery && (
          <p className="note">
            Only the keyboard itself can switch this on. <Shortcut code={CODE_BATTERY} does="shows the battery" />, and <Shortcut code={CODE_BADGE_MODE} does="goes back" />.
          </p>
        )}
        {badge && gauge === 'left' && (
          <p className="note">
            Still showing the battery? <Shortcut code={CODE_BADGE_MODE} does="goes back" />.
          </p>
        )}
        {!battery && info.id > 0 && (
          <div className="levels">
            <Brightness value={strip.brightness} lowest="Off" onChange={(brightness) => change({ brightness })} onDone={endStroke} />
            {info.speed && <Speed stops={STRIP_SPEEDS} value={strip.speed} onChange={(speed) => change({ speed })} onDone={endStroke} />}
          </div>
        )}
        {!battery && info.color && (
          <div className="inks" role="group" aria-label="Colour">
            {DEFAULT_PALETTE.map((levels) => rgbToHex(toScreen(tone, levels))).map((hex, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === strip.color}
                aria-label={hex}
                style={{ background: hex }}
                onClick={() => {
                  change({ color: i });
                  colorTried();
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Which key does something, wherever it was put. */
function Shortcut({ code, does }: { code: number; does: string }) {
  const { draft } = useStore();
  for (const { id, name } of LAYERS) {
    const key = [...draft.layers[id]].find(([, c]) => c === code)?.[0];
    if (key !== undefined) {
      return (
        <>
          <strong>{id ? `${name} + ${keyName(draft.model, key)}` : keyName(draft.model, key)}</strong> {does}
        </>
      );
    }
  }
  return <>no key {does}: add one in Keys</>;
}
