#!/usr/bin/env node
/**
 * Pin the professor's library for builds: data/session_framework.pinned.json (+ .meta.json).
 * The live file (/workspace/uefa-framework/session_framework.json) is copied ONLY when the copy
 * passes validate:v2 with 0 errors; otherwise the previous (last valid) pinned snapshot stays.
 *   node scripts/pin-framework.mjs          check live, pin if valid
 *   node scripts/pin-framework.mjs --from F pin a specific valid file (e.g. a backup)
 */
import { readFileSync, writeFileSync, existsSync, statSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateDocument } from './validate-schema-v2.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const LIVE_FRAMEWORK = '/workspace/uefa-framework/session_framework.json';
export const PINNED_FRAMEWORK = resolve(ROOT, 'data/session_framework.pinned.json');
export const PINNED_META = resolve(ROOT, 'data/session_framework.pinned.meta.json');

function israelTime(d) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'medium' }).format(d) + ' Asia/Jerusalem';
}

function main() {
  const args = process.argv.slice(2);
  const fi = args.indexOf('--from');
  const src = fi >= 0 ? resolve(args[fi + 1]) : LIVE_FRAMEWORK;
  const schema = JSON.parse(readFileSync(resolve(ROOT, 'docs/schema-v2/session-v2.schema.json'), 'utf8'));
  const raw = readFileSync(src); // one read: validate exactly the bytes we pin
  const mtime = statSync(src).mtime;
  let errors; let warnings = [];
  try { const r = validateDocument(JSON.parse(raw), schema); errors = r.errors; warnings = r.warnings; } catch (e) { errors = [`parse: ${e.message}`]; }
  // pin only a clean 0 errors / 0 warnings library
  if (!errors.length && warnings.length) errors = warnings.map((w) => `warning: ${w}`);
  const sha = createHash('sha256').update(raw).digest('hex');
  if (errors.length) {
    const prev = existsSync(PINNED_META) ? JSON.parse(readFileSync(PINNED_META, 'utf8')) : null;
    console.log(`LIVE FAIL ${src} (${errors.length} errors, e.g. ${errors[0]}) — keeping pinned snapshot ${prev ? `${prev.sourceMtimeIsrael} sha ${prev.sha256.slice(0, 12)}` : '(none!)'}`);
    process.exitCode = prev ? 0 : 1;
    return;
  }
  writeFileSync(PINNED_FRAMEWORK, raw);
  const meta = {
    _note: 'Last professor library version that passed validate:v2 with 0 errors and 0 warnings. Builds/imports use THIS file, never the live one directly.',
    sourcePath: src,
    sourceMtime: mtime.toISOString(),
    sourceMtimeIsrael: israelTime(mtime),
    pinnedAt: new Date().toISOString(),
    pinnedAtIsrael: israelTime(new Date()),
    sha256: sha,
    validateV2: { errors: 0, warnings: 0 },
  };
  writeFileSync(PINNED_META, JSON.stringify(meta, null, 2) + '\n');
  console.log(`PINNED ${src} · mtime ${meta.sourceMtimeIsrael} · sha ${sha.slice(0, 12)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
