import Link from 'next/link';
import { describe } from '@/lib/actions';
import { colorwaysOf } from '@/lib/colorways';
import { MODELS, stripsOf, type Model, type ModelId } from '@/lib/models';
import { SITE } from '@/lib/site';
import { keyFor, label } from './shortcuts';

const NEXT_EFFECT = 0x08000000;
const NEXT_COLOR = 0x08020000;

const STRIP_KEYS = ['ShiftLeft', 'KeyZ', 'ControlLeft', 'ShiftRight', 'Slash', 'AltRight', 'ControlRight'];
const groupsOf = (model: Model) => {
  const compact = !model.byCode.has('Insert');
  return [
    { name: 'Lighting', keys: [...(compact ? ['Tab', 'Backslash'] : ['Insert', 'Delete']), 'ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', ...STRIP_KEYS] },
    { name: 'Connection and system', keys: ['Backquote', 'Digit1', 'Digit2', 'Digit3', 'KeyW', 'KeyE', 'KeyR', 'KeyQ', 'KeyB', 'MetaLeft', 'Escape'] },
    ...(compact ? [{ name: 'Keys it has no room for', keys: ['Delete', 'End', 'KeyU', 'KeyI', 'KeyO'] }] : []),
    { name: 'Media and shortcuts', keys: Array.from({ length: 12 }, (_, i) => `F${i + 1}`) },
  ];
};

/** What each key does with Fn held, from the factory. */
function Shortcuts({ model }: { model: Model }) {
  return groupsOf(model).map(({ name, keys }) => (
    <section key={name}>
      <h3>{name}</h3>
      <table>
        <tbody>
          {keys.flatMap((code) => {
            const key = model.byCode.get(code)!;
            const does = key && model.factory[1].get(key.index);
            return does ? (
              <tr key={code}>
                <th scope="row">Fn + {label(key)}</th>
                <td>{describe(does, [], model.strips).name}</td>
              </tr>
            ) : (
              []
            );
          })}
        </tbody>
      </table>
    </section>
  ));
}

interface Props {
  id: ModelId;
  /** What to call it, if the page is about more than one model. */
  name?: string;
  image?: string;
  /** What only this keyboard has. */
  children: React.ReactNode;
}

/** The page about one keyboard. */
export function KeyboardGuide({ id, name = MODELS[id].name, image = `/${id}.webp`, children }: Props) {
  const model = MODELS[id];
  const app = `/?keyboard=${id}`;
  const colors = colorwaysOf(model).map((c) => c.name);
  return (
    <>
      <h1>AULA {name} software, without the download</h1>
      <p>
        This free web app changes the lighting, keys and macros of the AULA {name} from Chrome or Edge, on Mac, Windows and Linux. There’s no driver to install.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img src={image} width={1440} height={900} alt={`AULA ${name} software showing the keyboard in 3D with an RGB lighting effect`} />
      <p>
        <Link href={app}>
          <strong>Open the {model.name}</strong>
        </Link>
        . You can look around without a keyboard.
      </p>

      {id !== 'f87pro' && (
        <>
          <h2>Not tested on a real one yet</h2>
          <p>
            The {name} takes the same commands as the F87 Pro, which this app has been used with. Its layout, lights and settings come from AULA’s own software for
            it. Before changing anything, the app asks the keyboard which model it is. If you have an {name}, please{' '}
            <a href={`${SITE.repo}/issues`}>tell us how it went</a>.
          </p>
        </>
      )}

      <h2>Set it up</h2>
      <ol>
        <li>
          Open <Link href={app}>the app</Link> in Chrome or Edge on a computer. Firefox and Safari can’t talk to keyboards.
        </li>
        <li>Plug in the 2.4 GHz dongle, or pair the keyboard over Bluetooth.</li>
        <li>Press Connect keyboard and pick yours from the browser’s list. The app sees by itself which model it is.</li>
        <li>Change what you like, then press Save.</li>
      </ol>
      <p>
        Nothing in the list? See <Link href="/not-detected">keyboard not detected</Link>. Wondering if it’s safe? <Link href="/help#safe">Here’s how it’s tested</Link>.
      </p>

      <h2>What can I change?</h2>
      <ul>
        <li>RGB effects, with their colors, speed and brightness</li>
        <li>The color of each key</li>
        <li>The {stripsOf(model).map((s) => model.strips[s]!.toLowerCase()).join(' and the ')}</li>
        <li>What any key does, including with Fn held</li>
        <li>Macros, recorded or typed</li>
        <li>Profiles, which you can export to a file</li>
      </ul>
      {children}

      <h2>Quick answers</h2>
      <table>
        <tbody>
          <tr>
            <th scope="row">
              <Link href="/change-color">Change the color</Link>
            </th>
            <td>Fn + {keyFor(model, NEXT_COLOR)}</td>
          </tr>
          <tr>
            <th scope="row">
              <Link href="/change-color">Turn the lights off</Link>
            </th>
            <td>Fn + ↓ until they go dark</td>
          </tr>
          <tr>
            <th scope="row">
              <Link href="/bluetooth">Pair over Bluetooth</Link>
            </th>
            <td>Hold Fn + 1 for about three seconds</td>
          </tr>
          <tr>
            <th scope="row">
              <Link href="/battery">Check the battery</Link>
            </th>
            <td>Fn + B</td>
          </tr>
          <tr>
            <th scope="row">
              <Link href="/mac">Use it on a Mac</Link>
            </th>
            <td>Fn + E for Mac mode, Fn + W for Windows</td>
          </tr>
          <tr>
            <th scope="row">
              <Link href="/reset">Factory reset</Link>
            </th>
            <td>Hold Fn + Esc for about five seconds</td>
          </tr>
        </tbody>
      </table>

      <h2>{name} Fn shortcuts</h2>
      <p>
        To change the color without any software, hold Fn and press {keyFor(model, NEXT_COLOR)}. For the next effect, hold Fn and press {keyFor(model, NEXT_EFFECT)}. These
        are the factory shortcuts, and you can change them in the app: open Keys, then choose Fn.
      </p>
      <Shortcuts model={model} />

      <h2>Colors</h2>
      <p>
        The 3D keyboard comes in {colors.slice(0, -1).join('; ')}; and {colors.at(-1)}. Is yours another one? <a href={`${SITE.repo}/issues`}>Send us a photo</a>.
      </p>
    </>
  );
}
