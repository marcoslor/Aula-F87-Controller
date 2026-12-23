import { beforeEach, expect, test } from 'bun:test';
import { editConfig, factoryDraft } from './draft';
import { useStore } from './store';

const s = () => useStore.getState();
const names = (list: 'looks' | 'paints' | 'profiles') => s()[list].map((x) => x.name);

beforeEach(() => {
  const draft = factoryDraft('f87pro');
  useStore.setState({ base: draft, draft, past: [], future: [], looks: [], paints: [], profiles: [], removed: null, scene: null, macro: 0 });
});

test('undo brings a deleted scene back to its place, before it undoes anything else', () => {
  s().edit((d) => editConfig(d, (c) => (c.debounce = 4)));
  const [, second] = ['One', 'Two', 'Three'].map((n) => s().addLook(n));
  s().deleteLook(second);
  expect(names('looks')).toEqual(['One', 'Three']);
  s().undo();
  expect(names('looks')).toEqual(['One', 'Two', 'Three']);
  expect(s().draft.config.debounce).toBe(4);
  s().undo();
  expect(s().draft.config.debounce).not.toBe(4);
});

test('after another change, undo means that change, and the deleted thing can still be put back', () => {
  s().saveProfile('Work');
  s().deleteProfile(s().profiles[0].id);
  s().edit((d) => editConfig(d, (c) => (c.debounce = 5)));
  s().undo();
  expect(names('profiles')).toEqual([]);
  s().putBack();
  expect(names('profiles')).toEqual(['Work']);
});

test('a deleted paint that was in use comes back in use', () => {
  const red = new Map([[9, [255, 0, 0] as const]]);
  const id = s().addPaint('Mine', new Map());
  s().usePaint(id, new Map());
  s().edit((d) => ({ ...d, keyColors: red }));
  s().deletePaint(id);
  expect([s().paints.length, s().draft.keyColors.size]).toEqual([0, 0]);
  s().undo();
  expect(names('paints')).toEqual(['Mine']);
  expect(s().draft.paint).toBe(id);
  expect([...s().draft.keyColors.keys()]).toEqual([9]);
});

test('a deleted macro comes back, and is the open one again', () => {
  s().edit((d) => ({ ...d, macros: ['A', 'B'].map((name) => ({ name, events: [] })) }));
  s().set({ macro: 1 });
  s().deleteMacro(1);
  expect([s().draft.macros.length, s().macro]).toEqual([1, 0]);
  s().undo();
  expect([s().draft.macros[1].name, s().macro]).toEqual(['B', 1]);
});

test('a scene saved from a ready-made one doesn’t take its name', () => {
  s().addLook('Deep sea');
  expect(names('looks')).toEqual(['Deep sea 2']);
});
