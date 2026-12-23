/** Vercel gives the shortest production domain, so a new domain needs no change here. */
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? 'aula-f87-controller.vercel.app';

export const SITE = {
  url: `https://${host}`,
  /** What people type when they look for this. */
  name: 'AULA F87 Software',
  description:
    'Free AULA F87 Pro software that runs in your browser on Mac, Windows and Linux. Change RGB lighting, colour each key, remap keys and record macros. No driver to install.',
  repo: 'https://github.com/marcoslor/aula-f87-software',
};

/** Every page meant for search engines, apart from the app itself. */
export const GUIDES = [
  { path: '/help', name: 'Help' },
  { path: '/mac', name: 'Mac' },
  { path: '/linux', name: 'Linux' },
  { path: '/not-detected', name: 'Keyboard not detected' },
  { path: '/shortcuts', name: 'Fn shortcuts' },
  { path: '/pt', name: 'Português' },
] as const;
