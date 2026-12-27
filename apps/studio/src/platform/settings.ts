/** User preferences, remembered between sessions. */
import { create } from 'zustand';

export interface Settings {
  /** Seconds between autosaves of a map with unsaved changes; 0 turns autosave off. */
  autosaveSeconds: number;
  /** Show the mouse-control hint over the viewport. */
  viewportHint: boolean;
}

const KEY = 'studio.settings';
const defaults: Settings = { autosaveSeconds: 60, viewportHint: true };

export const useSettings = create<Settings>(() => {
  try {
    return { ...defaults, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return defaults;
  }
});

useSettings.subscribe((s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage disabled */
  }
});

export const setSettings = (patch: Partial<Settings>): void => useSettings.setState(patch);
