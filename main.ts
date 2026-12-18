// ASTERLOCK — make.fun hand-in entrypoint (Node 22.18+, standard library only).
// Copies the playable static game and real screenshots, then writes the
// official dossier. Local check: MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(source: string, target: string): void {
  mkdirSync(target, { recursive: true });
  cpSync(source, target, { recursive: true });
}

function countFiles(directory: string): number {
  let total = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    total += entry.isDirectory() ? countFiles(path) : 1;
  }
  return total;
}

function handIn(): void {
  mkdirSync(outDir, { recursive: true });
  copyTree(join(repoRoot, 'game'), join(outDir, 'game'));
  const screenshots = join(repoRoot, 'screenshots');
  if (existsSync(screenshots)) copyTree(screenshots, join(outDir, 'screenshots'));
  else mkdirSync(join(outDir, 'screenshots'), { recursive: true });
}

function writeDossier(): number {
  try {
    const text = buildDossier(outDir, caps);
    const path = join(outDir, 'dossier.json');
    writeFileSync(path, text);
    return statSync(path).size;
  } catch (error) {
    if (!(error instanceof DossierError)) throw error;
    console.error(`main.ts: dossier not written: ${error.message}`);
    process.exitCode = 1;
    return -1;
  }
}

handIn();
const dossierBytes = writeDossier();
if (dossierBytes >= 0) {
  const screenshots = readdirSync(join(outDir, 'screenshots')).filter((name) => !name.startsWith('.'));
  console.log(`ASTERLOCK handed in: ${countFiles(join(outDir, 'game'))} game files, ${screenshots.length} screenshot(s), dossier.json ${dossierBytes} bytes.`);
}
