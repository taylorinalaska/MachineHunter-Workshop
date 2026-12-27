import { describe, expect, it } from 'vitest';
import {
  compileProject,
  copyFragment,
  createProject,
  decodeTerrainBank,
  deserializeFragment,
  makeWall,
  parseMap,
  pasteFragment,
  projectFromMap,
  readLevelTable,
  rotateFragment,
  serializeFragment,
  wallKey,
} from '../src/index.ts';
import { gameArchive, hasGameData, retailExe } from './game.ts';

const identity = new Uint8Array(256).map((_, i) => i);
const blank = (n: number) => Array.from({ length: n }, (_, i) => new Uint8Array(64 * 64).fill(i + 1));

describe('fragments', () => {
  it('copies, round-trips and pastes authored content', () => {
    const p = createProject({ name: 'A', baseLevel: 'MARS', width: 10, height: 10, tiles: blank(4) });
    const l = p.groups[0].layers[0];
    l.surfaces.set(2 * 10 + 3, { kind: 'floor', tile: 2, turn: 0 });
    const w = makeWall(3, 2, 4, 2, 3);
    l.walls.set(wallKey(3, 2, 4, 2), w);
    l.entities.push({ id: 99, type: 1, behavior: 0, weapon: 0, bit8: 0, x: 3 * 256 + 128, y: 2 * 256 + 128, disabled: false, pathId: null, flagsRest: 0 });
    const f = copyFragment(p, l, { x: 3, y: 2, width: 2, height: 2 })!;
    expect(f.surfaces).toHaveLength(1);
    expect(f.walls[0]).toMatchObject({ x0: 0, y0: 0, x1: 1, y1: 0 });
    const again = deserializeFragment(serializeFragment(f));
    expect(again.tiles[0]).toEqual(f.tiles[0]);

    const q = createProject({ name: 'B', baseLevel: 'MARS', width: 8, height: 8, tiles: blank(1) });
    const before = q.tiles.length;
    const changed = pasteFragment(q, q.groups[0].layers[0], 5, 5, again, { remap: identity });
    expect(changed).toBe(1);
    const ql = q.groups[0].layers[0];
    const s = ql.surfaces.get(5 * 8 + 5);
    expect(s?.kind).toBe('floor');
    expect(q.tiles.length).toBe(before + 2);
    expect(q.tiles[(s as { tile: number }).tile]).toEqual(p.tiles[2]);
    expect(ql.walls.has(wallKey(5, 5, 6, 5))).toBe(true);
    expect(ql.entities.at(-1)).toMatchObject({ x: 5 * 256 + 128, y: 5 * 256 + 128 });
    expect(ql.entities.at(-1)!.id).not.toBe(99);
  });

  it('replaces what was in the cells it covers, and nothing else', () => {
    const p = createProject({ name: 'A', baseLevel: 'MARS', width: 4, height: 4, tiles: blank(2) });
    p.groups[0].layers[0].surfaces.set(0, { kind: 'floor', tile: 1, turn: 0 });
    const f = copyFragment(p, p.groups[0].layers[0], { x: 0, y: 0, width: 2, height: 1 })!;
    const q = createProject({ name: 'B', baseLevel: 'MARS', width: 4, height: 4, tiles: blank(2) });
    const l = q.groups[0].layers[0];
    for (const i of [0, 1]) {
      l.cells[i] = 1;
      l.behaviors.set(i, { kind: 'hazard', damage: 4 });
    }
    pasteFragment(q, l, 0, 0, f, { remap: identity });
    expect([l.cells[0], l.behaviors.has(0), l.surfaces.has(0)]).toEqual([0, false, true]);
    // The fragment's second cell is empty, so the map keeps its own.
    expect([l.cells[1], l.behaviors.has(1)]).toEqual([1, true]);
  });

  it('rotates a quarter turn', () => {
    const p = createProject({ name: 'A', baseLevel: 'MARS', width: 4, height: 4, tiles: blank(2) });
    const l = p.groups[0].layers[0];
    l.surfaces.set(0, { kind: 'floor', tile: 1, turn: 0 });
    const f = copyFragment(p, l, { x: 0, y: 0, width: 3, height: 2 })!;
    const r = rotateFragment(f);
    expect([r.width, r.height]).toEqual([2, 3]);
    // Top-left goes to top-right.
    expect(r.surfaces[0][0]).toBe(1);
  });
});

describe.skipIf(!hasGameData)('fragments of retail levels', () => {
  it('lifts a block of MARS into a CITY1 map and still compiles', () => {
    const arc = gameArchive();
    const levels = readLevelTable(retailExe());
    const load = (id: string) => {
      const level = levels.find((x) => x.id === id)!;
      const map = parseMap(arc.read(level.resources.map), { lmp: arc.read(level.resources.lmp) });
      return projectFromMap(map, { name: id, baseLevel: id as 'MARS', tiles: decodeTerrainBank(arc.read(level.resources.terrain)), initialGroup: level.initialGroup });
    };
    const mars = load('MARS');
    const layer = mars.groups[0].layers[0];
    const f = copyFragment(mars, layer, { x: 0, y: 0, width: layer.width, height: Math.min(12, layer.height) })!;
    expect(f).not.toBeNull();
    const city = load('CITY1');
    const target = city.groups[0].layers[0];
    const definitionsBefore = city.definitions.length;
    // Palettes differ, but the identity remap is enough to prove the plumbing; the app remaps colors.
    pasteFragment(city, target, 0, 0, f, { remap: identity, entities: false });
    expect(city.definitions.length).toBeGreaterThan(definitionsBefore);
    expect(() => compileProject(city)).not.toThrow();
  });
});
