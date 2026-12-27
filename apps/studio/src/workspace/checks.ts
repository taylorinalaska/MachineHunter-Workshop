/**
 * The open map's checks: it is recompiled shortly after each change, and the
 * issues feed the Problems panel, the status bar and the tool panels.
 */
import { CompileError, type Issue, compileProject, validateProject } from '@mh/core';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { useGame } from '../state/app.ts';
import { useEditor } from '../state/editor.ts';

interface CheckResult {
  issues: Issue[];
  stats: { definitions: number; objects: number; tiles: number; mapBytes: number; lmpBytes: number } | null;
}

const useCheckStore = create<CheckResult>(() => ({ issues: [], stats: null }));

/** Latest compile check of the open map. */
export const useChecks = (): CheckResult => useCheckStore();

/** Recompiles the open map shortly after each change. Mounted once by the builder. */
export function ChecksRunner() {
  const game = useGame();
  const project = useEditor((s) => s.project);
  const revision = useEditor((s) => s.revision);
  const baseLevel = project?.baseLevel;
  const options = useMemo(() => (baseLevel ? { opaqueZeroIndex: game.level(baseLevel).opaqueZeroIndex, knownTypes: game.knownTypes } : {}), [game, baseLevel]);
  useEffect(() => {
    if (!project) return;
    // Compiling is fast but not free; wait for a pause in editing.
    const handle = window.setTimeout(() => {
      try {
        const compiled = compileProject(project, options);
        useCheckStore.setState({ issues: compiled.issues, stats: compiled.stats });
      } catch (error) {
        useCheckStore.setState({ issues: error instanceof CompileError ? error.issues : [...validateProject(project, options), { level: 'error', message: (error as Error).message }], stats: null });
      }
    }, 350);
    return () => window.clearTimeout(handle);
  }, [project, revision, options]);
  return null;
}
