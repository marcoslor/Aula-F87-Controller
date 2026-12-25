import Link from 'next/link';
import { KEYBOARDS, SITE } from '@/lib/site';
import { guide } from '../guide';

export const metadata = guide(
  '/help',
  'AULA Software: How to Set Up Your Keyboard, No Download',
  'How to change the lighting, keys and macros of an AULA keyboard from your browser, with no driver to install. Mac, Windows and Linux.',
);

export default function Page() {
  return (
    <>
      <h1>AULA keyboard software, without the download</h1>
      <p>
        This is a free web app that does the job of AULA’s Windows drivers. It runs in Chrome or Edge on Mac, Windows and Linux, and
        works with the {KEYBOARDS}. More keyboards are on the way.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img src="/app.webp" width={1440} height={900} alt="AULA keyboard software showing a keyboard in 3D with an RGB lighting effect" />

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

      <h2>How do I do it without software?</h2>
      <p>
        On the F87 and F87 Pro, hold Fn and press Insert for the next effect, or Delete for the next colour. On the F75 and F99 it’s Fn and \, or Tab. See
        <Link href="/change-color">all the lighting shortcuts</Link>, how to <Link href="/bluetooth">pair over Bluetooth</Link>, <Link href="/battery">check the battery</Link>{' '}
        or <Link href="/reset">reset the keyboard</Link>, or every shortcut for the <Link href="/f75">F75</Link>, <Link href="/f87">F87</Link> and <Link href="/f99">F99</Link>.
      </p>

      <h2 id="safe">Is it safe?</h2>
      <p>
        We worked out how AULA’s keyboards talk by reverse-engineering their stock firmware and AULA’s own controller software. The app sends the same kind of
        settings that software does, and never touches the firmware.
      </p>
      <p>
        So that it doesn’t break your keyboard, every change to the app is tested automatically against AULA’s firmware, running in an emulator. The tests check
        that it understands what the app sends, keeps it, and that nothing but its settings is written. That firmware is the F87’s, over the 2.4 GHz dongle. It’s{' '}
        <a href={`${SITE.repo}/tree/main/web/test/firmware`}>all on GitHub</a>.
      </p>
      <p>Your settings stay in your browser, with no account.</p>

      <h2>Which keyboards does it work with?</h2>
      <p>
        The {KEYBOARDS}. See <Link href="/supported">what it supports</Link> for which have been tried for real, and how it compares with AULA’s own software.
      </p>

      <h2>Is this AULA’s official software?</h2>
      <p>No. It’s an independent, open source project, and its code is on <a href={SITE.repo}>GitHub</a>. Firmware updates still need AULA’s own tools.</p>
    </>
  );
}
