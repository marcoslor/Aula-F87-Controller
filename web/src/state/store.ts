import { create } from 'zustand';
import { persist, type PersistStorage, type StorageValue } from 'zustand/middleware';
import type { LayerId } from '@/lib/actions';
import { colorwaysOf, type ColorwayId } from '@/lib/colorways';
import { EFFECTS, effectInfo } from '@/lib/effects';
import { HID_FILTERS, Keyboard, PARTS, interfaces, isBluetooth, transportFor, type Part, type Snapshot } from '@/lib/hid/keyboard';
import { EFFECT_PER_KEY, LEVELS, STRIP, type Config, type RGB, type Strip, type StripId } from '@/lib/hid/protocol';
import type { Link, LogEntry } from '@/lib/hid/transport';
import { DEFAULT_MODEL, MODELS, type ModelId } from '@/lib/models';
import { paintsOf, type Paint } from '@/lib/paints';
import { SCENES } from '@/lib/scenes';
import { UNMATCHED, levelsFor, toneOf, type Calibration, type Match, type Tone } from '@/lib/tone';
import {
  changesBetween,
  carryEdits,
  carryLights,
  differences,
  draftFromSnapshot,
  editConfig,
  factoryDraft,
  follow,
  loadDraft,
  matchedAnew,
  removeMacro,
  sameColors,
  summary,
  saveDraft,
  testDraft,
  withLook,
  type Draft,
  type SavedDraft,
} from './draft';

export const MODES = [
  { id: 'light', name: 'Light' },
  { id: 'keys', name: 'Keys' },
  { id: 'macros', name: 'Macros' },
  { id: 'board', name: 'Board' },
] as const;
export type Mode = (typeof MODES)[number]['id'];

export type Tool = 'brush' | 'eraser' | 'picker' | 'gradient';

export interface Device {
  status: 'none' | 'connecting' | 'ready' | 'writing';
  link: Link | null;
  battery: number | null;
  progress: number;
  /** Parts the keyboard wouldn't report, so the app shows its last known values. */
  unread: string[];
}

/** Paint someone made. It follows what they paint while it's the one in use. */
export interface OwnPaint {
  id: string;
  name: string;
  /** LED levels, by key. */
  colors: [number, RGB][];
}

/** Something kept whole: a look, or what was on the keyboard once. */
export interface Kept {
  id: string;
  name: string;
  at: number;
  data: SavedDraft;
}

export interface Profile {
  id: string;
  name: string;
  savedAt: number;
  data: SavedDraft;
}

export interface Notice {
  /** `asleep`: waiting for the keyboard to wake, and then it carries on. */
  kind: 'error' | 'done' | 'asleep';
  text: string;
}

/** The last thing deleted, until something else is. */
export interface Removed {
  name: string;
  /** Where that left the draft. While it's still there, Undo means this. */
  then: Draft;
  /** It lived in the draft itself, so it can only come back while that is unchanged. */
  tied: boolean;
  /** Still being said on screen. */
  shown: boolean;
  putBack: () => void;
}

/** The keyboard is lit in test colours, to be matched on screen. */
export interface Matching {
  match: Match;
  /** The saved match this replaces. */
  replaces: string | null;
  /** Which colour is being matched. */
  step: number;
  /** Choosing between small differences, after the big ones. */
  fine: boolean;
  /** Colours chosen already. */
  settled: readonly number[];
}

/** What Light has open. The keys have two shelves: effects and paint. Opening one changes nothing. */
export type Zone = 'keys' | 'paint' | 'looks' | StripId;

/** What Board has open. */
export type BoardView = 'settings' | 'colours' | 'setups' | 'log';

/** What belongs to one keyboard, and is put away while another is in use. */
interface Shelf {
  colorway: ColorwayId;
  /** Everything the keyboard stores, under a name. */
  profiles: Profile[];
  paints: OwnPaint[];
  looks: Kept[];
  /** What was on the keyboard before, newest first. */
  history: Kept[];
  /** Last state known to be on the keyboard, for what it can't report itself. */
  known: SavedDraft | null;
  /** The matched switches in use, of `calibrations`. */
  calibration: string | null;
  /** What the test colours replaced on the keyboard, until it is back. */
  borrowed: SavedDraft | null;
}

interface State extends Shelf {
  /** The keyboard in use: the one connected, or else the one last chosen. */
  model: ModelId;
  shelves: Partial<Record<ModelId, Shelf>>;
  /** How the LEDs look on the keyboards this person has matched. */
  calibrations: Calibration[];
  matching: Matching | null;
  removed: Removed | null;
  /** The own scene last chosen, to be able to update it after changing the lights. */
  scene: string | null;
  /** Whether to suggest matching: once a colour was `tried`, until it's `done` with. */
  matchHint: 'new' | 'tried' | 'done';

  base: Draft;
  draft: Draft;
  past: Draft[];
  future: Draft[];

