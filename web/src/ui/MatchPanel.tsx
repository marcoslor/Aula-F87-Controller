'use client';

import { TARGETS, choices, look, toneOf, type Match, type Target } from '@/lib/tone';
import { useStore } from '@/state/store';
import { rgbToHex } from './color';
import { Button } from './controls';

interface Step {
  target: Target;
  name: string;
}

export const MATCH_STEPS: readonly Step[] = [
  { target: 'red', name: 'Red' },
  { target: 'green', name: 'Green' },
  { target: 'blue', name: 'Blue' },
  { target: 'white', name: 'White' },
  { target: 'orange', name: 'Orange' },
  { target: 'violet', name: 'Check' },
];
const LAST = MATCH_STEPS.length - 1;

/** Going back to a colour starts near what was chosen for it. */
export function openStep(step: number): void {
  const { matching, tuneMatch } = useStore.getState();
  if (matching) tuneMatch({ step, fine: matching.settled.includes(step) });
}

/**
 * The keyboard is lit in five colours. For each, people point at the patch that
 * looks the same, twice. Only this screen and this keyboard are compared, so it
 * doesn't matter how the screen is set up.
 */
export function MatchPanel() {
  const { matching, tuneMatch, endMatching, device } = useStore();
  if (!matching) return null;
  const { match, step, fine, settled } = matching;
  const { target, name } = MATCH_STEPS[step];
  const checking = step === LAST;

  const choose = (m: Match) => {
    if (!fine) return tuneMatch({ match: m, fine: true });
    tuneMatch({ match: m, settled: [...new Set([...settled, step])] });
    openStep(step + 1);
  };
  const back = () => (fine ? tuneMatch({ fine: false }) : openStep(step - 1));

  return (
    <div className="panel">
      <div className="panel-head">
        <div className="pick" role="group" aria-label="Colour to match">
          {MATCH_STEPS.map((s, i) => (
            <button key={s.name} type="button" aria-pressed={i === step} onClick={() => openStep(i)}>
              {i < LAST && <i className="dot" style={{ background: patch(match, s.target) }} />}
              {s.name}
            </button>
          ))}
        </div>
        <Button onClick={() => void endMatching()}>Cancel</Button>
      </div>
      <div className="match">
        <div className="match-side">
          <div>
            <h2>{checking ? 'Do these two look right?' : fine ? 'And of these?' : `Which looks most like your ${name.toLowerCase()} keys?`}</h2>
            <p>
              {checking
                ? 'Violet is on the navigation keys, dim white on the arrows. If one is off, choose white or orange again.'
                : fine
                  ? 'They’re close to the one you chose.'
                  : 'Hold the keyboard next to the screen and choose the closest.'}
            </p>
            {device.unread.includes('key colours') && <p>Your keyboard didn’t report its painted colours, so they come back as this browser last saw them.</p>}
          </div>
          <div className="buttons">
            {checking && (
              <Button main onClick={() => void endMatching(true)}>
                Keep this match
              </Button>
            )}
            {(fine || step > 0) && <Button onClick={back}>{fine ? 'None of these' : 'Back'}</Button>}
          </div>
        </div>
        {checking ? (
          <div className="patches" aria-hidden>
            <div>
              <i style={{ background: patch(match, 'violet') }} />
              <i style={{ background: patch(match, 'grey') }} />
            </div>
          </div>
        ) : (
          <div className="patches" role="group" aria-label={`Shades of ${name.toLowerCase()}`} key={`${step}-${fine}`}>
            {choices(match, target, fine).map((row, y) => (
              <div key={y}>
                {row.map((m, x) => (
                  <button key={x} type="button" aria-label={patch(m, target)} style={{ background: patch(m, target) }} onClick={() => choose(m)} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const patch = (match: Match, target: Target) => rgbToHex(look(toneOf(match), TARGETS[target]));
