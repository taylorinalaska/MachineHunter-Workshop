/**
 * Everything the map editor can do, as commands. The tool rail, the Map and
 * Edit menus, the shortcuts and the palette all come from this list.
 */
import { downloadProject, openMapFile, playFromHere, playInGame } from '../../actions.ts';
import type { MapView } from '../../engine/map/mapview.ts';
import { removeEntity, removeTopOverlay } from '../../engine/map/ops.ts';
import type { ToolController } from '../../engine/map/tools.ts';
import { type Command, registerCommands } from '../../platform/commands.ts';
import { openDialog } from '../../platform/dialogs.ts';
import { useApp } from '../../state/app.ts';
import { type InteractiveTab, type ToolId, type ViewOptions, useEditor } from '../../state/editor.ts';
import { mapInFront } from '../../workspace/documents.ts';
import { activeRegion, copyRegion, cutRegion, eraseRegion, paste, selectAll, useClip } from './clipboard.ts';

/** The live viewport of the map in front, set by the viewport while it is mounted. */
export const viewport: { view: MapView | null; tools: ToolController | null } = { view: null, tools: null };

/** `help` is shown in the Help window; `mods` are modifier keys listed under the tool's name; `section` groups the rail. */
export const TOOLS: { id: ToolId; label: string; icon: string; key: string; help: string; mods?: [string, string][]; section: string }[] = [
  { id: 'select', section: 'Select', label: 'Select', icon: 'select', key: 'V', help: 'Click anything to edit it on the right. Drag entities to move them.', mods: [['Alt', 'free move'], ['Del', 'delete']] },
  { id: 'region', section: 'Select', label: 'Region', icon: 'frame', key: 'Y', help: 'Drag to select a rectangle of cells. Copy, cut and paste it between maps, or save it as a prefab for any map.', mods: [['Ctrl+C', 'copy'], ['Ctrl+V', 'paste'], ['R', 'turn paste'], ['Del', 'empty']] },
  { id: 'erase', section: 'Select', label: 'Erase', icon: 'erase', key: 'X', help: 'Drag to remove props, floors, walls and entities. A prop goes before the floor under it.' },
  { id: 'room', section: 'Build', label: 'Room', icon: 'room', key: 'B', help: 'Drag a rectangle to make a walled room.', mods: [['R', 'turn tile']] },
  { id: 'floor', section: 'Build', label: 'Floor', icon: 'floor', key: 'F', help: 'Drag to lay floor.', mods: [['Shift', 'rectangle'], ['Ctrl', 'remove'], ['Alt', 'pick tile'], ['R', 'turn tile']] },
  { id: 'wall', section: 'Build', label: 'Wall', icon: 'wall', key: 'C', help: 'Drag between grid points, straight or diagonal. Walls can be see-through, for glass.', mods: [['Ctrl', 'remove']] },
  { id: 'block', section: 'Build', label: 'Block', icon: 'block', key: 'N', help: 'Drag to build solid blocks and pillars. Full-height, full-width block tops are walkable floors on the layer above.', mods: [['Shift', 'rectangle'], ['Ctrl', 'remove']] },
  { id: 'ramp', section: 'Build', label: 'Ramp', icon: 'ramp', key: 'G', help: 'Click to place a ramp up to the next layer.', mods: [['R', 'turn']] },
  { id: 'prop', section: 'Build', label: 'Props', icon: 'prop', key: 'O', help: 'Place scenery from the game, or build your own.', mods: [['Ctrl', 'remove']] },
  { id: 'paint', section: 'Look', label: 'Paint', icon: 'paint', key: 'P', help: 'Click any face to retexture it.', mods: [['Alt', 'pick tile']] },
  { id: 'light', section: 'Look', label: 'Light', icon: 'light', key: 'L', help: 'Brush light onto the floor.', mods: [['Shift', 'darken']] },
  { id: 'entity', section: 'Things', label: 'Entities', icon: 'entity', key: 'E', help: 'Click to place enemies, pickups, effects and more. Make your own in the Custom tab.', mods: [['Alt', 'free placement']] },
  { id: 'path', section: 'Things', label: 'Paths', icon: 'path', key: 'H', help: 'Click an entity, then click the points it walks to.', mods: [['Shift+click', 'add follower'], ['Ctrl+click', 'remove point']] },
  { id: 'interactive', section: 'Interactive', label: 'Interactive', icon: 'door', key: 'I', help: 'Doors, breakables, teleporters, exits and damage floors.' },
  { id: 'events', section: 'Interactive', label: 'Events', icon: 'bolt', key: 'U', help: 'The map’s logic in one list. An event runs when any of its triggers happens and its conditions hold, then does its actions in order. Pick cells and entities on the map; click a marked cell to open its event.', mods: [['Esc', 'stop picking']] },
];

