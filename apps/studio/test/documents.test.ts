/** Several maps open at once: saves and autosaves go to the map they were asked for. */
import { createProject } from '@mh/core';
import { beforeEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  pickSave: vi.fn(),
  writeFile: vi.fn(async (_path: string, _data: Uint8Array) => ({})),
  writeAutosave: vi.fn(async (_target: object, _data: Uint8Array) => ({})),
  deleteAutosave: vi.fn(async (_target: object) => ({})),
}));
vi.mock('../src/engine/game/api.ts', () => ({ api }));
vi.stubGlobal('window', { setTimeout, clearTimeout, confirm: () => true });

const { useApp } = await import('../src/state/app.ts');
const { useEditor } = await import('../src/state/editor.ts');
const { activate, closeTab, loadedMap, mapOf, openMapDocument } = await import('../src/workspace/documents.ts');
const { openMhproject } = await import('@mh/core');

const map = (name: string) => createProject({ name, baseLevel: 'MARS', width: 8, height: 8, tiles: [new Uint8Array(4096)] });
const change = () => useEditor.getState().edit((p) => void (p.author = 'me'));

beforeEach(() => {
  for (const t of [...useApp.getState().tabs]) closeTab(t.id, true);
  vi.clearAllMocks();
});

it('Save As writes the map it was started for, even when another tab came to the front', async () => {
  const a = openMapDocument(map('First'), null);
  const b = openMapDocument(map('Second'), null);
  activate(a);
  change();
  let pick!: (path: string) => void;
  api.pickSave.mockReturnValueOnce(new Promise((done) => (pick = done)));
  const saving = useEditor.getState().save();
  activate(b);
  pick('C:/maps/first.mhproject');
  expect(await saving).toBe(true);
  expect(openMhproject(api.writeFile.mock.calls[0][1]).name).toBe('First');
  expect(mapOf(a)).toMatchObject({ filePath: 'C:/maps/first.mhproject', dirty: false });
  expect(mapOf(b).filePath).toBeNull();
});

it('autosaves a changed map when its tab is left, and keeps maps of one name apart', async () => {
  const a = openMapDocument(map('Same'), null);
  change();
  const b = openMapDocument(map('Same'), null);
  change();
  activate(a);
  await vi.waitFor(() => expect(api.writeAutosave).toHaveBeenCalledTimes(2));
  expect(api.writeAutosave.mock.calls.map((c) => c[0])).toEqual([{ name: 'same' }, { name: 'same-2' }]);
  expect(b).not.toBe(a);
});

it('closing the loaded map from another tab brings the next map in', () => {
  const a = openMapDocument(map('A'), null);
  const b = openMapDocument(map('B'), null);
  useApp.getState().go('mods');
  closeTab(b, true);
  expect(loadedMap()).toBe(a);
  useApp.getState().go('build');
  expect(useApp.getState().active).toBe(a);
  expect(useEditor.getState().project?.name).toBe('A');
});
