import { KeyboardGuide } from '../KeyboardGuide';
import { guide } from '../guide';

export const metadata = guide(
  '/f99',
  'AULA F99 Software for Mac, Windows and Linux, No Download',
  'Change the RGB lighting, keys and macros of an AULA F99 from your browser, with no driver to install. Plus every AULA F99 Fn shortcut.',
);

export default function Page() {
  return (
    <KeyboardGuide id="f99">
      <p>The F99 Pro is a different keyboard. The app recognizes it, but can’t change it yet.</p>

      <h2>Does light shine through the letters?</h2>
      <p>
        Only on the versions with letters on the front of the keycaps, like the Graphite Gradient. On the others the letters are solid plastic, and the light
        shows around the keys. The 3D keyboard follows the version you pick.
      </p>
    </KeyboardGuide>
  );
}
