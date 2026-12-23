export const SITE = {
  url: 'https://aula-keyboard-software.vercel.app',
  /** What people type when they look for this. */
  name: 'AULA Keyboard Software',
  description:
    'Free AULA F87 Pro software that runs in your browser on Mac, Windows and Linux. Change RGB lighting, colour each key, remap keys and record macros. No driver to install.',
  repo: 'https://github.com/marcoslor/aula-keyboard-software',
};

/** Every page meant for search engines, apart from the app itself. */
export const GUIDES = [
  { path: '/help', name: 'Help' },
  { path: '/supported', name: 'What it supports' },
  { path: '/mac', name: 'Mac' },
  { path: '/linux', name: 'Linux' },
  { path: '/not-detected', name: 'Keyboard not detected' },
  { path: '/shortcuts', name: 'Fn shortcuts' },
  { path: '/pt', name: 'Português' },
] as const;
