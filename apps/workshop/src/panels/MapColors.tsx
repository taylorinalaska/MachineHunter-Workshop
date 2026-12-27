/** The map's own colors: the level's 112 colors, each changed with a color chooser (see core authoring/colors.ts). */
import { LEVEL_COLORS_FIRST, LEVEL_COLORS_LAST, recolorPalette, sourceColor } from '@mh/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../state/app.ts';
import { useEditor } from '../state/editor.ts';
import { Dialog } from '../ui/common.tsx';

type Edit = [number, number, number, number];
const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const INDICES = Array.from({ length: LEVEL_COLORS_LAST - LEVEL_COLORS_FIRST + 1 }, (_, i) => LEVEL_COLORS_FIRST + i);

export function MapColorsDialog({ onClose }: { onClose: () => void }) {
  const game = useGame();
  const project = useEditor((s) => s.project)!;
  const edit = useEditor((s) => s.edit);
  const level = project.baseLevel;
  const r = game.levelRecord(level).resources;
  const themePlt = useMemo(() => game.archive.read(r.plt), [game, r]);
  const brt = useMemo(() => game.archive.read(r.brt), [game, r]);
  const [edits, setEdits] = useState<Edit[]>(project.palette?.colors.map((c) => [...c] as Edit) ?? []);
  const [picking, setPicking] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const colors = useMemo(() => (edits.length ? recolorPalette(themePlt, brt, edits) : null), [themePlt, brt, edits]);

  // The map view shows the colors while they are chosen; Cancel puts the map's own back.
  useEffect(() => {
    game.setPaletteOverride(level, colors);
    useEditor.setState((s) => ({ libraryRevision: s.libraryRevision + 1 }));
  }, [game, level, colors]);
  const close = () => {
    game.setPaletteOverride(level, useEditor.getState().project?.palette ?? null);
    useEditor.setState((s) => ({ libraryRevision: s.libraryRevision + 1 }));
    onClose();
  };

  const colorOf = (i: number): [number, number, number] => {
    const e = edits.find((x) => x[0] === i);
    return e ? [e[1], e[2], e[3]] : sourceColor(themePlt, brt, i);
  };
  const set = (i: number, value: string | null) => {
    const rest = edits.filter((x) => x[0] !== i);
    if (value === null) return setEdits(rest);
    const n = parseInt(value.slice(1), 16);
    setEdits([...rest, [i, (n >> 16) & 255, (n >> 8) & 255, n & 255]]);
  };

  return (
    <Dialog
      title="Map colors"
      width={520}
      onClose={close}
      footer={
        <>
          <button disabled={!edits.length} onClick={() => setEdits([])}>
            Theme colors
          </button>
          <button onClick={close}>Cancel</button>
          <button
            className="primary"
            onClick={() => {
              edit((p) => void (p.palette = colors ? { colors: edits.map((e) => [...e] as Edit), ...colors } : null));
              onClose();
            }}
          >
            Apply
          </button>
        </>
      }
    >
      <div className="color-grid">
        {INDICES.map((i) => {
          const [cr, cg, cb] = colorOf(i);
          const changed = edits.some((x) => x[0] === i);
          return (
            <button
              key={i}
              className={`color-swatch ${changed ? 'changed' : ''}`}
              style={{ background: hex(cr, cg, cb) }}
              title={`Color ${i}${changed ? ' (changed; right-click for the theme color)' : ''}`}
              onClick={() => {
                setPicking(i);
                if (input.current) {
                  input.current.value = hex(cr, cg, cb);
                  input.current.click();
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                set(i, null);
              }}
            />
          );
        })}
      </div>
      <input ref={input} type="color" hidden onChange={(e) => picking !== null && set(picking, e.target.value)} />
    </Dialog>
  );
}
