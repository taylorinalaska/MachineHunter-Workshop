/**
 * Borrowing from other levels: tiles, cells and sprites drawn with another
 * level's palette, brought into a map in its own colors.
 *
 * Each level has its own palette, so pixels are carried across by color: a
 * source index is shown at neutral light in the level it comes from, and the
 * nearest color this map can shade is used. Index 0 stays 0 (transparent in
 * sprites and see-through tiles).
 */
import { type LevelPalette } from '../gfx/palette.ts';
import { neutralColors, shadableIndices } from '../gfx/quantize.ts';
import { decodeSprites, encodeSprites } from '../gfx/sprite.ts';
import { MAX_TILES } from '../gfx/terrain.ts';
import { TEXTURE_INDEX_MASK, type CellDefinition } from '../map/model.ts';
import type { MapProject } from './project.ts';

/**
 * For each index of `from`, the index of `to` showing the nearest color.
 * Sprites keep out of the level's own colors (48..159), which a map may change.
 */
export function paletteRemap(from: LevelPalette, to: LevelPalette, forSprites = false): Uint8Array {
  const source = neutralColors(from);
  const target = neutralColors(to);
  const allowed = shadableIndices(to).filter((i) => !forSprites || i < 48 || i > 159);
  const out = new Uint8Array(256);
  for (let i = 1; i < 256; i++) {
    const r = source[i * 3];
    const g = source[i * 3 + 1];
    const b = source[i * 3 + 2];
    let best = allowed[0] ?? 1;
    let bestDistance = Infinity;
    for (const j of allowed) {
      const dr = r - target[j * 3];
      const dg = g - target[j * 3 + 1];
      const db = b - target[j * 3 + 2];
      const distance = dr * dr * 3 + dg * dg * 6 + db * db;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = j;
      }
    }
    out[i] = best;
  }
  return out;
}

export const remapPixels = (pixels: Uint8Array, remap: Uint8Array): Uint8Array => pixels.map((p) => remap[p]);

const samePixels = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Add a tile already in this map's colors, reusing an identical one; returns its index. */
export function borrowTile(project: MapProject, pixels: Uint8Array): number {
  const existing = project.tiles.findIndex((t) => samePixels(t, pixels));
  if (existing >= 0) return existing;
  if (project.tiles.length >= MAX_TILES) throw new Error(`The map already has ${MAX_TILES} tiles.`);
  project.tiles.push(pixels);
  return project.tiles.length - 1;
}

/**
 * A cell of another level, with the tiles it uses brought into the map
 * (remapped) and its texture words pointing at them.
 */
export function borrowDefinition(project: MapProject, def: CellDefinition, sourceTiles: readonly Uint8Array[], remap: Uint8Array): CellDefinition {
  const moved = new Map<number, number>();
  const commands = def.commands.map((c) => {
    if (c.texture === null) return { ...c, indices: [...c.indices] };
    const tile = c.texture & TEXTURE_INDEX_MASK;
    let target = moved.get(tile);
    if (target === undefined) {
      const pixels = sourceTiles[tile];
      target = pixels ? borrowTile(project, remapPixels(pixels, remap)) : 0;
      moved.set(tile, target);
    }
    return { ...c, indices: [...c.indices], texture: (c.texture & ~TEXTURE_INDEX_MASK) | target };
  });
  return { ...def, vertices: def.vertices.slice(), commands, meta: def.meta.slice(), automap: def.automap ? def.automap.slice() : null };
}

/** A sprite container (.B) in another palette; transparent pixels stay transparent. */
export function remapSprites(container: Uint8Array, remap: Uint8Array): Uint8Array {
  const frames = decodeSprites(container).map((f) => ({ ...f, pixels: remapPixels(f.pixels, remap) }));
  return encodeSprites(frames, 'preserve');
}
