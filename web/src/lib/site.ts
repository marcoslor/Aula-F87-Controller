export const SITE = {
  url: 'https://aula-keyboard-software.vercel.app',
  /** What people type when they look for this. */
  name: 'AULA Keyboard Software',
  description:
    'Free software for the AULA F75, F87, F87 Pro and F99 that runs in your browser on Mac, Windows and Linux. Change RGB lighting, remap keys and record macros. No driver.',
  repo: 'https://github.com/marcoslor/aula-keyboard-software',
};

/** Every page meant for search engines, apart from the app itself. */
export const GUIDES = [
  { path: '/help', name: 'Help' },
  { path: '/supported', name: 'What it supports' },
  { path: '/f75', name: 'AULA F75' },
  { path: '/f99', name: 'AULA F99' },
  { path: '/mac', name: 'Mac' },
  { path: '/linux', name: 'Linux' },
  { path: '/not-detected', name: 'Keyboard not detected' },
  { path: '/shortcuts', name: 'F87 Pro shortcuts' },
  { path: '/pt', name: 'Português' },
] as const;
