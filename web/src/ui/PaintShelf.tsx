'use client';

import { useMemo, useState } from 'react';
import { effectInfo } from '@/lib/effects';
import { EFFECT_PER_KEY, type RGB } from '@/lib/hid/protocol';
import { MODELS } from '@/lib/models';
import { paintsOf } from '@/lib/paints';
import { editConfig } from '@/state/draft';
import { isPainting, levelsOf, paintIn, useStore } from '@/state/store';
import { rgbToHex } from './color';
import { Button } from './controls';
import { Icon } from './Icon';
import { useNarrow } from './hooks';
import { Brightness } from './Level';
import { PaintTools } from './PaintTools';
import { PaintPreview } from './Preview';
import { Spectrum } from './Spectrum';
import { OwnTile, Tile } from './Tile';
import { toScreen, useTone } from './tone';

const MOST_USED = 16;

/** Paint to choose: people's own first, then the ready-made. Beside it, the colours for the one in use. */
export function PaintShelf() {
  const { draft, paints, usePaint: take, addPaint, renamePaint, deletePaint } = useStore();
  const painting = useStore(isPainting);
  const tone = useTone();
  const now = useMemo(() => paintIn(draft, paints, tone), [draft, paints, tone]);
  const tried = (keyColors: ReadonlyMap<number, RGB>) => () => ({ ...editConfig(draft, (c) => (c.effect = EFFECT_PER_KEY)), keyColors });
  const own = useMemo(() => paints.map((p) => ({ ...p, colors: new Map(p.colors) as ReadonlyMap<number, RGB> })), [paints]);
  return (
    <>
      <div className="swatches scroll" role="group" aria-label="Paint">
        <button type="button" className="tile-new" onClick={() => take(addPaint('Yours', new Map()), new Map())}>
          <Icon name="plus" size={18} />
          New
        </button>
        {!now && draft.keyColors.size > 0 && (
          <Tile bare name="From your keyboard" on={painting} onClick={() => take(undefined, draft.keyColors)}>
            <PaintPreview model={draft.model} colors={draft.keyColors} />
          </Tile>
        )}
        {own.map((p) => (
          <OwnTile
            bare
            key={p.id}
            name={p.name || 'Unnamed'}
            on={painting && p.id === now}
            onName={(n) => renamePaint(p.id, n)}
            onDelete={() => deletePaint(p.id)}
            onClick={() => take(p.id, p.colors)}
            onTry={tried(p.colors)}
          >
            <PaintPreview model={draft.model} colors={p.colors} />
          </OwnTile>
        ))}
        {paintsOf(MODELS[draft.model]).map((p) => (
          <Tile bare key={p.id} name={p.name} on={painting && p.id === now} onClick={() => take(p.id, levelsOf(p, tone))} onTry={tried(levelsOf(p, tone))}>
            <PaintPreview model={draft.model} colors={levelsOf(p, tone)} />
          </Tile>
        ))}
      </div>
      <div className="tune" role="group" aria-label="Paint colours">
        {painting ? (
          <Colours />
        ) : (
          <p className="note">{draft.config.effect ? `Your keys run ${effectInfo(draft.config.effect).name}.` : 'Your key lights are off.'} Pick a paint to use it instead.</p>
        )}
      </div>
    </>
  );
}

function Colours() {
  const { tool, brush, brush2, draft, set, edit, endStroke } = useStore();
  const [end, setEnd] = useState<'brush' | 'brush2'>('brush');
  const blend = tool === 'gradient';
  const tone = useTone();
  const narrow = useNarrow();

  /** The colours already on the board, most used first. */
  const used = useMemo(() => {
    const count = new Map<string, { color: RGB; n: number }>();
    for (const levels of draft.keyColors.values()) {
      const color = toScreen(tone, levels);
      const at = rgbToHex(color);
      count.set(at, { color, n: (count.get(at)?.n ?? 0) + 1 });
    }
    return [...count.values()].sort((a, b) => b.n - a.n).slice(0, MOST_USED).map((c) => c.color);
  }, [draft.keyColors, tone]);

  return (
    <>
      {narrow && <PaintTools />}
      <Spectrum
        shade
        joined
        used={used}
        pins={
          blend
            ? [
                { id: 'brush', color: brush, name: 'Left colour', mark: 'L' },
                { id: 'brush2', color: brush2, name: 'Right colour', mark: 'R' },
              ]
            : [{ id: 'brush', color: brush, name: 'Brush colour' }]
        }
        active={blend ? end : 'brush'}
        onPick={(id) => setEnd(id as typeof end)}
        onChange={(id, c) => set({ [id]: c, ...(tool === 'eraser' || tool === 'picker' ? { tool: 'brush' as const } : {}) })}
        onDone={endStroke}
      >
        {blend && (
          <Button onClick={() => set({ brush: brush2, brush2: brush })}>Swap ends</Button>
        )}
      </Spectrum>
      <Brightness
        stops={MODELS[draft.model].levels}
        value={draft.config.paintBrightness}
        onChange={(v) => edit((d) => editConfig(d, (c) => (c.paintBrightness = v)), 'paint-brightness')}
        onDone={endStroke}
      />
    </>
  );
}
