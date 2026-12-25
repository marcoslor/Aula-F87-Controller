import Link from 'next/link';
import { guide } from '../guide';

export const metadata = guide(
  '/reset',
  'How to Reset an AULA Keyboard to Factory Settings (F75, F87, F99)',
  'Hold Fn and Esc for about five seconds to reset an AULA F75, F87 or F99. What it changes, how to keep your settings, and what to try before a reset.',
);

export default function Page() {
  return (
    <>
      <h1>How to reset an AULA keyboard</h1>
      <p>
        Hold <strong>Fn and Esc for about five seconds</strong>. The F75, F87, F87 Pro and F99 all use the same keys.
      </p>

      <h2>What it changes</h2>
      <p>
        A reset puts the lights, keys and settings back to how they came. To keep yours, <Link href="/">open the app</Link> first and connect the keyboard. Then
        choose Profile, Manage profiles, Export to a file. It has your macros too, and you can load it again afterwards.
      </p>

      <h2>Before you reset</h2>
      <ul>
        <li>
          <strong>Alt and Win are swapped:</strong> press Fn and W for Windows mode, or Fn and E for Mac mode.
        </li>
        <li>
          <strong>The Win key does nothing:</strong> press Fn and Win to unlock it.
        </li>
        <li>
          <strong>No lights:</strong> press Fn and ↑ a few times. See <Link href="/change-color">all the lighting shortcuts</Link>.
        </li>
        <li>
          <strong>Nothing types:</strong> the keyboard may be set to another connection. See <Link href="/bluetooth">Bluetooth and 2.4 GHz</Link>, and{' '}
          <Link href="/battery">check the battery</Link>.
        </li>
      </ul>

      <h2>Undo one change instead</h2>
      <p>The app can put back a single key, or undo your last changes, without erasing everything.</p>
    </>
  );
}
