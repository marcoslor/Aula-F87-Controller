import { SITE } from '@/lib/site';

const LINKS = [
  {
    name: 'Help',
    short: 'Help',
    href: '/help',
    icon: <path fill="none" stroke="currentColor" strokeWidth="2.1" d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM9.3 9.6a2.7 2.7 0 1 1 4 2.4c-.9.5-1.3 1-1.3 2M12 15.8v2" />,
  },
  {
    name: 'Source code on GitHub',
    short: 'GitHub',
    href: SITE.repo,
    icon: (
      <path
        fill="currentColor"
        d="M12 1.5a10.5 10.5 0 0 0-3.32 20.46c.52.1.72-.22.72-.5v-1.95c-2.92.64-3.54-1.24-3.54-1.24-.48-1.21-1.17-1.54-1.17-1.54-.95-.65.07-.64.07-.64 1.06.08 1.61 1.09 1.61 1.09.94 1.6 2.46 1.14 3.06.87.1-.68.37-1.14.67-1.4-2.33-.27-4.78-1.17-4.78-5.19 0-1.15.41-2.08 1.08-2.82-.1-.26-.47-1.33.1-2.78 0 0 .89-.28 2.9 1.08a10.02 10.02 0 0 1 5.27 0c2.01-1.36 2.89-1.08 2.89-1.08.58 1.45.22 2.52.11 2.78.67.74 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.72.96.72 1.95v2.87c0 .28.18.61.72.5A10.5 10.5 0 0 0 12 1.5Z"
      />
    ),
  },
  {
    name: 'Buy me a coffee',
    short: 'Buy me a coffee',
    href: 'https://buymeacoffee.com/marcoslor',
    icon: <path fill="none" stroke="currentColor" strokeWidth="2.1" d="M4 9.5h13V15a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M13 3v3" />,
  },
];

/** Help, where this comes from, and how to thank whoever made it. In a menu, with their names. */
export function Links({ named = false }: { named?: boolean }) {
  return (
    <div className={named ? 'links-named' : 'links'}>
      {LINKS.map(({ name, short, href, icon }) => (
        <a key={href} href={href} target="_blank" rel="noreferrer" aria-label={named ? undefined : name} title={named ? undefined : name}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
            {icon}
          </svg>
          {named && short}
        </a>
      ))}
    </div>
  );
}
