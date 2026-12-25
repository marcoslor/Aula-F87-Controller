import Link from 'next/link';
import { KEYBOARDS, SITE } from '@/lib/site';
import { guide } from '../guide';

export const metadata = guide(
  '/not-detected',
  'AULA Software Not Detecting Your Keyboard? How to Fix It',
  'What to check when AULA’s software, or this web app, doesn’t find your keyboard: the connection mode, sleep, the browser and permissions.',
);

export default function Page() {
  return (
    <>
      <h1>AULA software not detecting your keyboard?</h1>
      <p>Start at the top. The quick checks come first.</p>

      <h2>1. Wake it up</h2>
      <p>A sleeping keyboard doesn’t answer the computer at all. Press any key on it, then try again.</p>

      <h2>2. Use the 2.4 GHz dongle</h2>
      <p>
        Plug the dongle straight into the computer, then hold Fn and press the ` key, left of 1, to switch the keyboard to 2.4 GHz. AULA’s own software doesn’t
        work over Bluetooth. <Link href="/">This web app</Link> does, but the dongle is quicker and better tested.
      </p>

      <p>
        Still nothing? <Link href="/bluetooth">Pair the dongle again</Link>.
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

      <h2>6. Check which keyboard you have</h2>
      <p>
        AULA sells different keyboards under nearly the same name, and software for one may not find another. The web app knows the {KEYBOARDS}, but not
        the F75 Max, F87 Pro V2 or F99 Pro. AULA HUB is the other way round: it looks for newer models, and doesn’t list the original F87 Pro. If yours still isn’t listed, <a href={`${SITE.repo}/issues`}>open an issue</a> with the exact model on its underside.
      </p>
    </>
  );
}
