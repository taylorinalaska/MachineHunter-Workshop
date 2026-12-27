/** Every layer of every retail level can be lifted out whole, stored, turned and put into another map. */
import { describe, expect, it } from 'vitest';
import { copyFragment, createProject, decodeTerrainBank, deserializeFragment, parseMap, pasteFragment, projectFromMap, readLevelTable, rotateFragment, serializeFragment } from '../src/index.ts';
import { gameArchive, hasGameData, retailExe } from './game.ts';

const identity = new Uint8Array(256).map((_, i) => i);

describe.skipIf(!hasGameData)('fragments of retail levels', () => {
  it('copies and pastes every layer', () => {
    const arc = gameArchive();
    let layers = 0;
    for (const level of readLevelTable(retailExe())) {
      const map = parseMap(arc.read(level.resources.map), { lmp: arc.read(level.resources.lmp) });
      const project = projectFromMap(map, { name: level.id, baseLevel: level.id, tiles: decodeTerrainBank(arc.read(level.resources.terrain)), initialGroup: level.initialGroup });
      for (const group of project.groups)
        for (const layer of group.layers) {
          const copied = copyFragment(project, layer, { x: 0, y: 0, width: layer.width, height: layer.height }, level.id);
          if (!copied) continue;
          const stored = deserializeFragment(serializeFragment(copied));
          expect(stored.cells).toEqual(copied.cells);
          const turned = rotateFragment(stored);
          const blank = createProject({ name: 'B', baseLevel: level.id, width: Math.max(4, turned.width), height: Math.max(4, turned.height), tiles: [] });
          const target = blank.groups[0].layers[0];
          pasteFragment(blank, target, 0, 0, turned, { remap: identity });
          expect(target.cells.filter(Boolean).length, level.id).toBe(layer.cells.filter(Boolean).length);
          layers++;
        }
    }
    expect(layers).toBeGreaterThan(17);
  });
});
