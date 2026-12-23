import Link from 'next/link';
import { FACTORY_LAYERS, describe } from '@/lib/actions';
import { KEY_BY_CODE } from '@/lib/layout';
import { guide } from '../guide';

export const metadata = guide(
  '/shortcuts',
  'AULA F87 Pro Fn Shortcuts: Change Color, Effects and Modes',
  'Every AULA F87 Pro Fn shortcut: change the RGB color and effect without software, brightness, Bluetooth pairing, Mac mode, battery level and reset.',
);

const GROUPS: { name: string; keys: [code: string, label: string][] }[] = [
  {
    name: 'Lighting',
    keys: [
      ['Insert', 'Insert'],
      ['Delete', 'Delete'],
      ['ArrowUp', '↑'],
      ['ArrowDown', '↓'],
      ['ArrowRight', '→'],
      ['ArrowLeft', '←'],
    ],
  },
  {
    name: 'Side lights and badge strip',
    keys: [
      ['ShiftRight', 'Right Shift'],
      ['Slash', '/'],
      ['AltRight', 'Right Alt'],
      ['ControlRight', 'Right Ctrl'],
      ['ShiftLeft', 'Left Shift'],
      ['KeyZ', 'Z'],
      ['ControlLeft', 'Left Ctrl'],
    ],
  },
  {
    name: 'Connection and system',
    keys: [
      ['Backquote', '`'],
      ['Digit1', '1'],
      ['Digit2', '2'],
      ['Digit3', '3'],
      ['KeyW', 'W'],
      ['KeyE', 'E'],
      ['KeyR', 'R'],
      ['KeyQ', 'Q'],
      ['KeyB', 'B'],
      ['MetaLeft', 'Win'],
      ['Escape', 'Esc'],
    ],
  },
  {
    name: 'Media and screen',
    keys: Array.from({ length: 12 }, (_, i): [string, string] => [`F${i + 1}`, `F${i + 1}`]),
  },
];

export default function Page() {
  return (
    <>
      <h1>AULA F87 Pro Fn shortcuts</h1>
      <p>
        To change the color without any software, hold Fn and press Delete. For the next effect, hold Fn and press Insert. These are the F87 Pro’s factory
        shortcuts, and other versions can differ.
      </p>
      {GROUPS.map(({ name, keys }) => (
        <section key={name}>
          <h2>{name}</h2>
          <table>
            <tbody>
              {keys.map(([code, label]) => (
                <tr key={code}>
                  <th scope="row">Fn + {label}</th>
                  <td>{describe(FACTORY_LAYERS[1].get(KEY_BY_CODE.get(code)!.index)!).name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}

      <h2>Pair over Bluetooth</h2>
      <p>Hold Fn + 1, 2 or 3 for about three seconds until the key blinks, then pick the keyboard on your computer or phone. A short press switches between them.</p>

      <h2>Leave the battery display</h2>
      <p>Fn + B turns the strip by the badge into a battery gauge. Press Fn + Left Shift to go back.</p>

      <h2>Change the shortcuts</h2>
      <p>
        You can give any of these keys another job in <Link href="/">the app</Link>: open Keys, then choose Fn.
      </p>
    </>
  );
}
