/** Window layout the user arranges, remembered between sessions. */
import { create } from 'zustand';

export type BottomTab = 'problems' | 'output' | 'history' | 'gamelog';

interface Layout {
  bottomOpen: boolean;
  bottomTab: BottomTab;
  bottomHeight: number;
  /** Map editor side panels. */
  libraryOpen: boolean;
  /** What the left dock shows: the active tool's options, or the map outline. */
  libraryTab: 'tool' | 'outline';
  inspectorOpen: boolean;
  inspectorTab: 'selection' | 'map';
  libraryWidth: number;
  inspectorWidth: number;
}

const KEY = 'studio.layout';
const defaults: Layout = { bottomOpen: false, bottomTab: 'problems', bottomHeight: 200, libraryOpen: true, libraryTab: 'tool', inspectorOpen: true, inspectorTab: 'selection', libraryWidth: 280, inspectorWidth: 300 };

function load(): Layout {
  try {
    return { ...defaults, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Layout>) };
  } catch {
    return defaults;
  }
}

export const useLayout = create<Layout>(() => load());

useLayout.subscribe((s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage disabled */
  }
});

export const setLayout = (patch: Partial<Layout>): void => useLayout.setState(patch);

/** Show a bottom panel tab, or hide the panel when that tab is already showing. */
export function toggleBottom(tab: BottomTab): void {
  const { bottomOpen, bottomTab } = useLayout.getState();
  if (bottomOpen && bottomTab === tab) setLayout({ bottomOpen: false });
  else setLayout({ bottomOpen: true, bottomTab: tab });
}
