import Link from 'next/link';
import { SITE } from '@/lib/site';
import { guide } from '../guide';

export const metadata = guide(
  '/mac',
  'AULA Keyboard Software for Mac: RGB, Keys and Macros',
  'AULA’s drivers are for Windows. This free web app sets up your AULA keyboard on a Mac: lighting, key remapping and macros, straight from Chrome.',
);

export default function Page() {
  return (
    <>
      <h1>AULA keyboard software for Mac</h1>
      <p>
        AULA’s own drivers are for Windows. On a Mac you can use <Link href="/">this web app</Link> instead, with no virtual machine and nothing to install.
      </p>

      <h2>Set up your keyboard on macOS</h2>
      <ol>
        <li>
          Open <Link href="/">the app</Link> in Chrome or Edge. Safari can’t talk to keyboards.
        </li>
        <li>Plug in the 2.4 GHz dongle, or pair the keyboard over Bluetooth. Both have been used with an F87 Pro on a Mac, and the dongle is faster.</li>
        <li>Press Connect keyboard and pick yours.</li>
        <li>Change what you like, then press Save.</li>
      </ol>
      <p>
        If macOS asks to let the browser use Bluetooth or monitor input, allow it and reopen the browser. Both are under System Settings, Privacy &
        Security.
      </p>

      <h2>Turn on Mac mode</h2>
      <p>
        Hold Fn and press E for Mac mode, or W to go back to Windows mode. Some versions use other keys, so check your manual if nothing happens. You can
        also change any single key in the app, under Keys.
      </p>

      <h2>Prefer the terminal?</h2>
      <p>
        There’s a <a href={`${SITE.repo}/tree/main/python-cli`}>Python command line</a> for lighting, the sleep timer and debounce.
      </p>
    </>
  );
}
