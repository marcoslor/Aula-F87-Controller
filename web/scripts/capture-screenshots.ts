#!/usr/bin/env bun
/**
 * Takes the README's screenshots. Needs Chrome and the app on port 3000
 * (`bun run build && bun run start`).
 *
 *   bun run capture [url]
 */

import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const URL = process.argv[2] ?? 'http://localhost:3000';
const OUT = resolve(import.meta.dir, '../../docs/screenshots');

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
/** A page that remembers nothing of the ones before it. */
const open = async (path: string) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10_000);
  await page.goto(new globalThis.URL(path, URL).href);
  return page;
};
let page = await open('/');

const button = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
const section = (name: string) => page.locator('.tabs').getByRole('button', { name, exact: true }).click();
const shoot = async (name: string) => {
  // Off everything, or whatever is pointed at plays on the board.
  await page.mouse.move(720, 4);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
};

await button('Blossom');
await shoot('light');

await page.locator('.shelves').getByRole('button', { name: 'Painted' }).click();
await button('Vapor');
await shoot('paint');

await button('Scenes');
await button('Neon city');
await shoot('scenes');

await section('Keys');
await button('Fn');
await shoot('keys');

await section('Macros');
await page.getByText('Type out some text').first().click();
await page.getByPlaceholder('Text to type out').fill('Hello');
await button('Add');
await shoot('macros');

// The F75's and F99's own pages show these too, as webp: cwebp -q 82 f75.png -o ../../web/public/f75.webp
for (const id of ['f75', 'f99']) {
  await page.close();
  page = await open(`/?keyboard=${id}`);
  await button('Stream');
  await shoot(id);
}
await page.close();
page = await open('/?keyboard=f75');
await section('Keys');
await shoot('f75-lit');

await page.close();
page = await open('/ascii');
await page.waitForTimeout(800);
await page.keyboard.type('caps = esc');
await page.keyboard.press('Enter');
await page.keyboard.type('fn+j = ');
await shoot('ascii');

await browser.close();
