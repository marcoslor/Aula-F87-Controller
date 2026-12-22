'use client';

import { useState, type ReactNode } from 'react';
import type { RGB } from '@/lib/hid/protocol';
import { hexToRgb, rgbToHex } from './color';
import { Icon, type IconName } from './Icon';

// One rule everywhere: words on the room's colour, and the chosen one is solid ink.

interface Option<T> {
  id: T;
  name: string;
  hint?: string;
  icon?: IconName;
}

/** Choose one of a few, all in view. */
export function Pick<T extends string | number>({
  label,
  value,
  options,
  onChange,
  size,
}: {
  label: string;
  value: T | null;
  options: readonly Option<T>[];
  onChange: (v: T) => void;
  size?: 'large';
}) {
  return (
    <div className="pick" data-size={size} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} title={o.hint && `${o.name}: ${o.hint}`} onClick={() => onChange(o.id)}>
          {o.icon && <Icon name={o.icon} size={18} />}
          {o.name}
        </button>
      ))}
    </div>
  );
}

export function Button({
  children,
  main,
  on,
  ...rest
}: {
  children: ReactNode;
  /** The one thing to press here. */
  main?: boolean;
  on?: boolean;
  disabled?: boolean;
  title?: string;
  type?: 'button' | 'submit';
  onClick?: () => void;
}) {
  return (
    <button type="button" className={main ? 'button button-main' : 'button'} data-on={on || undefined} {...rest}>
      {children}
    </button>
  );
}

export function HexInput({ value, onChange }: { value: RGB; onChange: (c: RGB) => void }) {
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <input
      className="field hex"
      aria-label="Hex colour"
      spellCheck={false}
      value={typing ?? rgbToHex(value)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setTyping(e.target.value);
        const c = hexToRgb(e.target.value);
        if (c) onChange(c);
      }}
      onBlur={() => setTyping(null)}
    />
  );
}
