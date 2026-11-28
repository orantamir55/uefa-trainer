#!/usr/bin/env node
/**
 * Overlay one or more merged batches onto a library JSON (never 1e).
 *   node scripts/overlay-merged-batch.mjs --base PATH --batch PATH [--batch PATH ...] --out PATH
 * Does not pin, import, or write the live 1e file.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { overlayBatches } from './lib/overlay-batch.mjs';

function optAll(args, name) {
  const out = [];
  for (let i = 0; i < args.length; i++) if (args[i] === name && args[i + 1]) out.push(resolve(args[++i]));
  return out;
}
function opt(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? resolve(args[i + 1]) : null;
}

const args = process.argv.slice(2);
const basePath = opt(args, '--base');
const outPath = opt(args, '--out');
const batchPaths = optAll(args, '--batch');
if (!basePath || !outPath || !batchPaths.length) {
  console.error('usage: node scripts/overlay-merged-batch.mjs --base PATH --batch PATH [--batch PATH] --out PATH');
  process.exit(2);
}
const base = JSON.parse(readFileSync(basePath, 'utf8'));
const batches = batchPaths.map((p) => JSON.parse(readFileSync(p, 'utf8')));
const { library, applied } = overlayBatches(base, batches);
writeFileSync(outPath, `${JSON.stringify(library)}\n`);
const added = applied.filter((a) => a.action === 'add').length;
const replaced = applied.filter((a) => a.action === 'replace-fields').length;
const diagrams = applied.filter((a) => a.action === 'diagram-override').length;
console.log(`overlay-merged-batch: wrote ${outPath} · drills ${library.drills.length} · added ${added} · fields-replaced ${replaced} · diagram overrides ${diagrams}`);
