// Skybreak Isle's hand-in program (Node 22, standard library only). It copies the static game/ and
// screenshots/ folders from this repository to /output (MAKEFUN_OUTPUT_DIR stands in locally) and
// writes /output/dossier.json with make.fun's buildDossier, the summary of sources the judge reads.
// The game itself needs no build step: game/index.html and its ES modules run as they are.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Write the same bytes on every run: clear the copies this program owns before writing them again.
mkdirSync(out, { recursive: true });
for (const folder of ['game', 'screenshots']) {
  const target = join(out, folder);
  rmSync(target, { recursive: true, force: true });
  if (existsSync(join(here, folder))) cpSync(join(here, folder), target, { recursive: true });
}
mkdirSync(join(out, 'screenshots'), { recursive: true });

// The scorer's own caps for a game entry: a 160 KiB dossier text, at most four screenshots of at
// most 256 KiB each, and a game/ of at most 993 entries and 48 MiB with short paths.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier written: ${join(out, 'dossier.json')}`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(`main.ts: no dossier written: ${error.message}`);
  process.exitCode = 1;
}
