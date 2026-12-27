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

export function LightOptions() {
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  const edit = useEditor((s) => s.edit);
  const group = useEditor((s) => s.group);
  const layer = useEditor((s) => s.layer);
  return (
    <>
      <Field label="Brightness">
        <div className="row">
          <input className="grow" type="range" min={0} max={31} value={brush.lightLevel} title="0 black · 22 true color · 31 overlit" onChange={(e) => setBrush({ lightLevel: Number(e.target.value) })} />
          <span className="mono" style={{ width: 22, textAlign: 'right' }}>
            {brush.lightLevel}
          </span>
        </div>
      </Field>
      <Field label="Size">
        <div className="row">
          <input className="grow" type="range" min={1} max={10} step={0.5} value={brush.lightRadius} onChange={(e) => setBrush({ lightRadius: Number(e.target.value) })} />
          <span className="mono" style={{ width: 22, textAlign: 'right' }}>
            {brush.lightRadius}
          </span>
        </div>
      </Field>
      <button onClick={() => edit((p) => fillLight(p.groups[group].layers[layer], brush.lightLevel))} title="Set the whole layer to this brightness">
        Fill layer
      </button>
    </>
  );
}

/* --------------------------------------------------------------- panel */

