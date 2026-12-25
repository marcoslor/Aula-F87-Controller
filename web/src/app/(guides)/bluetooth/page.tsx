import Link from 'next/link';
import { guide } from '../guide';
import { FnTable } from '../shortcuts';

export const metadata = guide(
  '/bluetooth',
  'AULA Keyboard Bluetooth Pairing: How to Connect, and Fixes',
  'Pair an AULA F75, F87 or F99 over Bluetooth: hold Fn + 1 for three seconds. Plus what to check when it doesn’t show up, and how to go back to 2.4 GHz.',
);

export default function Page() {
  return (
    <>
      <h1>How to connect an AULA keyboard over Bluetooth</h1>
      <p>
        Hold <strong>Fn and 1 for about three seconds</strong>, until the light on the key blinks fast. Then pick the keyboard in your device’s Bluetooth
        settings.
      </p>

      <h2>Step by step</h2>
      <ol>
        <li>If your keyboard has a mode switch, set it to BT.</li>
        <li>Hold Fn and 1 for about three seconds. The light goes from blinking slowly to blinking fast.</li>
        <li>On your computer, phone or tablet, turn on Bluetooth and look for the keyboard’s name.</li>
        <li>Pick it. The light stays on for a moment, then goes out.</li>
      </ol>

      <h2>Use it with up to three devices</h2>
      <p>1, 2 and 3 each remember one device. Hold to pair a new one, or press briefly to switch to it.</p>
      <FnTable
        rows={[
          ['Bluetooth 1', 0x07000005],
          ['Bluetooth 2', 0x07000006],
          ['Bluetooth 3', 0x07000007],
          ['2.4 GHz dongle', 0x07000008],
          ['Windows mode', 0x07000018],
          ['Mac mode', 0x0700001a],
        ]}
      />

      <h2>Not showing up, or not connecting</h2>
      <ul>
        <li>Hold the keys longer. A short press only switches to a device it already knows.</li>
        <li>Remove the keyboard from your device’s Bluetooth list, then pair it again.</li>
        <li>Try another number. That one may belong to a device you used before.</li>
        <li>
          <Link href="/battery">Check the battery</Link>, and charge it if it’s low.
        </li>
        <li>Bring it closer to the device.</li>
      </ul>

      <h2>Pair the 2.4 GHz dongle again</h2>
      <p>
        Hold Fn and `, left of 1, for about three seconds until it blinks fast. Then plug the dongle in, with the keyboard next to it.
      </p>

      <h2>Does AULA’s software work over Bluetooth?</h2>
      <p>
        AULA’s own doesn’t. <Link href="/">This web app</Link> does: it has been used over Bluetooth with an F87 Pro on a Mac. If the app can’t find yours, see{' '}
        <Link href="/not-detected">keyboard not detected</Link>.
      </p>
    </>
  );
}
