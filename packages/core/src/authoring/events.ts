/**
 * Events: the map's logic, kept in one place.
 *
 * An event runs when any of its `when` triggers happens and all of its
 * conditions hold, and then does its actions in order. Places it watches or
 * changes are cells and entities of a layer; nothing is stored on the cells
 * themselves, except doors, which can be locked so that only events open
 * them. The Workshop runtime runs events in the game.
 */
import type { MapProject, TriggerFaces } from './project.ts';

export interface CellRef {
  x: number;
  y: number;
}

/** What makes an event run. Any one of an event's triggers is enough. */
export type EventWhen =
  /** The level starts. */
  | { kind: 'start' }
  /** This many seconds after the level starts. */
  | { kind: 'time'; seconds: number }
  /** The player steps into any of these cells. */
  | { kind: 'enter'; group: number; layer: number; cells: CellRef[] }
  /** Any of these (breakable) cells is destroyed. */
  | { kind: 'destroyed'; group: number; layer: number; cells: CellRef[] }
  /** These entities are killed: any one of them, or `all`. */
  | { kind: 'killed'; group: number; layer: number; entities: number[]; all: boolean }
  /** These pickups are collected: any one of them, or `all`. */
  | { kind: 'collected'; group: number; layer: number; entities: number[]; all: boolean }
  /** Another event has just run. */
  | { kind: 'event'; event: number };

/** What must hold for an event to run. All of an event's conditions must. */
export type EventCondition =
  | { kind: 'key'; key: number; has: boolean }
  | { kind: 'ran'; event: number; has: boolean }
  | { kind: 'counter'; counter: number; op: 'atLeast' | 'atMost' | 'exactly'; value: number };

/** What an event does, in order. */
export type EventAction =
  /** Open these doors, and unlock them for good (locked doors open only this way). */
  | { kind: 'doors'; group: number; layer: number; cells: CellRef[] }
  /** Break these breakable cells as if shot: their effect, their sound, what they turn into. */
  | { kind: 'break'; group: number; layer: number; cells: CellRef[] }
  /** Put another tile on these cells' faces. */
  | { kind: 'retexture'; group: number; layer: number; cells: CellRef[]; tile: number; faces: TriggerFaces }
  /** Play one of the map's effects (`CustomEffect.id`) once, at a point in 1/256 cell. */
  | { kind: 'effect'; group: number; layer: number; x: number; y: number; effect: number }
  /** Make these entities, which start disabled, appear. */
  | { kind: 'reveal'; group: number; layer: number; entities: number[] }
  /** Play a sound: a retail sound effect, or one of the map's own (`ProjectSound.id`). */
  | { kind: 'sound'; retail: number | null; sound: number | null }
  /** Show a line of text for a few seconds. */
  | { kind: 'message'; text: string; seconds: number }
  /** Give the player a key, or take it away. */
  | { kind: 'key'; key: number; give: boolean }
  /** Add to a counter (a negative amount takes away). */
  | { kind: 'counter'; counter: number; add: number }
  /** Wait before the next action. */
  | { kind: 'wait'; seconds: number }
  /** Run, enable or disable another event. */
  | { kind: 'event'; event: number; op: 'run' | 'enable' | 'disable' }
  /** Start a countdown shown on screen; when it ends, run `event`, or the player loses if null. */
  | { kind: 'countdown'; seconds: number; label: string; event: number | null }
  /** Stop the countdown. */
  | { kind: 'stopCountdown' }
  /** Open the level's exit, whatever the theme's mission goals. */
  | { kind: 'exit' }
  /** End the level, won. */
  | { kind: 'win' }
  /** The player dies. */
  | { kind: 'lose' };

export interface MapEvent {
  /** Unique within the project (`allocateId`). */
  id: number;
  name: string;
  /** Watching from the start; a disabled event waits for another to enable it. */
  enabled: boolean;
  /** Run every time its trigger happens; otherwise only the first time. */
  repeat: boolean;
  when: EventWhen[];
  conditions: EventCondition[];
  actions: EventAction[];
}

/** Counters events can count with. */
export const EVENT_COUNTERS = 8;
/** Door lock meaning "locked: opened only by events". Older maps used 6..31 for switch channels. */
export const LOCK_EVENTS = 6;

export const isLockedDoor = (lock: number): boolean => lock >= LOCK_EVENTS;

/** The layers an event's places are on, for drawing it. */
export function eventPlaces(e: MapEvent): { group: number; layer: number }[] {
  const out: { group: number; layer: number }[] = [];
  for (const p of [...e.when, ...e.actions]) if ('group' in p && 'layer' in p) out.push({ group: p.group, layer: p.layer });
  return out;
}

/* ---------------------------------------------------------- door channels */

/** Access channels the game has after the five keys. */
const FIRST_CHANNEL = 6;
const CHANNELS = 26;

export const cellKey = (group: number, layer: number, x: number, y: number): string => `${group}:${layer}:${x}:${y}`;

/**
 * The game's lock for each locked door (by `cellKey`): an access channel no
 * pickup grants. A door takes the channel of the first event that opens it,
 * so doors opened together pair and unlock together; a locked door no event
 * opens gets the last channel, which nothing grants.
 */
export function doorChannels(project: MapProject): Map<string, number> {
  const out = new Map<string, number>();
  project.events.forEach((e, i) => {
    for (const a of e.actions) {
      if (a.kind !== 'doors') continue;
      const layer = project.groups[a.group]?.layers[a.layer];
      if (!layer) continue;
      for (const c of a.cells) {
        const b = layer.behaviors.get(c.y * layer.width + c.x);
        const key = cellKey(a.group, a.layer, c.x, c.y);
        if (b?.kind === 'door' && isLockedDoor(b.lock) && !out.has(key)) out.set(key, FIRST_CHANNEL + (i % (CHANNELS - 1)));
      }
    }
  });
  project.groups.forEach((g, group) =>
    g.layers.forEach((l, layer) => {
      for (const [index, b] of l.behaviors) {
        const key = cellKey(group, layer, index % l.width, Math.floor(index / l.width));
        if (b.kind === 'door' && isLockedDoor(b.lock) && !out.has(key)) out.set(key, FIRST_CHANNEL + CHANNELS - 1);
      }
    }),
  );
  return out;
}

/** The game's lock for a door: touch, a key, or its channel when locked. */
export function doorGate(channels: Map<string, number>, group: number, layer: number, x: number, y: number, lock: number): number {
  return isLockedDoor(lock) ? (channels.get(cellKey(group, layer, x, y)) ?? FIRST_CHANNEL + CHANNELS - 1) : lock;
}
