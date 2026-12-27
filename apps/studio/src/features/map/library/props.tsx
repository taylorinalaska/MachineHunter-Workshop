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
import { LevelFrom } from './materials.tsx';
export function PropThumb({ thumbs, def, selected, onClick, title, badge }: { thumbs: PropThumbs; def: CellDefinition; selected: boolean; onClick: () => void; title: string; badge?: string }) {
  const url = usePropThumb(thumbs, def);
  return (
    <button className={`prop ${selected ? 'selected' : ''}`} onClick={onClick} title={title}>
      {url && <img src={url} alt="" draggable={false} />}
      {badge && <span className="badge">{badge}</span>}
    </button>
  );
}

interface PropEntry {
  id: number;
  def: CellDefinition;
  category: PropCategory;
  height: number;
  /** How many cells of the retail level use this shape. */
  uses: number;
}

export function PropLibrary() {
  const game = useGame();
  const project = useEditor((s) => s.project)!;
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  const editLibrary = useEditor((s) => s.editLibrary);
  const setEditingModel = useEditor((s) => s.setEditingModel);
  const libraryRevision = useEditor((s) => s.libraryRevision);
  const [source, setSource] = useState<'retail' | 'project' | 'models'>(project.models.length ? 'models' : 'retail');
  const [category, setCategory] = useState<PropCategory>('block');
  const base = project.baseLevel;
  const [level, setLevel] = useState<string>(base);

  // Props built in the Workshop are compiled the way the map compiler does it, so their thumbnails show baked textures.
  const composer = useMemo(
    () => (project.models.length ? new ProjectComposer(project, { preview: true, opaqueZeroIndex: game.level(base).opaqueZeroIndex }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project, libraryRevision, game, base],
  );
  const definitions = composer?.definitions ?? project.definitions;
  const thumbs = sharedPropThumbs(base, game.level(base).palette, composer?.tiles ?? project.tiles);
  // Another level's cells are drawn with its own tiles and colors.
  const retailThumbs = level === base ? thumbs : sharedPropThumbs(level, game.level(level).palette, game.level(level).tiles);

  // Distinct shapes of the theme level's own cells, most used first.
  const retail = useMemo(() => {
    const map = game.levelMap(level);
    const uses = new Uint32Array(map.definitions.length);
    for (const g of map.groups) for (const l of g.layers) for (const word of l.cells) uses[word & 0x7ff]++;
    const byShape = new Map<string, PropEntry>();
    map.definitions.forEach((def, id) => {
      if (!id || !def.commands.length) return;
      const key = geometryKey(def);
      const existing = byShape.get(key);
      if (existing) existing.uses += uses[id];
      else byShape.set(key, { id, def, uses: uses[id], ...classifyProp(def) });
    });
    return [...byShape.values()].sort((a, b) => b.uses - a.uses || a.id - b.id);
  }, [game, level]);

  const modelIds = new Set(project.models.map((m) => m.definitionId));
  const mine = definitions.map((def, id) => ({ id, def, uses: 0, ...classifyProp(def) })).filter((e) => e.id > 0 && e.def.commands.length && !modelIds.has(e.id));

  const all = source === 'project' ? mine : retail;
  const counts: Record<PropCategory, number> = { floor: 0, wall: 0, block: 0, ramp: 0, special: 0 };
  for (const e of all) counts[e.category]++;
  const list = all.filter((e) => e.category === category);

  const pickRetail = (id: number, def: CellDefinition) => {
    const existing = project.definitionSources.indexOf(`${level} #${id}`);
    if (existing > 0) return setBrush({ prop: existing });
    let added = 0;
    editLibrary((p) => void (added = importProp(p, level, id, level === base ? def : borrowLevelCell(p, game, level, def))));
    setBrush({ prop: added });
  };

  const newModel = () => {
    let id = -1;
    let definition = 0;
    editLibrary((p) => {
      const model = createModel(p, brush.wallTile);
      id = model.id;
      definition = model.definitionId;
    });
    setBrush({ prop: definition });
    setEditingModel(id);
  };

  return (
    <>
      <button className="new-prop" onClick={newModel}>
        <Icon name="cube" size={16} /> New prop
      </button>
      <Field label="Place">
        <div className="segmented">
          <button className={brush.propMode === 'over' ? 'active' : ''} onClick={() => setBrush({ propMode: 'over' })} title="Stand it on what is already in the cell">
            On top
          </button>
          <button className={brush.propMode === 'replace' ? 'active' : ''} onClick={() => setBrush({ propMode: 'replace' })} title="Replace everything in the cell, floor included">
            Replace
          </button>
        </div>
      </Field>
      <div className="tabs" style={{ marginTop: 6 }}>
        <button className={`custom-tab ${source === 'models' ? 'active' : ''}`} onClick={() => setSource('models')}>
          Custom{project.models.length ? <small>{project.models.length}</small> : null}
        </button>
        <button className={source === 'retail' ? 'active' : ''} onClick={() => setSource('retail')}>
          Game <small>{retail.length}</small>
        </button>
        <button className={source === 'project' ? 'active' : ''} onClick={() => setSource('project')}>
          In this map <small>{mine.length}</small>
        </button>
      </div>

      {source === 'models' ? (
        <>
          <div className="prop-grid">
            <button className="prop add" onClick={newModel} title="Build a new prop">
              <Icon name="plus" size={22} />
            </button>
            {project.models.map((m) => (
              <div key={m.id} style={{ position: 'relative' }}>
                <PropThumb thumbs={thumbs} def={definitions[m.definitionId]} selected={brush.prop === m.definitionId} title={`${m.name} · ${definitions[m.definitionId].commands.length} faces`} onClick={() => setBrush({ prop: m.definitionId })} />
                <span className="prop" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'none', border: 0 }}>
                  <span className="edit" style={{ pointerEvents: 'auto' }} role="button" onClick={() => setEditingModel(m.id)}>
                    Edit
                  </span>
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          {source === 'retail' && <LevelFrom value={level} onChange={setLevel} />}
          <div className="tabs">
            {PROP_CATEGORIES.map((c) => (
              <button key={c.id} className={category === c.id ? 'active' : ''} disabled={!counts[c.id]} onClick={() => setCategory(c.id)} title={c.hint}>
                {c.label} <small>{counts[c.id]}</small>
              </button>
            ))}
          </div>
          <div className="prop-grid">
            {list.slice(0, 400).map(({ id, def, height, uses }) => (
              <PropThumb
                key={`${source}${level}${id}`}
                thumbs={source === 'retail' ? retailThumbs : thumbs}
                def={def}
                selected={source === 'project' ? brush.prop === id : project.definitionSources[brush.prop] === `${level} #${id}`}
                title={`${source === 'project' ? (project.definitionSources[id] ?? `Prop ${id}`) : `${level} cell ${id}`}${height > 0.03 ? ` · ${height.toFixed(2)} cells tall` : ''}${uses ? ` · used ${uses}× in ${level}` : ''}`}
                badge={source === 'retail' && uses > 1 ? `${uses}×` : undefined}
                onClick={() => (source === 'project' ? setBrush({ prop: id }) : pickRetail(id, def))}
              />
            ))}
          </div>
          {!list.length && <div className="empty">None.</div>}
        </>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- paths */
