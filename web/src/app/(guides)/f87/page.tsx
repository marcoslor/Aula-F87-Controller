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
    </KeyboardGuide>
  );
}
