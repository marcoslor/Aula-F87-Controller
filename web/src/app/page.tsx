import type { Metadata } from 'next';
import { MODEL_LIST } from '@/lib/models';
import { SITE } from '@/lib/site';
import { App } from '@/ui/App';

export const metadata: Metadata = { alternates: { canonical: '/' } };

const ABOUT = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: SITE.name,
  alternateName: ['AULA Software', ...MODEL_LIST.map((m) => `AULA ${m.name} Software`)],
  url: SITE.url,
  description: SITE.description,
  image: `${SITE.url}/app.webp`,
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'macOS, Windows, Linux, ChromeOS',
  browserRequirements: 'Needs WebHID: Chrome or Edge on a computer',
  license: `${SITE.repo}/blob/main/LICENSE`,
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  sameAs: SITE.repo,
};

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ABOUT) }} />
      <App />
    </>
  );
}
