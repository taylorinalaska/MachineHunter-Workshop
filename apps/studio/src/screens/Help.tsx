/** The builder's help window: every tool, the controls, and a few words on each feature. */
import { closeDialog } from '../platform/dialogs.ts';
import { ShortcutList } from '../shell/Shortcuts.tsx';
import { Dialog } from '../ui/common.tsx';
import { Icon } from '../ui/icons.tsx';
import { TOOLS } from '../features/map/commands.ts';

/** Mouse controls. Keyboard shortcuts are listed from the command registry. */
const CONTROLS: [string, string][] = [
  ['Right-drag', 'Orbit'],
  ['Middle-drag or Space+drag', 'Pan'],
  ['Wheel', 'Zoom'],
  ['W A S D', 'Move'],
];

const TOPICS: [string, string][] = [
  ['Layers', 'Stacked floors of the same area. Add one on the right, switch with Page Up / Page Down. Ramps lead up to the next one.'],
  ['Areas', 'Separate places in one map, up to three, joined by teleporters. The ★ area is where the player starts.'],
  ['Custom enemies', 'Entities tool → Custom tab. Start from any enemy, then change its name, health, speed, colors or sprites.'],
  ['Custom effects', 'Entities tool → Custom tab. Mix the game’s particles into smoke, fire or sparks of your own.'],
  ['Custom props', 'Props tool → New prop. Put boxes, wedges, roofs, cylinders and more together, or start from a preset. Drag a part to move it, drag its dots to resize.'],
  ['Paths', 'Robots patrol a path until they see the player. Back and forth, loop, or wander inside a zone. Preview shows how they walk it.'],
  ['Interactive', 'One tool (I) for everything that reacts to the player: Doors (J), Breakables, Teleporter (T), Exit (K) and Hazard.'],
  ['Doors', 'Open when the player walks up to them, with a key, or stay locked until an event opens them. They rise, slide or sink, with the game’s door sound.'],
  ['Breakables', 'Shot enough, a cell or wall turns to rubble, or into a broken version of itself (a cracked wall, a broken window) and stays solid.'],
  ['Glass and grates', 'Floor or Wall tool → See-through: color 0 of the tile becomes transparent. Make it breakable with a broken-glass tile for a window that shatters.'],
  ['Events', 'Events tool (U): the map’s logic in one list. When: any one trigger runs the event (stepping on cells, time, a kill, a pickup, a broken cell, another event). Only if: every condition must hold (keys, counters, events run). Do: actions in order, with waits between. Start from a preset with + New.'],
  ['Picking', 'A row with a target button picks on the map: click or drag over cells, click entities. Click again to take one out. Esc stops picking.'],
  ['Goals', 'Win, lose, countdowns and Open level exit are actions, so any event can end the level: kill a boss, collect items, reach a place, beat the clock. Set Map → Exit to Opened by an event to make the exit wait for one.'],
  ['Hidden entities', 'Reveal needs entities that start disabled; picking one disables it. Far-off entities appear as the player comes near.'],
  ['Campaigns', 'Go → Campaigns: maps played in order. In the game, START GAME → CUSTOM. Videos can be added between maps; they are skipped until the game can play MP4.'],
  ['Other themes', 'Tiles, props and entities of every level: pick the level under From. They come into the map in its colors. An entity brings its sprites; if they need a slot the theme uses, the entities drawn from it would look wrong, and the Workshop asks first.'],
  ['Map colors', 'Map → Colors: click a color to change it; right-click puts the theme’s back. Only the level’s own colors change, in every light; the HUD and sprites keep theirs.'],
  ['Map sounds', 'Map → Sounds: game sounds loaded besides the theme’s. Entities from other levels add their level’s sounds here.'],
  ['Light', '0 is black, about 22 is true color, 31 is overlit. Turn on the sun button to preview it.'],
  ['Exit', 'Under Map on the right: always open, opened by an event, or after the theme’s mission goals (the original level’s objectives, such as destroying enough robots). Only the last keeps the theme’s mission.'],
  ['Problems', 'The Problems panel (Ctrl+Shift+U, or the counts in the status bar) lists anything that stops the map from playing. Click one to jump to it.'],
  ['Commands', 'Ctrl+K finds any command, open tab or recent map by name.'],
  ['Tabs', 'Several maps can be open at once, each with its own undo history. Ctrl+Tab switches.'],
];

export function Help() {
  const close = closeDialog;
  return (
    <Dialog
      title="Help"
      width={860}
      onClose={close}
      footer={
        <button className="primary" onClick={close}>
          Done
        </button>
      }
    >
      <div className="help">
        <section>
          <h3>Tools</h3>
          {TOOLS.map((t) => (
            <div key={t.id} className="help-row">
              <Icon name={t.icon} size={16} />
              <b>{t.label}</b>
              <span className="kbd">{t.key}</span>
              <span className="grow">
                {t.help}
                {t.mods && (
                  <span className="mods">
                    {t.mods.map(([key, what]) => (
                      <span key={key}>
                        <span className="kbd">{key}</span> {what}
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </div>
          ))}
        </section>
        <section>
          <h3>Controls</h3>
          {CONTROLS.map(([key, what]) => (
            <div key={key} className="help-key">
              <span className="kbd">{key}</span>
              <span>{what}</span>
            </div>
          ))}
          <h3 style={{ marginTop: 16 }}>Keyboard</h3>
          <ShortcutList compact />
          <h3 style={{ marginTop: 16 }}>Good to know</h3>
          {TOPICS.map(([name, text]) => (
            <p key={name} className="help-topic">
              <b>{name}.</b> {text}
            </p>
          ))}
        </section>
      </div>
    </Dialog>
  );
}
