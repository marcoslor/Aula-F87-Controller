/**
 * The app in a real Chrome, saving to AULA's own firmware in an emulator.
 *
 *   bun run dev                # in one terminal
 *   bun run test:browser       # in another, or with the address of a site
 */

import { chromium } from 'playwright';
import { MODELS } from '@/lib/models';
import { FirmwareKeyboard } from './firmware/keyboard';

const site = process.argv[2] ?? 'http://localhost:3000';
const F87 = MODELS.f87;
const steps: string[] = [];
const check = (what: string, ok: boolean) => {
  steps.push(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  console.log(steps.at(-1));
  if (!ok) process.exitCode = 1;
};

let keyboard = new FirmwareKeyboard(new Uint8Array(await Bun.file(new URL('firmware/f87.bin', import.meta.url)).arrayBuffer()));
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(15_000);
page.on('pageerror', (e) => check(`no errors on the page: ${e.message}`, false));
await page.exposeFunction('exchange', (report: number[]) => keyboard.exchange(Uint8Array.from(report)).map((p) => [...p]));
await page.addInitScript(() => {
  const heard = new Set<(e: unknown) => void>();
  const say = (window as unknown as { exchange(r: number[]): Promise<number[][]> }).exchange;
  const dongle = {
    vendorId: 0x3554,
    productId: 0xfa09,
    productName: '2.4G Wireless Receiver',
    opened: false,
    collections: [{ usagePage: 0xff02, usage: 2 }],
    async open() {
      this.opened = true;
    },
    async close() {
      this.opened = false;
    },
    addEventListener: (_: string, fn: (e: unknown) => void) => heard.add(fn),
    removeEventListener: (_: string, fn: (e: unknown) => void) => heard.delete(fn),
    async sendReport(id: number, data: Uint8Array) {
      for (const packet of await say([id, ...new Uint8Array(data)])) {
        heard.forEach((fn) => fn({ reportId: packet[0], data: new DataView(Uint8Array.from(packet.slice(1)).buffer) }));
      }
    },
  };
  const hid = Object.assign(new EventTarget(), {
    requestDevice: async () => (sessionStorage.setItem('allowed', '1'), [dongle]),
    getDevices: async () => (sessionStorage.getItem('allowed') ? [dongle] : []),
  });
  Object.defineProperty(navigator, 'hid', { value: hid });
});

const tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
const save = async () => {
  await page.keyboard.press('ControlOrMeta+KeyS');
  await page.waitForFunction(() => /saved/i.test(document.body.innerText) || !document.querySelector('.save-button'), null, { timeout: 30_000 });
  await page.waitForTimeout(1500);
};

await page.goto(site);
await page.getByRole('button', { name: 'Connect keyboard', exact: true }).click();
const mine = page.locator('[popovertarget=keyboard-menu]');
await page.locator('.connect').waitFor({ state: 'detached' });
check('connecting picks the right keyboard by itself', /^F87(,|$)/.test((await mine.innerText()).trim()));

await page.getByRole('button', { name: 'Ripples', exact: true }).click();
await save();
check('an effect runs on the keyboard after Save', keyboard.effect === 7);

await tab('Keys');
await page.locator(`#key-${F87.byCode.get('CapsLock')!.index}`).focus();
await page.keyboard.press('Enter');
await page.getByRole('button', { name: 'Press a key to assign' }).click();
await page.keyboard.press('KeyT');
await save();

keyboard = keyboard.restart();
await page.reload();
await page.locator('.connect').waitFor({ state: 'detached' });
await page.waitForTimeout(1500);
check('it reconnects after a reload', /^F87(,|$)/.test((await mine.innerText()).trim()));
await tab('Keys');
const caps = await page.locator(`#key-${F87.byCode.get('CapsLock')!.index}`).innerText();
check(`a remapped key survives switching both off: ${caps}`, /: T$/.test(caps));
await tab('Light');
check('and so does the effect', (await page.getByRole('button', { name: 'Ripples', exact: true }).getAttribute('aria-pressed')) === 'true');
await page.screenshot({ path: process.env.SHOT });

await Promise.race([browser.close(), Bun.sleep(3000)]);
process.exit();