  mode: Mode;
  /** Overrides the room light the mode would pick. */
  room: 'auto' | 'lit' | 'dim';
  zone: Zone;
  /** What each light ran before it was turned off here. */
  wasOn: Partial<Record<'keys' | StripId, number>>;
  boardView: BoardView;
  /**
   * The badge strip as a battery gauge. The keyboard neither reports this nor
   * takes it from a computer, so it is what the person says it is: `left` means
   * they chose something else here, and the keyboard may not know.
   */
  gauge: 'on' | 'left' | null;
  /** A colour is being chosen, so the board turns to where it shows best. */
  coloring: boolean;
  selection: ReadonlySet<number>;
  /** What the thing under the pointer would look like, played on the board until it leaves. */
  trying: Draft | null;
  /** Keys the thing under the pointer would change. */
  hinted: ReadonlySet<number>;
  layer: LayerId;
  tool: Tool;
  /** How far the brush reaches, as a place in `BRUSH_SIZES`. */
  size: number;
  brush: RGB;
  brush2: RGB;
  macro: number;

  device: Device;
  notice: Notice | null;
  log: LogEntry[];
}

interface Actions {
  /** Changes to another keyboard. Everything made for this one is kept for when it's back. */
  useModel(id: ModelId): void;
  setMode(mode: Mode): void;
  setColorway(id: ColorwayId): void;
  toggleRoom(dimNow: boolean): void;
  set(patch: Partial<Pick<State, 'zone' | 'scene' | 'boardView' | 'matchHint' | 'gauge' | 'coloring' | 'selection' | 'trying' | 'hinted' | 'size' | 'layer' | 'tool' | 'brush' | 'brush2' | 'macro' | 'notice'>>): void;

  /** Turns a light off, or back on as it was. */
  toggleLight(light: 'keys' | StripId): void;
  /** Edits with the same `stroke` become one undo step. */
  edit(change: (d: Draft) => Draft, stroke?: string): void;
  endStroke(): void;
  /** The last step, or the last thing deleted if nothing happened since. */
  undo(): void;
  putBack(): void;
  /** Many steps at once: back if negative. */
  jump(steps: number): void;
  redo(): void;
  discard(): void;

  connect(): Promise<void>;
  /** Reopens a keyboard the browser already has permission for, if it answers. `arrived` was just plugged in or paired. */
  reconnect(arrived?: HIDDevice): Promise<void>;
  /** Connects first if need be. */
  write(): Promise<void>;
  /** Picks up settings changed on the keyboard itself. */
  refresh(): Promise<void>;
  /** Stops waiting for a sleeping keyboard. */
  giveUp(): void;
  disconnected(device: HIDDevice): void;

  /** Lights the keyboard in test colours. The result replaces the match in use, unless it's `another`. */
  startMatching(another?: boolean): Promise<void>;
  tuneMatch(patch: Partial<Matching>): void;
  /** Puts the lighting back. `keep` saves the match, and corrects the colours already chosen. */
  endMatching(keep?: boolean): Promise<void>;
  useCalibration(id: string | null): void;
  renameCalibration(id: string, name: string): void;
  deleteCalibration(id: string): void;

  /** Takes up a paint, own or ready-made, in place of whatever the keys show. */
  usePaint(id: string | undefined, colors: ReadonlyMap<number, RGB>): void;
  /** Keeps a new paint, and returns its id. */
  addPaint(name: string, colors: ReadonlyMap<number, RGB>): string;
  renamePaint(id: string, name: string): void;
  deletePaint(id: string): void;

  /** Keeps the lighting as a scene, and returns its id. Without a name it's called after what the keys show. */
  addLook(name?: string): string;
  useLook(id: string): void;
  /** Makes a look what the lighting is now. */
  updateLook(id: string): void;
  renameLook(id: string, name: string): void;
  deleteLook(id: string): void;

  /** Goes back to something from the history, ready to be saved. */
  goBack(id: string): void;

  /** Starts a profile from what is here now. Saving to the keyboard keeps it up to date. */
  saveProfile(name?: string, data?: SavedDraft): string;
  useProfile(id: string): void;
  renameProfile(id: string, name: string): void;
  deleteProfile(id: string): void;
  deleteMacro(id: number): void;
}

const NO_DEVICE: Device = { status: 'none', link: null, battery: null, progress: 0, unread: [] };
export const NO_KEYS: ReadonlySet<number> = new Set();
const UNDO_LIMIT = 100;
const LOG_LIMIT = 400;
const HISTORY_LIMIT = 30;
/** How long a deletion stays on screen, with its Undo. */
const REMOVED_MS = 8000;

// Live handles, kept out of React state.
let keyboard: Keyboard | null = null;
let handle: HIDDevice | null = null;
let stroke: string | null = null;
let savedAt = 0;
/** Paints made since the page opened, which undo can take away again, and those it did. */
const made = new Set<string>();
const undone = new Map<string, OwnPaint>();
/** Large blocks Bluetooth hasn't compared with the keyboard yet. */
let unchecked = new Set<Part>();
let refreshing: 'no' | 'yes' | 'again' = 'no';
let logBuffer: LogEntry[] = [];
let logTimer: ReturnType<typeof setTimeout> | null = null;

export const hidSupported = () => typeof navigator !== 'undefined' && 'hid' in navigator;

