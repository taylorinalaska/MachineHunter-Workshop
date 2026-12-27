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
export const ENTITY_TABS: EntityCategory[] = ['player', 'robot', 'creature', 'human', 'vehicle', 'turret', 'boss', 'pickup', 'objective', 'effect', 'marker', 'decor'];

interface EntityRow {
  e: EntityInfo;
  available: boolean;
  /** The scenery cell it stands on in the retail level, when this row places both. */
  base: EntityBase | null;
  /** True for the plain row of an entity that also has a with-base row. */
  bare: boolean;
}

/** The map's own effects: click to place, double-click or Edit to change. */
export function EffectsList({ designing }: { designing: (effect: CustomEffect | 'new') => void }) {
  const project = useEditor((s) => s.project)!;
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  return (
    <div className="section custom-list" style={{ marginBottom: 10 }}>
      <h3>
        Your effects
        <button className="small right" onClick={() => designing('new')}>
          <Icon name="plus" size={13} /> New effect
        </button>
      </h3>
      <div className="entity-list">
        {project.effects.map((f) => (
          <button key={f.id} className={`entity-row ${brush.effect === f.id ? 'selected' : ''}`} onClick={() => setBrush({ effect: f.id, entityType: CUSTOM_EFFECT_TYPE })} onDoubleClick={() => designing(f)} title="Double-click to edit">
            <Icon name="spark" size={22} />
            <span className="name">
              {f.name}
              <br />
              <small>{f.particles.map((p) => particleName(p.fx)).join(' + ')}</small>
            </span>
            <span className="small ghost edit-link" role="button" onClick={(ev) => (ev.stopPropagation(), designing(f))}>
              Edit
            </span>
          </button>
        ))}
      </div>
      {!project.effects.length && <div className="empty">None yet.</div>}
    </div>
  );
}

