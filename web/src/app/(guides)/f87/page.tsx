import { KeyboardGuide } from '../KeyboardGuide';
import { guide } from '../guide';

export const metadata = guide(
  '/f87',
  'AULA F87 and F87 Pro Software for Mac, Windows and Linux, No Download',
  'Change the RGB lighting, keys and macros of an AULA F87 or F87 Pro from your browser, with no driver to install. Plus every F87 Fn shortcut.',
);

export default function Page() {
  return (
    <KeyboardGuide id="f87pro" name="F87 and F87 Pro" image="/app.webp">
      <h2>F87 or F87 Pro?</h2>
      <p>
        They have the same keys, lights and shortcuts, and the app tells them apart by itself. The F87 Pro has been used with it over the 2.4 GHz dongle and
        Bluetooth. The F87 has only been tested with its firmware in an emulator. The F87 Pro V2 and F87 TK are different keyboards and don’t work here.
      </p>

      <h2>Pair over Bluetooth</h2>
      <p>Hold Fn + 1, 2 or 3 for about three seconds until the key blinks, then pick the keyboard on your computer or phone. A short press switches between them.</p>

      <h2>Leave the battery display</h2>
      <p>Fn + B turns the strip by the badge into a battery gauge. Press Fn + Left Shift to go back.</p>
    </KeyboardGuide>
  );
}
