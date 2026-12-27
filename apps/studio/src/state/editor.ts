/**
 * Map-builder state. The project object is mutated in place (it holds large
 * typed arrays); `revision` is bumped after every change so views know to
 * refresh, and whole-project snapshots provide undo/redo.
 */
import { type Entity, type Fragment, type MapProject, PATH_BACK_AND_FORTH, type RampDirection, type TextureTurn, buildMhproject, cloneProject, slugify, type DoorStyle } from '@mh/core';
import { create } from 'zustand';
import { api } from '../engine/game/api.ts';
import { useApp } from './app.ts';

export type ToolId = 'select' | 'region' | 'room' | 'floor' | 'wall' | 'block' | 'ramp' | 'paint' | 'erase' | 'entity' | 'path' | 'prop' | 'interactive' | 'events' | 'light';

/** The Interactive tool's tabs: everything in a map that reacts to the player. */
export type InteractiveTab = 'doors' | 'breakables' | 'teleporter' | 'exit' | 'hazard';

/** The row of the open event whose cells or entities a click on the map picks. */
export interface EventPick {
  list: 'when' | 'do';
  index: number;
}

export type Selection =
  | { kind: 'entity'; group: number; layer: number; id: number }
  | { kind: 'cell'; group: number; layer: number; x: number; y: number }
  | { kind: 'wall'; group: number; layer: number; key: string };

export interface Brush {
  /** Tile used by the floor, room and paint tools. */
  floorTile: number;
  wallTile: number;
  wallHeight: number;
  floorTurn: TextureTurn;
  floorSeeThrough: boolean;
  rampDirection: RampDirection;
  rampSides: boolean;
  /** Height of the block tool's blocks, in cells. */
  blockHeight: number;
  /** Build centered columns instead of full blocks. */
  blockPillar: boolean;
  blockWidth: number;
  entityType: number;
  /** Place the entity together with the scenery cell it always stands on in the retail levels. */
  entityWithBase: boolean;
  entityBehavior: number;
  entityWeapon: number;
  /** Custom effect (`MapProject.effects`) the entity tool places, or null to place `entityType`. */
  effect: number | null;
  /** Library definition placed by the prop tool. */
  prop: number;
  /** 'over' stands the prop on what is already in the cell; 'replace' makes it the whole cell. */
  propMode: 'over' | 'replace';
  /** Mode given to paths drawn with the path tool (a PATH_ constant). */
  pathMode: number;
  lightLevel: number;
  lightRadius: number;
  hazardDamage: number;
  /** Which tab of the Interactive tool is open. */
  interactive: InteractiveTab;
  /** Breakables placed by the Interactive tool: how tough, which destruction effect, what they turn into. */
  breakToughness: number;
  breakEffect: number;
  breakResult: 'floor' | 'broken';
  /** Walls drawn see-through: color 0 of their tile is transparent (glass, grilles). */
  wallSeeThrough: boolean;
  /** Lock of the doors it places: 0 touch, 1..5 a key, LOCK_EVENTS opened only by events. */
  doorLock: number;
  /** Which way you walk through the doors it places. */
  doorFacing: 'ns' | 'ew';
  /** Whether the doors it places rise into the ceiling or sink into the floor. */
  doorStyle: DoorStyle;
}

export interface ViewOptions {
  /** Preview the game's lighting; off shows everything at full brightness. */
  lighting: boolean;
  grid: boolean;
  entities: boolean;
  /** Hide layers above the active one, like lowering walls to see inside. */
  hideUpper: boolean;
  /** Show cell behaviors (teleporters, exits, hazards) as colored markers. */
  markers: boolean;
  /** Name tags above entities. */
  labels: boolean;
  /** Animate emitters, flames and flickering lights as the game does. */
  effects: boolean;
}

const MAX_UNDO = 80;

export interface HistoryLabel {
  text: string;
  time: number;
}

const TOOL_VERBS: Record<ToolId, string> = {
  select: 'Edit',
  region: 'Paste',
  room: 'Room',
  floor: 'Floor',
  wall: 'Wall',
  block: 'Block',
  ramp: 'Ramp',
  paint: 'Paint',
  erase: 'Erase',
  entity: 'Place entity',
  path: 'Path',
  prop: 'Prop',
  interactive: 'Interactive',
  events: 'Event',
  light: 'Light',
};

