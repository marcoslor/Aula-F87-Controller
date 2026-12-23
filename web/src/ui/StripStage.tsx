'use client';

import { useEffect, useRef } from 'react';
import type { StripId } from '@/lib/hid/protocol';
import { onAnchor } from './anchor';
import { StripLights } from './LightPanel';

export type Side = 'left' | 'right';

/** The strip's modes in the open space beside it, with a line from the real light to the one in use. */
export function StripStage({ id, side }: { id: StripId; side: Side }) {
  const box = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const end = useRef<SVGCircleElement>(null);

  useEffect(() => {
    return onAnchor(([x, y]) => {
      const card = box.current!;
      const word = card.querySelector<HTMLElement>('.word[aria-pressed=true]');
      line.current!.style.visibility = end.current!.style.visibility = word ? '' : 'hidden';
      if (!word) return;
      const stage = card.offsetParent!.getBoundingClientRect();
      const at = word.getBoundingClientRect();
      const to = at.top + at.height / 2 - stage.top;
      // Outward, away from the board.
      const out = side === 'right' ? 1 : -1;
      const near = (side === 'right' ? at.left : at.right) - stage.left - out * 8;
      // Out along the case, then up or down where nothing is, so it never crosses a key.
      const turn = near - out * 34;
      const r = Math.min(12, Math.abs(to - y) / 2);
      const way = Math.sign(to - y);
      line.current!.setAttribute('d', `M${x} ${y}H${turn - out * r}Q${turn} ${y} ${turn} ${y + way * r}V${to - way * r}Q${turn} ${to} ${turn + out * r} ${to}H${near}`);
      end.current!.setAttribute('cx', String(x));
      end.current!.setAttribute('cy', String(y));
    });
  }, [side]);

  return (
    <>
      <svg className="leader" aria-hidden>
        <path ref={line} />
        <circle ref={end} r="6" />
      </svg>
      <div className="strip-stage" data-side={side} ref={box}>
        <StripLights key={id} id={id} />
      </div>
    </>
  );
}
