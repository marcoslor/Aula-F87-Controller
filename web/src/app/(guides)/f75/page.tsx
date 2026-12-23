import { KeyboardGuide } from '../KeyboardGuide';
import { guide } from '../guide';

export const metadata = guide(
  '/f75',
  'AULA F75 Software for Mac, Windows and Linux, No Download',
  'Change the RGB lighting, keys and macros of an AULA F75 from your browser, with no driver to install. Plus every AULA F75 Fn shortcut.',
);

export default function Page() {
  return (
    <KeyboardGuide id="f75">
      <p>The knob keeps doing what it does now: the app doesn’t change it. The F75 Max, with a screen, is a different keyboard and doesn’t work here.</p>

      <h2>Does light shine through the letters?</h2>
      <p>No. The letters on the F75’s keycaps are solid plastic, so the light shows around the keys and not through them. The 3D keyboard shows it that way too.</p>
    </KeyboardGuide>
  );
}
