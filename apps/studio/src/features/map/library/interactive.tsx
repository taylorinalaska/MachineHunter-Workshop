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
import { Materials } from './materials.tsx';
export function DoorOptions() {
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  useEditor((s) => s.revision);
  return (
    <>
      <Field label="Opens">
        <LockSelect value={brush.doorLock} onChange={(doorLock) => setBrush({ doorLock })} />
      </Field>
      <Field label="Motion">
        <select value={brush.doorStyle} onChange={(e) => setBrush({ doorStyle: e.target.value as DoorStyle })}>
          <option value="rise">Rising</option>
          <option value="slide">Sliding</option>
          <option value="sink">Sinking</option>
        </select>
      </Field>
      <Field label="Walk through">
        <select value={brush.doorFacing} onChange={(e) => setBrush({ doorFacing: e.target.value as 'ns' | 'ew' })}>
          <option value="ns">North–south</option>
          <option value="ew">East–west</option>
        </select>
      </Field>
      <Materials show="wall" wallLabel="Door" />
    </>
  );
}

/* ----------------------------------------------------------- breakables */

/** How tough a breakable is: retail levels use 1 up to 60. */
export const TOUGHNESS = [
  { value: 1, label: 'One shot' },
  { value: 10, label: 'Weak' },
  { value: 30, label: 'Normal' },
  { value: 60, label: 'Tough' },
];

/** The destruction effects known by sight; the rest go by number. */
export const EFFECT_NAMES: Record<number, string> = { 8: 'Rubble', 26: 'Big explosion (hurts)' };

export function EffectSelect({ value, onChange }: { value: number; onChange: (effect: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {Array.from({ length: 32 }, (_, i) => i)
        .sort((a, b) => Number(!(a in EFFECT_NAMES)) - Number(!(b in EFFECT_NAMES)) || a - b)
        .map((i) => (
          <option key={i} value={i}>
            {EFFECT_NAMES[i] ?? `Effect ${i}`}
          </option>
        ))}
    </select>
  );
}

export function BreakableOptions() {
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  return (
    <>
      <Field label="Toughness">
        <select value={brush.breakToughness} onChange={(e) => setBrush({ breakToughness: Number(e.target.value) })}>
          {TOUGHNESS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
          {!TOUGHNESS.some((t) => t.value === brush.breakToughness) && <option value={brush.breakToughness}>{brush.breakToughness}</option>}
        </select>
      </Field>
      <Field label="Effect">
        <EffectSelect value={brush.breakEffect} onChange={(breakEffect) => setBrush({ breakEffect })} />
      </Field>
      <Field label="Becomes">
        <select value={brush.breakResult} onChange={(e) => setBrush({ breakResult: e.target.value as 'floor' | 'broken' })}>
          <option value="broken">Broken version</option>
          <option value="floor">Rubble floor</option>
        </select>
      </Field>
      {brush.breakResult === 'broken' ? <Materials show="wall" wallLabel="Broken" /> : <Materials show="floor" floorLabel="Rubble" />}
    </>
  );
}

/* ---------------------------------------------------------------- hazard */

export function HazardOptions() {
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  return (
    <Field label="Damage">
      <NumberInput value={brush.hazardDamage} min={1} max={254} onChange={(hazardDamage) => setBrush({ hazardDamage })} />
    </Field>
  );
}

/* ----------------------------------------------------------- interactive */

export function InteractivePanel() {
  const tab = useEditor((s) => s.brush.interactive);
  const setBrush = useEditor((s) => s.setBrush);
  return (
    <>
      <div className="tabs">
        {INTERACTIVE_TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setBrush({ interactive: t.id })} title={t.key ? `${t.label} (${t.key})` : t.label}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'doors' && <DoorOptions />}
      {tab === 'breakables' && <BreakableOptions />}
      {tab === 'hazard' && <HazardOptions />}
    </>
  );
}

/* ---------------------------------------------------------------- props */
