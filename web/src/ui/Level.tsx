'use client';

import type { CSSProperties } from 'react';

const NAMES: Record<number, string[]> = {
  3: ['Slow', 'Medium', 'Fast'],
  5: ['Slowest', 'Slow', 'Medium', 'Fast', 'Fastest'],
};
const BRIGHTNESS = ['Lowest', 'Low', 'Medium', 'High', 'Full'];
/** Too many steps to have a name each. */
const percent = (stops: number) => Array.from({ length: stops }, (_, i) => (i ? `${Math.round((i / (stops - 1)) * 100)}%` : 'Lowest'));

interface Props {
  label: string;
  value: number;
  /** What each stop is called, lowest first. */
  names: readonly string[];
  onChange: (v: number) => void;
  onDone: () => void;
  /** The value is the thing to read, not the label. */
  big?: boolean;
}

/** A slider with a few stops, and the name of the one it's on. */
export function Level({ label, value, names, onChange, onDone, big }: Props) {
  const last = names.length - 1;
  return (
    <label className="level" data-big={big || undefined} style={{ '--at': value / last } as CSSProperties}>
      <span>{label}</span>
      <strong aria-hidden>{names[value]}</strong>
      <span className="level-track">
        {names.map((n, i) => (
          <i key={n} data-past={i <= value || undefined} />
        ))}
        <input
          type="range"
          min={0}
          max={last}
          value={value}
          aria-label={label}
          aria-valuetext={names[value]}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerUp={onDone}
          onKeyUp={onDone}
        />
      </span>
    </label>
  );
}

export function Brightness({ lowest, stops = 5, ...rest }: Omit<Props, 'label' | 'names'> & { lowest?: string; stops?: number }) {
  const names = stops === 5 ? BRIGHTNESS : percent(stops);
  return <Level label="Brightness" names={lowest ? [lowest, ...names.slice(1)] : names} {...rest} />;
}

export function Speed({ stops = 5, ...rest }: Omit<Props, 'label' | 'names'> & { stops?: 3 | 5 }) {
  return <Level label="Speed" names={NAMES[stops]} {...rest} />;
}