/** Browser storage that waits for a pause, because a drag changes things many times a second. */
let waiting: (() => void) | null = null;
let writeTimer: ReturnType<typeof setTimeout> | undefined;
const flush = () => {
  clearTimeout(writeTimer);
  waiting?.();
  waiting = null;
};
if (typeof window !== 'undefined') window.addEventListener('pagehide', flush);
const lazyStorage: PersistStorage<unknown> = {
  getItem: (name) => JSON.parse(localStorage.getItem(name) ?? 'null') as StorageValue<unknown> | null,
  setItem: (name, value) => {
    waiting = () => {
      try {
        localStorage.setItem(name, JSON.stringify(value));
      } catch {
        // Full or not allowed. The app works without it.
      }
    };
    clearTimeout(writeTimer);
    writeTimer = setTimeout(flush, 400);
  },
  removeItem: (name) => localStorage.removeItem(name),
};

const SHELF = ['colorway', 'profiles', 'paints', 'looks', 'history', 'known', 'calibration', 'borrowed'] as const satisfies readonly (keyof Shelf)[];
const newShelf = (id: ModelId): Shelf => ({ colorway: colorwaysOf(MODELS[id])[0].id, profiles: [], paints: [], looks: [], history: [], known: null, calibration: null, borrowed: null });
/** Unsaved edits to the keyboards put away. */
const benches = new Map<ModelId, Pick<State, 'base' | 'draft' | 'past' | 'future'>>();

/** What the browser remembers: what people made, and where they were. */
const KEPT = [
  ...SHELF,
  ...(['model', 'shelves', 'calibrations', 'matchHint'] as const),
  ...(['mode', 'zone', 'boardView', 'tool', 'size', 'brush', 'brush2'] as const),
] as const;

