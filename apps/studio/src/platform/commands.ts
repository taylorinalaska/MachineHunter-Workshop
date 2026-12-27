/**
 * The command registry. Everything a user can do by name lives here exactly
 * once: the menu bar, the tool rail, keyboard shortcuts, the command palette
 * and the Help window's shortcut list are all generated from it. A feature
 * contributes commands; it never wires its own key listener or menu item.
 */
import { create } from 'zustand';

export type CommandCategory = 'File' | 'Edit' | 'View' | 'Tool' | 'Map' | 'Play' | 'Go' | 'Help';

export interface Command {
  /** Stable id, `area.verb`, e.g. `map.save`. */
  id: string;
  title: string;
  category: CommandCategory;
  icon?: string;
  /** Shortcut, e.g. `Ctrl+Shift+S`, `F5`, `B`. Single letters only fire outside text fields. */
  keys?: string;
  /** Longer text for the palette and tooltips. */
  detail?: string;
  /** Whether the command can run now. Disabled commands stay visible in menus. */
  enabled?: () => boolean;
  /** For toggles and tools: whether it is on now. */
  checked?: () => boolean;
  /** Hidden from the palette (still runs by shortcut). */
  hidden?: boolean;
  run: () => void | Promise<void>;
  /** The shortcut the command was registered with, before the user's own binding. */
  defaultKeys?: string;
}

// ---- user key bindings (Settings → Keyboard) --------------------------------

const BINDINGS_KEY = 'studio.keybindings';
let bindings: Record<string, string> = (() => {
  try {
    return JSON.parse(localStorage.getItem(BINDINGS_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
})();

const withBinding = (c: Command): Command => ({ ...c, defaultKeys: c.defaultKeys ?? c.keys, keys: c.id in bindings ? bindings[c.id] || undefined : (c.defaultKeys ?? c.keys) });

/** Bind a command to keys ('' = no shortcut, null = back to its default). */
export function setBinding(id: string, keys: string | null): void {
  if (keys === null) delete bindings[id];
  else bindings[id] = keys;
  bindings = { ...bindings };
  try {
    localStorage.setItem(BINDINGS_KEY, JSON.stringify(bindings));
  } catch {
    /* storage disabled */
  }
  const map = new Map(useCommands.getState().commands);
  for (const [k, c] of map) map.set(k, withBinding(c));
  useCommands.setState((s) => ({ commands: map, version: s.version + 1 }));
}

export const isCustomBinding = (id: string): boolean => id in bindings;

interface Registry {
  commands: Map<string, Command>;
  /** Bumps on register/unregister and whenever state that `enabled`/`checked` read may have changed. */
  version: number;
}

export const useCommands = create<Registry>(() => ({ commands: new Map(), version: 0 }));

/** Register commands; returns a function that removes them again. */
export function registerCommands(commands: Command[]): () => void {
  const map = new Map(useCommands.getState().commands);
  const registered = commands.map(withBinding);
  for (const c of registered) map.set(c.id, c);
  useCommands.setState((s) => ({ commands: map, version: s.version + 1 }));
  return () => {
    const next = new Map(useCommands.getState().commands);
    for (const c of registered) if (next.get(c.id)?.run === c.run) next.delete(c.id);
    useCommands.setState((s) => ({ commands: next, version: s.version + 1 }));
  };
}

/** Tell menus and buttons to re-read `enabled`/`checked`. */
export const refreshCommands = (): void => useCommands.setState((s) => ({ version: s.version + 1 }));

export const getCommand = (id: string): Command | undefined => useCommands.getState().commands.get(id);

export const isEnabled = (c: Command | undefined): boolean => !!c && (c.enabled?.() ?? true);

/** Run a command by id. Returns false when it does not exist or is disabled. */
export function runCommand(id: string): boolean {
  const command = getCommand(id);
  if (!command || !isEnabled(command)) return false;
  recordRecent(id);
  void Promise.resolve(command.run()).catch((error) => console.error(`Command ${id} failed`, error));
  refreshCommands();
  return true;
}

/** Hook: the command with this id, re-rendering when the registry or state changes. */
export function useCommand(id: string): Command | undefined {
  useCommands((s) => s.version);
  return useCommands.getState().commands.get(id);
}

// ---- recently used, for the palette ----------------------------------------

const RECENT_KEY = 'studio.recentCommands';
let recent: string[] = (() => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
})();

function recordRecent(id: string): void {
  recent = [id, ...recent.filter((r) => r !== id)].slice(0, 12);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    /* storage full or disabled */
  }
}

export const recentCommands = (): string[] => recent;

// ---- shortcut display -------------------------------------------------------

/** `Ctrl+Shift+S` → the same, prettified for display. */
export const formatKeys = (keys: string | undefined): string => (keys ?? '').replace(/\bPageUp\b/, 'Page Up').replace(/\bPageDown\b/, 'Page Down').replace(/\bDelete\b/, 'Del');
