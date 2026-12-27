import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/**
 * Where the game install lives: this folder, unless MH_GAME_ROOT or a
 * studio.config.json { "gameRoot": "..." } names another one (to share one
 * install between several copies of the Workshop).
 */
export const gameRoot = (() => {
  if (process.env.MH_GAME_ROOT) return resolve(process.env.MH_GAME_ROOT);
  try {
    const config = JSON.parse(readFileSync(join(repoRoot, 'studio.config.json'), 'utf8'));
    if (config.gameRoot) return resolve(repoRoot, config.gameRoot);
  } catch {
    /* no config */
  }
  return repoRoot;
})();
