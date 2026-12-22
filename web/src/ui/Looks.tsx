'use client';

import { useState, type CSSProperties } from 'react';
import { lookOf, withLook } from '@/state/draft';
import { useStore } from '@/state/store';
import { ScenePreview } from './Preview';
import { useScenes } from './scenes';
import { lightingOf } from './selectors';
import { NewTile, OwnTile, Tile } from './Tile';

/** All of the lighting together: the keys, the badge strip and the sides. */
export function Looks() {
  const { draft, edit, scene, set, addLook, useLook: take, updateLook, renameLook, deleteLook } = useStore();
  const { own, made } = useScenes();
  const [fresh, setFresh] = useState<string | null>(null);
  const here = lookOf(draft);
  // Two can look the same, so the one that was chosen comes first.
  const now = own.find((l) => l.id === scene && l.look === here) ?? own.find((l) => l.look === here) ?? made.find((l) => l.look === here);
  // Chosen, and changed since.
  const changed = now ? undefined : own.find((l) => l.id === scene);

  return (
    <div className="scenes" style={{ '--own': Math.max(2, Math.min(4, Math.ceil((own.length + 1) / 2))) } as CSSProperties}>
      <section aria-labelledby="scenes-own">
        <div className="section-head">
          <h2 id="scenes-own">Yours</h2>
          {changed && (
            <button type="button" className="save-link" onClick={() => updateLook(changed.id)}>
              Update {changed.name}
            </button>
          )}
        </div>
        <div className="tiles-big scroll">
          <NewTile onClick={() => setFresh(addLook(now?.name))}>{own.length ? 'New' : 'Save these lights'}</NewTile>
          {own.map((l, i) => (
            <OwnTile
              key={l.id}
              name={l.name}
              fresh={l.id === fresh}
              on={l === now}
              items={l.look === here ? [] : [{ name: 'Replace with these lights', icon: 'update', onClick: () => (updateLook(l.id), set({ scene: l.id })) }]}
              onName={(n) => renameLook(l.id, n)}
              onDelete={() => (setFresh(null), deleteLook(l.id))}
              onClick={() => take(l.id)}
              onTry={() => withLook(draft, l.draft)}
            >
              <ScenePreview lighting={lightingOf(l.draft)} badge={l.draft.config.strip('badge')} edge={l.draft.config.strip('edge')} seed={i + 40} />
            </OwnTile>
          ))}
        </div>
      </section>
      <section aria-labelledby="scenes-made">
        <div className="section-head">
          <h2 id="scenes-made">Ready-made</h2>
        </div>
        <div className="tiles-big scroll">
          {made.map((l, i) => (
            <Tile key={l.id} name={l.name} on={l === now} onClick={() => (set({ scene: null }), edit((d) => withLook(d, l.draft)))} onTry={() => withLook(draft, l.draft)}>
              <ScenePreview lighting={lightingOf(l.draft)} badge={l.draft.config.strip('badge')} edge={l.draft.config.strip('edge')} seed={i + 60} />
            </Tile>
          ))}
        </div>
      </section>
    </div>
  );
}
