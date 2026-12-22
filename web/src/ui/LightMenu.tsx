'use client';

import type { ReactNode } from 'react';
import { gaugeOf } from '@/lib/effects';
import type { StripId } from '@/lib/hid/protocol';
import { NO_KEYS, useStore, type Zone } from '@/state/store';
import { EffectLight, StripLight } from './Preview';
import { lightingOf } from './selectors';

type Light = 'keys' | StripId;

const LIGHTS: { id: Light; name: string; icon: ReactNode }[] = [
  {
    id: 'keys',
    name: 'Keys',
    // W over A, S and D.
    icon: [
      [9.5, 3],
      [1.5, 11],
      [9.5, 11],
      [17.5, 11],
    ].map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="7" height="7" rx="1.6" fill="currentColor" />),
  },
  {
    id: 'badge',
    name: 'Badge strip',
    icon: (
      <>
        <rect x="1" y="6" width="24" height="9" rx="4.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M11 10.5h9.5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
  {
    id: 'edge',
    name: 'Side lights',
    // The case from the side, with the light tucked under its lip.
    icon: (
      <>
        <path d="M1.5 5.5 24.5 3v6.5L18 11 1.5 12Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M2.5 16.5 17 15.3" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
];

/** The three lights, each with its switch, and beside them the lighting as a whole. */
export function LightMenu() {
  const { zone, draft, gauge, device, set, toggleLight } = useStore();
  const open = (zone: Zone) => set({ zone, coloring: false, hinted: NO_KEYS, trying: null });
  const current = zone === 'paint' ? 'keys' : zone;
  return (
    <>
      <div className="lights" role="group" aria-label="Lights">
        {LIGHTS.map(({ id, name, icon }) => {
          const lit = id === 'keys' ? draft.config.effect !== 0 : draft.config.strip(id).mode !== 0 || (id === 'badge' && gauge === 'on');
          return (
            <div key={id} data-open={id === current || undefined}>
              <button type="button" aria-pressed={id === current} onClick={() => open(id === 'keys' && zone === 'paint' ? 'paint' : id)}>
                <svg viewBox="0 0 26 21" width="26" height="21" aria-hidden>
                  {icon}
                </svg>
                {name}
              </button>
              <button type="button" role="switch" className="switch" aria-checked={lit} aria-label={name} title={lit ? 'Turn off' : 'Turn on'} onClick={() => toggleLight(id)}>
                {/* What it switches, shining from behind it. */}
                {lit && (id === 'keys' ? <EffectLight glow lighting={lightingOf(draft)} seed={7} /> : <StripLight glow strip={id === 'badge' && gauge === 'on' ? gaugeOf(device.battery) : draft.config.strip(id)} />)}
              </button>
            </div>
          );
        })}
      </div>
      <div className="pick">
        <button type="button" aria-pressed={zone === 'looks'} onClick={() => open('looks')}>
          Scenes
        </button>
      </div>
    </>
  );
}