export function EntityPalette() {
  const game = useGame();
  const project = useEditor((s) => s.project)!;
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  const [category, setCategory] = useState<EntityCategory | 'all' | 'custom'>('robot');
  const [choosingBase, setChoosingBase] = useState(false);
  const [search, setSearch] = useState('');
  const [customizing, setCustomizing] = useState<CustomType | null>(null);
  const [designing, setDesigning] = useState<CustomEffect | 'new' | null>(null);
  useEditor((s) => s.revision);
  const looks = projectLooks(project);
  const level = project.baseLevel;
  const editLibrary = useEditor((s) => s.editLibrary);
  const [from, setFrom] = useState<string>('map');
  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows: EntityRow[] = [];
    const matching = game.entities
      .filter((e) => (q ? e.name.toLowerCase().includes(q) || typeName(game, project, e.type).toLowerCase().includes(q) || String(e.type) === q : category === 'all' || e.category === category))
      .filter((e) => from === 'map' || game.entityAvailableIn(e.type, from))
      .map((e) => ({ e, available: entityReady(project, game, e.type) }))
      .sort((a, b) => Number(b.available) - Number(a.available) || a.e.type - b.e.type);
    for (const { e, available } of matching) {
      const base = available ? game.entityBase(e.type, level) : null;
      // The complete assembly comes first; the bare sprite stays available for building freely.
      if (base) rows.push({ e, available, base, bare: false });
      rows.push({ e, available, base: null, bare: !!base });
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, category, search, level, from, project.customTypes.length, project.borrowedSprites]);
  // What a new custom enemy can start from: anything that fights and is drawn in this theme.
  const bases = useMemo(() => game.entities.filter((e) => canCustomize(e) && game.entityAvailableIn(e.type, level) && !project.customTypes.some((t) => t.type === e.type)), [game, level, project.customTypes]);
  const customCount = project.customTypes.length + project.effects.length;
  const selected = game.entity(brush.entityType);
  const selectedCustom = project.customTypes.find((t) => t.type === brush.entityType);
  const choose = (e: EntityInfo, withBase = false) => setBrush({ entityType: e.type, entityBehavior: e.behaviors[0]?.selector ?? 0, entityWeapon: 0, entityWithBase: withBase, effect: null });
  // An entity the theme does not draw brings its sprites from a level that does.
  const pick = (e: EntityInfo, withBase = false) => {
    if (entityReady(project, game, e.type)) return choose(e, withBase);
    const source = from !== 'map' ? from : game.entityAvailableIn(e.type, level) ? level : homeLevel(game, e.type);
    if (!source) return choose(e, withBase);
    const plan = borrowPlan(project, game, e.type, source);
    const taken = new Set(plan.filter((p) => p.replaces).map((p) => p.slot));
    const placed = new Set<number>();
    for (const g of project.groups) for (const l of g.layers) for (const x of l.entities) placed.add(x.type);
    const hurt = [...placed].filter((t) => t !== e.type && entitySlots(game, t, level).some((n) => taken.has(n.slot)) && !project.customTypes.some((c) => c.type === t));
    if (hurt.length && !window.confirm(`${e.name} brings its sprites from ${source}. They take the place of the sprites of ${hurt.map((t) => typeName(game, project, t)).join(', ')}, already in this map, which will then look wrong. Use it anyway?`)) return;
    try {
      editLibrary((p) => {
        pruneBorrowed(p, game);
        borrowEntity(p, game, e.type, source);
      });
      choose(e, withBase);
    } catch (error) {
      useApp.getState().toast(`Could not bring its sprites: ${(error as Error).message}`, 'error');
    }
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 8 }}>
        <input className="grow" placeholder="Search entities…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {category !== 'custom' && <LevelFrom value={from} onChange={setFrom} mine="All" />}
      {!search && (
        <div className="tabs">
          <button className={`custom-tab ${category === 'custom' ? 'active' : ''}`} onClick={() => setCategory('custom')} title="Your own enemies and effects">
            <Icon name="plus" size={12} /> Custom{customCount ? ` ${customCount}` : ''}
          </button>
          {ENTITY_TABS.map((c) => (
            <button key={c} className={category === c ? 'active' : ''} onClick={() => setCategory(c)}>
              {CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
      )}
      {designing && <CustomEffectDialog initial={designing === 'new' ? null : designing} onClose={() => setDesigning(null)} />}
      {category === 'custom' && !search ? (
        <>
          <div className="section custom-list" style={{ marginBottom: 10 }}>
            <h3>
              Enemies
              <button className="small right" onClick={() => setChoosingBase(!choosingBase)} disabled={!bases.length}>
                <Icon name="plus" size={13} /> New enemy
              </button>
            </h3>
            {choosingBase && (
              <>
                <div className="dim" style={{ margin: '2px 0 6px' }}>
                  Start from:
                </div>
                <div className="entity-list" style={{ marginBottom: 10 }}>
                  {bases.map((e) => (
                    <button
                      key={e.type}
                      className="entity-row"
                      onClick={() => {
                        setChoosingBase(false);
                        pick(e);
                        setCustomizing(newCustomType(e));
                      }}
                    >
                      <EntityThumb game={game} type={e.type} level={level} looks={looks} />
                      <span className="name">
                        {e.name}
                        <br />
                        <small>{e.descriptor?.maxHealth} HP</small>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="entity-list">
              {project.customTypes.map((t) => {
                const e = game.entity(t.type);
                if (!e) return null;
                return (
                  <button key={t.type} className={`entity-row ${brush.effect === null && brush.entityType === t.type ? 'selected' : ''}`} onClick={() => pick(e)} onDoubleClick={() => setCustomizing(t)} title="Double-click to edit">
                    <EntityThumb game={game} type={t.type} level={level} looks={looks} />
                    <span className="name">
                      {t.name}
                      <br />
                      <small>
                        {e.name} · {t.health ?? e.descriptor?.maxHealth} HP
                      </small>
                    </span>
                    <span className="small ghost edit-link" role="button" onClick={(ev) => (ev.stopPropagation(), setCustomizing(t))}>
                      Edit
                    </span>
                  </button>
                );
              })}
            </div>
            {!project.customTypes.length && !choosingBase && <div className="empty">None yet.</div>}
          </div>
          <EffectsList designing={setDesigning} />
        </>
      ) : (
        <>
          {category === 'effect' && !search && <EffectsList designing={setDesigning} />}
          {selected && canCustomize(selected) && brush.effect === null && (
            <div className="row" style={{ marginBottom: 10 }}>
              <button className="grow" onClick={() => setCustomizing(selectedCustom ?? newCustomType(selected))}>
                {selectedCustom ? `Edit "${selectedCustom.name}"…` : `Customize ${selected.name}…`}
              </button>
            </div>
          )}
      <div className="entity-list">
        {list.map(({ e, available, base, bare }) => {
          const withBase = !!base;
          const isSelected = brush.effect === null && brush.entityType === e.type && (!(base || bare) || brush.entityWithBase === withBase);
          return (
            <button
              key={`${e.type}${withBase ? '+' : ''}`}
              className={`entity-row ${isSelected ? 'selected' : ''} ${available ? '' : 'unavailable'}`}
              onClick={() => pick(e, withBase)}
              title={
                !available
                  ? `${e.name}: its sprites come from ${from !== 'map' ? from : (homeLevel(game, e.type) ?? 'another level')}; picking it brings them into this map`
                  : withBase
                    ? `${e.name} together with the piece of scenery it stands on in ${level} (cell ${base!.definitionId})`
                    : bare
                      ? `${e.name} by itself, for standing on something of your own`
                      : e.name
              }
            >
              <EntityThumb game={game} type={e.type} level={level} looks={looks} />
              <span className="name">
                {typeName(game, project, e.type)}
                {withBase ? ' + stand' : bare ? ' alone' : ''}
                <br />
                <small>
                  type {e.type}
                  {e.descriptor?.maxHealth ? ` · ${e.descriptor.maxHealth} HP` : ''}
                </small>
              </span>
              {!available && <span className="pill warn">{from !== 'map' ? from : (homeLevel(game, e.type) ?? 'other theme')}</span>}
              {withBase && <span className="pill ok">complete</span>}
            </button>
          );
        })}
        {!list.length && <div className="empty">Nothing matches.</div>}
      </div>
        </>
      )}
      {customizing && <CustomTypeDialog initial={customizing} onClose={() => setCustomizing(null)} />}
      {category !== 'custom' && brush.effect === null && selected && selected.behaviors.length > 1 && (
        <div className="section" style={{ marginTop: 12 }}>
          <h3>Placed as</h3>
          <Field label="Behavior">
            <select value={brush.entityBehavior} onChange={(e) => setBrush({ entityBehavior: Number(e.target.value) })}>
              {selected.behaviors.map((b) => (
                <option key={b.selector} value={b.selector}>
                  {b.selector} · used {b.placements}×
                </option>
              ))}
            </select>
          </Field>
          {selected.category === 'robot' && (
            <Field label="Weapon level">
              <select value={brush.entityWeapon} onChange={(e) => setBrush({ entityWeapon: Number(e.target.value) })}>
                <option value={0}>1</option>
                <option value={1}>2</option>
                <option value={2}>3</option>
              </select>
            </Field>
          )}
        </div>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- doors */
