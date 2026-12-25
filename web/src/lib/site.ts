import { MODEL_LIST } from './models';

/** "F75, F87 Pro, F87 and F99", growing with the models the app knows. */
export const KEYBOARDS = new Intl.ListFormat('en-GB').format(MODEL_LIST.map((m) => m.name));

export const SITE = {
  url: 'https://aula-keyboard-software.vercel.app',
  /** What people type when they look for this. */
  name: 'AULA Keyboard Software',
  description: `Free software for AULA keyboards that runs in your browser on Mac, Windows and Linux. Change RGB lighting, remap keys and record macros. No driver. Works with the ${KEYBOARDS}.`,
  repo: 'https://github.com/marcoslor/aula-keyboard-software',
};

/** Every page meant for search engines, apart from the app itself. */
export const GUIDES = [
  { path: '/help', name: 'Help' },
  { path: '/supported', name: 'What it supports' },
  { path: '/f75', name: 'AULA F75' },
  { path: '/f87', name: 'AULA F87' },
  { path: '/f99', name: 'AULA F99' },
  { path: '/change-color', name: 'Change the color' },
  { path: '/bluetooth', name: 'Bluetooth pairing' },
  { path: '/battery', name: 'Check the battery' },
  { path: '/reset', name: 'Factory reset' },
  { path: '/mac', name: 'Mac' },
  { path: '/linux', name: 'Linux' },
  { path: '/not-detected', name: 'Keyboard not detected' },
  { path: '/pt', name: 'Português' },
] as const;