/** Name the next history step; otherwise it is named after the active tool. */
let pendingLabel: string | null = null;
export const labelNextEdit = (text: string): void => {
  pendingLabel = text;
};
function takeLabel(tool: ToolId): HistoryLabel {
  const text = pendingLabel ?? TOOL_VERBS[tool];
  pendingLabel = null;
  return { text, time: Date.now() };
}
const pushLabel = (labels: HistoryLabel[], tool: ToolId) => [...labels.slice(-MAX_UNDO + 1), takeLabel(tool)];

interface EditorState {
  project: MapProject | null;
  /** Counts the maps opened this session, so views can tell a new map from an undo step. */
  documentId: number;
  /** A place the viewport has been asked to center on. */
  focus: { group: number; layer: number; x: number; y: number; nonce: number } | null;
  /** Full path of the map's file, once opened from or saved to one. */
  filePath: string | null;
  /** When the map was last autosaved (ms), and at which revision. */
  autosavedAt: number | null;
  autosavedRevision: number;
  revision: number;
  /** Bumps when library definitions or tiles change, so views rebuild their caches. */
  libraryRevision: number;
  dirty: boolean;
  group: number;
  layer: number;
  tool: ToolId;
  brush: Brush;
  view: ViewOptions;
  selection: Selection | null;
  /** The Region tool's rectangle of cells (inclusive), on `group`/`layer`. */
  region: { group: number; layer: number; x0: number; y0: number; x1: number; y1: number } | null;
  /** A fragment following the pointer, placed by a click (paste, prefabs). */
  stamp: Fragment | null;
  /** First click of the teleporter tool, waiting for a destination. */
  pendingTeleporter: { group: number; layer: number; x: number; y: number } | null;
  /** The path the path tool is editing. */
  selectedPath: number | null;
  /** The path whose followers the view shows walking it, or null. */
  walkingPath: number | null;
  /** The event (by id) open in the Events tool, and the row of it the map picks for. */
  event: number | null;
  eventPick: EventPick | null;
  /** The custom prop open in the prop editor (`PropModel.id`), or null. */
  editingModel: number | null;
  /** The mission briefing dialog is open. */
  briefingOpen: boolean;
  helpOpen: boolean;
  undoStack: MapProject[];
  redoStack: MapProject[];
  /** What each undo/redo step did, in step with the stacks, for the History panel. */
  undoLabels: HistoryLabel[];
  redoLabels: HistoryLabel[];
  strokeOpen: boolean;
  hover: { x: number; y: number } | null;

  /** Show `project` for editing. `filePath` is the file Save writes to; `dirty` for a map that is not that file's contents (a recovered autosave). */
  open: (project: MapProject, filePath: string | null, dirty?: boolean) => void;
  close: () => void;
  /** Apply one undoable change. */
  edit: (change: (project: MapProject) => void) => void;
  /** Start a multi-step change (a drag); call `touch` as it progresses and `endStroke` to finish. */
  beginStroke: () => void;
  touch: () => void;
  /** Like `touch`, after changing the library (props) during a stroke. */
  touchLibrary: () => void;
  endStroke: () => void;
  /** Close the open stroke and put the map back as it was before it began. */
  abortStroke: () => void;
  /** A change to the prop library or tile bank. */
  editLibrary: (change: (project: MapProject) => void) => void;
  undo: () => void;
  redo: () => void;
  setTool: (tool: ToolId) => void;
  setBrush: (brush: Partial<Brush>) => void;
  setView: (view: Partial<ViewOptions>) => void;
  setActive: (group: number, layer: number) => void;
  /** Switch to a cell's area and layer, select it and center the view on it. */
  focusOn: (group: number, layer: number, x: number, y: number) => void;
  select: (selection: Selection | null) => void;
  setRegion: (region: EditorState['region']) => void;
  setStamp: (stamp: Fragment | null) => void;
  setHover: (hover: { x: number; y: number } | null) => void;
  setPendingTeleporter: (p: EditorState['pendingTeleporter']) => void;
  setSelectedPath: (id: number | null) => void;
  setWalkingPath: (id: number | null) => void;
  setEvent: (id: number | null) => void;
  setEventPick: (pick: EventPick | null) => void;
  setEditingModel: (id: number | null) => void;
  setBriefingOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  /** Save to the map's file, or ask where with Save As when it has none. */
  save: () => Promise<boolean>;
  /** The Windows Save As dialog, then save there. */
  saveAs: () => Promise<boolean>;
  /** Write the map's autosave copy when it has changed since the last one. */
  autosave: () => Promise<void>;
  selectedEntity: () => Entity | null;
}

