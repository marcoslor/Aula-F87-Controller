import Link from 'next/link';
import { SITE } from '@/lib/site';
import { guide } from '../guide';

export const metadata = guide(
  '/not-detected',
  'AULA F87 Software Not Detecting Keyboard? How to Fix It',
  'What to check when the AULA F87 or F87 Pro software doesn’t find your keyboard: the connection mode, sleep, the browser and permissions.',
);

export default function Page() {
  return (
    <>
      <h1>AULA F87 software not detecting your keyboard?</h1>
      <p>Start at the top. The quick checks come first.</p>

      <h2>1. Wake it up</h2>
      <p>A sleeping F87 Pro doesn’t answer the computer at all. Press any key on it, then try again.</p>

      <h2>2. Use the 2.4 GHz dongle</h2>
      <p>
        Plug the dongle straight into the computer, then hold Fn and press the ` key, left of 1, to switch the keyboard to 2.4 GHz. AULA’s own software doesn’t
        work over Bluetooth. <Link href="/">This web app</Link> does, but the dongle is quicker and better tested.
      </p>

      <h2>3. Use Chrome or Edge</h2>
      <p>For the web app, the browser has to support WebHID. Firefox, Safari and phones don’t.</p>

      <h2>4. Close other keyboard software</h2>
      <p>Quit AULA’s driver and any other tab with the app open. Two programs talking to the keyboard at once can mix up its answers.</p>

      <h2>5. Check permissions</h2>
      <ul>
        <li>
          On Linux, the keyboard needs a udev rule. Copy it from <Link href="/linux">the Linux guide</Link>.
        </li>
        <li>On a Mac, look under System Settings, Privacy & Security, for Input Monitoring and Bluetooth, and allow your browser.</li>
        <li>Work and school computers can block browsers from using USB devices.</li>
      </ul>

      <h2>6. Check which F87 you have</h2>
      <p>
        AULA sells several keyboards under this name, and they don’t all have the same electronics inside, so software for one may not find another. The web
        app is made for the F87 Pro. If yours still isn’t listed, <a href={`${SITE.repo}/issues`}>open an issue</a> with the exact model on its underside.
      </p>
    </>
  );
}
