/** Doors and keys: what the editor needs to describe and link them. */
import { KEY_COUNT, KEY_PICKUP_TYPES, type MapEvent, type MapProject, isLockedDoor } from '@mh/core';

export function lockLabel(lock: number): string {
  if (lock === 0) return 'Opens when touched';
  if (lock <= KEY_COUNT) return `Needs key ${lock}`;
  return 'Locked';
}

/** The events that open the door in a cell. */
export function eventsOpening(project: MapProject, group: number, layer: number, x: number, y: number): MapEvent[] {
  return project.events.filter((e) => e.actions.some((a) => a.kind === 'doors' && a.group === group && a.layer === layer && a.cells.some((c) => c.x === x && c.y === y)));
}

/** Locked doors in the map. */
export function lockedDoors(project: MapProject): number {
  let n = 0;
  for (const g of project.groups) for (const l of g.layers) for (const b of l.behaviors.values()) if (b.kind === 'door' && isLockedDoor(b.lock)) n++;
  return n;
}

/** The key a map type is, 1..5, or 0. */
export const keyOfType = (type: number): number => (KEY_PICKUP_TYPES as readonly number[]).indexOf(type) + 1;
