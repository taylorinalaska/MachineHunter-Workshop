/**
 * Application-wide state: game data, the open documents (tabs), notifications
 * and the output log.
 *
 * Every place you work in is a document tab: the Start page, each open map,
 * the Entity Lab, the Asset Browser, Mods and Campaigns. Maps can be open
 * several at once; the others are single tabs that are opened or focused.
 */
import { create } from 'zustand';
import { type GameStatus, api } from '../engine/game/api.ts';
import { GameData } from '../engine/game/gamedata.ts';

/** Kept for code carried over from the screen-based Workshop: `go('build')` focuses the active map. */
export type Screen = 'home' | 'build' | 'entities' | 'assets' | 'mods' | 'campaigns' | 'settings';

export type DocKind = 'start' | 'map' | 'entities' | 'assets' | 'mods' | 'campaigns' | 'settings';

export interface DocTab {
  id: string;
  kind: DocKind;
}

export const SINGLETON_TITLES: Record<Exclude<DocKind, 'map'>, string> = {
  start: 'Start',
  entities: 'Entity Lab',
  assets: 'Asset Browser',
  mods: 'Mods',
  campaigns: 'Campaigns',
  settings: 'Settings',
};

export const DOC_ICONS: Record<DocKind, string> = {
  start: 'home',
  map: 'build',
  entities: 'entities',
  assets: 'assets',
  mods: 'mods',
  campaigns: 'mission',
  settings: 'grid',
};

export interface Toast {
  id: number;
  kind: 'info' | 'success' | 'error';
  text: string;
}

export interface LogLine {
  time: number;
  kind: Toast['kind'];
  text: string;
}

interface AppState {
  status: GameStatus | null;
  game: GameData | null;
  loading: string | null;
  loadError: string | null;
  tabs: DocTab[];
  active: string;
  /** Id of the map tab most recently active, for "go to the map". */
  lastMap: string | null;
  toasts: Toast[];
  /** Every notification of the session, newest last: the Output panel. */
  log: LogLine[];
  boot: () => Promise<void>;
  /** Open or focus a singleton document; `build` focuses the last map. */
  go: (screen: Screen) => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismiss: (id: number) => void;
}

let nextToast = 1;

export const useApp = create<AppState>((set, get) => ({
  status: null,
  game: null,
  loading: 'Starting…',
  loadError: null,
  tabs: [{ id: 'start', kind: 'start' }],
  active: 'start',
  lastMap: null,
  toasts: [],
  log: [],

  boot: async () => {
    try {
      set({ loading: 'Looking for your game files…', loadError: null });
      const status = await api.status();
      set({ status });
      if (!status.game.archive || !status.retailExecutable) {
        set({ loading: null });
        return;
      }
      const game = await GameData.load((loading) => set({ loading }));
      set({ game, loading: null });
    } catch (error) {
      set({ loading: null, loadError: (error as Error).message });
    }
  },

  go: (screen) => {
    if (screen === 'build') {
      const map = get().lastMap;
      if (map && get().tabs.some((t) => t.id === map)) set({ active: map });
      return;
    }
    const kind: DocKind = screen === 'home' ? 'start' : screen;
    if (!get().tabs.some((t) => t.id === kind)) set((s) => ({ tabs: [...s.tabs, { id: kind, kind }] }));
    set({ active: kind });
  },

  toast: (text, kind = 'info') => {
    const id = nextToast++;
    set((s) => ({ toasts: [...s.toasts, { id, kind, text }], log: [...s.log.slice(-499), { time: Date.now(), kind, text }] }));
    window.setTimeout(() => get().dismiss(id), kind === 'error' ? 9000 : 4000);
  },

  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

/** The loaded game data; only call from views that render after loading finished. */
export function useGame(): GameData {
  const game = useApp((s) => s.game);
  if (!game) throw new Error('Game data is not loaded');
  return game;
}
