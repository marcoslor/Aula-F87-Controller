import Link from 'next/link';
import { SITE } from '@/lib/site';
import { guide } from '../guide';

export const metadata = guide(
  '/help',
  'AULA F87 Software: How to Set Up Your F87 Pro, No Download',
  'How to change the lighting, keys and macros on an AULA F87 Pro from your browser, with no driver to install. Works on Mac, Windows and Linux.',
);

export default function Page() {
  return (
    <>
      <h1>AULA F87 software, without the download</h1>
      <p>
        This is a free web app that does the job of AULA’s Windows driver for the F87 Pro. It runs in Chrome or Edge on Mac, Windows and Linux.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img src="/app.webp" width={1440} height={900} alt="AULA F87 software showing a 3D F87 Pro with an RGB lighting effect" />

      <h2>Set it up</h2>
      <ol>
        <li>
          Open <Link href="/">the app</Link> in Chrome or Edge on a computer. Firefox and Safari can’t talk to keyboards.
        </li>
        <li>Plug in the 2.4 GHz dongle. The USB cable and Bluetooth are supported too, but have had less testing.</li>
        <li>Press Connect keyboard and pick yours from the browser’s list.</li>
        <li>Change what you like, then press Save.</li>
      </ol>
      <p>
        Nothing in the list? See <Link href="/not-detected">keyboard not detected</Link>.
      </p>

      <h2>What can I change?</h2>
      <ul>
        <li>RGB effects, with their colours, speed and brightness</li>
        <li>The colour of each key, starting from a blank board or a ready-made design</li>
        <li>The side lights and the strip by the badge</li>
        <li>What any key does, including with Fn held</li>
        <li>Macros, recorded or typed</li>
        <li>Profiles, which you can export to a file</li>
      </ul>

      <h2>How do I change the colour without software?</h2>
      <p>
        Hold Fn and press Insert for the next effect, or Delete for the next colour. The rest are in <Link href="/shortcuts">Fn shortcuts</Link>.
      </p>

      <h2>Is it safe?</h2>
      <p>It sends only the settings AULA’s own software does, and never touches the firmware. Your settings stay in your browser, with no account.</p>

      <h2>Which keyboards does it work with?</h2>
      <p>
        It’s made for the AULA F87 Pro and tested on one. More AULA keyboards are planned. Other versions of the F87, such as the F87 Pro V2, can have different electronics inside. If yours doesn’t
        show up or doesn’t behave, <a href={`${SITE.repo}/issues`}>open an issue</a>.
      </p>

      <h2>Is this AULA’s official software?</h2>
      <p>No. It’s an independent project, and its code is on <a href={SITE.repo}>GitHub</a>. Firmware updates still need AULA’s own tools.</p>
    </>
  );
}
