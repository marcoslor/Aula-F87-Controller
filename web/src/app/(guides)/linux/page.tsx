import Link from 'next/link';
import { KEYBOARDS, SITE } from '@/lib/site';
import { guide } from '../guide';

export const metadata = guide(
  '/linux',
  'AULA Keyboard Software for Linux: RGB, Keys and Macros',
  'Set up an AULA keyboard on Linux from Chrome or Chromium: the udev rule it needs, then lighting, key remapping and macros with no Windows driver.',
);

const RULE = `sudo tee /etc/udev/rules.d/70-aula.rules <<'EOF'
KERNEL=="hidraw*", KERNELS=="*:3554:FA0[79].*", TAG+="uaccess"
KERNEL=="hidraw*", KERNELS=="*:258A:010C.*", TAG+="uaccess"
EOF
sudo udevadm control --reload-rules
sudo udevadm trigger`;

export default function Page() {
  return (
    <>
      <h1>AULA keyboard software for Linux</h1>
      <p>
        AULA’s own drivers are for Windows. On Linux you can use <Link href="/">this web app</Link> in Chrome, Chromium or Edge. It needs permission to
        reach the keyboard first.
      </p>

      <h2>1. Allow access to the keyboard</h2>
      <p>Linux keeps browsers away from raw USB devices. This rule lets whoever is logged in use the {KEYBOARDS}:</p>
      <pre>
        <code>{RULE}</code>
      </pre>
      <p>Then unplug the dongle or cable and plug it back in. The first line covers the 2.4 GHz dongle and Bluetooth, the second the USB cable.</p>

      <h2>2. Connect</h2>
      <ol>
        <li>
          Open <Link href="/">the app</Link>.
        </li>
        <li>Press Connect keyboard and pick yours.</li>
        <li>Change what you like, then press Save.</li>
      </ol>

      <h2>If it’s listed but won’t open</h2>
      <p>
        Check the rule first. A browser installed through Snap or Flatpak can also be blocked by its sandbox, so try one from your distribution’s
        packages. If neither helps, <a href={`${SITE.repo}/issues`}>open an issue</a>: the app itself is developed on a Mac, and reports from Linux are
        useful.
      </p>

      <h2>Prefer the terminal?</h2>
      <p>
        There’s a <a href={`${SITE.repo}/tree/main/python-cli`}>Python command line</a> for lighting, the sleep timer and debounce.
      </p>
    </>
  );
}
