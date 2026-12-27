/**
 * Copy, cut and paste of map regions, and the prefab library. The clipboard
 * holds a fragment (packages/core authoring/fragment.ts), so a region copied in
 * one tab pastes into any other, a retail level included, in the target map's
 * colors. Prefabs are fragments saved to projects/prefabs, shared by all maps.
 */
import { type Fragment, copyFragment, deserializeFragment, fragmentStats, serializeFragment, slugify } from '@mh/core';
import { create } from 'zustand';
import { api } from '../../engine/game/api.ts';
import { useApp } from '../../state/app.ts';
import { labelNextEdit, useEditor } from '../../state/editor.ts';

export interface Prefab {
  file: string;
  fragment: Fragment;
  modified: number;
}

interface ClipState {
  clip: Fragment | null;
  prefabs: Prefab[];
  loaded: boolean;
}

const CLIP_KEY = 'studio.clipboard';

function loadClip(): Fragment | null {
  try {
    const text = localStorage.getItem(CLIP_KEY);
    return text ? deserializeFragment(text) : null;
  } catch {
    return null;
  }
}

export const useClip = create<ClipState>(() => ({ clip: loadClip(), prefabs: [], loaded: false }));

const toast = (text: string, kind?: 'info' | 'success' | 'error') => useApp.getState().toast(text, kind);
const ed = () => useEditor.getState();

/** The region on the layer in front, or null. */
export function activeRegion() {
  const { region, group, layer, project } = ed();
  if (!region || region.group !== group || region.layer !== layer || !project) return null;
  return region;
}

function regionFragment(name: string): Fragment | null {
  const r = activeRegion();
  const { project, group, layer } = ed();
  if (!r || !project) return null;
  return copyFragment(project, project.groups[group].layers[layer], { x: r.x0, y: r.y0, width: r.x1 - r.x0 + 1, height: r.y1 - r.y0 + 1 }, name);
}

export function copyRegion(): boolean {
  const f = regionFragment('Selection');
  if (!f) {
    toast('Nothing to copy in the region.', 'error');
    return false;
  }
  useClip.setState({ clip: f });
  try {
    localStorage.setItem(CLIP_KEY, serializeFragment(f));
  } catch {
    /* too big to keep across sessions; it stays for this one */
  }
  const s = fragmentStats(f);
  toast(`Copied ${f.width}×${f.height}: ${s.cells} cells, ${s.walls} walls, ${s.entities} entities.`, 'success');
  return true;
}

/** Empty the region: cells, walls inside it, and entities standing in it. */
export function eraseRegion(label = 'Delete region'): void {
  const r = activeRegion();
  if (!r) return;
  labelNextEdit(label);
  ed().edit((p) => {
    const l = p.groups[r.group].layers[r.layer];
    for (let y = r.y0; y <= r.y1; y++)
      for (let x = r.x0; x <= r.x1; x++) {
        const i = y * l.width + x;
        l.cells[i] = 0;
        l.surfaces.delete(i);
        l.behaviors.delete(i);
        l.overlays.delete(i);
      }
    for (const [key, w] of l.walls) if (Math.min(w.x0, w.x1) >= r.x0 && Math.max(w.x0, w.x1) <= r.x1 + 1 && Math.min(w.y0, w.y1) >= r.y0 && Math.max(w.y0, w.y1) <= r.y1 + 1) l.walls.delete(key);
    l.entities = l.entities.filter((e) => {
      const x = e.x / 256;
      const y = e.y / 256;
      return x < r.x0 || y < r.y0 || x >= r.x1 + 1 || y >= r.y1 + 1;
    });
  });
}

export function cutRegion(): void {
  if (copyRegion()) eraseRegion('Cut');
}

/** Pick up a fragment to place with the Region tool: a click places it, R turns it, Esc puts it down. */
export function startStamp(f: Fragment): void {
  ed().setTool('region');
  ed().setStamp(f);
}

export function paste(): void {
  const clip = useClip.getState().clip;
  if (!clip) return toast('The clipboard is empty. Select a region with the Region tool (Y) and copy it.', 'error');
  startStamp(clip);
}

export function selectAll(): void {
  const { project, group, layer } = ed();
  const l = project?.groups[group]?.layers[layer];
  if (!l) return;
  ed().setTool('region');
  ed().setRegion({ group, layer, x0: 0, y0: 0, x1: l.width - 1, y1: l.height - 1 });
}

/* ---------------------------------------------------------------- prefabs */

export async function loadPrefabs(): Promise<void> {
  try {
    const list = await api.prefabs();
    const prefabs: Prefab[] = [];
    for (const p of list) {
      try {
        prefabs.push({ file: p.file, fragment: deserializeFragment(p.text), modified: p.modified });
      } catch {
        /* not a fragment; skip */
      }
    }
    prefabs.sort((a, b) => a.fragment.name.localeCompare(b.fragment.name));
    useClip.setState({ prefabs, loaded: true });
  } catch (error) {
    toast(`Could not load prefabs: ${(error as Error).message}`, 'error');
  }
}

export async function saveRegionAsPrefab(name: string): Promise<void> {
  const clean = name.trim() || 'Prefab';
  const f = regionFragment(clean);
  if (!f) return toast('Nothing to save in the region.', 'error');
  const taken = new Set(useClip.getState().prefabs.map((p) => p.file));
  const base = slugify(clean) || 'prefab';
  let file = `${base}.json`;
  for (let n = 2; taken.has(file); n++) file = `${base}-${n}.json`;
  try {
    await api.savePrefab(file, serializeFragment(f));
    toast(`Saved prefab "${clean}".`, 'success');
    await loadPrefabs();
  } catch (error) {
    toast(`Could not save the prefab: ${(error as Error).message}`, 'error');
  }
}

export async function deletePrefab(p: Prefab): Promise<void> {
  if (!window.confirm(`Delete the prefab "${p.fragment.name}"? This cannot be undone.`)) return;
  try {
    await api.deletePrefab(p.file);
    await loadPrefabs();
  } catch (error) {
    toast(`Could not delete the prefab: ${(error as Error).message}`, 'error');
  }
}
