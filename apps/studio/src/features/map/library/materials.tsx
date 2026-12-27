/** Left-hand panel of the builder: what the active tool places, and its options. */
import { type CellDefinition, MAX_TILES, PATH_BACK_AND_FORTH, PATH_LOOP, PATH_ONCE, PATH_ZONE, ProjectComposer, RETAIL_MAX_TILES, type RampDirection } from '@mh/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RAMP_DIRECTIONS, createModel, fillLight, importProp, pathFollowers, removePath } from '../../../engine/map/ops.ts';
import { PROP_CATEGORIES, type PropCategory, type PropThumbs, classifyProp, geometryKey, sharedPropThumbs, usePropThumb } from '../../../engine/map/prop-thumbs.ts';
import { imagesToTiles, removeCustomTile } from '../../../engine/map/textures.ts';
import { CATEGORY_LABELS, type EntityBase, type EntityCategory, type EntityInfo } from '../../../engine/game/gamedata.ts';
import { INTERACTIVE_TABS, TOOLS } from '../commands.ts';
import { useApp, useGame } from '../../../state/app.ts';
import { useEditor } from '../../../state/editor.ts';
import { EntityThumb, Field, NumberInput, TileCanvas } from '../../../ui/common.tsx';
import { Icon } from '../../../ui/icons.tsx';
import { projectLooks, typeName } from '../../../engine/game/looks.ts';
import { CustomTypeDialog, canCustomize, newCustomType } from '../../../panels/CustomType.tsx';
import { CustomEffectDialog, particleName } from '../../../panels/CustomEffect.tsx';
import { LockSelect } from '../../../panels/LockSelect.tsx';
import { CUSTOM_EFFECT_TYPE, type CustomEffect, type CustomType, type DoorStyle } from '@mh/core';
import { EventsPanel } from '../../../panels/Events.tsx';
import { WalkButton } from '../../../panels/WalkButton.tsx';
import { RegionPanel } from '../RegionPanel.tsx';
import { borrowEntity, borrowLevelCell, borrowLevelTile, borrowPlan, entityReady, entitySlots, homeLevel, levelChoices, pruneBorrowed } from '../../../engine/map/borrow.ts';
import { useChecks } from '../../../workspace/checks.ts';

/* ------------------------------------------------------------ materials */

/** Which level's tiles or props to show: this map's own (when `mine` is given), or any level's. */

