/** Events in the editor: making them, the rows they are made of, and what they mark on the map. */
import { type CellRef, type EventAction, type EventCondition, type EventWhen, type MapEvent, type MapProject, allocateId } from '@mh/core';

type Here = { group: number; layer: number };

export const WHEN_KINDS: { kind: EventWhen['kind']; label: string; make: (here: Here) => EventWhen }[] = [
  { kind: 'enter', label: 'Player steps on', make: (h) => ({ kind: 'enter', ...h, cells: [] }) },
  { kind: 'start', label: 'Level starts', make: () => ({ kind: 'start' }) },
  { kind: 'time', label: 'Time passes', make: () => ({ kind: 'time', seconds: 30 }) },
  { kind: 'destroyed', label: 'Cell destroyed', make: (h) => ({ kind: 'destroyed', ...h, cells: [] }) },
  { kind: 'killed', label: 'Killed', make: (h) => ({ kind: 'killed', ...h, entities: [], all: true }) },
  { kind: 'collected', label: 'Picked up', make: (h) => ({ kind: 'collected', ...h, entities: [], all: false }) },
  { kind: 'event', label: 'Another event runs', make: () => ({ kind: 'event', event: -1 }) },
];

export const CONDITION_KINDS: { kind: EventCondition['kind']; label: string; make: () => EventCondition }[] = [
  { kind: 'key', label: 'Player has key', make: () => ({ kind: 'key', key: 1, has: true }) },
  { kind: 'ran', label: 'Event has run', make: () => ({ kind: 'ran', event: -1, has: true }) },
  { kind: 'counter', label: 'Counter', make: () => ({ kind: 'counter', counter: 0, op: 'atLeast', value: 1 }) },
];

export const ACTION_KINDS: { kind: EventAction['kind']; label: string; make: (here: Here, tile: number) => EventAction }[] = [
  { kind: 'doors', label: 'Open doors', make: (h) => ({ kind: 'doors', ...h, cells: [] }) },
  { kind: 'break', label: 'Break cells', make: (h) => ({ kind: 'break', ...h, cells: [] }) },
  { kind: 'retexture', label: 'Retexture', make: (h, tile) => ({ kind: 'retexture', ...h, cells: [], tile, faces: 'walls' }) },
  { kind: 'reveal', label: 'Reveal entities', make: (h) => ({ kind: 'reveal', ...h, entities: [] }) },
  { kind: 'effect', label: 'Play effect', make: (h) => ({ kind: 'effect', ...h, x: -1, y: -1, effect: -1 }) },
  { kind: 'sound', label: 'Play sound', make: () => ({ kind: 'sound', retail: null, sound: null }) },
  { kind: 'message', label: 'Show message', make: () => ({ kind: 'message', text: '', seconds: 3 }) },
  { kind: 'wait', label: 'Wait', make: () => ({ kind: 'wait', seconds: 1 }) },
  { kind: 'key', label: 'Give or take key', make: () => ({ kind: 'key', key: 1, give: true }) },
  { kind: 'counter', label: 'Add to counter', make: () => ({ kind: 'counter', counter: 0, add: 1 }) },
  { kind: 'event', label: 'Run/enable event', make: () => ({ kind: 'event', event: -1, op: 'run' }) },
  { kind: 'countdown', label: 'Start countdown', make: () => ({ kind: 'countdown', seconds: 60, label: '', event: null }) },
  { kind: 'stopCountdown', label: 'Stop countdown', make: () => ({ kind: 'stopCountdown' }) },
  { kind: 'exit', label: 'Open level exit', make: () => ({ kind: 'exit' }) },
  { kind: 'win', label: 'Win level', make: () => ({ kind: 'win' }) },
  { kind: 'lose', label: 'Lose level', make: () => ({ kind: 'lose' }) },
];

export const whenLabel = (kind: string): string => WHEN_KINDS.find((k) => k.kind === kind)?.label ?? kind;
export const conditionLabel = (kind: string): string => CONDITION_KINDS.find((k) => k.kind === kind)?.label ?? kind;
export const actionLabel = (kind: string): string => ACTION_KINDS.find((k) => k.kind === kind)?.label ?? kind;

