/**
 * Document tabs. The map editor works on one map at a time (`useEditor`); every
 * other open map waits here as a snapshot of its editor session: project, file,
 * undo history, selection, active layer. Switching tabs parks the current map
 * and brings the other one back exactly as it was left.
 */
import type { MapProject } from '@mh/core';
import { type DocKind, SINGLETON_TITLES, useApp } from '../state/app.ts';
import { releaseAutosaveName, setParkedLookup, useEditor } from '../state/editor.ts';

type EditorState = ReturnType<typeof useEditor.getState>;

/** The per-map part of the editor state. Tool, brush and view settings are shared by all maps. */
const SESSION_KEYS = [
  'project',
  'documentId',
  'filePath',
  'autosavedAt',
  'autosavedRevision',
  'revision',
  'libraryRevision',
  'dirty',
  'group',
  'layer',
  'selection',
  'region',
  'selectedPath',
  'walkingPath',
  'event',
  'eventPick',
  'undoStack',
  'redoStack',
  'undoLabels',
  'redoLabels',
] as const satisfies readonly (keyof EditorState)[];

type Session = Pick<EditorState, (typeof SESSION_KEYS)[number]>;

const parked = new Map<string, Session>();
/** Which map tab `useEditor` currently holds. */
let loaded: string | null = null;
let nextMap = 1;

setParkedLookup((documentId) => [...parked.values()].find((s) => s.documentId === documentId));

function capture(): Session {
  const s = useEditor.getState();
  const out = {} as Record<string, unknown>;
  for (const k of SESSION_KEYS) out[k] = s[k];
  return out as Session;
}

function park(): void {
  if (!loaded || !useEditor.getState().project) return;
  // The autosave timer only sees the map in front, so a map is autosaved on its way out.
  void useEditor.getState().autosave();
  parked.set(loaded, capture());
}

function restore(id: string): void {
  const session = parked.get(id);
  if (!session) return;
  parked.delete(id);
  const live = useEditor.getState();
  // Revisions only ever go up, so every view sees the swap as a change.
  const revision = Math.max(live.revision, session.revision) + 1;
  const libraryRevision = Math.max(live.libraryRevision, session.libraryRevision) + 1;
  useEditor.setState({
    ...session,
    revision,
    libraryRevision,
    autosavedRevision: session.autosavedRevision === session.revision ? revision : -1,
    focus: null,
    pendingTeleporter: null,
    strokeOpen: false,
    editingModel: null,
    briefingOpen: false,
  });
  loaded = id;
}

/** The project of a map tab, whether loaded or parked. */
export function mapOf(id: string): { project: MapProject | null; dirty: boolean; filePath: string | null } {
  if (id === loaded) {
    const s = useEditor.getState();
    return { project: s.project, dirty: s.dirty, filePath: s.filePath };
  }
  const p = parked.get(id);
  return { project: p?.project ?? null, dirty: p?.dirty ?? false, filePath: p?.filePath ?? null };
}

export const loadedMap = (): string | null => loaded;

export function tabTitle(id: string, kind: DocKind): string {
  if (kind !== 'map') return SINGLETON_TITLES[kind];
  return mapOf(id).project?.name ?? 'Map';
}

/** Focus a tab, swapping maps in the editor when needed. */
export function activate(id: string): void {
  const app = useApp.getState();
  const tab = app.tabs.find((t) => t.id === id);
  if (!tab) return;
  if (tab.kind === 'map' && id !== loaded) {
    park();
    restore(id);
  }
  useApp.setState({ active: id, ...(tab.kind === 'map' ? { lastMap: id } : {}) });
}

/** Open a map in a new tab (or focus the tab that already has its file). */
export function openMapDocument(project: MapProject, filePath: string | null, dirty = false): string {
  const app = useApp.getState();
  if (filePath) {
    const existing = app.tabs.find((t) => t.kind === 'map' && mapOf(t.id).filePath === filePath);
    if (existing && !dirty) {
      activate(existing.id);
      return existing.id;
    }
  }
  park();
  const id = `map:${nextMap++}`;
  useEditor.getState().open(project, filePath, dirty);
  loaded = id;
  useApp.setState((s) => ({ tabs: [...s.tabs, { id, kind: 'map' }], active: id, lastMap: id }));
  return id;
}

/** Close a tab; asks first when it is a map with unsaved changes. */
export function closeTab(id: string, force = false): boolean {
  const app = useApp.getState();
  const index = app.tabs.findIndex((t) => t.id === id);
  if (index < 0) return false;
  const tab = app.tabs[index];
  if (tab.kind === 'map') {
    const { project, dirty } = mapOf(id);
    const documentId = id === loaded ? useEditor.getState().documentId : parked.get(id)?.documentId;
    if (!force && dirty && !window.confirm(`"${project?.name ?? 'Map'}" has unsaved changes. Close it anyway?`)) return false;
    if (id === loaded) {
      useEditor.getState().close();
      loaded = null;
    }
    parked.delete(id);
    if (documentId !== undefined) releaseAutosaveName(documentId);
  }
  const tabs = app.tabs.filter((t) => t.id !== id);
  const fallback = tabs[Math.min(index, tabs.length - 1)] ?? null;
  const lastMap = app.lastMap === id ? (tabs.filter((t) => t.kind === 'map').pop()?.id ?? null) : app.lastMap;
  useApp.setState({ tabs: tabs.length ? tabs : [{ id: 'start', kind: 'start' }], lastMap });
  if (app.active === id) activate(fallback?.id ?? 'start');
  if (!tabs.length) useApp.setState({ active: 'start' });
  // Closing the loaded map from another tab: bring the next map in, so going back to it shows it.
  if (!loaded && lastMap) restore(lastMap);
  return true;
}

/** Maps with unsaved changes, for the close-window warning. */
export function dirtyMaps(): string[] {
  return useApp
    .getState()
    .tabs.filter((t) => t.kind === 'map' && mapOf(t.id).dirty)
    .map((t) => mapOf(t.id).project?.name ?? 'Map');
}

export function cycleTab(step: 1 | -1): void {
  const { tabs, active } = useApp.getState();
  if (tabs.length < 2) return;
  const i = tabs.findIndex((t) => t.id === active);
  activate(tabs[(i + step + tabs.length) % tabs.length].id);
}

/** Is a map document the one in front? */
export const mapInFront = (): boolean => {
  const { tabs, active } = useApp.getState();
  return tabs.find((t) => t.id === active)?.kind === 'map' && !!useEditor.getState().project;
};
