/**
 * Fragments: a rectangle of one layer lifted out of a map, self-contained, so
 * it can be pasted into any other map (another theme included) or kept as a
 * prefab in a library shared by every map.
 *
 * A fragment carries everything its cells need: the library definitions they
 * use and the tile pixels their surfaces, walls, behaviors and definitions
 * point at, in the colors of the level it came from. Pasting brings those
 * tiles into the target map (remapped to its palette, reusing identical
 * tiles) and the definitions into its library.
 *
 * Not carried: links that point outside the rectangle (teleporter targets,
 * entity paths, events) and project-wide items (custom effects, custom
 * sounds). Those entities and behaviors are left out or simplified.
 */
import { MAX_TILES } from '../gfx/terrain.ts';
import { type CellDefinition, TEXTURE_INDEX_MASK } from '../map/model.ts';
import { borrowDefinition, borrowTile, remapPixels } from './borrow.ts';
import { fromBase64, toBase64 } from './serialize.ts';
import { type CellBehaviorSpec, type CellOverlay, type Entity, type MapProject, type ProjectLayer, type Surface, type Wall, allocateId, wallKey } from './project.ts';

export const FRAGMENT_FORMAT = 'mh-fragment-v1';

export interface Fragment {
  format: typeof FRAGMENT_FORMAT;
  name: string;
  /** Level whose palette the tile pixels are in. */
  level: string;
  width: number;
  height: number;
  /** Fragment-local definition index per cell (0 = none). */
  cells: number[];
  /** Definitions used by cells and overlays; index 0 unused. Tiles inside point into `tiles`. */
  definitions: CellDefinition[];
  /** Tile pixels used anywhere in the fragment; every tile number in it indexes this list. */
  tiles: Uint8Array[];
  surfaces: [number, Surface][];
  walls: Wall[];
  behaviors: [number, CellBehaviorSpec][];
  overlays: [number, CellOverlay][];
  /** (width+1) x (height+1) pairs of [floor, ceiling] light. */
  lighting: number[];
  /** Positions relative to the fragment's top-left corner, 1/256 cell. */
  entities: Entity[];
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/* ------------------------------------------------------------ tile walking */

type TileFn = (tile: number) => number;
const mapTile = (t: number | null, f: TileFn): number | null => (t === null ? null : f(t));
function mapSides<K extends string>(sides: Partial<Record<K, number>>, f: TileFn): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  for (const [k, v] of Object.entries(sides) as [K, number][]) out[k] = f(v);
  return out;
}

function surfaceTiles(s: Surface, f: TileFn): Surface {
  switch (s.kind) {
    case 'floor':
      return { ...s, tile: mapTile(s.tile, f) };
    case 'split': {
      const halves: typeof s.halves = {};
      for (const [k, v] of Object.entries(s.halves) as [keyof typeof s.halves, { tile: number | null }][]) halves[k] = { tile: mapTile(v.tile, f) };
      return { ...s, halves };
    }
    case 'ramp':
      return { ...s, tile: mapTile(s.tile, f), sides: mapSides(s.sides, f) };
    case 'block':
      return { ...s, topTile: mapTile(s.topTile, f), floorTile: mapTile(s.floorTile, f), sides: mapSides(s.sides, f) };
    default:
      return { ...s };
  }
}

function behaviorTiles(b: CellBehaviorSpec, f: TileFn): CellBehaviorSpec {
  if (b.kind === 'breakable') return { ...b, leaves: f(b.leaves), ...(b.broken !== undefined ? { broken: f(b.broken) } : {}) };
  if (b.kind === 'door') return { ...b, tile: f(b.tile) };
  return { ...b };
}

function definitionTiles(def: CellDefinition, f: TileFn): CellDefinition {
  return {
    ...def,
    vertices: def.vertices.slice(),
    meta: def.meta.slice(),
    automap: def.automap ? def.automap.slice() : null,
    commands: def.commands.map((c) => ({ ...c, indices: [...c.indices], texture: c.texture === null ? null : (c.texture & ~TEXTURE_INDEX_MASK) | f(c.texture & TEXTURE_INDEX_MASK) })),
  };
}

/* -------------------------------------------------------------------- copy */

