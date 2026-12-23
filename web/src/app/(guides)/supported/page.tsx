import Link from 'next/link';
import { SITE } from '@/lib/site';
import { guide } from '../guide';

export const metadata = guide(
  '/supported',
  'AULA F75, F87 and F99: Supported Keyboards, Compared',
  'Which AULA keyboards, connections and systems this web app supports, and how its features compare with AULA’s own Windows software for the F87 Pro.',
);

const MARKS = { Supported: '✅', 'Not tested': '🟡', Soon: '🔵', 'Not supported': '❌' } as const;
type Status = keyof typeof MARKS;

// The README has these two tables too.
const SUPPORT: { name: string; rows: [what: string, status: Status, note?: string][] }[] = [
  {
    name: 'F87 Pro',
    rows: [
      ['2.4 GHz dongle', 'Supported'],
      ['Bluetooth', 'Supported', 'Slower to connect'],
      ['USB cable', 'Not tested'],
    ],
  },
  {
    name: 'Computer',
    rows: [
      ['Mac', 'Supported'],
      ['Windows', 'Not tested'],
      ['Linux', 'Not tested', 'Needs a udev rule'],
      ['Firefox, Safari, phones', 'Not supported', 'They can’t talk to keyboards'],
    ],
  },
  {
    name: 'Other keyboards',
    rows: [
      ['F75', 'Not tested'],
      ['F87', 'Not tested', 'Tested with its firmware, not a real one'],
      ['F99', 'Not tested'],
      ['F87 TK, F65, F99 Pro', 'Soon'],
      ['F87 Pro V2', 'Not supported', 'Use AULA HUB'],
      ['F75 Max', 'Not supported', 'Use AULA HUB'],
      ['F108 Pro, F108 Pro V2', 'Not supported', 'Use AULA HUB'],
      ['Magnetic (HE) keyboards', 'Not supported', 'Use AULA HUB'],
    ],
  },
];

const FEATURES: [feature: string, ours: string, aula: string][] = [
  ['Runs on', 'Chrome or Edge', 'Windows'],
  ['Nothing to install', '✅', '❌'],
  ['2.4 GHz dongle', '✅', '✅'],
  ['Bluetooth', '✅', '❌'],
  ['USB cable', '🟡', '✅'],
  ['Lighting effects', '14', '14'],
  ['Reverse an effect’s direction', '✅', '❌'],
  ['Color each key', '✅', '✅'],
  ['Ready-made key designs', '78', '❌'],
  ['Side lights and badge strip', '✅', '❌'],
  ['Match colors to your switches', '✅', '❌'],
  ['Music and animated lighting', '❌', '✅'],
  ['Remap keys', '✅', '✅'],
  ['Fn, Fn2 and Tap layers', '✅', '✅'],
  ['Record macros', '✅', '✅'],
  ['Turn text into a macro', '✅', '❌'],
  ['Profiles, with export', '✅', '✅'],
  ['Undo and history', '✅', '❌'],
  ['Battery level', '✅', '❌'],
  ['Sleep timer and debounce', '✅', '✅'],
  ['Firmware updates', '❌', '✅'],
];

const WORDS: Record<string, string> = { '✅': 'Yes', '❌': 'No', '🟡': 'Not tested' };

export default function Page() {
  return (
    <>
      <h1>What it supports</h1>
      <p>
        The app knows the AULA F87 Pro, F87, F75 and F99. “Supported” means it has been used with a real keyboard. “Not tested” means it should work, but nobody has
        told us yet.
      </p>

      {SUPPORT.map(({ name, rows }) => (
        <section key={name}>
          <h2>{name}</h2>
          <table>
            <tbody>
              {rows.map(([what, status, note]) => (
                <tr key={what}>
                  <th scope="row">{what}</th>
                  <td>
                    <span aria-hidden>{MARKS[status]}</span> {status}
                    {note && <small>{note}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      <p>
        Some other AULA keyboards show up in the browser’s list because they share the same USB IDs. The app checks the model and won’t change anything on
        them.
      </p>
      <p>
        <a href="https://www.aulastar.com/aula-hub/">AULA HUB</a> is AULA’s own web app. It doesn’t list the original F87 Pro. AULA says it works over the cable
        or the 2.4 GHz dongle, but not over Bluetooth.
      </p>
      <p>
        Have an F75, F87 or F99, or tried something marked “Not tested”? <a href={`${SITE.repo}/issues`}>Tell us on GitHub</a>.
      </p>

      <h2>Compared with AULA’s Windows software</h2>
      <table className="compare">
        <thead>
          <tr>
            <td />
            <th scope="col">This app</th>
            <th scope="col">AULA’s</th>
          </tr>
        </thead>
        <tbody>
          {FEATURES.map(([feature, ...cells]) => (
            <tr key={feature}>
              <th scope="row">{feature}</th>
              {cells.map((cell, i) => (
                <td key={i}>{WORDS[cell] ? <span role="img" aria-label={WORDS[cell]}>{cell}</span> : cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        AULA’s column is about its F87 PRO driver for Windows. It comes from reading that program’s files, as of December 2026, so tell us if something is
        wrong. 🟡 means not tested.
      </p>
      <p>
        Ready to try it? <Link href="/">Open the app</Link>. You can look around without a keyboard.
      </p>
    </>
  );
}
