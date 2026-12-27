/** Tiles and props of other levels, brought into the open map in its colors (see core authoring/borrow.ts). */
import { type CellDefinition, type MapProject, borrowDefinition, borrowTile, paletteRemap, remapPixels, remapSprites } from '@mh/core';
import { type GameData, LEVEL_TITLES } from '../game/gamedata.ts';

const remaps = new Map<string, Uint8Array>();

/** The index map from one level's colors to another's. */
export function remapBetween(game: GameData, from: string, to: string, forSprites = false): Uint8Array {
  const key = `${from}>${to}@${game.paletteVersion}${forSprites ? 's' : ''}`;
  let remap = remaps.get(key);
  if (!remap) {
    remap = paletteRemap(game.level(from).palette, game.level(to).palette, forSprites);
    remaps.set(key, remap);
  }
  return remap;
}

/** A tile of a level, added to the map (or found there); returns its index in the map. */
export function borrowLevelTile(project: MapProject, game: GameData, level: string, tile: number): number {
  if (level === project.baseLevel && tile < project.baseTileCount) return tile;
  return borrowTile(project, remapPixels(game.level(level).tiles[tile], remapBetween(game, level, project.baseLevel)));
}

/** A cell of another level, with its tiles, ready to add to the map's library. */
export function borrowLevelCell(project: MapProject, game: GameData, level: string, def: CellDefinition): CellDefinition {
  return borrowDefinition(project, def, game.level(level).tiles, remapBetween(game, level, project.baseLevel));
}

/** Levels in the order players know them, for "from" lists. */
export function levelChoices(game: GameData): { id: string; title: string }[] {
  const known = new Set<string>(game.levels.map((l) => l.id));
  return Object.entries(LEVEL_TITLES)
    .filter(([id]) => known.has(id))
    .map(([id, title]) => ({ id, title: `${title} (${id})` }));
}

/** The first level, in campaign order, that loads an entity type's sprites. */
export function homeLevel(game: GameData, type: number): string | null {
  return levelChoices(game).find((l) => game.entityAvailableIn(type, l.id))?.id ?? null;
}

/** The runtime slots an entity type is drawn from, with the containers a level loads into them. */
export function entitySlots(game: GameData, type: number, level: string): { slot: number; container: string }[] {
  const d = game.entity(type)?.descriptor;
  const out: { slot: number; container: string }[] = [];
  for (const a of [d?.primaryAnimation, d?.secondaryAnimation]) {
    if (!a || out.some((o) => o.slot === a.slot)) continue;
    const container = game.level(level).slots.get(a.slot);
    if (container) out.push({ slot: a.slot, container });
  }
  return out;
}

const sameName = (a: string | undefined, b: string) => !!a && a.toUpperCase() === b.toUpperCase();

/** Whether the map can draw an entity type: its theme loads its sprites, or the map has borrowed them. */
export function entityReady(project: MapProject, game: GameData, type: number): boolean {
  // The theme's own, unless borrowed sprites have taken its slots.
  if (game.entityAvailableIn(type, project.baseLevel)) return !entitySlots(game, type, project.baseLevel).some((n) => project.borrowedSprites.some((b) => b.slot === n.slot));
  const home = homeLevel(game, type);
  if (!home) return false;
  const need = entitySlots(game, type, home);
  return need.length > 0 && need.every((n) => project.borrowedSprites.some((b) => b.slot === n.slot && b.source === `${home}:${n.container}`.toUpperCase()));
}

/**
 * What borrowing an entity type's sprites would do: the slots it takes, and
 * the theme's own containers (or other borrowed ones) it would push out.
 */
export function borrowPlan(project: MapProject, game: GameData, type: number, from: string): { slot: number; container: string; replaces: string | null }[] {
  const base = game.level(project.baseLevel);
  return entitySlots(game, type, from)
    .filter((n) => !sameName(base.slots.get(n.slot), n.container) || project.borrowedSprites.some((b) => b.slot === n.slot))
    .map((n) => {
      const current = project.borrowedSprites.find((b) => b.slot === n.slot);
      const source = `${from}:${n.container}`.toUpperCase();
      return { ...n, replaces: current ? (current.source === source ? null : current.source) : (base.slots.get(n.slot) ?? null) };
    });
}

/** Borrow an entity type's sprites from a level into the map. */
export function borrowEntity(project: MapProject, game: GameData, type: number, from: string): void {
  const remap = remapBetween(game, from, project.baseLevel, true);
  for (const n of borrowPlan(project, game, type, from)) {
    const source = `${from}:${n.container}`.toUpperCase();
    if (project.borrowedSprites.some((b) => b.slot === n.slot && b.source === source)) continue;
    project.borrowedSprites = project.borrowedSprites.filter((b) => b.slot !== n.slot);
    // The theme's own container: giving the slot back is enough.
    if (sameName(game.level(project.baseLevel).slots.get(n.slot), n.container)) continue;
    project.borrowedSprites.push({ slot: n.slot, source, data: remapSprites(game.archive.read(n.container), remap) });
  }
  // Its level's sounds, which the theme does not load: they join the map's sound set, where they can be changed.
  const theme = new Set(game.levelSounds(project.baseLevel));
  for (const id of game.levelSounds(from)) if (!theme.has(id) && !project.soundSet.includes(id)) project.soundSet.push(id);
}

/** Drop borrowed sprites no placed entity uses any more. */
export function pruneBorrowed(project: MapProject, game: GameData): void {
  const used = new Set<number>();
  for (const g of project.groups) for (const l of g.layers) for (const e of l.entities) used.add(e.type);
  project.borrowedSprites = project.borrowedSprites.filter((b) => [...used].some((t) => game.entity(t)?.descriptor && [game.entity(t)!.descriptor!.primaryAnimation?.slot, game.entity(t)!.descriptor!.secondaryAnimation?.slot].includes(b.slot)));
}
