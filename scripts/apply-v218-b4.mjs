#!/usr/bin/env node
/** Merge approved B4 r2 onto the v2.17 product library (never writes the pin). */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeBatches } from './merge-batch-he-en.mjs';
import { overlayBatches } from './lib/overlay-batch.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCK = join(root, 'data/inputs');
const md5 = (buf) => createHash('md5').update(buf).digest('hex');
const must = (p, prefix) => {
  const buf = readFileSync(p);
  const h = md5(buf);
  if (!h.startsWith(prefix)) throw new Error(`REFUSED: ${p} md5 ${h} does not match ${prefix}`);
  console.log(`ok ${h}  ${p}`);
  return JSON.parse(buf);
};

const b4en = must(join(LOCK, 'batch-b4-en-cadb3a609ee49570effd31120713006b.json'), 'cadb3a60');
const b4he = must(join(LOCK, 'batch-b4-he-b47838417e4941b21f8034ef15824a9a.json'), 'b4783841');
const { merged: b4, unmapped } = mergeBatches(b4en, b4he);
console.log(`merged b4-r2: ${b4.drills.length} drills, unmapped labels ${unmapped.length}`);

const library = JSON.parse(readFileSync(join(root, 'data/drills.json'), 'utf8'));
const hiddenDoc = JSON.parse(readFileSync(join(root, 'data/hidden-drills.json'), 'utf8'));
const hiddenIds = new Set((hiddenDoc.hidden || []).map((h) => h.id));
const { library: overlaid, applied } = overlayBatches(library, [b4]);
const shown = new Set((library.drills || []).map((d) => d.id));
for (const d of b4.drills) {
  if (!hiddenIds.has(d.id)) shown.add(d.id);
}
overlaid.drills = overlaid.drills.filter((d) => shown.has(d.id) && !hiddenIds.has(d.id));
hiddenDoc.shownOnly = overlaid.drills.map((d) => d.id);
writeFileSync(join(root, 'data/drills.json'), JSON.stringify(overlaid, null, 2) + '\n');
writeFileSync(join(root, 'data/hidden-drills.json'), JSON.stringify(hiddenDoc, null, 2) + '\n');
console.log(`overlay actions: ${applied.length} (${applied.map((a) => a.action).join(',')})`);
console.log(`wrote drills.json shown=${overlaid.drills.length}; hidden-drills hidden=${hiddenDoc.hidden.length} shownOnly=${hiddenDoc.shownOnly.length}`);
console.log('DONE');