export const useStore = create<State & Actions>()(
  persist(
    (set, get) => {
      const known = (): Draft => {
        try {
          return loadDraft(get().known);
        } catch {
          return factoryDraft(get().model);
        }
      };

      const patchDevice = (patch: Partial<Device>) => set((s) => ({ device: { ...s.device, ...patch } }));

      const log = (e: LogEntry) => {
        logBuffer.push(e);
        logTimer ??= setTimeout(() => {
          const added = logBuffer;
          logBuffer = [];
          logTimer = null;
          set((s) => ({ log: [...s.log, ...added].slice(-LOG_LIMIT) }));
        }, 200);
      };

      /** `quiet`: nobody asked, so a keyboard that doesn't answer is left alone. */
      const open = async (device: HIDDevice, quiet = false): Promise<boolean> => {
        let mine: Keyboard | null = null;
        patchDevice({ status: 'connecting', progress: 0 });
        set({ notice: null });
        try {
          if (!device.opened) await device.open();
          const transport = transportFor(device, { log });
          transport.onNotification = (n) => {
            if (n.type === 'battery') patchDevice({ battery: n.percent });
            // It says so after every Fn shortcut, and when it is back from sleep or another device.
            // After a save of ours there is nothing to learn, and over Bluetooth asking takes seconds.
            const ours = n.type === 'applied' && transport.kind === 'bluetooth' && Date.now() - savedAt < 1500;
            if ((n.type === 'applied' && !ours) || n.type === 'online') void get().refresh();
            if (n.type === 'online' && unchecked.size && keyboard && get().device.status === 'ready') void checkRest(keyboard);
          };
          keyboard?.close();
          keyboard = mine = new Keyboard(transport);
          handle = device;
          // Allowed, but maybe it's a dongle whose keyboard is on Bluetooth now, or asleep.
          if (quiet && !(await keyboard.answersNow())) {
            if (keyboard !== mine) return false;
            throw new Silent();
          }
          keyboard.onAsleep = (asleep) =>
            set({
              notice: asleep ? { kind: 'asleep', text: 'Your keyboard went to sleep. Press any key on it and this carries on.' } : null,
            });
          const model = await keyboard.identify();
          if (keyboard !== mine) return false;
          if (model.id !== get().model) {
            const { base, draft } = get();
            get().useModel(model.id);
            // Lighting chosen before connecting was meant for this keyboard.
            if (!differencesNone(base, draft)) {
              benches.delete(base.model);
              set((s) => ({ draft: s.draft === s.base ? carryLights(draft, s.base) : s.draft }));
            }
          }
          const quick = transport.kind === 'bluetooth';
          const was = known();
          const snapshot: Snapshot = quick
            ? { config: await keyboard.readSettings(), palette: was.palette, keyColors: new Map(was.keyColors), layers: [...was.layers], macros: [...was.macros] }
            : await keyboard.readAll((progress) => patchDevice({ progress }));
          const base = draftFromSnapshot(snapshot, was);
          const untouched = differencesNone(get().base, get().draft);
          // Saves replace this, so it's kept, unless it's what was last seen here.
          if (!quick && !get().borrowed && (!get().known || !differencesNone(was, base))) remember(base, 'Found on your keyboard');
          // The page closed while the keyboard was showing test colours.
          const { borrowed } = get();
          const lent = borrowed && untouched ? loadDraft(borrowed) : null;
          const unread = [
            snapshot.layers.some((l) => l === null) && 'key assignments',
            snapshot.palette === null && 'effect colours',
            snapshot.keyColors === null && 'key colours',
            snapshot.macros === null && 'macros',
          ].filter((x): x is string => Boolean(x));
          set({
            base,
            // Anything edited before connecting stays, ready to be written.
            draft: lent ?? (untouched ? base : carryEdits(get().base, get().draft, base)),
            past: untouched && !lent ? [] : [base],
            future: [],
            // Knowing this makes connecting over Bluetooth quicker.
            ...(!unread.length && !quick && { known: saveDraft(base) }),
          });
          patchDevice({ status: 'ready', link: transport.kind, unread, progress: 0 });
          unchecked = new Set(quick ? PARTS : []);
          void keyboard.battery().then((battery) => battery !== null && handle === device && patchDevice({ battery }));
          if (quick) void checkRest(mine);
          if (lent) set({ notice: { kind: 'error', text: 'Colour matching stopped half-way. Save to put your lighting back.' } });
          return true;
        } catch (e) {
          mine?.close();
          if (device.opened) await device.close().catch(() => {});
          // Another connection has taken over.
          if (mine && keyboard !== mine) return false;
          keyboard = null;
          handle = null;
          set({ device: NO_DEVICE, notice: e instanceof Silent ? null : { kind: 'error', text: explain(e) } });
          return false;
        }
      };

      /** Over Bluetooth: brings one large block up to date. Unsaved edits stay. */
      const checkPart = async (kb: Keyboard, part: Part): Promise<void> => {
        const found = await kb.check(part, () => get().base, get().base.config.colorGroup);
        if (keyboard !== kb || !found) return;
        unchecked.delete(part);
        if (Object.keys(found).length === 0) return;
        set((s) => {
          const base = { ...s.base, ...found };
          return { base, draft: s.draft === s.base ? base : carryEdits(s.base, s.draft, base) };
        });
      };

      const checkRest = async (kb: Keyboard) => {
        for (const part of PARTS) {
          if (keyboard !== kb) return;
          if (unchecked.has(part)) await checkPart(kb, part);
          // Asleep, most likely. It says when it is back.
          if (unchecked.has(part)) return;
        }
        if (keyboard === kb && !unchecked.size && !get().borrowed && !savedAt && (!get().known || !differencesNone(known(), get().base))) {
          remember(get().base, 'Found on your keyboard');
        }
        if (keyboard === kb && !unchecked.size && !get().borrowed) set((s) => ({ known: saveDraft(s.base) }));
      };

      /** Writes what differs, and returns what is on the keyboard after it. */
      const send = async (from: Draft, to: Draft): Promise<Draft> => {
        patchDevice({ status: 'writing', progress: 0 });
        set({ notice: null });
        try {
          const changes = changesBetween(from, to);
          const written = await keyboard!.apply(changes, (progress) => patchDevice({ progress }));
          const paint = !changes.keyColors && { keyColors: from.keyColors, paint: from.paint };
          return { ...to, ...paint, ...(written && { config: written }) };
        } finally {
          savedAt = Date.now();
          if (get().device.status !== 'none') patchDevice({ status: 'ready', progress: 0 });
        }
      };

      const remember = (d: Draft, name: string) =>
        set((s) => ({ history: [{ id: crypto.randomUUID(), name, at: Date.now(), data: saveDraft(d) }, ...s.history].slice(0, HISTORY_LIMIT) }));

      /** The paint in use is kept as it is painted. */
      const keepPaint = (from: Draft, { paint, keyColors }: Draft) =>
        set((s) => {
          if (from.keyColors === keyColors) return s;
          const own = s.paints.find((p) => p.id === paint);
          if (!own || sameColors(new Map(own.colors), keyColors)) return s;
          return { paints: s.paints.map((p) => (p === own ? { ...own, colors: [...keyColors] } : p)) };
        });

      /** Undoing the first stroke of a new paint takes the paint away too, and redo brings it back. */
      const followPaint = (from: Draft, to: Draft) => {
        const { paints, past, future } = get();
        const back = to.paint !== undefined && undone.get(to.paint);
        if (back && !paints.some((p) => p.id === back.id)) set({ paints: [...paints, back] });
        const left = from.paint;
        if (left && left !== to.paint && made.has(left) && !past.some((d) => d.paint === left) && future.some((d) => d.paint === left)) {
          const own = paints.find((p) => p.id === left);
          if (own) undone.set(left, own);
          set((s) => ({ paints: s.paints.filter((p) => p.id !== left) }));
        }
        keepPaint(from, to);
      };

      const step = (from: 'past' | 'future', to: 'past' | 'future') => {
        const s = get();
        const target = s[from][s[from].length - 1];
        if (!target) return;
        stroke = null;
        set({ draft: target, [from]: s[from].slice(0, -1), [to]: [...s[to], s.draft] } as Partial<State>);
        followPaint(s.draft, target);
      };

      const announce = (what: Omit<Removed, 'shown'>) => {
        const removed: Removed = { ...what, shown: true };
        set({ removed });
        setTimeout(() => set((s) => (s.removed === removed ? { removed: { ...removed, shown: false } } : s)), REMOVED_MS);
      };

      /** Takes something out of one of the lists. Undo puts it back in its place. */
      const remove = (list: 'looks' | 'profiles' | 'calibrations', id: string, also: Partial<State> = {}, before: Partial<State> = {}) => {
        const at = get()[list].findIndex((x) => x.id === id);
        if (at < 0) return;
        const gone = get()[list][at];
        set((s) => ({ ...also, [list]: s[list].filter((x) => x !== gone) }));
        announce({
          name: gone.name,
          then: get().draft,
          tied: false,
          putBack: () => set((s) => ({ ...before, [list]: (s[list] as { id: string }[]).toSpliced(at, 0, gone) }) as Partial<State>),
        });
      };

      return {
        ...newShelf(DEFAULT_MODEL),
        model: DEFAULT_MODEL,
        shelves: {},
        calibrations: [],
        matching: null,
        removed: null,
        scene: null,
        matchHint: 'new',

        base: factoryDraft(DEFAULT_MODEL),
        draft: factoryDraft(DEFAULT_MODEL),
        past: [],
        future: [],

        mode: 'light',
        room: 'auto',
        zone: 'keys',
        wasOn: {},
        boardView: 'settings',
        gauge: null,
        coloring: false,
        selection: new Set(),
        trying: null,
        hinted: NO_KEYS,
        layer: 0,
        tool: 'brush',
        size: 0,
        brush: [255, 45, 85],
        brush2: [64, 90, 255],
        macro: 0,

        device: NO_DEVICE,
        notice: null,
        log: [],

        setMode: (mode) => {
          if (get().matching) void get().endMatching();
          const { removed } = get();
          set({ mode, layer: 0, removed: removed && { ...removed, shown: false }, trying: null, room: 'auto', coloring: false, selection: new Set(), hinted: NO_KEYS });
        },
        useModel: (id) => {
          const s = get();
          if (id === s.model) return;
          stroke = null;
          benches.set(s.model, { base: s.base, draft: s.draft, past: s.past, future: s.future });
          const shelves = { ...s.shelves, [s.model]: Object.fromEntries(SHELF.map((k) => [k, s[k]])) as unknown as Shelf };
          const strips = MODELS[id].strips;
          const zone = s.zone === 'badge' || s.zone === 'edge' ? (strips[s.zone] ? s.zone : strips.badge ? 'badge' : 'edge') : s.zone;
          set({ ...newShelf(id), ...shelves[id], model: id, shelves, zone, selection: new Set(), hinted: NO_KEYS, trying: null, layer: 0, macro: 0, scene: null, removed: null, gauge: null, wasOn: {} });
          const then = known();
          set(benches.get(id) ?? { base: then, draft: then, past: [], future: [] });
        },
        setColorway: (colorway) => set({ colorway }),
        toggleRoom: (dimNow) => set({ room: dimNow ? 'lit' : 'dim' }),
        set: (patch) => set(patch),

        toggleLight: (light) => {
          const { wasOn, draft, edit, gauge } = get();
          const strip = light === 'keys' ? null : light;
          const now = strip ? draft.config.strip(strip).mode : draft.config.effect;
          // Both use 0 for off.
          const next = now ? 0 : (wasOn[strip ?? 'keys'] ?? (strip ? STRIP.steady : EFFECTS[0].id));
          if (now) set({ wasOn: { ...wasOn, [strip ?? 'keys']: now } });
          if (strip === 'badge' && gauge === 'on') set({ gauge: 'left' });
          edit((d) => editConfig(d, (c) => (strip ? c.setStrip(strip, shining({ ...c.strip(strip), mode: next })) : (c.effect = next))));
        },
        edit: (change, id) => {
          const { draft, past } = get();
          const next = change(draft);
          if (next === draft) return;
          const joins = id !== undefined && id === stroke;
          stroke = id ?? null;
          set({ draft: next, past: joins ? past : [...past.slice(-UNDO_LIMIT), draft], future: [] });
          keepPaint(draft, next);
        },
        endStroke: () => {
          stroke = null;
        },
        undo: () => {
          const { removed, draft, putBack } = get();
          if (removed?.then === draft) putBack();
          else step('past', 'future');
        },
        putBack: () => {
          const { removed } = get();
          set({ removed: null });
          removed?.putBack();
        },
        redo: () => step('future', 'past'),
        jump: (steps) => {
          for (let i = 0; i < Math.abs(steps); i++) {
            if (steps < 0) step('past', 'future');
            else step('future', 'past');
          }
        },
        discard: () => {
          set({ borrowed: null });
          get().edit(() => get().base);
        },

        connect: async () => {
          if (!hidSupported()) {
            set({ notice: { kind: 'error', text: 'This browser can’t talk to USB devices. Open this page in Chrome or Edge.' } });
            return;
          }
          try {
            const picked = await navigator.hid.requestDevice({ filters: HID_FILTERS });
            if (!picked.length) return;
            const [device] = [...interfaces(picked), ...interfaces(await navigator.hid.getDevices())];
            if (device) await open(device);
          } catch (e) {
            set({ notice: { kind: 'error', text: explain(e) } });
          }
        },
        reconnect: async (arrived) => {
          if (!hidSupported()) return;
          // The keyboard moved to Bluetooth, so it no longer answers on the dongle.
          const moved = arrived !== undefined && isBluetooth(arrived) && interfaces([arrived]).length > 0 && get().device.status !== 'writing' && handle !== arrived;
          if (get().device.status !== 'none' && !moved) return;
          for (const device of moved ? [arrived] : interfaces(await navigator.hid.getDevices())) {
            if (await open(device, true)) return;
            if (get().device.status !== 'none') return;
          }
        },
        write: async () => {
          if (!keyboard && get().device.status === 'none') await get().connect();
          const { draft, base, device, matching } = get();
          if (!keyboard || device.status !== 'ready' || matching || differencesNone(base, draft)) return;
          // These are written whole, so what is there has to be known first.
          const { layers = [], macros } = changesBetween(base, draft);
          const needed = PARTS.filter((p) => unchecked.has(p) && (p === 'macros' ? macros : layers.some((l) => p === `layer${l.id}`)));
          if (needed.length) {
            patchDevice({ status: 'writing', progress: 0 });
            const kb = keyboard;
            for (const part of needed) if (unchecked.has(part)) await checkPart(kb, part);
            if (keyboard !== kb) return;
            patchDevice({ status: 'ready' });
            if (needed.some((p) => unchecked.has(p))) {
              set({ notice: { kind: 'error', text: 'Your keyboard’s current keys and macros didn’t come through over Bluetooth, and saving now could overwrite some. Try again, or use the dongle.' } });
              return;
            }
            return get().write();
          }
          try {
            const now = await send(base, draft);
            const said = summary(differences(base, draft));
            remember(now, said || 'Saved');
            set((s) => ({
              profiles: s.profiles.map((p) => (p.id === now.setup ? { ...p, savedAt: Date.now(), data: saveDraft(now) } : p)),
              base: now,
              borrowed: null,
              draft: s.draft === draft ? now : s.draft,
              known: saveDraft(now),
              notice: { kind: 'done', text: 'Saved to your keyboard' },
            }));
          } catch (e) {
            set({ notice: { kind: 'error', text: explain(e) } });
          }
        },
        refresh: async () => {
          if (refreshing !== 'no') {
            refreshing = 'again';
            return;
          }
          const from = keyboard;
          if (!from) return;
          const take = (fresh: Config) => {
            const s = get();
            if (keyboard !== from) return;
            if (fresh.bytes.every((b, i) => b === s.base.config.bytes[i])) return;
            // While it shows test colours, the draft isn't what is on it.
            if (s.matching || s.borrowed) {
              set({ base: { ...s.base, config: fresh } });
              return;
            }
            // Its mode shortcut is also the way out of the battery gauge.
            const badge = JSON.stringify(fresh.strip('badge')) !== JSON.stringify(s.base.config.strip('badge'));
            const other = fresh.effect !== s.base.config.effect && s.zone === 'paint';
            set({ ...follow(s, fresh), ...(badge && { gauge: null }), ...(other && { zone: 'keys' }) });
          };
          let fresh: Config | null = null;
          do {
            refreshing = 'yes';
            fresh = await from.peek(get().base.config, take);
          } while ((refreshing as string) === 'again');
          refreshing = 'no';
          if (fresh) take(fresh);
        },
        giveUp: () => keyboard?.giveUp(),
        disconnected: (device) => {
          if (device !== handle) return;
          keyboard?.close();
          keyboard = null;
          handle = null;
          set({ device: NO_DEVICE, matching: null });
        },

        startMatching: async (another = false) => {
          const { base, device, calibrations, calibration, matching, mode } = get();
          if (!keyboard || device.status !== 'ready' || matching) return;
          const test = testDraft(base);
          const now = (!another && calibrations.find((c) => c.id === calibration)) || UNMATCHED;
          // Kept in the browser too, in case this page closes before it's over.
          set({ borrowed: get().borrowed ?? saveDraft(base) });
          try {
            const written = await send(base, test);
            set({ base: written, matching: { match: { ...now }, replaces: another ? null : calibration, step: 0, fine: false, settled: [] } });
            // Went elsewhere while it was lighting up.
            if (get().mode !== mode) await get().endMatching();
          } catch (e) {
            // Some of it may have arrived, so take it that all of it did: then writing puts everything back.
            set({ base: test, notice: { kind: 'error', text: explain(e) } });
          }
        },
        tuneMatch: (patch) => set((s) => ({ matching: s.matching && { ...s.matching, ...patch } })),
        endMatching: async (keep) => {
          const { matching, base, borrowed, calibrations, calibration } = get();
          if (!matching) return;
          set({ matching: null });
          if (keep) {
            const before = calibrations.find((c) => c.id === calibration);
            const { red, green, blue, white, gamma } = matching.match;
            const old = calibrations.find((c) => c.id === matching.replaces);
            const made: Calibration = { id: old?.id ?? crypto.randomUUID(), name: old?.name ?? freeName(calibrations, 'My switches'), red, green, blue, white, gamma };
            set({ calibrations: old ? calibrations.map((c) => (c === old ? made : c)) : [...calibrations, made], calibration: made.id, matchHint: 'done' });
            const [was, is] = [toneOf(before ?? UNMATCHED), toneOf(made)];
            const again = <T extends { data: SavedDraft }>(x: T): T => ({ ...x, data: saveDraft(matchedAnew(loadDraft(x.data), was, is)) });
            set((s) => ({
              looks: s.looks.map(again),
              profiles: s.profiles.map(again),
              paints: s.paints.map((p) => ({ ...p, colors: [...matchedAnew({ ...s.draft, keyColors: new Map(p.colors) }, was, is).keyColors] })),
            }));
            get().edit((d) => matchedAnew(d, was, is));
          }
          if (!borrowed || get().device.status !== 'ready') return;
          try {
            set({ base: await send(base, loadDraft(borrowed)), borrowed: null });
          } catch (e) {
            set({ notice: { kind: 'error', text: `${explain(e)} Your keyboard still shows the test colours. Save to put your lighting back.` } });
          }
        },
        useCalibration: (id) => set({ calibration: id }),
        renameCalibration: (id, name) => set((s) => ({ calibrations: s.calibrations.map((c) => (c.id === id ? { ...c, name } : c)) })),
        deleteCalibration: (id) =>
          get().calibration === id ? remove('calibrations', id, { calibration: null }, { calibration: id }) : remove('calibrations', id),

        usePaint: (paint, keyColors) => {
          const { draft, paints } = get();
          // Paint that came with the keyboard has no tile of its own yet, and shouldn't be lost.
          if (draft.keyColors.size && !paintIn(draft, paints, toneOf(get().calibrations.find((c) => c.id === get().calibration) ?? UNMATCHED))) {
            get().addPaint('From your keyboard', draft.keyColors);
          }
          get().edit((d) => ({ ...editConfig(d, (c) => (c.effect = EFFECT_PER_KEY)), keyColors, paint }));
        },
        addPaint: (name, colors) => {
          const id = crypto.randomUUID();
          made.add(id);
          set((s) => ({ paints: [...s.paints, { id, name: freeName(s.paints, name), colors: [...colors] }] }));
          return id;
        },
        renamePaint: (id, name) => set((s) => ({ paints: renamed(s.paints, id, name) })),
        deletePaint: (id) => {
          const { paints, draft } = get();
          const at = paints.findIndex((p) => p.id === id);
          if (at < 0) return;
          const gone = paints[at];
          undone.set(id, gone);
          const rest = paints.filter((p) => p.id !== id);
          if (draft.paint === id) {
            const next = rest[Math.min(at, rest.length - 1)];
            get().edit((d) => ({ ...d, keyColors: new Map(next?.colors), paint: next?.id }));
          }
          const then = get().draft;
          set({ paints: rest });
          announce({
            name: gone.name,
            then,
            tied: false,
            putBack: () => {
              // It was in use, so its colours come back too.
              if (then !== draft && get().draft === then) step('past', 'future');
              set((s) => ({ paints: s.paints.filter((p) => p.id !== id).toSpliced(at, 0, gone) }));
            },
          });
        },

        addLook: (name) => {
          const id = crypto.randomUUID();
          // The ready-made scenes are on the same screen, so their names are taken too.
          set((s) => ({ scene: id, looks: [...s.looks, { id, name: freeName([...s.looks, ...SCENES], name ?? lookName(s)), at: Date.now(), data: saveDraft(s.draft) }] }));
          return id;
        },
        useLook: (id) => {
          const look = get().looks.find((l) => l.id === id);
          if (!look) return;
          set({ scene: id });
          get().edit((d) => withLook(d, loadDraft(look.data)));
        },
        updateLook: (id) => set((s) => ({ looks: s.looks.map((l) => (l.id === id ? { ...l, at: Date.now(), data: saveDraft(s.draft) } : l)) })),
        renameLook: (id, name) => set((s) => ({ looks: renamed(s.looks, id, name) })),
        deleteLook: (id) => remove('looks', id),

        goBack: (id) => {
          const then = get().history.find((h) => h.id === id);
          if (then) get().edit((d) => ({ ...loadDraft(then.data), paint: undefined, setup: d.setup }));
        },

        saveProfile: (name, data) => {
          const model = data?.model ?? DEFAULT_MODEL;
          if (data && model !== get().model) throw new Error(`This profile is for the ${MODELS[model].name}.`);
          const id = crypto.randomUUID();
          set((s) => ({ profiles: [...s.profiles, { id, name: name ?? freeName(s.profiles, 'My keyboard'), savedAt: Date.now(), data: data ?? saveDraft(s.draft) }] }));
          // Being in a setup isn't a change to the keyboard, so there is nothing to undo.
          if (!data)
            set((s) => {
              const draft = { ...s.draft, setup: id };
              return { draft, base: s.draft === s.base ? draft : s.base };
            });
          return id;
        },
        useProfile: (id) => {
          const p = get().profiles.find((x) => x.id === id);
          if (p) get().edit(() => ({ ...loadDraft(p.data), paint: undefined, setup: id }));
        },
        renameProfile: (id, name) => set((s) => ({ profiles: renamed(s.profiles, id, name) })),
        deleteProfile: (id) => remove('profiles', id),
        deleteMacro: (id) => {
          const { draft, macro, edit } = get();
          const gone = draft.macros[id];
          if (!gone) return;
          stroke = null;
          edit((d) => removeMacro(d, id));
          set({ macro: Math.max(0, macro >= id ? macro - 1 : macro) });
          announce({ name: gone.name, then: get().draft, tied: true, putBack: () => (step('past', 'future'), set({ macro: id })) });
        },
      };
    },
    {
      name: 'aula-keyboard',
      version: 2,
      // Version 1 opened on the wrong colour version.
      migrate: (s) => ({ ...(s as State), colorway: 'sky' }) as State & Actions,
      // The server renders without storage; the app loads it after mounting.
      skipHydration: true,
      storage: lazyStorage,
      partialize: (s) =>
        Object.fromEntries(KEPT.map((k) => [k, s[k]])) as Pick<State, (typeof KEPT)[number]>,
      onRehydrateStorage: () => (s) => {
        // A page there no longer is.
        if (s && !['settings', 'colours', 'setups', 'log'].includes(s.boardView)) useStore.setState({ boardView: 'settings' });
        if (!s) return;
        let saved = factoryDraft(s.model);
        try {
          if (s.known) saved = loadDraft(s.known);
        } catch {
          useStore.setState({ known: null });
        }
        useStore.setState({ base: saved, draft: saved });
      },
    },
  ),
);

