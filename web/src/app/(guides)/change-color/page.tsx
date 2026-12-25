import Link from 'next/link';
import { guide } from '../guide';
import { FnTable } from '../shortcuts';

export const metadata = guide(
  '/change-color',
  'How to Change the Color on an AULA Keyboard (F75, F87, F99)',
  'Change the RGB color or effect of an AULA F75, F87 or F99 with Fn shortcuts, turn the lights off, or give every key its own color. No download.',
);

export default function Page() {
  return (
    <>
      <h1>How to change the color on an AULA keyboard</h1>
      <p>
        On the F75 and F99, hold <strong>Fn and press Tab</strong> for the next color. On the F87 and F87 Pro, it’s <strong>Fn and Delete</strong>. Each press
        moves on to the next one.
      </p>

      <h2>Every lighting shortcut</h2>
      <FnTable
        rows={[
          ['Next color', 0x08020000],
          ['Next effect', 0x08000000],
          ['Brighter', 0x08030100],
          ['Dimmer', 0x08030200],
          ['Effect faster', 0x08040100],
          ['Effect slower', 0x08040200],
        ]}
      />
      <p>If the color doesn’t change, the effect may not use one. Go to the next effect and try again.</p>

      <h2>Pick an exact color, or color each key</h2>
      <p>The shortcuts only go through the keyboard’s own colors. To choose any color, or a different one for each key, use the app:</p>
      <ol>
        <li>
          Open <Link href="/">the app</Link> in Chrome or Edge on a computer. There’s nothing to install.
        </li>
        <li>Press Connect keyboard and pick yours.</li>
        <li>Under Light, choose an effect and its color, or press Painted to color the keys one by one.</li>
        <li>Press Save. The keyboard remembers it, on any computer.</li>
      </ol>

      <h2>Turn the lights off</h2>
      <p>Hold Fn and press ↓ until the keys go dark. Fn and ↑ brings them back.</p>

      <h2>Change or turn off the light strip</h2>
      <p>
        The strips have their own shortcuts. Going through the modes, one of them is off. The F87 and F87 Pro have two: the strip by the badge, and the side
        lights.
      </p>
      <FnTable
        rows={[
          ['Next mode', 0x08000002, 0x08000001],
          ['Next color', 0x08020002],
        ]}
      />
      <p>For the side lights of the F87 and F87 Pro, use Fn and Right Shift for the mode, and Fn and / for the color.</p>
    </>
  );
}
