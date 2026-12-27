/** The library panel: the active tool's options and catalogs. One file per tool group in ./library. */
/** Left-hand panel of the builder: what the active tool places, and its options. */
import { type CellDefinition, MAX_TILES, PATH_BACK_AND_FORTH, PATH_LOOP, PATH_ONCE, PATH_ZONE, ProjectComposer, RETAIL_MAX_TILES, type RampDirection } from '@mh/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RAMP_DIRECTIONS, createModel, fillLight, importProp, pathFollowers, removePath } from '../../engine/map/ops.ts';
import { PROP_CATEGORIES, type PropCategory, type PropThumbs, classifyProp, geometryKey, sharedPropThumbs, usePropThumb } from '../../engine/map/prop-thumbs.ts';
import { imagesToTiles, removeCustomTile } from '../../engine/map/textures.ts';
import { CATEGORY_LABELS, type EntityBase, type EntityCategory, type EntityInfo } from '../../engine/game/gamedata.ts';
import { INTERACTIVE_TABS, TOOLS } from './commands.ts';
import { useApp, useGame } from '../../state/app.ts';
import { useEditor } from '../../state/editor.ts';
import { EntityThumb, Field, NumberInput, TileCanvas } from '../../ui/common.tsx';
import { Icon } from '../../ui/icons.tsx';
import { projectLooks, typeName } from '../../engine/game/looks.ts';
import { CustomTypeDialog, canCustomize, newCustomType } from '../../panels/CustomType.tsx';
import { CustomEffectDialog, particleName } from '../../panels/CustomEffect.tsx';
import { LockSelect } from '../../panels/LockSelect.tsx';
import { CUSTOM_EFFECT_TYPE, type CustomEffect, type CustomType, type DoorStyle } from '@mh/core';
import { EventsPanel } from '../../panels/Events.tsx';
import { WalkButton } from '../../panels/WalkButton.tsx';
import { RegionPanel } from './RegionPanel.tsx';
import { borrowEntity, borrowLevelCell, borrowLevelTile, borrowPlan, entityReady, entitySlots, homeLevel, levelChoices, pruneBorrowed } from '../../engine/map/borrow.ts';
import { useChecks } from '../../workspace/checks.ts';

/* ------------------------------------------------------------ materials */

/** Which level's tiles or props to show: this map's own (when `mine` is given), or any level's. */
import { Materials, WallOptions, FloorOptions, BlockOptions, RampOptions } from './library/materials.tsx';
import { EntityPalette } from './library/entities.tsx';
import { InteractivePanel } from './library/interactive.tsx';
import { PropLibrary } from './library/props.tsx';
import { PathOptions } from './library/paths.tsx';
import { LightOptions } from './library/light.tsx';

export function Library() {
  const tool = useEditor((s) => s.tool);
  const tab = useEditor((s) => s.brush.interactive);
  const base = TOOLS.find((t) => t.id === tool)!;
  const info = tool === 'interactive' ? { ...base, mods: INTERACTIVE_TABS.find((t) => t.id === tab)?.mods } : base;
  return (
    <div className="catalog">
      <header>
        <div className="row">
          <Icon name={info.icon} />
          <h2>{info.label}</h2>
          <span className="kbd right">{info.key}</span>
        </div>
        {info.mods && (
          <div className="mods">
            {info.mods.map(([key, what]) => (
              <span key={key}>
                <span className="kbd">{key}</span> {what}
              </span>
            ))}
          </div>
        )}
      </header>
      <div className="content">
        {tool === 'region' && <RegionPanel />}
        {tool === 'room' && (
          <>
            <WallOptions />
            <FloorOptions />
            <Materials show="both" />
          </>
        )}
        {tool === 'floor' && (
          <>
            <FloorOptions />
            <Materials show="floor" />
          </>
        )}
        {tool === 'wall' && (
          <>
            <WallOptions seeThrough />
            <Materials show="wall" />
          </>
        )}
        {tool === 'block' && (
          <>
            <BlockOptions />
            <Materials show="both" floorLabel="Top" wallLabel="Sides" />
          </>
        )}
        {tool === 'ramp' && (
          <>
            <RampOptions />
            <Materials show="both" floorLabel="Slope" wallLabel="Sides" />
          </>
        )}
        {tool === 'paint' && (
          <>
            <Materials show="both" floorLabel="Flat" wallLabel="Upright" />
          </>
        )}
        {tool === 'entity' && <EntityPalette />}
        {tool === 'path' && <PathOptions />}
        {tool === 'prop' && <PropLibrary />}
        {tool === 'light' && <LightOptions />}
        {tool === 'interactive' && <InteractivePanel />}
        {tool === 'events' && <EventsPanel />}
      </div>
    </div>
  );
}

