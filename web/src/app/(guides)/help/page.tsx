import Link from 'next/link';
import { SITE } from '@/lib/site';
import { guide } from '../guide';

export const metadata = guide(
  '/help',
  'AULA F87 Software: How to Set Up Your F87 Pro, No Download',
  'How to change the lighting, keys and macros on an AULA F87 Pro from your browser, with no driver to install. Works on Mac, Windows and Linux.',
);

const TESTED = [
  ['2.4 GHz dongle', 'Tested on a real keyboard, on a Mac'],
  ['Bluetooth', 'Tested on a real keyboard, on a Mac. Slower to read'],
  ['USB cable', 'Supported, not tested on a real keyboard yet'],
  ['Windows and Linux', 'Supported in Chrome and Edge, not tested with a keyboard yet'],
];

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
        <li>Plug in the 2.4 GHz dongle, or pair the keyboard over Bluetooth. The dongle is faster.</li>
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
      <p>The AULA F87 Pro. More AULA keyboards are planned.</p>
      <table>
        <tbody>
          {TESTED.map(([what, status]) => (
            <tr key={what}>
              <th scope="row">{what}</th>
              <td>{status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        If you try one that isn’t tested, <a href={`${SITE.repo}/issues`}>tell us how it went</a>.
      </p>

      <h2>What about AULA HUB?</h2>
      <p>
        <a href="https://www.aulastar.com/aula-hub/">AULA HUB</a> is AULA’s own web app. It lists the F87 Pro V2, F75, F99 and F108 Pro, so use it if you have
        one of those. It doesn’t list the original F87 Pro, which is what this app is for. AULA says HUB works over the cable or the 2.4 GHz dongle, but not
        over Bluetooth.
      </p>

      <h2>Is this AULA’s official software?</h2>
      <p>No. It’s an independent, open source project, and its code is on <a href={SITE.repo}>GitHub</a>. Firmware updates still need AULA’s own tools.</p>
    </>
  );
}