/** Ready-made events: what the player most often wants, to adjust after. */
export const EVENT_PRESETS: { id: string; label: string; make: (here: Here) => Omit<MapEvent, 'id' | 'enabled'> }[] = [
  { id: 'blank', label: 'Empty', make: () => ({ name: 'Event', repeat: false, when: [], conditions: [], actions: [] }) },
  { id: 'switch', label: 'Step on to open doors', make: (h) => ({ name: 'Switch', repeat: false, when: [{ kind: 'enter', ...h, cells: [] }], conditions: [], actions: [{ kind: 'doors', ...h, cells: [] }] }) },
  { id: 'ambush', label: 'Ambush', make: (h) => ({ name: 'Ambush', repeat: false, when: [{ kind: 'enter', ...h, cells: [] }], conditions: [], actions: [{ kind: 'reveal', ...h, entities: [] }] }) },
  { id: 'kill', label: 'Kill to win', make: (h) => ({ name: 'Kill to win', repeat: false, when: [{ kind: 'killed', ...h, entities: [], all: true }], conditions: [], actions: [{ kind: 'win' }] }) },
  { id: 'collect', label: 'Collect to win', make: (h) => ({ name: 'Collect to win', repeat: false, when: [{ kind: 'collected', ...h, entities: [], all: true }], conditions: [], actions: [{ kind: 'win' }] }) },
  { id: 'timer', label: 'Time limit', make: () => ({ name: 'Time limit', repeat: false, when: [{ kind: 'start' }], conditions: [], actions: [{ kind: 'countdown', seconds: 120, label: 'Time', event: null }] }) },
  { id: 'reach', label: 'Reach to win', make: (h) => ({ name: 'Reach to win', repeat: false, when: [{ kind: 'enter', ...h, cells: [] }], conditions: [], actions: [{ kind: 'win' }] }) },
];

/** Add an event made from a preset; returns its id. */
export function addEvent(project: MapProject, preset: string, here: Here): number {
  const p = EVENT_PRESETS.find((x) => x.id === preset) ?? EVENT_PRESETS[0];
  const made = p.make(here);
  const taken = new Set(project.events.map((e) => e.name));
  let name = made.name;
  for (let n = 2; taken.has(name); n++) name = `${made.name} ${n}`;
  const id = allocateId(project);
  project.events.push({ id, enabled: true, ...made, name });
  return id;
}

/** Remove an event and everything that refers to it. */
export function removeEvent(project: MapProject, id: number): void {
  project.events = project.events.filter((e) => e.id !== id);
  for (const e of project.events) {
    e.when = e.when.filter((w) => !(w.kind === 'event' && w.event === id));
    e.conditions = e.conditions.filter((c) => !(c.kind === 'ran' && c.event === id));
    e.actions = e.actions.filter((a) => !(a.kind === 'event' && a.event === id));
    for (const a of e.actions) if (a.kind === 'countdown' && a.event === id) a.event = null;
  }
}

/** What a row picks on the map: cells, entities, a point, or nothing. */
export function pickKind(row: EventWhen | EventAction | undefined): 'cells' | 'entities' | 'point' | null {
  if (!row) return null;
  if ('cells' in row) return 'cells';
  if ('entities' in row) return 'entities';
  if (row.kind === 'effect') return 'point';
  return null;
}

/** Add a cell to a list, or take it out if it is there. Returns whether it was added. */
export function toggleCell(cells: CellRef[], x: number, y: number, add?: boolean): boolean {
  const i = cells.findIndex((c) => c.x === x && c.y === y);
  const adding = add ?? i < 0;
  if (adding && i < 0) cells.push({ x, y });
  else if (!adding && i >= 0) cells.splice(i, 1);
  return adding;
}

export const WHEN_COLOR = 0xffd166;
export const DO_COLOR = 0xff8a5c;

/** The cells an event watches and changes on a layer, colored by which. */
export function eventMarks(project: MapProject, e: MapEvent, group: number, layer: number): { x: number; y: number; color: number }[] {
  const out: { x: number; y: number; color: number }[] = [];
  const entities = project.groups[group]?.layers[layer]?.entities ?? [];
  const add = (row: EventWhen | EventAction, color: number) => {
    if (!('group' in row) || row.group !== group || row.layer !== layer) return;
    if ('cells' in row) for (const c of row.cells) out.push({ ...c, color });
    if ('entities' in row)
      for (const id of row.entities) {
        const n = entities.find((x) => x.id === id);
        if (n) out.push({ x: n.x >> 8, y: n.y >> 8, color });
      }
    if (row.kind === 'effect' && row.x >= 0) out.push({ x: row.x >> 8, y: row.y >> 8, color });
  };
  for (const w of e.when) add(w, WHEN_COLOR);
  for (const a of e.actions) add(a, DO_COLOR);
  return out;
}

/** Events that watch or change a cell of a layer. */
export function eventsAt(project: MapProject, group: number, layer: number, x: number, y: number): MapEvent[] {
  return project.events.filter((e) => eventMarks(project, e, group, layer).some((m) => m.x === x && m.y === y));
}

/** Events that watch or act on an entity. */
export function eventsWithEntity(project: MapProject, group: number, layer: number, id: number): MapEvent[] {
  const has = (row: EventWhen | EventAction) => 'entities' in row && row.group === group && row.layer === layer && row.entities.includes(id);
  return project.events.filter((e) => e.when.some(has) || e.actions.some(has));
}
