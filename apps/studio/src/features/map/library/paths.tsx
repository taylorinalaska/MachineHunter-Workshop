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

export const PATH_MODES = [
  { value: PATH_BACK_AND_FORTH, label: 'Back and forth' },
  { value: PATH_LOOP, label: 'Loop' },
  // Retail mode 0. Tried in the game with a robot, a person and a tank: none of them moves, so it is
  // only listed for paths that already use it (retail maps opened for editing).
  { value: PATH_ONCE, label: 'Stay at the first point' },
  { value: PATH_ZONE, label: 'Wander in a zone' },
];

/** The four things the engine does with a path, whatever raw mode number a retail map used. */
const pathMode = (word0: number): number => (word0 === PATH_ONCE || word0 === PATH_BACK_AND_FORTH || word0 === PATH_ZONE ? word0 : PATH_LOOP);

export function PathOptions() {
  const game = useGame();
  const project = useEditor((s) => s.project)!;
  const group = useEditor((s) => s.group);
  const selectedPath = useEditor((s) => s.selectedPath);
  const setSelectedPath = useEditor((s) => s.setSelectedPath);
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  const edit = useEditor((s) => s.edit);
  const setActive = useEditor((s) => s.setActive);
  useEditor((s) => s.revision);
  const path = project.paths.find((p) => p.id === selectedPath) ?? null;
  const followers = path ? pathFollowers(project, path.id) : [];
  const here = project.paths.filter((p) => p.group === group);
  const mode = path ? pathMode(path.word0) : brush.pathMode;

  const setMode = (next: number) => {
    setBrush({ pathMode: next });
    if (!path) return;
    edit((p) => {
      const target = p.paths.find((x) => x.id === path.id)!;
      // A zone is three corner points, a route any number of stops: one cannot become the other.
      if ((next === PATH_ZONE) !== (pathMode(target.word0) === PATH_ZONE)) target.points = [];
      target.word0 = next;
      // Followers switch to the behavior that goes with the new kind of path.
      for (const e of pathFollowers(p, target.id)) {
        const habit = game.pathBehavior(e.type, next === PATH_ZONE ? 'zone' : 'route');
        if (habit) e.behavior = habit.behavior;
      }
    });
  };

  return (
    <>
      <Field label="Type">
        <select value={mode} onChange={(e) => setMode(Number(e.target.value))}>
          {PATH_MODES.filter((m) => m.value !== PATH_ONCE || mode === PATH_ONCE).map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </Field>
      {path ? (
        <div className="section">
          <h3>
            Path {path.id}
            <button className="small ghost" onClick={() => setSelectedPath(null)} title="Stop editing this path (Esc)">
              Done
            </button>
          </h3>
          <p className="hint" style={{ marginBottom: 8 }}>
            {mode === PATH_ZONE ? (path.points.length === 3 ? 'Drag to move the zone.' : 'Drag a rectangle for the zone.') : `${path.points.length} point${path.points.length === 1 ? '' : 's'}`}
          </p>
          {path.points.length > 0 && (
            <div className="row" style={{ marginBottom: 8 }}>
              <WalkButton pathId={path.id} />
            </div>
          )}
          {followers.map((e) => (
            <div key={e.id} className="overlay-row">
              <EntityThumb game={game} type={e.type} level={project.baseLevel} size={26} />
              <span className="grow">
                {game.entity(e.type)?.name ?? `Type ${e.type}`}
              </span>
              <button className="small ghost icon" title="Take it off this path" onClick={() => edit((p) => void (pathFollowers(p, path.id).find((x) => x.id === e.id)!.pathId = null))}>
                <Icon name="close" size={13} />
              </button>
            </div>
          ))}
          {!followers.length && <p className="hint">No followers. Shift+click an entity to add one.</p>}
          <button
            className="small danger"
            style={{ marginTop: 8 }}
            onClick={() => {
              edit((p) => removePath(p, path.id));
              setSelectedPath(null);
            }}
          >
            <Icon name="trash" size={14} /> Delete path
          </button>
        </div>
      ) : (
        <p className="hint" style={{ marginBottom: 10 }}>
          Click an entity to start.
        </p>
      )}
      {here.length > 0 && (
        <div className="section">
          <h3>Paths</h3>
          <div className="entity-list">
            {here.map((p) => {
              const who = pathFollowers(project, p.id);
              return (
                <button
                  key={p.id}
                  className={`entity-row ${p.id === selectedPath ? 'selected' : ''}`}
                  style={{ gridTemplateColumns: '1fr auto' }}
                  onClick={() => {
                    setActive(p.group, Math.max(0, p.layer));
                    setSelectedPath(p.id);
                  }}
                >
                  <span className="name">
                    Path {p.id} · {PATH_MODES.find((m) => m.value === pathMode(p.word0))!.label.toLowerCase()}
                    <br />
                    <small>
                      {p.points.length} points · layer {p.layer + 1} · {who.length ? who.map((e) => game.entity(e.type)?.name ?? e.type).join(', ') : 'no followers'}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- light */
