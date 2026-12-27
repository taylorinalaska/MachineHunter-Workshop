/**
 * A map's own colors. The game's 256 source colors come from four palettes:
 * 0..15 the HUD (CONTROL.PAL), 16..47 objects, 48..159 the level, 160..255
 * sprites. A map changes only the level's: each edited source color is
 * looked up in the brightness table (.BRT) at every light level, and the
 * display colors (.PLT) it reaches are recolored keeping their shading.
 * Display colors that any HUD, object or sprite color also reaches keep
 * their color, so the interface and the sprites look as in the theme.
 */
import { NEUTRAL_LIGHT, decodePlt, encodePlt } from '../gfx/palette.ts';

export const LEVEL_COLORS_FIRST = 48;
export const LEVEL_COLORS_LAST = 159;
export const isLevelColor = (i: number): boolean => i >= LEVEL_COLORS_FIRST && i <= LEVEL_COLORS_LAST;

/** The display color a source color shows at neutral light. */
export function sourceColor(plt: Uint8Array, brt: Uint8Array, index: number): [number, number, number] {
  const d = brt[NEUTRAL_LIGHT * 256 + index];
  return [plt[d * 4], plt[d * 4 + 1], plt[d * 4 + 2]];
}

/**
 * The theme's .PLT and .BRT with some level colors replaced: `edits` are
 * [source index, r, g, b]. Display colors only level colors reach are
 * recolored; a shade whose display color is shared with the HUD, objects or
 * sprites is pointed at the nearest display color instead.
 */
export function recolorPalette(themePlt: Uint8Array, themeBrt: Uint8Array, edits: readonly (readonly [number, number, number, number])[]): { plt: Uint8Array; brt: Uint8Array } {
  const plt = recolorPlt(themePlt, themeBrt, edits);
  const rgb = decodePlt(plt);
  const old = decodePlt(themePlt);
  const brt = themeBrt.slice();
  const rows = Math.floor(brt.length / 256);
  const locked = new Uint8Array(256);
  for (let r = 0; r < rows; r++) for (let s = 0; s < 256; s++) if (!isLevelColor(s)) locked[themeBrt[r * 256 + s]] = 1;
  const nearest = (r: number, g: number, b: number) => {
    let best = 1;
    let bestDistance = Infinity;
    for (let d = 1; d < 256; d++) {
      const dr = r - rgb[d * 3], dg = g - rgb[d * 3 + 1], db = b - rgb[d * 3 + 2];
      const distance = dr * dr * 3 + dg * dg * 6 + db * db;
      if (distance < bestDistance) [best, bestDistance] = [d, distance];
    }
    return best;
  };
  for (const [s, er, eg, eb] of edits) {
    if (!isLevelColor(s)) continue;
    const neutral = themeBrt[NEUTRAL_LIGHT * 256 + s];
    for (let r = 0; r < rows; r++) {
      const d = themeBrt[r * 256 + s];
      if (!locked[d]) continue;
      const shade = (to: number, c: number) => Math.min(255, (to * (old[d * 3 + c] + 1)) / (old[neutral * 3 + c] + 1));
      brt[r * 256 + s] = nearest(shade(er, 0), shade(eg, 1), shade(eb, 2));
    }
  }
  return { plt, brt };
}

/** The theme's .PLT with some level colors replaced: `edits` are [source index, r, g, b]. */
export function recolorPlt(themePlt: Uint8Array, brt: Uint8Array, edits: readonly (readonly [number, number, number, number])[]): Uint8Array {
  const old = decodePlt(themePlt);
  const rows = Math.floor(brt.length / 256);
  const locked = new Uint8Array(256);
  for (let r = 0; r < rows; r++) for (let s = 0; s < 256; s++) if (!isLevelColor(s)) locked[brt[r * 256 + s]] = 1;
  const sum = new Float64Array(768);
  const count = new Uint32Array(256);
  const edited = new Map(edits.filter(([s]) => isLevelColor(s)).map(([s, r, g, b]) => [s, [r, g, b]]));
  for (let r = 0; r < rows; r++) {
    for (let s = LEVEL_COLORS_FIRST; s <= LEVEL_COLORS_LAST; s++) {
      const d = brt[r * 256 + s];
      if (locked[d]) continue;
      const to = edited.get(s);
      const neutral = brt[NEUTRAL_LIGHT * 256 + s];
      for (let c = 0; c < 3; c++) {
        // The shade this light gives the color, carried over to the new color.
        const v = to ? (to[c] * (old[d * 3 + c] + 1)) / (old[neutral * 3 + c] + 1) : old[d * 3 + c];
        sum[d * 3 + c] += v;
      }
      count[d]++;
    }
  }
  const out = old.slice();
  for (let d = 0; d < 256; d++) if (count[d]) for (let c = 0; c < 3; c++) out[d * 3 + c] = Math.max(0, Math.min(255, Math.round(sum[d * 3 + c] / count[d])));
  return encodePlt(out);
}