/** The Interactive tool's tabs, with their keys and modifier keys. */
export const INTERACTIVE_TABS: { id: InteractiveTab; label: string; key?: string; help: string; mods?: [string, string][] }[] = [
  { id: 'doors', label: 'Doors', key: 'J', help: 'Click a cell to place a door: rising, sliding or sinking, opening on touch, with a key, or locked until an event opens it.', mods: [['R', 'turn'], ['Ctrl', 'remove']] },
  { id: 'breakables', label: 'Breakables', help: 'Click a cell or a wall to make it breakable: it shatters to rubble or into a broken version of itself.', mods: [['Ctrl', 'remove']] },
  { id: 'teleporter', label: 'Teleporter', key: 'T', help: 'Click the pad, then click where it sends the player.' },
  { id: 'exit', label: 'Exit', key: 'K', help: 'Click cells to mark the level exit. Click again to remove.' },
  { id: 'hazard', label: 'Hazard', help: 'Drag over cells to make them hurt.', mods: [['Ctrl', 'remove']] },
];

export const VIEW_TOGGLES: { key: keyof ViewOptions; title: string; icon: string; inverted?: boolean; keys?: string }[] = [
  { key: 'lighting', title: 'Lighting', icon: 'sun', keys: 'Ctrl+Shift+L' },
  { key: 'grid', title: 'Grid', icon: 'grid', keys: 'Ctrl+G' },
  { key: 'entities', title: 'Entities', icon: 'entities' },
  { key: 'labels', title: 'Name Tags', icon: 'tag' },
  { key: 'effects', title: 'Animate Effects', icon: 'spark' },
  { key: 'markers', title: 'Behavior Markers', icon: 'marker' },
  { key: 'hideUpper', title: 'Show Layers Above', icon: 'layers', inverted: true },
];

const ed = () => useEditor.getState();
const onMap = () => mapInFront();

function deleteSelection(): void {
  const editor = ed();
  const sel = editor.selection;
  if (!sel) return;
  editor.edit((p) => {
    const l = p.groups[sel.group]?.layers[sel.layer];
    if (!l) return;
    if (sel.kind === 'entity') removeEntity(l, sel.id);
    else if (sel.kind === 'wall') l.walls.delete(sel.key);
    else if (!removeTopOverlay(l, sel.x, sel.y)) {
      // A prop standing on the cell goes first; the next Delete clears the cell itself.
      const index = sel.y * l.width + sel.x;
      l.surfaces.delete(index);
      l.behaviors.delete(index);
      l.overlays.delete(index);
      l.cells[index] = 0;
    }
  });
  const l = sel.kind === 'cell' ? ed().project?.groups[sel.group]?.layers[sel.layer] : undefined;
  if (sel.kind !== 'cell' || !l?.overlays.has(sel.y * l.width + sel.x)) editor.select(null);
}

function escape(): void {
  const editor = ed();
  if (editor.stamp) return editor.setStamp(null);
  if (editor.tool === 'region' && editor.region) return editor.setRegion(null);
  viewport.tools?.cancel(true);
  editor.select(null);
  editor.setSelectedPath(null);
  editor.setWalkingPath(null);
  // Picking for an event stops first; the next Esc leaves the tool.
  if (editor.tool === 'events' && editor.eventPick) return editor.setEventPick(null);
  editor.setTool('select');
}