const defaultBrush: Brush = {
  floorTile: 0,
  wallTile: 1,
  wallHeight: 1,
  floorTurn: 0,
  floorSeeThrough: false,
  rampDirection: 'east',
  rampSides: true,
  blockHeight: 1,
  blockPillar: false,
  blockWidth: 0.5,
  entityType: 1,
  entityWithBase: true,
  entityBehavior: 0,
  entityWeapon: 0,
  effect: null,
  prop: 0,
  propMode: 'over',
  pathMode: PATH_BACK_AND_FORTH,
  lightLevel: 22,
  lightRadius: 2,
  hazardDamage: 4,
  interactive: 'doors',
  breakToughness: 30,
  breakEffect: 8,
  breakResult: 'broken',
  wallSeeThrough: false,
  doorLock: 0,
  doorFacing: 'ns',
  doorStyle: 'rise',
};

/** A project as the .mhproject file the Workshop saves. */
function buildMap(project: MapProject) {
  const game = useApp.getState().game;
  return buildMhproject(project, game ? { opaqueZeroIndex: game.level(project.baseLevel).opaqueZeroIndex, knownTypes: game.knownTypes } : {});
}

/** The saved-state part of a map, whether it is in the editor or waiting in another tab. */
export interface SavedState {
  documentId: number;
  project: MapProject | null;
  filePath: string | null;
  revision: number;
  dirty: boolean;
}

/** Finds a map waiting in another tab; workspace/documents.ts provides it. */
let findParked: (documentId: number) => SavedState | undefined = () => undefined;
export const setParkedLookup = (find: typeof findParked): void => {
  findParked = find;
};

const savedStateOf = (documentId: number): SavedState | undefined => {
  const live = useEditor.getState();
  return live.documentId === documentId && live.project ? live : findParked(documentId);
};

/** Autosave names of the open maps that have no file yet, so two with one name keep separate autosaves. */
const autosaveNames = new Map<number, string>();
function autosaveName(documentId: number, project: MapProject): string {
  const base = slugify(project.name) || 'map';
  const mine = autosaveNames.get(documentId);
  if (mine && (mine === base || mine.replace(/-\d+$/, '') === base)) return mine;
  autosaveNames.delete(documentId);
  const taken = new Set(autosaveNames.values());
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
  autosaveNames.set(documentId, name);
  return name;
}
/** A closed map gives its autosave name up. */
export const releaseAutosaveName = (documentId: number): void => void autosaveNames.delete(documentId);

/**
 * Save a map to `path`; its autosave is no longer needed afterwards. The map is
 * named by its document, since another tab may have come to the front while the
 * Save As dialog was open.
 */
async function writeMap(path: string, documentId: number): Promise<boolean> {
  const state = savedStateOf(documentId);
  const app = useApp.getState();
  if (!state?.project) return false;
  const { project, filePath, revision } = state;
  const name = path.split(/[\\/]/).pop() ?? path;
  try {
    const built = buildMap(project);
    await api.writeFile(path, built.bytes);
    // Edits made while the file was written still count as unsaved.
    const current = savedStateOf(documentId);
    if (current) {
      const saved = { filePath: path, dirty: current.revision !== revision };
      if (useEditor.getState().documentId === documentId) useEditor.setState(saved);
      else {
        Object.assign(current, saved);
        useApp.setState((s) => ({ tabs: [...s.tabs] }));
      }
    }
    app.toast(built.playable ? `Saved ${name}` : `Saved ${name} (not playable yet: see Checks)`, built.playable ? 'success' : 'info');
    void api.deleteAutosave({ for: path }).catch(() => {});
    if (!filePath) {
      void api.deleteAutosave({ name: autosaveName(documentId, project) }).catch(() => {});
      releaseAutosaveName(documentId);
    }
    return true;
  } catch (error) {
    app.toast(`Could not save ${name}: ${(error as Error).message}`, 'error');
    return false;
  }
}

