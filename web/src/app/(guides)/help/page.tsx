import Link from 'next/link';
import { SITE } from '@/lib/site';
import { guide } from '../guide';

export const metadata = guide(
  '/help',
  'AULA F87 Software: How to Set Up Your F87 Pro, No Download',
  'How to change the lighting, keys and macros on an AULA F87 Pro, F87, F75 or F99 from your browser, with no driver to install. Mac, Windows and Linux.',
);

export default function Page() {
  return (
    <>
      <h1>AULA F87 software, without the download</h1>
      <p>
        This is a free web app that does the job of AULA’s Windows driver for the F87 Pro, F87, F75 and F99. It runs in Chrome or Edge on Mac, Windows and Linux.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img src="/app.webp" width={1440} height={900} alt="AULA F87 software showing a 3D F87 Pro with an RGB lighting effect" />

      <h2>Set it up</h2>
      <ol>
        <li>
          Open <Link href="/">the app</Link> in Chrome or Edge on a computer. Firefox and Safari can’t talk to keyboards.
        </li>
        <li>Plug in the 2.4 GHz dongle, or pair the keyboard over Bluetooth. The dongle is faster.</li>
        <li>Press Connect keyboard and pick yours from the browser’s list. The app sees which model it is.</li>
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
        On the F87 and F87 Pro, hold Fn and press Insert for the next effect, or Delete for the next colour. On the F75 and F99 it’s Fn and \, or Tab. The rest are in
        the shortcuts for the <Link href="/shortcuts">F87 Pro</Link>, <Link href="/f75">F75</Link> and <Link href="/f99">F99</Link>.
      </p>

      <h2>Is it safe?</h2>
      <p>It sends only the settings AULA’s own software does, and never touches the firmware. Your settings stay in your browser, with no account.</p>

      <h2>Which keyboards does it work with?</h2>
      <p>
        The AULA F87 Pro has been used with it. The F87, <Link href="/f75">F75</Link> and <Link href="/f99">F99</Link> should work, but nobody has told us yet. See <Link href="/supported">what it supports</Link>, and how it compares with AULA’s own software.
      </p>

      <h2>Is this AULA’s official software?</h2>
      <p>No. It’s an independent, open source project, and its code is on <a href={SITE.repo}>GitHub</a>. Firmware updates still need AULA’s own tools.</p>
    </>
  );
}
