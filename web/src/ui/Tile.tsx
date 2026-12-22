'use client';

import type { ReactNode } from 'react';
import type { Draft } from '@/state/draft';
import { Icon, type IconName } from './Icon';
import { Owned, type MenuItem } from './Owned';
import { useTry } from './trying';

interface TileProps {
  name: string;
  on: boolean;
  note?: string;
  onClick: () => void;
  /** Only the picture. Pointed at, its name shows behind the keyboard. */
  bare?: boolean;
  /** Pointed at, it plays this on the board. */
  onTry?: () => Draft;
  children: ReactNode;
}

/** One thing to choose: what it looks like, then its name. */
export function Tile({ name, on, note, bare, onClick, onTry, field, children }: TileProps & { /** Takes the place of the name while that is changed. */ field?: ReactNode }) {
  const { stop, ...hover } = useTry(onTry);
  if (field) {
    return (
      <div className="tile" data-bare={bare || undefined} data-on={on || undefined}>
        {children}
        {field}
      </div>
    );
  }
  return (
    <button type="button" className="tile" data-bare={bare || undefined} aria-pressed={on} aria-label={bare ? name : undefined} title={bare ? undefined : name} onClick={() => (stop(), onClick())} {...hover}>
      {children}
      {!bare && (
        <span>
          <b>{name}</b>
          {note && <small>{note}</small>}
        </span>
      )}
    </button>
  );
}

/** A tile for something people made, with its own menu. */
export function OwnTile({ fresh, items, onName, onDelete, ...tile }: TileProps & { fresh?: boolean; items?: readonly MenuItem[]; onName: (name: string) => void; onDelete: () => void }) {
  return (
    <Owned name={tile.name} fresh={fresh} items={items} onName={onName} onDelete={onDelete}>
      {(field) => <Tile {...tile} field={field} />}
    </Owned>
  );
}

/** Makes one more. */
export function NewTile({ children = 'New', icon = 'plus', onClick }: { children?: ReactNode; icon?: IconName; onClick: () => void }) {
  return (
    <button type="button" className="tile-new" onClick={onClick}>
      <Icon name={icon} size={18} />
      <span>{children}</span>
    </button>
  );
}