/** Lift a rectangle of a layer out of a map. Returns null when the rectangle holds nothing. */
export function copyFragment(project: MapProject, layer: ProjectLayer, rect: Rect, name = 'Selection'): Fragment | null {
  const x0 = Math.max(0, rect.x);
  const y0 = Math.max(0, rect.y);
  const x1 = Math.min(layer.width, rect.x + rect.width);
  const y1 = Math.min(layer.height, rect.y + rect.height);
  const width = x1 - x0;
  const height = y1 - y0;
  if (width <= 0 || height <= 0) return null;

  const tiles: Uint8Array[] = [];
  const tileIndex = new Map<number, number>();
  const tile: TileFn = (t) => {
    let i = tileIndex.get(t);
    if (i === undefined) {
      i = tiles.length;
      tiles.push((project.tiles[t] ?? new Uint8Array(64 * 64)).slice());
      tileIndex.set(t, i);
    }
    return i;
  };
  const definitions: CellDefinition[] = [definitionTiles(project.definitions[0], () => 0)];
  const defIndex = new Map<number, number>();
  const def = (id: number): number => {
    if (!id) return 0;
    let i = defIndex.get(id);
    if (i === undefined) {
      i = definitions.length;
      definitions.push(definitionTiles(project.definitions[id], tile));
      defIndex.set(id, i);
    }
    return i;
  };

  const cells: number[] = [];
  const surfaces: [number, Surface][] = [];
  const behaviors: [number, CellBehaviorSpec][] = [];
  const overlays: [number, CellOverlay][] = [];
  let content = false;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y0 + y) * layer.width + (x0 + x);
      const to = y * width + x;
      cells.push(def(layer.cells[from]));
      if (layer.cells[from]) content = true;
      const s = layer.surfaces.get(from);
      if (s) {
        surfaces.push([to, surfaceTiles(s, tile)]);
        content = true;
      }
      const b = layer.behaviors.get(from);
      // A teleporter's target is somewhere else in its map; it does not travel.
      if (b && b.kind !== 'teleporter') behaviors.push([to, behaviorTiles(b, tile)]);
      const o = layer.overlays.get(from);
      if (o) {
        overlays.push([to, { ...o, props: o.props.map(def) }]);
        content = true;
      }
    }
  }

  const walls: Wall[] = [];
  for (const w of layer.walls.values()) {
    if (Math.min(w.x0, w.x1) < x0 || Math.max(w.x0, w.x1) > x1 || Math.min(w.y0, w.y1) < y0 || Math.max(w.y0, w.y1) > y1) continue;
    walls.push({ ...w, x0: w.x0 - x0, x1: w.x1 - x0, y0: w.y0 - y0, y1: w.y1 - y0, tile: mapTile(w.tile, tile) });
    content = true;
  }

  const lighting: number[] = [];
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      const from = ((y0 + y) * (layer.width + 1) + (x0 + x)) * 2;
      lighting.push(layer.lighting[from], layer.lighting[from + 1]);
    }
  }

  const entities: Entity[] = [];
  for (const e of layer.entities) {
    const cx = e.x / 256;
    const cy = e.y / 256;
    if (cx < x0 || cy < y0 || cx >= x1 || cy >= y1) continue;
    // Project-wide references (custom effects and sounds, paths) do not travel.
    if (e.effect !== undefined) continue;
    const { sound: _sound, ...rest } = e;
    entities.push({ ...rest, x: e.x - x0 * 256, y: e.y - y0 * 256, pathId: null });
    content = true;
  }

  if (!content) return null;
  return { format: FRAGMENT_FORMAT, name, level: project.baseLevel, width, height, cells, definitions, tiles, surfaces, walls, behaviors, overlays, lighting, entities };
}

/* ------------------------------------------------------------------- paste */

