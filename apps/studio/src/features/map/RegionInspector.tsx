/** The Inspector for a region: what is in it, and changes applied to every cell at once. */
import { TEXTURE_MASKED } from '@mh/core';
import { useState } from 'react';
import { setFloor } from '../../engine/map/ops.ts';
import { runCommand } from '../../platform/commands.ts';
import { labelNextEdit, useEditor } from '../../state/editor.ts';
import { activeRegion } from './clipboard.ts';

type Region = NonNullable<ReturnType<typeof activeRegion>>;

function apply(label: string, change: (layer: ReturnType<typeof layerOf>, r: Region) => void): void {
  const r = activeRegion();
  if (!r) return;
  labelNextEdit(label);
  useEditor.getState().edit((p) => change(p.groups[r.group].layers[r.layer], r));
}
const layerOf = () => {
  const { project, group, layer } = useEditor.getState();
  return project!.groups[group].layers[layer];
};

function cells(r: Region, f: (x: number, y: number) => void) {
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) f(x, y);
}

export function RegionInspector() {
  useEditor((s) => s.revision);
  const region = useEditor((s) => s.region);
  const brush = useEditor((s) => s.brush);
  const [light, setLight] = useState(22);
  const [damage, setDamage] = useState(4);
  const r = activeRegion();
  if (!r || !region) return null;
  const l = layerOf();
  let floors = 0;
  let props = 0;
  let behaviors = 0;
  cells(r, (x, y) => {
    const i = y * l.width + x;
    if (l.surfaces.has(i) || l.cells[i]) floors++;
    if (l.overlays.has(i)) props++;
    if (l.behaviors.has(i)) behaviors++;
  });
  const entities = l.entities.filter((e) => e.x >= r.x0 * 256 && e.y >= r.y0 * 256 && e.x < (r.x1 + 1) * 256 && e.y < (r.y1 + 1) * 256).length;
  const w = r.x1 - r.x0 + 1;
  const h = r.y1 - r.y0 + 1;

  return (
    <div className="block">
      <h3>Region</h3>
      <table className="kv">
        <tbody>
          <tr>
            <td>Cells</td>
            <td className="mono">
              {r.x0},{r.y0} → {r.x1},{r.y1} ({w}×{h})
            </td>
          </tr>
          <tr>
            <td>Built</td>
            <td>{floors}</td>
          </tr>
          <tr>
            <td>Props</td>
            <td>{props}</td>
          </tr>
          <tr>
            <td>Behaviors</td>
            <td>{behaviors}</td>
          </tr>
          <tr>
            <td>Entities</td>
            <td>{entities}</td>
          </tr>
        </tbody>
      </table>
      <div className="op-row">
        <span>Floor</span>
        <button
          className="small"
          title="Lay the Floor tool's tile on every cell"
          onClick={() =>
            apply('Fill floor', (layer, rr) => {
              const tile = brush.floorSeeThrough ? brush.floorTile | TEXTURE_MASKED : brush.floorTile;
              cells(rr, (x, y) => void setFloor(layer, x, y, tile, brush.floorTurn));
            })
          }
        >
          Fill with tile {brush.floorTile}
        </button>
      </div>
      <div className="op-row">
        <span>Light</span>
        <input type="number" min={0} max={31} value={light} onChange={(e) => setLight(Math.max(0, Math.min(31, Number(e.target.value) || 0)))} />
        <button
          className="small"
          onClick={() =>
            apply('Set light', (layer, rr) => {
              for (let y = rr.y0; y <= rr.y1 + 1; y++)
                for (let x = rr.x0; x <= rr.x1 + 1; x++) {
                  const i = (y * (layer.width + 1) + x) * 2;
                  layer.lighting[i] = light;
                  layer.lighting[i + 1] = light;
                }
            })
          }
        >
          Set
        </button>
      </div>
      <div className="op-row">
        <span>Hazard</span>
        <input type="number" min={1} max={99} value={damage} onChange={(e) => setDamage(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} />
        <button className="small" onClick={() => apply('Make hazard', (layer, rr) => cells(rr, (x, y) => layer.behaviors.set(y * layer.width + x, { kind: 'hazard', damage })))}>
          Set
        </button>
      </div>
      <div className="op-row">
        <span>Clear</span>
        <button className="small" disabled={!behaviors} onClick={() => apply('Clear behaviors', (layer, rr) => cells(rr, (x, y) => layer.behaviors.delete(y * layer.width + x)))}>
          Behaviors
        </button>
        <button className="small" disabled={!props} onClick={() => apply('Clear props', (layer, rr) => cells(rr, (x, y) => layer.overlays.delete(y * layer.width + x)))}>
          Props
        </button>
        <button
          className="small"
          disabled={!entities}
          onClick={() => apply('Clear entities', (layer, rr) => void (layer.entities = layer.entities.filter((e) => !(e.x >= rr.x0 * 256 && e.y >= rr.y0 * 256 && e.x < (rr.x1 + 1) * 256 && e.y < (rr.y1 + 1) * 256))))}
        >
          Entities
        </button>
      </div>
      <div className="op-row">
        <span />
        <button className="small" onClick={() => runCommand('edit.copy')}>
          Copy
        </button>
        <button className="small" onClick={() => runCommand('edit.deleteRegion')}>
          Empty all
        </button>
      </div>
    </div>
  );
}
