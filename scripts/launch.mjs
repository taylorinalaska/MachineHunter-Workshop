import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { gameRoot } from '../apps/studio/server/game-root.mjs';
import { checkGame, chooseGameFolder, root, setupGame } from './setup-game.mjs';

try {
  try { checkGame(gameRoot); } catch (error) {
    // A shared game folder (studio.config.json) is set up by the copy it belongs to.
    if (gameRoot !== root) throw error;
    console.log('First-time game setup: select your original Machine Hunter folder.');
    setupGame(chooseGameFolder());
  }
  if (process.argv[2] === 'game') {
    const env = { ...process.env };
    delete env.MH_AUTOSTART_MAP;
    env.MH_SKIP_LAUNCHER = '1';
    const child = spawn(join(gameRoot, 'game/MACHHUNT.EXE'), [], { cwd: join(gameRoot, 'game'), detached: true, stdio: 'ignore', env });
    child.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
    child.unref();
  } else {
    process.argv.push('--open');
    await import('../apps/studio/server/serve.mjs');
  }
} catch (error) { console.error(`\n${error.message}`); process.exitCode = 1; }