/** The keys take paint. Choosing an effect, here or on the keyboard, closes the tools. */
export const isPainting = (s: Pick<State, 'mode' | 'zone' | 'draft'>): boolean =>
  s.mode === 'light' && s.zone === 'paint' && s.draft.config.effect === EFFECT_PER_KEY;

/** Choosing a light means wanting to see it, so one that was turned all the way down comes back up. */
export const shining = (s: Strip): Strip => (s.mode && !s.brightness ? { ...s, brightness: LEVELS - 1 } : s);

function freeName(taken: readonly { name: string }[], name: string): string {
  let n = 1;
  const next = () => (n === 1 ? name : `${name} ${n}`);
  while (taken.some((c) => c.name === next())) n++;
  return next();
}

const renamed = <T extends { id: string; name: string }>(list: T[], id: string, name: string): T[] => list.map((x) => (x.id === id ? { ...x, name } : x));

/** A ready-made paint as LED levels, on the switches it's matched to. */
const levels = new WeakMap<Tone, WeakMap<Paint, ReadonlyMap<number, RGB>>>();
export function levelsOf(paint: Paint, tone: Tone): ReadonlyMap<number, RGB> {
  const kept = levels.get(tone) ?? new WeakMap<Paint, ReadonlyMap<number, RGB>>();
  levels.set(tone, kept);
  if (!kept.has(paint)) kept.set(paint, new Map([...paint.colors].map(([key, c]) => [key, levelsFor(tone, c)])));
  return kept.get(paint)!;
}

