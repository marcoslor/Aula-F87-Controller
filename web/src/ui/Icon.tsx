const PATHS = {
  undo: 'M7 5 3 9l4 4M3 9h9a5 5 0 0 1 0 10H8',
  redo: 'm15 5 4 4-4 4M19 9h-9a5 5 0 0 0 0 10h4',
  disk: 'M4 4h11l3 3v11H4ZM8 4v4h6V4M7.5 18v-6h7v6',
  open: 'm6 9 5 5 5-5',
  enter: 'M19 5v7H5m5-5-5 5 5 5',
  sun: 'M11 7.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM11 2v2M11 18v2M2 11h2M18 11h2M4.6 4.6 6 6M16 16l1.4 1.4M4.6 17.4 6 16M16 6l1.4-1.4',
  moon: 'M18 13.5A7.5 7.5 0 0 1 8.5 4a7.5 7.5 0 1 0 9.5 9.5Z',
  brush: 'M18 3 9.5 11.5M7 12c2 0 3 1.2 3 3 0 2.5-3 4-7 3.5 1.5-1 1.5-2.5 1.5-3.5C4.5 13.2 5.5 12 7 12Z',
  eraser: 'M9 18h10M5 14l8.5-8.5 5 5L11 18H8l-3-3Z',
  picker: 'm12 6 4 4M14 8l-8 8-3 3 1-4 8-8M13 5l2-2 4 4-2 2Z',
  gradient: 'M3 5h16v12H3ZM8 5v12M12 5v12M15 5v12',
  bin: 'M4 6h14M8 6V3h6v3M6 6l1 13h8l1-13M9.5 10v5M12.5 10v5',
  clock: 'M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM11 6.5V11l3.5 2',
  tick: 'm4 11 5 5 9-10',
  minus: 'M4 11h14',
  plus: 'M11 4v14M4 11h14',
  close: 'M5 5l12 12M17 5 5 17',
  more: 'M4.5 11h.01M11 11h.01M17.5 11h.01',
  rename: 'M4 18h3L17 8l-3-3L4 15ZM12.5 6.5l3 3',
  export: 'M11 14V3M7 7l4-4 4 4M4 13v5h14v-5',
  import: 'M11 3v11M7 10l4 4 4-4M4 13v5h14v-5',
  update: 'M17.5 8A7 7 0 0 0 5 7M4.5 14A7 7 0 0 0 17 15M5 3v4h4M17 19v-4h-4',
  record: 'M11 6a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
  search: 'M9.5 4a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM13.5 13.5 18 18',
  down: 'M11 4v13m-5-5 5 5 5-5',
  up: 'M11 18V5M6 10l5-5 5 5',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden>
      <path d={PATHS[name]} {...(name === 'more' && { strokeWidth: 3.4, strokeLinecap: 'round' })} {...(name === 'record' && { fill: 'currentColor' })} />
    </svg>
  );
}
