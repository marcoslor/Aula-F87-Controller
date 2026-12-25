import Link from 'next/link';
import { guide } from '../guide';

export const metadata = guide(
  '/battery',
  'How to Check the Battery on an AULA Keyboard (F75, F87, F99)',
  'Hold Fn and press B to see the battery level of an AULA F75, F87 or F99. How to read the lights, turn the display off, and make a charge last longer.',
);

export default function Page() {
  return (
    <>
      <h1>How to check the battery on an AULA keyboard</h1>
      <p>
        Hold <strong>Fn and press B</strong>. The keyboard shows its battery level with lights.
      </p>

      <h2>Read the lights</h2>
      <table>
        <tbody>
          <tr>
            <th scope="row">F75</th>
            <td>The number row lights up. Each key is about 10%, so 1 to 9 means 90%.</td>
          </tr>
          <tr>
            <th scope="row">F87, F87 Pro</th>
            <td>The strip by the badge becomes a gauge. Each of its five lights is about 20%.</td>
          </tr>
          <tr>
            <th scope="row">F99</th>
            <td>The light strip becomes a gauge.</td>
          </tr>
        </tbody>
      </table>

      <h2>Turn the battery display off</h2>
      <p>On the F87 and F87 Pro, press Fn and Left Shift to get the strip’s normal light back. On the F99, it’s Fn and Right Shift.</p>

      <h2>See the exact percentage</h2>
      <p>
        <Link href="/">Connect the keyboard to the app</Link> in Chrome or Edge, over the 2.4 GHz dongle or Bluetooth. The percentage shows next to its name.
      </p>

      <h2>Make a charge last longer</h2>
      <ul>
        <li>
          <Link href="/change-color">Dim the lights</Link> with Fn and ↓, or turn them off.
        </li>
        <li>Set a shorter sleep timer in the app, under Board.</li>
      </ul>
    </>
  );
}