/** Which paint a draft has: the one it says, if that's still true, or one with the same colours. */
export function paintIn(d: Draft, paints: readonly OwnPaint[], tone: Tone): string | undefined {
  const all = [...paints.map((p) => ({ id: p.id, colors: new Map(p.colors) as ReadonlyMap<number, RGB> })), ...paintsOf(MODELS[d.model]).map((p) => ({ id: p.id, colors: levelsOf(p, tone) }))];
  const same = all.filter((p) => sameColors(p.colors, d.keyColors));
  return (same.find((p) => p.id === d.paint) ?? (d.keyColors.size ? same[0] : undefined))?.id;
}

/** After what the keys show. */
export function lookName({ draft, paints, calibrations, calibration }: Pick<State, 'draft' | 'paints' | 'calibrations' | 'calibration'>): string {
  const { effect } = draft.config;
  if (effect !== EFFECT_PER_KEY) return effectInfo(effect).name;
  const id = paintIn(draft, paints, toneOf(calibrations.find((c) => c.id === calibration) ?? UNMATCHED));
  return [...paints, ...paintsOf(MODELS[draft.model])].find((p) => p.id === id)?.name ?? 'Painted';
}

function differencesNone(a: Draft, b: Draft): boolean {
  return Object.keys(changesBetween(a, b)).length === 0;
}

class Silent extends Error {}

function explain(e: unknown): string {
  if (e instanceof DOMException) {
    return 'The connection to the keyboard was refused. Close other keyboard software, unplug it and plug it back in.';
  }
  return e instanceof Error ? e.message : 'Something went wrong talking to the keyboard.';
}

/** Factory settings for everything the keyboard stores, keeping saved macros. */
export function factoryReset(d: Draft): Draft {
  const fresh = factoryDraft(d.model, d.macros);
  if (d.model === 'f87pro') return fresh;
  // Only the Pro's whole block is known, so the others keep the bytes the app has no name for.
  const config = d.config.clone();
  config.settle(fresh.config);
  return { ...fresh, config };
}

export { EFFECT_PER_KEY };