export interface PasteOptions {
  /** Pixel remap from the fragment's level palette to the map's; identity when they are the same level. */
  remap: Uint8Array;
  /** Keep the light values of the fragment (default true). */
  lighting?: boolean;
  /** Bring entities (default true). */
  entities?: boolean;
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameDefinition = (a: CellDefinition, b: CellDefinition) =>
  sameBytes(new Uint8Array(a.vertices.buffer, a.vertices.byteOffset, a.vertices.byteLength), new Uint8Array(b.vertices.buffer, b.vertices.byteOffset, b.vertices.byteLength)) &&
  sameBytes(a.meta, b.meta) &&
  a.commands.length === b.commands.length &&
  a.commands.every((c, i) => c.op === b.commands[i].op && c.texture === b.commands[i].texture && c.indices.length === b.commands[i].indices.length && c.indices.every((v, j) => v === b.commands[i].indices[j]));

/** How many new tiles pasting would add to the map (for the tile budget). */
export function newTilesFor(project: MapProject, fragment: Fragment, remap: Uint8Array): number {
  return fragment.tiles.filter((t) => {
    const px = remapPixels(t, remap);
    return !project.tiles.some((m) => sameBytes(m, px));
  }).length;
}

/**
 * Paste a fragment with its top-left corner at (x, y) of a layer. Cells
 * outside the layer are skipped. Whatever was in a pasted cell is replaced
 * only where the fragment has content. Returns the number of cells changed.
 */
export function pasteFragment(project: MapProject, layer: ProjectLayer, x: number, y: number, fragment: Fragment, options: PasteOptions): number {
  if (fragment.format !== FRAGMENT_FORMAT) throw new Error('Not a map fragment.');
  if (project.tiles.length + newTilesFor(project, fragment, options.remap) > MAX_TILES) throw new Error(`Pasting would take the map past ${MAX_TILES} tiles.`);

  const tileMap = new Map<number, number>();
  const tile: TileFn = (t) => {
    let i = tileMap.get(t);
    if (i === undefined) {
      i = borrowTile(project, remapPixels(fragment.tiles[t], options.remap));
      tileMap.set(t, i);
    }
    return i;
  };
  const identity = new Uint8Array(256).map((_, i) => i);
  const defMap = new Map<number, number>([[0, 0]]);
  const def = (i: number): number => {
    let id = defMap.get(i);
    if (id === undefined) {
      // Tiles are already fragment-local; bring them through `tile` (no second remap).
      const local = definitionTiles(fragment.definitions[i], tile);
      const moved = borrowDefinition(project, local, project.tiles, identity);
      const existing = project.definitions.findIndex((d, n) => n > 0 && sameDefinition(d, moved));
      if (existing > 0) id = existing;
      else {
        project.definitions.push(moved);
        project.definitionSources.push(`${fragment.level} fragment`);
        id = project.definitions.length - 1;
      }
      defMap.set(i, id);
    }
    return id;
  };

  const inside = (fx: number, fy: number) => x + fx >= 0 && y + fy >= 0 && x + fx < layer.width && y + fy < layer.height;
  const target = (index: number) => {
    const fx = index % fragment.width;
    const fy = Math.floor(index / fragment.width);
    return inside(fx, fy) ? (y + fy) * layer.width + (x + fx) : -1;
  };

  const touched = new Set<number>();
  // A pasted cell replaces the old one whole: its floor, prop, door and overlays go first.
  const filled = new Set([...fragment.cells.flatMap((c, i) => (c ? [i] : [])), ...fragment.surfaces.map(([i]) => i), ...fragment.overlays.map(([i]) => i)]);
  for (const i of filled) {
    const to = target(i);
    if (to < 0) continue;
    layer.cells[to] = 0;
    layer.surfaces.delete(to);
    layer.behaviors.delete(to);
    layer.overlays.delete(to);
  }
  fragment.cells.forEach((c, i) => {
    const to = target(i);
    if (to < 0 || !c) return;
    layer.cells[to] = def(c);
    touched.add(to);
  });
  for (const [i, s] of fragment.surfaces) {
    const to = target(i);
    if (to < 0) continue;
    layer.surfaces.set(to, surfaceTiles(s, tile));
    touched.add(to);
  }
  for (const [i, b] of fragment.behaviors) {
    const to = target(i);
    if (to >= 0) layer.behaviors.set(to, behaviorTiles(b, tile));
  }
  for (const [i, o] of fragment.overlays) {
    const to = target(i);
    if (to < 0) continue;
    layer.overlays.set(to, { ...o, props: o.props.map(def) });
    touched.add(to);
  }
  for (const w of fragment.walls) {
    const wall = { ...w, x0: w.x0 + x, x1: w.x1 + x, y0: w.y0 + y, y1: w.y1 + y, tile: mapTile(w.tile, tile) };
    if (Math.min(wall.x0, wall.x1) < 0 || Math.min(wall.y0, wall.y1) < 0 || Math.max(wall.x0, wall.x1) > layer.width || Math.max(wall.y0, wall.y1) > layer.height) continue;
    layer.walls.set(wallKey(wall.x0, wall.y0, wall.x1, wall.y1), wall);
  }
  if (options.lighting !== false) {
    for (let fy = 0; fy <= fragment.height; fy++) {
      for (let fx = 0; fx <= fragment.width; fx++) {
        const tx = x + fx;
        const ty = y + fy;
        if (tx < 0 || ty < 0 || tx > layer.width || ty > layer.height) continue;
        const from = (fy * (fragment.width + 1) + fx) * 2;
        const to = (ty * (layer.width + 1) + tx) * 2;
        layer.lighting[to] = fragment.lighting[from];
        layer.lighting[to + 1] = fragment.lighting[from + 1];
      }
    }
  }
  if (options.entities !== false) {
    for (const e of fragment.entities) {
      const ex = e.x + x * 256;
      const ey = e.y + y * 256;
      if (ex < 0 || ey < 0 || ex >= layer.width * 256 || ey >= layer.height * 256) continue;
      layer.entities.push({ ...e, id: allocateId(project), x: ex, y: ey });
    }
  }
  return touched.size;
}

/* ------------------------------------------------------------- transforms */

/** The fragment turned a quarter turn clockwise. Walls, cells and entities move; cell contents keep their own facing. */
export function rotateFragment(f: Fragment): Fragment {
  const width = f.height;
  const height = f.width;
  const cellTo = (i: number) => {
    const x = i % f.width;
    const y = Math.floor(i / f.width);
    return x * width + (f.height - 1 - y);
  };
  const cells = new Array<number>(width * height).fill(0);
  f.cells.forEach((c, i) => (cells[cellTo(i)] = c));
  const lighting = new Array<number>((width + 1) * (height + 1) * 2).fill(0);
  for (let y = 0; y <= f.height; y++)
    for (let x = 0; x <= f.width; x++) {
      const from = (y * (f.width + 1) + x) * 2;
      const to = (x * (width + 1) + (f.height - y)) * 2;
      lighting[to] = f.lighting[from];
      lighting[to + 1] = f.lighting[from + 1];
    }
  const point = (x: number, y: number): [number, number] => [f.height - y, x];
  return {
    ...f,
    width,
    height,
    cells,
    lighting,
    surfaces: f.surfaces.map(([i, s]) => [cellTo(i), s]),
    behaviors: f.behaviors.map(([i, b]) => [cellTo(i), b]),
    overlays: f.overlays.map(([i, o]) => [cellTo(i), o]),
    walls: f.walls.map((w) => {
      const [ax, ay] = point(w.x0, w.y0);
      const [bx, by] = point(w.x1, w.y1);
      const swap = !(ax < bx || (ax === bx && ay <= by));
      return swap ? { ...w, x0: bx, y0: by, x1: ax, y1: ay } : { ...w, x0: ax, y0: ay, x1: bx, y1: by };
    }),
    entities: f.entities.map((e) => ({ ...e, x: f.height * 256 - e.y, y: e.x })),
  };
}

/* ------------------------------------------------------------- file format */

interface StoredDefinition {
  vertices: string;
  commands: CellDefinition['commands'];
  meta: string;
  automap: string | null;
  complete: boolean;
}

/** A fragment as JSON text, for the clipboard and prefab files. */
export function serializeFragment(f: Fragment): string {
  const bytes = (a: ArrayBufferView) => toBase64(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  const definitions: StoredDefinition[] = f.definitions.map((d) => ({ vertices: bytes(d.vertices), commands: d.commands, meta: toBase64(d.meta), automap: d.automap ? bytes(d.automap) : null, complete: d.complete }));
  return JSON.stringify({ ...f, definitions, tiles: f.tiles.map(toBase64) });
}

export function deserializeFragment(text: string): Fragment {
  const raw = JSON.parse(text) as Omit<Fragment, 'definitions' | 'tiles'> & { definitions: StoredDefinition[]; tiles: string[] };
  if (raw.format !== FRAGMENT_FORMAT) throw new Error('Not a map fragment.');
  const words = (s: string, Type: typeof Int16Array | typeof Uint16Array) => {
    const b = fromBase64(s);
    return new Type(b.slice().buffer as ArrayBuffer);
  };
  return {
    ...raw,
    tiles: raw.tiles.map(fromBase64),
    definitions: raw.definitions.map((d) => ({ vertices: words(d.vertices, Int16Array) as Int16Array, commands: d.commands, meta: fromBase64(d.meta), automap: d.automap ? (words(d.automap, Uint16Array) as Uint16Array) : null, complete: d.complete })),
  };
}

export const fragmentStats = (f: Fragment) => ({ cells: f.cells.filter(Boolean).length + f.surfaces.length, walls: f.walls.length, entities: f.entities.length, tiles: f.tiles.length });
