'use client';

import { useRef } from 'react';
import { useStore } from '@/state/store';
import { Icon } from './Icon';

/** Everything the keyboard stores, under a name, to switch between from anywhere. */
export function ProfileMenu() {
  const { profiles, draft, useProfile: take, saveProfile, setMode, set } = useStore();
  const menu = useRef<HTMLDivElement>(null);
  const now = profiles.find((p) => p.id === draft.setup);
  const then = (act: () => void) => () => {
    menu.current?.hidePopover();
    act();
  };
  return (
    <div className="profile">
      <button type="button" className="keyboard-button" popoverTarget="profile-menu">
        <span>{now ? now.name || 'Unnamed' : 'Profile'}</span>
        <Icon name="open" size={16} />
      </button>
      <div ref={menu} id="profile-menu" className="keyboard-menu profile-menu" popover="auto">
        <p>Lighting, keys, macros and settings together.{now && ' Saving to the keyboard updates the one you’re in.'}</p>
        {profiles.length > 0 && (
          <div role="group" aria-label="Profiles">
            {profiles.map((p) => (
              <button key={p.id} type="button" aria-pressed={p === now} onClick={then(() => p !== now && take(p.id))}>
                <span>{p.name || 'Unnamed'}</span>
              </button>
            ))}
          </div>
        )}
        <button type="button" className="menu-new" onClick={then(() => saveProfile())}>
          <Icon name="plus" />
          {now ? 'New from this one' : 'New from what’s here'}
        </button>
        <button type="button" onClick={then(() => (setMode('board'), set({ boardView: 'setups' })))}>
          Manage profiles
        </button>
      </div>
    </div>
  );
}
