/** Region tool options: what is selected, copy/cut/paste, and the prefab library. */
import { fragmentStats } from '@mh/core';
import { useEffect, useState } from 'react';
import { runCommand } from '../../platform/commands.ts';
import { useEditor } from '../../state/editor.ts';
import { Icon } from '../../ui/icons.tsx';
import { FragmentThumb } from './FragmentThumb.tsx';
import { type Prefab, deletePrefab, loadPrefabs, saveRegionAsPrefab, startStamp, useClip } from './clipboard.ts';

function Action({ id, label }: { id: string; label: string }) {
  return (
    <button className="small" onClick={() => runCommand(id)}>
      {label}
    </button>
  );
}

function PrefabRow({ p }: { p: Prefab }) {
  const s = fragmentStats(p.fragment);
  const stamp = useEditor((e) => e.stamp);
  return (
    <div className={`list-row ${stamp === p.fragment ? 'active' : ''}`} onClick={() => startStamp(p.fragment)} title="Click, then click the map to place. R turns it.">
      <FragmentThumb fragment={p.fragment} size={48} />
      <span className="grow">
        {p.fragment.name}
        <br />
        <span className="faint mono">
          {p.fragment.width}×{p.fragment.height} · {p.fragment.level}
          {s.entities ? ` · ${s.entities} entities` : ''}
        </span>
      </span>
      <button
        className="icon ghost small"
        title="Delete prefab"
        onClick={(e) => {
          e.stopPropagation();
          void deletePrefab(p);
        }}
      >
        <Icon name="trash" size={13} />
      </button>
    </div>
  );
}

export function RegionPanel() {
  const region = useEditor((s) => s.region);
  const group = useEditor((s) => s.group);
  const layer = useEditor((s) => s.layer);
  const stamp = useEditor((s) => s.stamp);
  const { clip, prefabs, loaded } = useClip();
  const [name, setName] = useState('');
  const [filter, setFilter] = useState('');
  useEffect(() => {
    if (!loaded) void loadPrefabs();
  }, [loaded]);
  const here = region && region.group === group && region.layer === layer ? region : null;
  const shown = prefabs.filter((p) => !filter || p.fragment.name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <>
      <div className="block">
        <h3>Region</h3>
        {here ? (
          <div className="mono">
            {here.x0},{here.y0} → {here.x1},{here.y1} ({here.x1 - here.x0 + 1}×{here.y1 - here.y0 + 1})
          </div>
        ) : (
          <div className="hint">Drag on the map to select cells.</div>
        )}
        <div className="row wrap" style={{ marginTop: 8 }}>
          <Action id="edit.copy" label="Copy" />
          <Action id="edit.cut" label="Cut" />
          <Action id="edit.paste" label="Paste" />
          <Action id="edit.deleteRegion" label="Delete" />
          <Action id="edit.selectAll" label="All" />
        </div>
        {stamp && (
          <div className="hint" style={{ marginTop: 8 }}>
            Placing "{stamp.name}" ({stamp.width}×{stamp.height}). Click to place, R to turn, Esc to stop.
          </div>
        )}
        {clip && !stamp && (
          <div className="row" style={{ marginTop: 8, gap: 8 }}>
            <FragmentThumb fragment={clip} size={48} />
            <span className="hint">
              Clipboard: {clip.width}×{clip.height} from {clip.level}, {fragmentStats(clip).tiles} tiles.
            </span>
          </div>
        )}
      </div>
      <div className="block">
        <h3>Save as prefab</h3>
        <div className="row">
          <input className="grow" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} disabled={!here} />
          <button
            className="small"
            disabled={!here}
            onClick={() => {
              void saveRegionAsPrefab(name);
              setName('');
            }}
          >
            Save
          </button>
        </div>
      </div>
      <div className="block">
        <h3>
          Prefabs <span className="faint">{prefabs.length}</span>
        </h3>
        <input placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: '100%', marginBottom: 6 }} />
        <div className="plain-list">
          {shown.map((p) => (
            <PrefabRow key={p.file} p={p} />
          ))}
          {loaded && !prefabs.length && <div className="hint">Select a region and save it here to use it in any map.</div>}
        </div>
      </div>
    </>
  );
}
