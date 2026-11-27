// Package the playable game and its screenshots for submission, then build
// the dossier from those copies. The grader collects the package from /output.
// To put it in a local folder instead, run this from the repo with Node 22:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyDirectory(name: string): number {
  const source = join(import.meta.dirname, name);
  cpSync(source, join(outputDir, name), { recursive: true });
  return readdirSync(source, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile()).length;
}

mkdirSync(outputDir, { recursive: true });
const gameFiles = copyDirectory('game');

if (existsSync(join(import.meta.dirname, 'screenshots'))) {
  const screenshotFiles = copyDirectory('screenshots');
  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`Copied ${gameFiles + screenshotFiles} files; dossier.json: ${dossier.byteLength} bytes.`);
} else {
  // The dossier builder requires at least one image.
  console.log(`Copied ${gameFiles} files; no dossier written (screenshots/ missing).`);
}
