/** A top-down picture of a fragment: each cell's top tile in its level's colors, walls as lines. */
import { type Fragment, TEXTURE_INDEX_MASK } from '@mh/core';
import { useEffect, useRef } from 'react';
import { useGame } from '../../state/app.ts';

const cache = new WeakMap<Fragment, HTMLCanvasElement>();

function topTile(f: Fragment, i: number): number | null {
  const s = f.surfaces.find(([n]) => n === i)?.[1];
  if (s) {
    if (s.kind === 'floor' || s.kind === 'ramp') return s.tile;
    if (s.kind === 'block') return s.topTile ?? s.floorTile;
    if (s.kind === 'split') return Object.values(s.halves)[0]?.tile ?? null;
  }
  const d = f.definitions[f.cells[i]];
  const c = d?.commands.find((x) => x.texture !== null);
  return c ? c.texture! & TEXTURE_INDEX_MASK : null;
}

export function FragmentThumb({ fragment, size = 56 }: { fragment: Fragment; size?: number }) {
  const game = useGame();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const out = ref.current;
    if (!out) return;
    let pic = cache.get(fragment);
    if (!pic) {
      pic = document.createElement('canvas');
      const cell = Math.max(2, Math.floor(128 / Math.max(fragment.width, fragment.height)));
      pic.width = fragment.width * cell;
      pic.height = fragment.height * cell;
      const g = pic.getContext('2d')!;
      g.imageSmoothingEnabled = true;
      const palette = game.level(fragment.level).palette;
      const tiles = new Map<number, HTMLCanvasElement>();
      const tileCanvas = (t: number) => {
        let c = tiles.get(t);
        if (!c) {
          c = document.createElement('canvas');
          c.width = c.height = 64;
          const rgba = palette.toRgba(fragment.tiles[t] ?? new Uint8Array(4096), null);
          c.getContext('2d')!.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, 64, 64), 0, 0);
          tiles.set(t, c);
        }
        return c;
      };
      for (let i = 0; i < fragment.width * fragment.height; i++) {
        const t = topTile(fragment, i);
        if (t === null || !fragment.tiles[t]) continue;
        g.drawImage(tileCanvas(t), (i % fragment.width) * cell, Math.floor(i / fragment.width) * cell, cell, cell);
      }
      g.strokeStyle = '#ffb347';
      g.lineWidth = Math.max(1, cell / 6);
      g.beginPath();
      for (const w of fragment.walls) {
        g.moveTo(w.x0 * cell, w.y0 * cell);
        g.lineTo(w.x1 * cell, w.y1 * cell);
      }
      g.stroke();
      g.fillStyle = '#6fb7ff';
      for (const e of fragment.entities) g.fillRect((e.x / 256) * cell - 2, (e.y / 256) * cell - 2, 4, 4);
      cache.set(fragment, pic);
    }
    out.width = out.height = size;
    const g = out.getContext('2d')!;
    g.fillStyle = '#12161b';
    g.fillRect(0, 0, size, size);
    const scale = Math.min(size / pic.width, size / pic.height);
    const w = pic.width * scale;
    const h = pic.height * scale;
    g.drawImage(pic, (size - w) / 2, (size - h) / 2, w, h);
  }, [fragment, game, size]);
  return <canvas ref={ref} className="fragment-thumb" style={{ width: size, height: size }} />;
}
