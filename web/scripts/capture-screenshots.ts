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
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(URL);

const button = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
const section = (name: string) => page.locator('.tabs').getByRole('button', { name, exact: true }).click();
const colorway = async (name: string) => {
  await page.locator('[popovertarget=keyboard-menu]').click();
  await button(name);
  await page.keyboard.press('Escape');
};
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

await colorway('Cool Black');
await section('Light');
await button('Aurora');
await shoot('cool-black');

// The F75's and F99's own pages show these too, as webp: cwebp -q 82 f75.png -o ../../web/public/f75.webp
for (const id of ['f75', 'f99']) {
  await page.goto(new globalThis.URL(`/?keyboard=${id}`, URL).href);
  await section('Light');
  await button('Stream');
  await shoot(id);
}
await page.goto(new globalThis.URL('/?keyboard=f75', URL).href);
await section('Keys');
await shoot('f75-lit');

await page.goto(new globalThis.URL('/?keyboard=f87pro', URL).href);
await colorway('Blue Gradient');
await page.goto(new globalThis.URL('/ascii', URL).href);
await page.waitForTimeout(800);
await page.keyboard.type('caps = esc');
await page.keyboard.press('Enter');
await page.keyboard.type('fn+j = ');
await shoot('ascii');

await browser.close();