export const useEditor = create<EditorState>((set, get) => ({
  project: null,
  documentId: 0,
  focus: null,
  filePath: null,
  autosavedAt: null,
  autosavedRevision: -1,
  revision: 0,
  libraryRevision: 0,
  dirty: false,
  group: 0,
  layer: 0,
  tool: 'select',
  brush: defaultBrush,
  view: { lighting: true, grid: true, entities: true, hideUpper: true, markers: true, labels: true, effects: true },
  selection: null,
  region: null,
  stamp: null,
  pendingTeleporter: null,
  selectedPath: null,
  walkingPath: null,
  event: null,
  eventPick: null,
  editingModel: null,
  briefingOpen: false,
  helpOpen: false,
  undoStack: [],
  redoStack: [],
  undoLabels: [],
  redoLabels: [],
  strokeOpen: false,
  hover: null,

  open: (project, filePath, dirty = false) =>
    set({
      project,
      documentId: get().documentId + 1,
      focus: null,
      filePath,
      autosavedAt: null,
      autosavedRevision: get().revision + 1,
      revision: get().revision + 1,
      libraryRevision: get().libraryRevision + 1,
      dirty,
      group: Math.min(project.initialGroup, project.groups.length - 1),
      layer: 0,
      selection: null,
      region: null,
      pendingTeleporter: null,
      selectedPath: null,
      walkingPath: null,
      event: null,
      eventPick: null,
      editingModel: null,
      briefingOpen: false,
      undoStack: [],
      redoStack: [],
      undoLabels: [],
      redoLabels: [],
      strokeOpen: false,
    }),

  close: () => set({ project: null, filePath: null, autosavedAt: null, selection: null, undoStack: [], redoStack: [], undoLabels: [], redoLabels: [], dirty: false }),

  edit: (change) => {
    const { project } = get();
    if (!project) return;
    const before = cloneProject(project);
    change(project);
    set((s) => ({ undoStack: [...s.undoStack.slice(-MAX_UNDO + 1), before], redoStack: [], undoLabels: pushLabel(s.undoLabels, s.tool), redoLabels: [], revision: s.revision + 1, dirty: true }));
  },

  beginStroke: () => {
    const { project, strokeOpen } = get();
    if (!project || strokeOpen) return;
    set((s) => ({ undoStack: [...s.undoStack.slice(-MAX_UNDO + 1), cloneProject(project)], redoStack: [], undoLabels: pushLabel(s.undoLabels, s.tool), redoLabels: [], strokeOpen: true }));
  },
  touch: () => set((s) => ({ revision: s.revision + 1, dirty: true })),
  touchLibrary: () => set((s) => ({ revision: s.revision + 1, libraryRevision: s.libraryRevision + 1, dirty: true })),
  endStroke: () => set({ strokeOpen: false }),
  abortStroke: () => {
    const { strokeOpen, undoStack } = get();
    if (!strokeOpen || !undoStack.length) return set({ strokeOpen: false });
    set((s) => ({ project: undoStack[undoStack.length - 1], undoStack: undoStack.slice(0, -1), undoLabels: s.undoLabels.slice(0, -1), strokeOpen: false, revision: s.revision + 1, libraryRevision: s.libraryRevision + 1, selection: null }));
  },

  editLibrary: (change) => {
    const { project } = get();
    if (!project) return;
    const before = cloneProject(project);
    change(project);
    set((s) => ({ undoStack: [...s.undoStack.slice(-MAX_UNDO + 1), before], redoStack: [], undoLabels: pushLabel(s.undoLabels, s.tool), redoLabels: [], revision: s.revision + 1, libraryRevision: s.libraryRevision + 1, dirty: true }));
  },

  undo: () => {
    const { project, undoStack, redoStack, strokeOpen } = get();
    if (!project || !undoStack.length || strokeOpen) return;
    const previous = undoStack[undoStack.length - 1];
    set((s) => ({
      project: previous,
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack, project],
      undoLabels: s.undoLabels.slice(0, -1),
      redoLabels: [...s.redoLabels, s.undoLabels[s.undoLabels.length - 1] ?? { text: 'Edit', time: Date.now() }],
      revision: s.revision + 1,
      libraryRevision: s.libraryRevision + 1,
      dirty: true,
      selection: null,
      group: Math.min(s.group, previous.groups.length - 1),
      layer: Math.min(s.layer, previous.groups[Math.min(s.group, previous.groups.length - 1)].layers.length - 1),
    }));
  },

  redo: () => {
    const { project, undoStack, redoStack, strokeOpen } = get();
    if (!project || !redoStack.length || strokeOpen) return;
    const next = redoStack[redoStack.length - 1];
    set((s) => ({
      project: next,
      undoStack: [...undoStack, project],
      redoStack: redoStack.slice(0, -1),
      undoLabels: [...s.undoLabels, s.redoLabels[s.redoLabels.length - 1] ?? { text: 'Edit', time: Date.now() }],
      redoLabels: s.redoLabels.slice(0, -1),
      revision: s.revision + 1,
      libraryRevision: s.libraryRevision + 1,
      dirty: true,
      selection: null,
      group: Math.min(s.group, next.groups.length - 1),
      layer: Math.min(s.layer, next.groups[Math.min(s.group, next.groups.length - 1)].layers.length - 1),
    }));
  },

  setTool: (tool) => set((s) => ({ tool, pendingTeleporter: null, eventPick: null, stamp: tool === 'region' ? s.stamp : null })),
  setBrush: (brush) => set((s) => ({ brush: { ...s.brush, ...brush } })),
  setView: (view) => set((s) => ({ view: { ...s.view, ...view } })),
  setActive: (group, layer) => {
    const { project } = get();
    if (!project) return;
    const g = Math.max(0, Math.min(project.groups.length - 1, group));
    const l = Math.max(0, Math.min(project.groups[g].layers.length - 1, layer));
    set({ group: g, layer: l });
  },
  focusOn: (group, layer, x, y) => {
    const { project, focus } = get();
    if (!project?.groups[group]?.layers[layer]) return;
    set({ group, layer, selection: { kind: 'cell', group, layer, x, y }, focus: { group, layer, x, y, nonce: (focus?.nonce ?? 0) + 1 } });
  },
  select: (selection) => set({ selection }),
  setRegion: (region) => set({ region }),
  setStamp: (stamp) => set({ stamp }),
  setHover: (hover) => set({ hover }),
  setPendingTeleporter: (pendingTeleporter) => set({ pendingTeleporter }),
  setSelectedPath: (selectedPath) => set({ selectedPath }),
  setWalkingPath: (walkingPath) => set({ walkingPath }),
  setEvent: (event) => set({ event, eventPick: null }),
  setEventPick: (eventPick) => set({ eventPick }),
  setEditingModel: (editingModel) => set({ editingModel }),
  setBriefingOpen: (briefingOpen) => set({ briefingOpen }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),

  save: async () => {
    const { project, filePath, documentId } = get();
    if (!project) return false;
    return filePath ? writeMap(filePath, documentId) : get().saveAs();
  },

  saveAs: async () => {
    const { project, filePath, documentId } = get();
    if (!project) return false;
    try {
      const path = await api.pickSave(filePath ? { path: filePath } : { name: `${slugify(project.name) || 'map'}.mhproject` });
      return path ? writeMap(path, documentId) : false;
    } catch (error) {
      useApp.getState().toast(`Could not save: ${(error as Error).message}`, 'error');
      return false;
    }
  },

  autosave: async () => {
    const { project, filePath, dirty, revision, autosavedRevision, documentId } = get();
    if (!project || !dirty || revision === autosavedRevision) return;
    try {
      const bytes = buildMap(project).bytes;
      await api.writeAutosave(filePath ? { for: filePath } : { name: autosaveName(documentId, project) }, bytes);
      // The map may have been closed or replaced while this was written.
      if (get().project === project) set({ autosavedAt: Date.now(), autosavedRevision: revision });
    } catch {
      /* the next attempt may work; a failed autosave must not interrupt editing */
    }
  },

  selectedEntity: () => {
    const { project, selection } = get();
    if (!project || selection?.kind !== 'entity') return null;
    return project.groups[selection.group]?.layers[selection.layer]?.entities.find((e) => e.id === selection.id) ?? null;
  },
}));

/** The active layer, or null when no project is open. */
export function activeLayer() {
  const { project, group, layer } = useEditor.getState();
  return project?.groups[group]?.layers[layer] ?? null;
}