export function LevelFrom({ value, onChange, mine }: { value: string; onChange: (level: string) => void; mine?: string }) {
  const game = useGame();
  const base = useEditor((s) => s.project!.baseLevel);
  return (
    <Field label="From">
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {mine && <option value="map">{mine}</option>}
        {levelChoices(game).map((l) => (
          <option key={l.id} value={l.id}>
            {l.title}
            {l.id === base ? ' · theme' : ''}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Adds pictures to the map's tile bank and shows how much room is left. */
export function TextureBank() {
  const game = useGame();
  const project = useEditor((s) => s.project)!;
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  const editLibrary = useEditor((s) => s.editLibrary);
  const toast = useApp((s) => s.toast);
  const { stats } = useChecks();
  useEditor((s) => s.libraryRevision);
  const input = useRef<HTMLInputElement>(null);
  const [dither, setDither] = useState(false);
  const [busy, setBusy] = useState(false);

  // Cut tiles for ramp sides and split floors are made when the map is built; they need slots too.
  const used = Math.max(project.tiles.length, stats?.tiles ?? 0);
  const custom = project.tiles.length - project.baseTileCount;
  const free = MAX_TILES - used;

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const imported = await imagesToTiles([...files], game.level(project.baseLevel).palette, dither);
      const tiles = imported.flatMap((i) => i.tiles);
      if (tiles.length > free) {
        toast(`Those pictures make ${tiles.length} tiles but only ${free} slots are free.`, 'error');
        return;
      }
      const first = project.tiles.length;
      editLibrary((p) => void p.tiles.push(...tiles));
      setBrush({ floorTile: first });
      toast(tiles.length === 1 ? `Added "${imported[0].name}" as tile ${first}.` : `Added ${tiles.length} tiles (${first}–${first + tiles.length - 1}).`, 'success');
    } catch (error) {
      toast(`Could not read that picture: ${(error as Error).message}`, 'error');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const removable = [brush.floorTile, brush.wallTile].find((t) => t >= project.baseTileCount && t < project.tiles.length);
  const remove = (index: number) => {
    if (!window.confirm(`Remove custom tile ${index}? Faces that use it go back to tile 0.`)) return;
    editLibrary((p) => removeCustomTile(p, index));
    const clamp = (t: number) => (t === index ? 0 : t > index ? t - 1 : t);
    setBrush({ floorTile: clamp(brush.floorTile), wallTile: clamp(brush.wallTile) });
  };

  return (
    <div className="texture-bank">
      <div className="row">
        <button className="small" disabled={busy || free <= 0} onClick={() => input.current?.click()} title="Any picture. Sheets in multiples of 64×64 are cut into tiles.">
          <Icon name="import" size={14} /> {busy ? 'Converting…' : 'Import…'}
        </button>
        <label className="check" title="Better for photos, worse for pixel art">
          <input type="checkbox" checked={dither} onChange={(e) => setDither(e.target.checked)} /> Dither
        </label>
        {removable !== undefined && (
          <button className="small icon danger right" onClick={() => remove(removable)} title={`Remove custom tile ${removable}`}>
            <Icon name="trash" size={14} />
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void add(e.target.files)} />
      <div className="slots" title={`The original game holds ${RETAIL_MAX_TILES}; the Workshop runtime holds ${MAX_TILES}.`}>
        <span className="bar">
          <i className={used > MAX_TILES * 0.92 ? 'bad' : ''} style={{ width: `${Math.min(100, (used / MAX_TILES) * 100)}%` }} />
          <b style={{ left: `${(RETAIL_MAX_TILES / MAX_TILES) * 100}%` }} />
        </span>
        <span>
          {used} / {MAX_TILES} tiles{custom > 0 ? ` · ${custom} imported` : ''}
        </span>
      </div>
      {used > RETAIL_MAX_TILES && <p className="hint warn-text">Over {RETAIL_MAX_TILES} tiles: needs the Workshop runtime.</p>}
    </div>
  );
}

export function Materials({ show, floorLabel = 'Floor', wallLabel = 'Wall' }: { show: 'both' | 'floor' | 'wall'; floorLabel?: string; wallLabel?: string }) {
  const game = useGame();
  const project = useEditor((s) => s.project)!;
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  const tool = useEditor((s) => s.tool);
  useEditor((s) => s.libraryRevision);
  const [target, setTarget] = useState<'floor' | 'wall'>(show === 'wall' ? 'wall' : 'floor');
  useEffect(() => {
    if (show !== 'both') setTarget(show);
    else if (tool === 'wall') setTarget('wall');
  }, [show, tool]);
  const level = project.baseLevel;
  const editLibrary = useEditor((s) => s.editLibrary);
  const toast = useApp((s) => s.toast);
  const [from, setFrom] = useState<string>('map');
  const pick = (tile: number) => setBrush(target === 'floor' ? { floorTile: tile } : { wallTile: tile });
  const borrow = (tile: number) => {
    try {
      let index = 0;
      editLibrary((p) => void (index = borrowLevelTile(p, game, from, tile)));
      pick(index);
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  };
  const foreign = from !== 'map' && game.levels.some((l) => l.id === from) ? game.level(from).tiles : null;
  return (
    <>
      <div className="swatches">
        {show !== 'wall' && (
          <div className={`swatch ${target === 'floor' ? 'active' : ''}`} onClick={() => setTarget('floor')}>
            <TileCanvas game={game} level={level} tile={project.tiles[brush.floorTile]} />
            <div>
              {floorLabel}
              <small>tile {brush.floorTile}</small>
            </div>
          </div>
        )}
        {show !== 'floor' && (
          <div className={`swatch ${target === 'wall' ? 'active alt' : ''}`} onClick={() => setTarget('wall')}>
            <TileCanvas game={game} level={level} tile={project.tiles[brush.wallTile]} />
            <div>
              {wallLabel}
              <small>tile {brush.wallTile}</small>
            </div>
          </div>
        )}
      </div>
      <TextureBank />
      <LevelFrom value={from} onChange={setFrom} mine="This map" />
      <div className="tile-grid">
        {foreign
          ? foreign.map((tile, i) => (
              <button key={`${from}${i}`} className="tile" onClick={() => borrow(i)} title={`${from} tile ${i}: add to this map`}>
                <TileCanvas game={game} level={from} tile={tile} />
              </button>
            ))
          : project.tiles.map((tile, i) => (
              <button key={i} className={`tile ${brush.floorTile === i ? 'selected' : ''} ${brush.wallTile === i ? 'selected alt' : ''}`} onClick={() => pick(i)} title={i >= project.baseTileCount ? `Tile ${i} (added)` : `Tile ${i}`}>
                <TileCanvas game={game} level={level} tile={tile} />
                {i >= project.baseTileCount && <span className="badge">new</span>}
              </button>
            ))}
      </div>
    </>
  );
}

export const WALL_HEIGHTS = [
  { value: 0.25, label: '¼' },
  { value: 0.5, label: '½' },
  { value: 1, label: 'Full' },
];

export function WallOptions({ seeThrough = false }: { seeThrough?: boolean }) {
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  return (
    <>
      <Field label="Wall height">
        <div className="segmented">
          {WALL_HEIGHTS.map((h) => (
            <button key={h.value} className={brush.wallHeight === h.value ? 'active' : ''} onClick={() => setBrush({ wallHeight: h.value })}>
              {h.label}
            </button>
          ))}
        </div>
      </Field>
      {seeThrough && (
        <label className="check" style={{ margin: '2px 0 8px' }} title="Color 0 of the tile is transparent: glass, grilles">
          <input type="checkbox" checked={brush.wallSeeThrough} onChange={(e) => setBrush({ wallSeeThrough: e.target.checked })} /> See-through
        </label>
      )}
    </>
  );
}

export function FloorOptions() {
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  return (
    <>
      <label className="check" title="Color 0 of the tile is transparent: grilles, grates">
        <input type="checkbox" checked={brush.floorSeeThrough} onChange={(e) => setBrush({ floorSeeThrough: e.target.checked })} /> See-through
      </label>
      <Field label="Tile turn">
        <div className="row">
          <div className="segmented">
            {[0, 1, 2, 3].map((t) => (
              <button key={t} className={brush.floorTurn === t ? 'active' : ''} onClick={() => setBrush({ floorTurn: t as 0 | 1 | 2 | 3 })}>
                {t * 90}°
              </button>
            ))}
          </div>
        </div>
      </Field>
    </>
  );
}

export const BLOCK_HEIGHTS = [
  { value: 0.25, label: '¼' },
  { value: 0.5, label: '½' },
  { value: 0.75, label: '¾' },
  { value: 1, label: 'Full' },
];

export function BlockOptions() {
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  return (
    <>
      <Field label="Height">
        <div className="segmented">
          {BLOCK_HEIGHTS.map((h) => (
            <button key={h.value} className={brush.blockHeight === h.value ? 'active' : ''} onClick={() => setBrush({ blockHeight: h.value })}>
              {h.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Width">
        <div className="segmented">
          {BLOCK_HEIGHTS.map((w) => (
            <button key={w.value} className={(brush.blockPillar ? brush.blockWidth : 1) === w.value ? 'active' : ''} onClick={() => setBrush({ blockPillar: w.value < 1, blockWidth: w.value })}>
              {w.label}
            </button>
          ))}
        </div>
      </Field>
    </>
  );
}

export function RampOptions() {
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  const labels: Record<RampDirection, string> = { east: 'East →', south: 'South ↓', west: 'West ←', north: 'North ↑' };
  return (
    <>
      <Field label="Rises">
        <div className="row">
          <select value={brush.rampDirection} onChange={(e) => setBrush({ rampDirection: e.target.value as RampDirection })}>
            {RAMP_DIRECTIONS.map((d) => (
              <option key={d} value={d}>
                {labels[d]}
              </option>
            ))}
          </select>
        </div>
      </Field>
      <label className="check" style={{ margin: '4px 0 10px' }}>
        <input type="checkbox" checked={brush.rampSides} onChange={(e) => setBrush({ rampSides: e.target.checked })} />
        Closed sides
      </label>
    </>
  );
}

/* ------------------------------------------------------------- entities */
