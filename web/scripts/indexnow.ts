#!/usr/bin/env bun
/**
 * Tells Bing, and the others that share IndexNow, which pages there are.
 * Google doesn't take part. Run it once new pages are live:
 *
 *   bun run indexnow
 */

import { GUIDES, SITE } from '@/lib/site';

/** Public on purpose: the same file on the site shows that it's ours. */
const key = '68b24b2b2d4616d4e2604dbe4740c543';
const urlList = [SITE.url, ...GUIDES.map(({ path }) => SITE.url + path)];

const answer = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(SITE.url).host, key, urlList }),
});
console.log(answer.status, answer.statusText, await answer.text());
if (!answer.ok) process.exit(1);
