import type { MetadataRoute } from 'next';
import { GUIDES, SITE } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: SITE.url }, ...GUIDES.map(({ path }) => ({ url: SITE.url + path }))];
}
