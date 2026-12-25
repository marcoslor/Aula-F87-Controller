import type { Metadata } from 'next';
import type { GUIDES } from '@/lib/site';

/** The same page in two languages, which search engines pick from. */
const HELP = { en: '/help', 'pt-BR': '/pt', 'x-default': '/help' };

/** A title that already says what it's for goes without the site's name after it. */
export function guide(path: (typeof GUIDES)[number]['path'], title: string, description: string): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path, ...((path === '/help' || path === '/pt') && { languages: HELP }) },
    openGraph: { type: 'article', title, description, url: path, locale: path === '/pt' ? 'pt_BR' : 'en_US', images: '/opengraph-image.png' },
  };
}
