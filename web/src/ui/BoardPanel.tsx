'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { editConfig, loadDraft, saveDraft } from '@/state/draft';
import { factoryReset, useStore, type BoardView } from '@/state/store';
import { Button, Pick } from './controls';
import { Level } from './Level';
import { OwnTabs, RemovedNote } from './Owned';
import { ScenePreview } from './Preview';
import { lightingOf } from './selectors';
import { NewTile, OwnTile } from './Tile';
import { readable } from './wire';

/** The OEM app's presets, in seconds. */
const SLEEP = [30, 60, 120, 180, 300, 600, 900, 1200, 0];
const sleepName = (s: number) => (s === 0 ? 'Never' : s < 60 ? `${s} s` : `${s / 60} min`);

const VIEWS = [
  { id: 'settings', name: 'Settings' },
  { id: 'colours', name: 'Colour match' },
  { id: 'setups', name: 'Profiles' },
  { id: 'log', name: 'USB log' },
] as const satisfies readonly { id: BoardView; name: string }[];

export function BoardPanel() {
  const { boardView: view, set } = useStore();
  return (
    <div className="panel">
      <div className="panel-head">
        <Pick label="Board" value={view} options={VIEWS} onChange={(boardView) => set({ boardView })} />
        {view === 'log' && <CopyLog />}
        <RemovedNote />
      </div>
      {view === 'settings' ? <Settings /> : view === 'colours' ? <Colours /> : view === 'setups' ? <Profiles /> : <Log />}
    </div>
  );
}

const DEBOUNCE = [1, 2, 3, 4, 5];

function Settings() {
  const { draft, edit, endStroke, device } = useStore();
  const { sleep, debounce } = draft.config;
  const steps = SLEEP.includes(sleep) ? SLEEP : [...SLEEP.slice(0, -1), sleep, 0].sort((a, b) => (a || 1e9) - (b || 1e9));

  return (
    <div className="settings">
      <section>
        <Level
          big
          label="Sleep after"
          names={steps.map(sleepName)}
          value={steps.indexOf(sleep)}
          onChange={(i) => edit((d) => editConfig(d, (c) => (c.sleep = steps[i])), 'sleep')}
          onDone={endStroke}
        />
      </section>
      <section>
        <Level
          big
          label="Debounce"
          names={DEBOUNCE.map((ms) => `${ms} ms`)}
          value={DEBOUNCE.indexOf(debounce)}
          onChange={(i) => edit((d) => editConfig(d, (c) => (c.debounce = DEBOUNCE[i])), 'debounce')}
          onDone={endStroke}
        />
        <p className="note">Raise it if a key types twice.</p>
      </section>
      <section>
        <h2>Factory settings</h2>
        <Button onClick={() => edit(factoryReset)}>Go back to factory settings</Button>
        <p className="note">Lighting, keys and settings. Your macros stay, and nothing reaches the keyboard until you save.</p>
        {device.unread.length > 0 && <p className="note">The keyboard didn’t report its {device.unread.join(', ')}. You’re seeing what this browser last wrote.</p>}
      </section>
    </div>
  );
}

/** One match for each set of switches, because the housings and caps change the light. */
function Colours() {
  const { calibrations, calibration, useCalibration: pick, renameCalibration, deleteCalibration, startMatching, connect, device } = useStore();
  const connected = device.status === 'ready' || device.status === 'writing';
  const busy = device.status === 'writing' || device.status === 'connecting';
  const now = calibrations.find((c) => c.id === calibration);
  return (
    <div className="colours">
      <section className="welcome">
        <h2>Make your keyboard match the screen.</h2>
        <div className="buttons">
          {connected ? (
            <Button main disabled={busy} onClick={() => void startMatching()}>
              {busy ? 'Lighting it up…' : now ? 'Match again' : 'Start matching'}
            </Button>
          ) : (
            <Button main disabled={busy} onClick={() => void connect()}>
              Connect keyboard
            </Button>
          )}
          {connected && now && (
            <Button disabled={busy} onClick={() => void startMatching(true)}>
              Match other switches
            </Button>
          )}
        </div>
      </section>
      <section>
        {calibrations.length > 0 ? (
          <>
            <h2>In use</h2>
            <OwnTabs label="Match in use" value={calibration} items={calibrations} onPick={pick} onName={renameCalibration} onDelete={deleteCalibration}>
              <button type="button" aria-pressed={!now} onClick={() => pick(null)}>
                No match
              </button>
            </OwnTabs>
          </>
        ) : (
          <p className="lead">Your keyboard lights up in test colours, and you point at the closest ones here. After that, a colour you choose is the colour you get.</p>
        )}
      </section>
    </div>
  );
}

