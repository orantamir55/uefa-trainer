#!/usr/bin/env node
/**
 * validate-scaling: for every drill WITH a `scaling` field, every N in [minPlayers..maxPlayers] × gk 0..2 must
 * allocate (scripts/allocate.mjs) with 0 waiting and an exact sum; otherwise the (drill, N, gk) is flagged.
 * Optional while the professor's library has no scaling yet (drills without it are skipped and counted).
 *   node scripts/validate-scaling.mjs [library.json] [--strict]   (--strict: impossible combos are errors)
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allocate } from './allocate.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export function validateScaling(drills, { strict = false } = {}) {
  const errors = []; const flags = []; let checked = 0; let skipped = 0;
  for (const d of drills) {
    if (!d?.scaling) { skipped += 1; continue; }
    const lo = Math.max(1, Number(d.minPlayers) || 4); const hi = Math.max(lo, Number(d.maxPlayers) || 26);
    for (let N = lo; N <= hi; N++) for (let gk = 0; gk <= 2; gk++) {
      checked += 1;
      const a = allocate(d, N, gk);
      if (!a) { (strict ? errors : flags).push(`${d.id}: N=${N} gk=${gk} cannot be allocated`); continue; }
      const sum = a.units.reduce((s, u) => s + u.attack + u.defense + u.neutrals + u.gk + (u.targets || 0), 0);
      if (a.waiting !== 0) errors.push(`${d.id}: N=${N} gk=${gk} leaves ${a.waiting} waiting`);
      if (sum !== N) errors.push(`${d.id}: N=${N} gk=${gk} allocates ${sum} players`);
      const r = d.scaling.ratio?.attackMinusDefense;
      if (r != null && !d.scaling.stations && a.units.some((u) => u.attack - u.defense !== r)) errors.push(`${d.id}: N=${N} gk=${gk} breaks attackMinusDefense=${r}`);
    }
  }
  return { errors, flags, checked, skipped };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--')) || resolve(ROOT, 'data/session_framework.pinned.json');
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const drills = Array.isArray(doc) ? doc : (doc.drills || doc.library?.drills || []);
  const r = validateScaling(drills, { strict: args.includes('--strict') });
  console.log(`validate-scaling: ${drills.length - r.skipped} drills with scaling (${r.skipped} without — optional for now) · ${r.checked} (N, gk) combos · errors ${r.errors.length} · flagged ${r.flags.length}`);
  for (const e of r.errors.slice(0, 30)) console.log(`   ✖ ${e}`);
  for (const f of r.flags.slice(0, 15)) console.log(`   ⚑ ${f}`);
  process.exitCode = r.errors.length ? 1 : 0;
}
