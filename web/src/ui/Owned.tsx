'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { useStore } from '@/state/store';
import { Icon, type IconName } from './Icon';

export interface MenuItem {
  name: string;
  icon?: IconName;
  onClick: () => void;
}

/**
 * Something people made. It's renamed where its name is and deleted from its own
 * menu, as in file managers: "…" or a right click, a double click or F2 to
 * rename, Delete to delete. Deleting asks nothing, because undo brings it back.
 */
export function Owned({
  name,
  fresh = false,
  longest,
  items = [],
  onName,
  onDelete,
  className,
  children,
}: {
  name: string;
  /** Just made, so it asks for a name at once. */
  fresh?: boolean;
  longest?: number;
  /** What else can be done with it, between renaming and deleting. */
  items?: readonly MenuItem[];
  onName: (name: string) => void;
  onDelete: () => void;
  className?: string;
  /** Draws it, with this in place of its name while that is being changed. */
  children: (field: ReactNode) => ReactNode;
}) {
  const [renaming, setRenaming] = useState(fresh);
  const box = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const done = (next: string | null, back: boolean) => {
    setRenaming(false);
    if (next?.trim() && next.trim() !== name) onName(next.trim());
    // From the keyboard, carry on from where this was.
    if (back) requestAnimationFrame(() => box.current?.querySelector('button')?.focus());
  };

  const all: MenuItem[] = [{ name: 'Rename', icon: 'rename', onClick: () => setRenaming(true) }, ...items, { name: 'Delete', icon: 'bin', onClick: onDelete }];

  const onKey = (e: KeyboardEvent) => {
    if (renaming || menu.current?.contains(e.target as Node)) return;
    if (e.key === 'F2') setRenaming(true);
    else if (e.key === 'Delete' || e.key === 'Backspace') onDelete();
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={box}
      className={className ? `owned ${className}` : 'owned'}
      onKeyDown={onKey}
      onDoubleClick={(e) => !menu.current?.contains(e.target as Node) && !(e.target as Element).closest('.more') && setRenaming(true)}
      onContextMenu={(e) => {
        if (renaming) return;
        e.preventDefault();
        openMenu(menu.current!, e.clientX, e.clientY, e.clientY);
      }}
    >
      {children(renaming ? <NameField value={name} longest={longest} onDone={done} /> : null)}
      {!renaming && (
        <Opener menu={menu} className="more" label={`More for ${name}`}>
          <Icon name="more" size={18} />
        </Opener>
      )}
      <Menu ref={menu} label={name} items={all} />
    </div>
  );
}

/** A button with a few things behind it. */
export function MenuButton({ children, items }: { children: string; items: readonly MenuItem[] }) {
  const menu = useRef<HTMLDivElement>(null);
  return (
    <>
      <Opener menu={menu} className="button">
        {children}
        <Icon name="open" size={16} />
      </Opener>
      <Menu ref={menu} label={children} items={items} />
    </>
  );
}

function Opener({ menu, className, label, children }: { menu: RefObject<HTMLDivElement | null>; className: string; label?: string; children: ReactNode }) {
  // Pressing it again closes the menu before the click arrives.
  const wasOpen = useRef(false);
  return (
    <button
      type="button"
      className={className}
      aria-haspopup="menu"
      aria-label={label}
      title={label && 'Rename, delete and more'}
      onPointerDown={() => (wasOpen.current = menu.current!.matches(':popover-open'))}
      onClick={(e) => {
        const at = e.currentTarget.getBoundingClientRect();
        if (!wasOpen.current) openMenu(menu.current!, at.left, at.top - 6, at.bottom + 6);
        wasOpen.current = false;
      }}
    >
      {children}
    </button>
  );
}

function Menu({ ref, label, items }: { ref: RefObject<HTMLDivElement | null>; label: string; items: readonly MenuItem[] }) {
  return (
    <div ref={ref} className="keyboard-menu item-menu" popover="auto" role="menu" aria-label={label} onKeyDown={walk}>
      {items.map((item) => (
        <button
          key={item.name}
          type="button"
          role="menuitem"
          onClick={(e) => {
            e.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
            item.onClick();
          }}
        >
          {item.icon && <Icon name={item.icon} />}
          {item.name}
        </button>
      ))}
    </div>
  );
}

/** By a point, or off a button's edges, on the side with room for it. */
function openMenu(el: HTMLElement, x: number, top: number, bottom: number) {
  if (!el.matches(':popover-open')) el.showPopover();
  const { offsetWidth: w, offsetHeight: h } = el;
  el.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
  el.style.top = `${Math.max(8, bottom + h + 8 > innerHeight ? top - h : bottom)}px`;
  el.querySelector('button')?.focus();
}

/** Up and down through a menu. */
function walk(e: KeyboardEvent<HTMLElement>) {
  const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!by) return;
  e.preventDefault();
  const all = [...e.currentTarget.querySelectorAll('button')];
  all[(all.indexOf(document.activeElement as HTMLButtonElement) + by + all.length) % all.length].focus();
}

/** Enter or a click elsewhere keeps the name, Escape doesn't. */
function NameField({ value, longest, onDone }: { value: string; longest?: number; onDone: (name: string | null, back: boolean) => void }) {
  const field = useRef<HTMLInputElement>(null);
  const over = useRef(false);
  const finish = (name: string | null, back = false) => {
    if (over.current) return;
    over.current = true;
    onDone(name, back);
  };

  useEffect(() => {
    const el = field.current!;
    el.focus();
    el.select();
    // The board doesn't take the focus when it's clicked.
    const away = (e: PointerEvent) => e.target !== el && el.blur();
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, []);

  return (
    <input
      ref={field}
      className="name-field"
      aria-label={`New name for ${value}`}
      defaultValue={value}
      maxLength={longest}
      spellCheck={false}
      onBlur={(e) => finish(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') finish(e.currentTarget.value, true);
        if (e.key === 'Escape') finish(null, true);
      }}
    />
  );
}

/** Says what was just deleted, next to where it was, with the way back. */
export function RemovedNote() {
  const { removed, draft, putBack } = useStore();
  if (!removed?.shown || (removed.tied && removed.then !== draft)) return null;
  return (
    <div className="removed" role="status">
      <p>
        Deleted <strong>{removed.name}</strong>
      </p>
      <button type="button" className="button" onClick={putBack}>
        Undo
      </button>
    </div>
  );
}

/** Things people made, side by side, with a menu on the open one. */
export function OwnTabs<T extends string | number>({
  label,
  value,
  items,
  longest,
  menu,
  onPick,
  onName,
  onDelete,
  children,
}: {
  label: string;
  value: T | null;
  items: readonly { id: T; name: string }[];
  longest?: number;
  menu?: (id: T) => readonly MenuItem[];
  onPick: (id: T) => void;
  onName: (id: T, name: string) => void;
  onDelete: (id: T) => void;
  children?: ReactNode;
}) {
  return (
    <div className="pick own-tabs" role="group" aria-label={label}>
      {items.map((x) => (
        <Owned key={x.id} name={x.name || 'Unnamed'} longest={longest} items={menu?.(x.id)} onName={(n) => onName(x.id, n)} onDelete={() => onDelete(x.id)} className={x.id === value ? 'tab tab-open' : 'tab'}>
          {(field) =>
            field ?? (
              <button type="button" aria-pressed={x.id === value} onClick={() => onPick(x.id)}>
                {x.name || 'Unnamed'}
              </button>
            )
          }
        </Owned>
      ))}
      {children}
    </div>
  );
}