function download(label: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${label.replace(/[^\w-]+/g, '-').toLowerCase() || 'f87-pro'}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function Profiles() {
  const { profiles, saveProfile, useProfile: take, renameProfile, deleteProfile, draft, set } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const all = useMemo(() => profiles.map((p) => ({ ...p, draft: loadDraft(p.data) })), [profiles]);

  return (
    <div className="tiles-big tiles-wide scroll" role="group" aria-label="Profiles">
      <NewTile onClick={() => setFresh(saveProfile())}>{all.length ? 'New' : 'Save this keyboard'}</NewTile>
      <NewTile icon="import" onClick={() => file.current?.click()}>
        Import a file
      </NewTile>
      <NewTile icon="export" onClick={() => download(profiles.find((p) => p.id === draft.setup)?.name ?? '', saveDraft(draft))}>
        Export to a file
      </NewTile>
      {all.map((p, i) => {
        const on = p.id === draft.setup;
        return (
          <OwnTile
            key={p.id}
            name={p.name || 'Unnamed'}
            fresh={p.id === fresh}
            on={on}
            // The one in use is what's here, saved or not.
            items={[{ name: 'Export to a file', icon: 'export', onClick: () => download(p.name, on ? saveDraft(draft) : p.data) }]}
            onName={(n) => renameProfile(p.id, n)}
            onDelete={() => (setFresh(null), deleteProfile(p.id))}
            onClick={() => !on && take(p.id)}
          >
            <ScenePreview lighting={lightingOf(p.draft)} badge={p.draft.config.strip('badge')} edge={p.draft.config.strip('edge')} seed={i + 80} />
          </OwnTile>
        );
      })}
      {!all.length && <p className="lead">Lighting, keys, macros and settings under one name, to switch between from any screen.</p>}
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            saveProfile(f.name.replace(/\.json$/i, ''), saveDraft(loadDraft(JSON.parse(await f.text()))));
          } catch (err) {
            const text = err instanceof SyntaxError ? 'That file isn’t valid JSON.' : (err as Error).message;
            set({ notice: { kind: 'error', text } });
          }
        }}
      />
    </div>
  );
}

const ARROW = { tx: '→', rx: '←', note: '' };

function CopyLog() {
  const log = useStore((s) => s.log);
  const [copied, setCopied] = useState(false);
  const text = () => log.map((l) => `${ARROW[l.dir] || '·'} ${l.text}`).join('\n');
  return (
    <Button
      disabled={!log.length}
      onClick={() => void navigator.clipboard.writeText(text()).then(() => setCopied(true))}
    >
      {copied ? 'Copied' : 'Copy all'}
    </Button>
  );
}

/** Every packet, with what it is in words. */
function Log() {
  const log = useStore((s) => s.log);
  const list = useRef<HTMLOListElement>(null);

  // Follows new lines, unless someone has scrolled up to read.
  useEffect(() => {
    const el = list.current!;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 400) el.scrollTop = el.scrollHeight;
  }, [log]);

  return (
    <ol ref={list} className="log scroll" tabIndex={0} aria-label="USB log">
      {!log.length && <li className="log-note">Nothing sent yet</li>}
      {log.map((l, i) => (
        <li key={`${l.at}-${i}`} data-dir={l.dir} className={l.dir === 'note' ? 'log-note' : undefined}>
          {l.dir === 'note' ? (
            l.text
          ) : (
            <>
              <span>
                <b aria-label={l.dir === 'tx' ? 'Sent' : 'Received'}>{ARROW[l.dir]}</b> {readable(l.text)}
              </span>
              <code>{l.text}</code>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