export function registerMapCommands(): () => void {
  const commands: Command[] = [
    // File
    { id: 'map.new', category: 'File', title: 'New Map…', icon: 'plus', keys: 'Ctrl+N', run: () => openDialog('newMap') },
    { id: 'map.open', category: 'File', title: 'Open Map…', icon: 'folder', keys: 'Ctrl+O', run: () => openMapFile() },
    { id: 'map.save', category: 'File', title: 'Save', icon: 'save', keys: 'Ctrl+S', enabled: onMap, run: async () => void (await ed().save()) },
    { id: 'map.saveAs', category: 'File', title: 'Save As…', keys: 'Ctrl+Shift+S', enabled: onMap, run: async () => void (await ed().saveAs()) },
    { id: 'map.export', category: 'File', title: 'Download as .mhproject', icon: 'export', enabled: onMap, run: downloadProject },
    // Edit
    { id: 'edit.undo', category: 'Edit', title: 'Undo', icon: 'undo', keys: 'Ctrl+Z', enabled: () => onMap() && ed().undoStack.length > 0, run: () => ed().undo() },
    { id: 'edit.redo', category: 'Edit', title: 'Redo', icon: 'redo', keys: 'Ctrl+Y,Ctrl+Shift+Z', enabled: () => onMap() && ed().redoStack.length > 0, run: () => ed().redo() },
    { id: 'edit.delete', category: 'Edit', title: 'Delete Selection', icon: 'trash', keys: 'Delete,Backspace', enabled: () => onMap() && !!ed().selection && !(ed().tool === 'region' && activeRegion()), run: deleteSelection },
    { id: 'edit.copy', category: 'Edit', title: 'Copy Region', keys: 'Ctrl+C', enabled: () => onMap() && !!activeRegion(), run: () => void copyRegion() },
    { id: 'edit.cut', category: 'Edit', title: 'Cut Region', keys: 'Ctrl+X', enabled: () => onMap() && !!activeRegion(), run: cutRegion },
    { id: 'edit.paste', category: 'Edit', title: 'Paste', keys: 'Ctrl+V', enabled: () => onMap() && !!useClip.getState().clip, run: paste },
    { id: 'edit.selectAll', category: 'Edit', title: 'Select Whole Layer', keys: 'Ctrl+A', enabled: onMap, run: selectAll },
    { id: 'edit.deleteRegion', category: 'Edit', title: 'Empty Region', keys: 'Delete', enabled: () => onMap() && ed().tool === 'region' && !!activeRegion(), run: () => eraseRegion() },
    { id: 'edit.escape', category: 'Edit', title: 'Cancel / Deselect', keys: 'Escape', hidden: true, enabled: onMap, run: escape },
    { id: 'map.openLevel', category: 'File', title: 'Open Retail Level…', icon: 'folder', keys: 'Ctrl+Shift+O', run: () => openDialog('openLevel') },
    // Map
    { id: 'map.layerUp', category: 'Map', title: 'Layer Up', keys: 'PageUp', enabled: onMap, run: () => ed().setActive(ed().group, ed().layer + 1) },
    { id: 'map.layerDown', category: 'Map', title: 'Layer Down', keys: 'PageDown', enabled: onMap, run: () => ed().setActive(ed().group, ed().layer - 1) },
    { id: 'map.briefing', category: 'Map', title: 'Mission Briefing…', icon: 'mission', keys: 'M', enabled: onMap, run: () => ed().setBriefingOpen(true) },
    { id: 'map.rotateBrush', category: 'Map', title: 'Turn Brush', keys: 'R', enabled: onMap, run: () => viewport.tools?.rotateBrush() },
    // View
    { id: 'view.rotate', category: 'View', title: 'Rotate View', icon: 'rotate', keys: 'Q', enabled: onMap, run: () => viewport.view?.rotate(-1) },
    { id: 'view.frame', category: 'View', title: 'Frame Whole Layer', icon: 'frame', keys: 'Home', enabled: onMap, run: () => viewport.view?.frameMap() },
    ...VIEW_TOGGLES.map(
      (t): Command => ({
        id: `view.toggle.${t.key}`,
        category: 'View',
        title: t.title,
        icon: t.icon,
        keys: t.keys,
        enabled: onMap,
        checked: () => (t.inverted ? !ed().view[t.key] : ed().view[t.key]),
        run: () => ed().setView({ [t.key]: !ed().view[t.key] }),
      }),
    ),
    // Play
    { id: 'play.map', category: 'Play', title: 'Play This Map', icon: 'play', keys: 'F5', enabled: () => onMap() && !!useApp.getState().status?.game.runtime, run: playInGame },
    {
      id: 'play.here',
      category: 'Play',
      title: 'Play From Here',
      icon: 'play',
      keys: 'Shift+F5',
      detail: 'Start the player on the cell under the pointer (or the selected cell). The map is not changed.',
      enabled: () => onMap() && !!useApp.getState().status?.game.runtime && !!(ed().hover ?? (ed().selection?.kind === 'cell' ? ed().selection : null)),
      run: () => {
        const sel = ed().selection;
        const cell = ed().hover ?? (sel?.kind === 'cell' ? { x: sel.x, y: sel.y } : null);
        if (cell) void playFromHere(cell);
      },
    },
    // Tools
    ...TOOLS.map(
      (t): Command => ({
        id: `tool.${t.id}`,
        category: 'Tool',
        title: `${t.label} Tool`,
        icon: t.icon,
        keys: t.key,
        detail: t.help,
        enabled: onMap,
        checked: () => ed().tool === t.id,
        run: () => ed().setTool(t.id),
      }),
    ),
    ...INTERACTIVE_TABS.map(
      (t): Command => ({
        id: `tool.interactive.${t.id}`,
        category: 'Tool',
        title: `${t.label} (Interactive)`,
        icon: 'door',
        keys: t.key,
        detail: t.help,
        enabled: onMap,
        checked: () => ed().tool === 'interactive' && ed().brush.interactive === t.id,
        run: () => {
          ed().setTool('interactive');
          ed().setBrush({ interactive: t.id });
        },
      }),
    ),
  ];
  return registerCommands(commands);
}
