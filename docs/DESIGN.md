# Machine Hunter Studio: design

The v0.1 Workshop editor rebuilt as one application. The map format, compiler (`packages/core`), mod loader,
mods and Mod Menu carried over; the editor around them is new.

## Layers

| Layer | Folder | Rule |
| --- | --- | --- |
| Formats | `packages/core` | The only code that knows the file layouts. |
| Engine | `apps/studio/src/engine/` | Game data, 3D map view, editing ops, tools. Proven code, carried over. |
| Platform | `src/platform/` | Commands, keybindings, dialogs, layout. No feature code. |
| Workspace | `src/workspace/` | Document tabs (several maps at once, each with its own undo), checks. |
| Shell | `src/shell/` | Menu bar, tabs, palette, bottom panel, status bar. |
| Features | `src/features/`, `panels/`, `screens/` | Contribute commands and document views. |

## Rules

1. **Everything is a command.** Menus, tool rail, shortcuts, palette (Ctrl+K) and the Help
   shortcut list are generated from `registerCommands`. No feature adds its own key listener.
2. **Every place is a document tab.** Start, maps (many), Entity Lab, Asset Browser, Mods, Campaigns.
3. **One problems list.** The map is recompiled after edits; issues go to Problems, the status bar and tool panels.
4. **Named history.** Each undo step has a label (the tool, or `labelNextEdit`).

## Style

Square, flat, dense. No rounded corners, pills or decorative gradients. Plain lists and tables.

## Done

- Command registry, keybinding service, command palette (Ctrl+K), menu bar, Keyboard Shortcuts dialog.
- Document tabs with per-map sessions (project, file, undo/redo, selection, layer, region).
- Bottom panel: Problems (click to jump), Output (all notifications), History (named steps, click to jump).
- Global status bar; resizable, collapsible library/inspector; focus mode; layout remembered.
- Region tool (Y): select cells; Copy/Cut/Paste (Ctrl+C/X/V) between any maps, retail levels and themes
  included. Pasted tiles are recolored to the target palette and deduplicated; definitions are deduplicated.
  The paste follows the pointer, R turns it. Core: `packages/core/src/authoring/fragment.ts` (tested on MARS → CITY1).
- Prefab library: save a region as a prefab (projects/prefabs/*.json), place it in any map.
- Settings tab (Ctrl+,): autosave interval, viewport hint, layout reset, every shortcut rebindable.
- Left dock: Tool / Outline. Outline lists areas › layers › entities, events and paths; click to jump.
- Inspector tabs: Selection (cell, wall, entity, region with bulk floor/light/hazard/clear) and Map (areas, layers, settings).
- Prefab and clipboard thumbnails.
- Bottom panel Game Log (the runtime log, filterable).
- Mods and Entity Lab contribute commands (Install Mod, Refresh, Place This Entity).
- Play From Here (Shift+F5): plays a copy with the player start on the cell under the pointer.
- Library panel split into `features/map/library/*` (materials, entities, interactive, props, paths, light).

## Next (planned, not done)

1. Campaign editor as a document with Save/dirty.
2. Region edits for paint (walls) and a flood-fill floor.
3. Drag from Entity Lab and Asset Browser straight onto the map.
4. Turn ramps, doors and props with the rest of a pasted piece.
5. Rebuild only the changed layer of a large map after an edit.
