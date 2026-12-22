// main.ts — Sunpetal Speedway's entry point for the make.fun grader.
// The game is the static site under game/ (open game/index.html in desktop
// Chrome; no build step, no network). This program copies game/ and
// screenshots/ into the output directory, then writes dossier.json
// describing them, within the competition's caps.
// Node 22 TypeScript, standard library only.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });

for (const part of ['game', 'screenshots']) {
  const from = join(here, part);
  if (existsSync(from)) {
    cpSync(from, join(outDir, part), { recursive: true });
  }
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
});

writeFileSync(join(outDir, 'dossier.json'), dossier);
const shotCount = existsSync(join(outDir, 'screenshots'))
  ? readdirSync(join(outDir, 'screenshots')).filter((name) => !name.startsWith('.')).length
  : 0;
console.log(
  `Sunpetal Speedway handed in: dossier.json written to ${join(outDir, 'dossier.json')} ` +
  `(${dossier.length} bytes, ${shotCount} screenshots)`,
);
