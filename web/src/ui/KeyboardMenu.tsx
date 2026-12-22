'use client';

import type { CSSProperties } from 'react';
import { COLORWAYS, type ColorwayId } from '@/lib/colorways';
import { useStore } from '@/state/store';
import { Icon } from './Icon';
import { Links } from './Links';

/** Three caps that tell the colour versions apart. */
function Caps({ id }: { id: ColorwayId }) {
  const c = COLORWAYS[id];
  const [a, b, d] = c.fade ? [c.fade[0], c.fade[2], c.fade[5]] : [c.caps.alpha.cap, c.caps.mod.cap, c.caps.accent.cap];
  return <i className="caps" style={{ '--a': a, '--b': b, '--c': d } as CSSProperties} aria-hidden />;
}

/** The keyboard itself: connecting it, how it is doing, and which one it is. */
export function KeyboardMenu({ dim }: { dim: boolean }) {
  const { colorway, setColorway, toggleRoom, device, connect } = useStore();
  const linked = device.status === 'ready' || device.status === 'writing';
  const link = { wired: 'USB cable', wireless: '2.4 GHz', bluetooth: 'Bluetooth' }[device.link ?? 'wireless'];
  const battery = device.battery !== null && `${device.battery}%`;

  return (
    <div className="keyboard">
      <Links />
      <button type="button" className="keyboard-button" popoverTarget="keyboard-menu" aria-label={linked ? undefined : 'Your keyboard'}>
        <Caps id={colorway} />
        {linked && <span>{['F87 Pro', battery].filter(Boolean).join(', ')}</span>}
        <Icon name="open" size={16} />
      </button>
      {!linked && (
        <button
          type="button"
          className="connect"
          disabled={device.status === 'connecting'}
          data-busy={device.status === 'connecting' || undefined}
          style={{ '--progress': device.progress } as CSSProperties}
          onClick={() => void connect()}
        >
          {device.status === 'connecting' ? 'Reading…' : 'Connect keyboard'}
        </button>
      )}
      <div id="keyboard-menu" className="keyboard-menu" popover="auto">
        <p role="status">{linked ? ['Connected', link, battery && `battery ${battery}`].filter(Boolean).join(', ') : 'Not connected'}</p>
        <div role="group" aria-label="Keyboard colour">
          {(Object.keys(COLORWAYS) as ColorwayId[]).map((id) => (
            <button key={id} type="button" aria-pressed={id === colorway} onClick={() => setColorway(id)}>
              <Caps id={id} />
              {COLORWAYS[id].name}
            </button>
          ))}
        </div>
        {linked && (
          <button type="button" disabled={device.status === 'writing'} onClick={() => void connect()}>
            <Icon name="plus" />
            Connect another way
          </button>
        )}
        <button type="button" onClick={() => toggleRoom(dim)}>
          <Icon name={dim ? 'sun' : 'moon'} />
          {dim ? 'Turn the room lights on' : 'Turn the room lights off'}
        </button>
        <Links named />
      </div>
    </div>
  );
}
