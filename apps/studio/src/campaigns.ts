/**
 * Campaigns: maps (and cutscene videos) played in order, chosen in the game
 * under START GAME → CUSTOM. A campaign is installed as a folder,
 * mods/workshop/campaigns/<folder>/, holding its built maps, its videos and
 * campaign.json, which lists them in order and remembers where each came
 * from so the campaign can be edited and rebuilt.
 */
import { CompileError, buildMhproject, modManifest, openMhproject, slugify } from '@mh/core';
import { WORKSHOP_MOD_ID, compileOptions, fileName } from './actions.ts';
import { type CampaignFile, api } from './engine/game/api.ts';

export interface CampaignStep {
  kind: 'map' | 'video';
  /** Where it comes from: a map file, or a video picked this session. */
  source: string;
  /** The file already in the campaign folder, for a step kept from before. */
  installed?: string;
}

export interface CampaignDraft {
  name: string;
  /** The installed folder being edited, or null for a new campaign. */
  folder: string | null;
  steps: CampaignStep[];
}

export function draftFrom(folder: string, file: CampaignFile): CampaignDraft {
  return {
    name: file.name,
    folder,
    steps: file.steps.map((s) => ('map' in s ? { kind: 'map' as const, source: s.source ?? '', installed: s.map } : { kind: 'video' as const, source: s.source ?? '', installed: s.video })),
  };
}

/**
 * Build every map of a campaign and write it into the game. Maps are rebuilt
 * from their files; a video is copied when it was picked this session, and
 * otherwise kept from the folder. Returns the folder.
 */
export async function installCampaign(draft: CampaignDraft, previous: CampaignFile | null): Promise<string> {
  const folder = draft.folder ?? (slugify(draft.name) || 'campaign');
  const steps: CampaignFile['steps'] = [];
  await api.writeModFile(WORKSHOP_MOD_ID, 'mod.json', modManifest({ id: WORKSHOP_MOD_ID, name: 'Workshop maps', version: '1.0.0', description: 'Maps installed from the Machine Hunter Workshop.' }));
  const kept = new Set<string>();
  for (const [i, step] of draft.steps.entries()) {
    const n = String(i + 1).padStart(2, '0');
    const base = slugify(fileName(step.source).replace(/\.[^.]+$/, '')) || step.kind;
    if (step.kind === 'map') {
      const project = openMhproject(await api.readFile(step.source));
      let built;
      try {
        built = buildMhproject(project, { ...compileOptions(project), requirePlayable: true });
      } catch (error) {
        const why = error instanceof CompileError ? error.issues.filter((x) => x.level === 'error').map((x) => x.message).join(' ') : (error as Error).message;
        throw new Error(`"${project.name}" is not playable yet: ${why}`);
      }
      const file = `${n}-${base}.mhproject`;
      await api.writeModFile(WORKSHOP_MOD_ID, `campaigns/${folder}/${file}`, built.bytes);
      steps.push({ map: file, source: step.source });
      kept.add(file);
    } else {
      const file = `${n}-${base}.mp4`;
      try {
        await api.copyVideo(WORKSHOP_MOD_ID, `campaigns/${folder}/${file}`, step.source);
      } catch (error) {
        // Picked in an earlier session: keep the copy already installed.
        if (!step.installed) throw error;
        if (step.installed !== file) throw new Error(`Add the video "${fileName(step.source)}" again to move it in the campaign.`);
      }
      steps.push({ video: file, source: step.source });
      kept.add(file);
    }
  }
  const campaign: CampaignFile = { format: 1, name: draft.name.trim() || 'Campaign', steps };
  await api.writeModFile(WORKSHOP_MOD_ID, `campaigns/${folder}/campaign.json`, JSON.stringify(campaign, null, 2));
  // Files of the earlier version no step uses any more.
  for (const s of previous?.steps ?? []) {
    const file = 'map' in s ? s.map : s.video;
    if (!kept.has(file)) await api.deleteModFile(WORKSHOP_MOD_ID, `campaigns/${folder}/${file}`).catch(() => undefined);
  }
  return folder;
}
