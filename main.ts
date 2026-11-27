// EMBERLINE's hand-in program. Node 22 runs this file directly as TypeScript
// (`node main.ts`): no build step, no dependencies beyond the standard library
// and the vendored dossier helper below.
//
// The grader mounts its collection point at /output; MAKEFUN_OUTPUT_DIR lets us
// point somewhere writable while testing locally, e.g.:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });

// The playable game, as-is: index.html, its scripts and the vendored three.js build.
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });

// The four cover/scoop/drop/touchdown renders that sell the game at a glance.
cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

// Caps mirror the bounty's reference gate (reference/gate.json) exactly, so a
// failure here is a failure there too, not a surprise at scoring time.
const dossierBytes = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossierBytes);

const shotCount = readdirSync(join(outDir, 'screenshots')).length;
console.log(`dossier.json: ${dossierBytes.length} bytes, ${shotCount} screenshots copied to ${outDir}`);
