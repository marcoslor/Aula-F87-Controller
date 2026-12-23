import type { Metadata } from 'next';
import type { GUIDES } from '@/lib/site';

/** A title that already says what it's for goes without the site's name after it. */
export function guide(path: (typeof GUIDES)[number]['path'], title: string, description: string): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { type: 'article', title, description, url: path, locale: path === '/pt' ? 'pt_BR' : 'en_US', images: '/opengraph-image.png' },
  };
}
