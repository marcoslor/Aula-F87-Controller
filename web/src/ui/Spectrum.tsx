'use client';

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { clamp, type RGB } from '@/lib/hid/protocol';
import { fromHsv, rgbToHex, toHsv } from './color';
import { HexInput } from './controls';
import { colorTried } from './MatchOffer';

export interface Pin<T> {
  id: T;
  color: RGB;
  name: string;
  /** A letter to tell it from the others. */
  mark?: string;
}

interface Props<T> {
  /** The colours that can be moved. */
  pins: readonly Pin<T>[];
  /** Null when none of them is in use. */
  active: T | null;
  onPick: (id: T) => void;
  onChange: (id: T, c: RGB) => void;
  onDone: () => void;
  /** Colours already in use elsewhere, to copy from. */
  used?: readonly RGB[];
  /** Join the pins, for a blend. */
  joined?: boolean;
  /** Offer darker colours. Effects have a brightness of their own. */
  shade?: boolean;
  /** Goes before the hex value. */
  lead?: ReactNode;
  children?: ReactNode;
}

/** Keeps pins whole at the edges. The gradient in the stylesheet uses the same margin. */
const EDGE = 16;
const REACH = 19;

/**
 * Every colour there is, with the ones in use pinned to it. Hue runs across and
 * white is at the bottom. LEDs have no black, so darker is a slider of its own.
 */
export function Spectrum<T extends string | number>({ pins, active, onPick, onChange, onDone, used = [], joined, shade, lead, children }: Props<T>) {
  const field = useRef<HTMLDivElement>(null);
  const grip = useRef<{ id: T; x: number; y: number; moved: boolean } | null>(null);
  // Grey has no hue; remember the last one so the pin doesn't jump.
  const [lastHue, setLastHue] = useState<Partial<Record<T, number>>>({});

  const touched = useRef(false);
  const change = (id: T, c: RGB) => {
    touched.current = true;
    onChange(id, c);
  };
  const done = () => {
    if (touched.current) colorTried();
    touched.current = false;
    onDone();
  };

  const place = (c: RGB, id?: T) => {
    const [h, s, v] = toHsv(c);
    const kept = id === undefined ? undefined : lastHue[id];
    return { h: s > 0.01 && v > 0.01 ? h : (kept ?? h), s: v > 0.01 ? s : 1, v };
  };
  const pinOf = (id: T | null) => pins.find((p) => p.id === id);
  const current = pinOf(active);
  const now = current && place(current.color, current.id);

  const put = (id: T, h: number, s: number, v: number) => {
    setLastHue((l) => ({ ...l, [id]: h }));
    change(id, fromHsv(h, s, shade ? Math.max(v, 0.04) : 1));
  };

  const point = (e: PointerEvent) => {
    const r = field.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width - 2 * EDGE, h: r.height - 2 * EDGE };
  };
  const nearest = <C extends { color: RGB; id?: T }>(list: readonly C[], e: PointerEvent, reach: number): C | undefined => {
    const at = point(e);
    return list
      .map((c) => {
        const { h, s } = place(c.color, c.id);
        return { c, d: Math.hypot(EDGE + h * at.w - at.x, EDGE + (1 - s) * at.h - at.y) };
      })
      .filter(({ d }) => d <= reach)
      .sort((a, b) => a.d - b.d)[0]?.c;
  };
  const drag = (id: T, e: PointerEvent) => {
    const at = point(e);
    const v = place(pinOf(id)!.color).v;
    put(id, clamp((at.x - EDGE) / at.w, 0, 0.9999), 1 - clamp((at.y - EDGE) / at.h, 0, 1), Math.max(v, 0.3));
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    // The chosen pin wins when several sit on the same spot.
    const hit = (current && nearest([current], e, REACH)) ?? nearest(pins, e, REACH);
    if (hit) {
      onPick(hit.id);
      grip.current = { id: hit.id, x: e.clientX, y: e.clientY, moved: false };
      return;
    }
    const id = (current ?? nearest(pins, e, Infinity)!).id;
    onPick(id);
    const copy = nearest(used.map((color) => ({ color })), e, 12);
    if (copy) return change(id, copy.color);
    grip.current = { id, x: e.clientX, y: e.clientY, moved: true };
    drag(id, e);
  };
  const onMove = (e: PointerEvent) => {
    const g = grip.current;
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4) return;
    g.moved = true;
    drag(g.id, e);
  };
  const onUp = () => {
    grip.current = null;
    done();
  };

  const onKey = (e: KeyboardEvent, id: T) => {
    const step = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
    if (!step) return;
    e.preventDefault();
    const { h, s, v } = place(pinOf(id)!.color, id);
    onPick(id);
    put(id, clamp(h + step[0], 0, 0.9999), clamp(s + step[1], 0, 1), v);
  };

  const spot = (c: RGB, id?: T): CSSProperties => {
    const { h, s } = place(c, id);
    return { '--x': h, '--y': 1 - s, background: rgbToHex(c) } as CSSProperties;
  };
  const ends = joined && pins.length === 2 ? pins.map((p) => place(p.color, p.id)) : null;

  return (
    <div className="spectrum">
      <div ref={field} className="spectrum-field" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div className="spectrum-inside">
          {ends && (
            <svg aria-hidden>
              <line x1={`${ends[0].h * 100}%`} y1={`${(1 - ends[0].s) * 100}%`} x2={`${ends[1].h * 100}%`} y2={`${(1 - ends[1].s) * 100}%`} />
            </svg>
          )}
          {used.map((c) => (
            <i key={rgbToHex(c)} className="spot" style={spot(c)} />
          ))}
          {pins.map((p) => (
            <button
              key={p.id}
              type="button"
              className="pin"
              aria-pressed={p.id === active}
              aria-label={`${p.name}, ${rgbToHex(p.color)}. Arrow keys change it`}
              style={spot(p.color, p.id)}
              onKeyDown={(e) => onKey(e, p.id)}
              onKeyUp={done}
              onClick={() => onPick(p.id)}
            >
              {p.mark}
            </button>
          ))}
        </div>
      </div>
      <div className="spectrum-row">
        {lead}
        {shade && now && (
          <input
            className="shade"
            type="range"
            aria-label="How dark"
            min={4}
            max={100}
            value={Math.round(now.v * 100)}
            style={{ '--full': rgbToHex(fromHsv(now.h, now.s, 1)) } as CSSProperties}
            onChange={(e) => put(current.id, now.h, now.s, Number(e.target.value) / 100)}
            onPointerUp={done}
            onKeyUp={done}
          />
        )}
        {current && <HexInput value={current.color} onChange={(c) => (change(current.id, c), done())} />}
        {children}
      </div>
    </div>
  );
}
