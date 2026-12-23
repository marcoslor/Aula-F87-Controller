'use client';

import type { CSSProperties } from 'react';
import { MODELS } from '@/lib/models';
import { NO_KEYS, useStore, type Tool } from '@/state/store';
import { Icon, type IconName } from './Icon';
import { BRUSH_SIZES, paintKeys } from './paint';

const TOOLS: { id: Tool; name: string; icon: IconName }[] = [
  { id: 'brush', name: 'Brush', icon: 'brush' },
  { id: 'gradient', name: 'Gradient', icon: 'gradient' },
  { id: 'eraser', name: 'Eraser', icon: 'eraser' },
  { id: 'picker', name: 'Colour picker', icon: 'picker' },
];

/** What touches the keys sits next to them: the tools on one side, whole groups of keys on the other. */
export function PaintTools() {
  const { tool, size, set, model } = useStore();
  const last = BRUSH_SIZES.length - 1;
  return (
    <div className="paint-tools">
      <div role="group" aria-label="Tool">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" aria-pressed={t.id === tool} aria-label={t.name} title={t.name} onClick={() => set({ tool: t.id })}>
            <Icon name={t.icon} size={22} />
          </button>
        ))}
        <div className="brush-size" role="group" aria-label="Brush size">
          <button type="button" aria-label="Bigger" title="Bigger" disabled={size === last} onClick={() => set({ size: size + 1 })}>
            <Icon name="plus" size={18} />
          </button>
          <i style={{ '--size': size } as CSSProperties} />
          <button type="button" aria-label="Smaller" title="Smaller" disabled={size === 0} onClick={() => set({ size: size - 1 })}>
            <Icon name="minus" size={18} />
          </button>
        </div>
      </div>
      <div role="group" aria-label={tool === 'eraser' ? 'Turn off a whole group' : 'Colour a whole group'} onPointerLeave={() => set({ hinted: NO_KEYS })}>
        {MODELS[model].groups.map((g) => (
          <button
            key={g.id}
            type="button"
            onPointerEnter={() => set({ hinted: new Set(g.keys) })}
            onFocus={() => set({ hinted: new Set(g.keys) })}
            onBlur={() => set({ hinted: NO_KEYS })}
            onClick={() => {
              // Out of the way of the result.
              set({ hinted: NO_KEYS, ...(tool === 'picker' && { tool: 'brush' as const }) });
              paintKeys(g.keys);
            }}
          >
            {g.label}
          </button>
        ))}
      </div>
    </div>
  );
}
