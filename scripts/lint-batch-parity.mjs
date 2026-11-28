#!/usr/bin/env node
/**
 * Blocking gate: every field of every drill in a merged batch must equal the
 * value in the built STANDALONE (window.__INLINE_DATA__.drills), after the
 * same glossary transforms. Flattening of `numbers.*` / `library.*` is allowed
 * because that is how a batch drill is stored in the library.
 *
 * Hidden drills are not in the standalone shown set; they must still match the
 * pinned library, and must be listed in data/hidden-drills.json.
 *
 *   node scripts/lint-batch-parity.mjs --standalone PATH --batch PATH [--batch PATH] [--pinned PATH] [--hidden PATH]
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { applyToString, isTitleField } from './lib/glossary.mjs';
import { flattenMergedDrill, loadedValue, sameJson, walkFieldPaths } from './lib/overlay-batch.mjs';

function opt(args, name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 ? resolve(args[i + 1]) : fallback;
}
function optAll(args, name) {
  const out = [];
  for (let i = 0; i < args.length; i++) if (args[i] === name && args[i + 1]) out.push(resolve(args[++i]));
  return out;
}

export function applyGlossaryValue(value, path) {
  if (typeof value === 'string') return applyToString(value, { path, isTitle: isTitleField(path) }).text;
  if (Array.isArray(value)) return value.map((v, i) => applyGlossaryValue(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = applyGlossaryValue(v, path ? `${path}.${k}` : k);
    return out;
  }
  return value;
}

export function extractInlineData(html) {
  const s = String(html);
  const needle = 'window.__INLINE_DATA__';
  const at = s.indexOf(needle);
  if (at < 0) throw new Error('standalone has no window.__INLINE_DATA__');
  const start = s.indexOf('{', at);
  if (start < 0) throw new Error('standalone __INLINE_DATA__ has no object');
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return JSON.parse(s.slice(start, i + 1));
    }
  }
  throw new Error('standalone __INLINE_DATA__ is unterminated');
}

export function compareBatchToLoaded(mergedDrill, loaded, { glossary = true } = {}) {
  const diffs = [];
  const expected = flattenMergedDrill(mergedDrill);
  const fields = walkFieldPaths(mergedDrill);
  for (const [path, raw] of fields) {
    const want = glossary ? applyGlossaryValue(raw, path) : raw;
    const got = loadedValue(loaded, path);
    if (!sameJson(want, got)) {
      diffs.push({
        path,
        expected: want,
        loaded: got,
      });
    }
  }
  return diffs;
}

function main() {
  const args = process.argv.slice(2);
  const stPath = opt(args, '--standalone', resolve('/workspace/soccer-trainer-v2/dist/standalone.html'));
  const pinPath = opt(args, '--pinned', resolve('/workspace/soccer-trainer-v2/data/session_framework.pinned.json'));
  const hidPath = opt(args, '--hidden', resolve('/workspace/soccer-trainer-v2/data/hidden-drills.json'));
  const batchPaths = optAll(args, '--batch');
  if (!batchPaths.length) {
    console.error('usage: node scripts/lint-batch-parity.mjs --standalone FILE --batch FILE [--batch FILE] [--pinned FILE]');
    process.exit(2);
  }
  const html = readFileSync(stPath, 'utf8');
  const inline = extractInlineData(html);
  const shown = {};
  const drillsDoc = inline.drills || {};
  for (const d of drillsDoc.drills || drillsDoc || []) if (d && d.id) shown[d.id] = d;
  const pinned = existsSync(pinPath) ? JSON.parse(readFileSync(pinPath, 'utf8')) : { drills: [] };
  const pinBy = Object.fromEntries((pinned.drills || []).map((d) => [d.id, d]));
  const hiddenIds = new Set();
  if (existsSync(hidPath)) {
    const h = JSON.parse(readFileSync(hidPath, 'utf8'));
    for (const x of h.hidden || []) if (x?.id) hiddenIds.add(x.id);
  }

  // Later batches win: a later drills[] entry or diagramOverride replaces the earlier expected value.
  const laterDrill = {};
  const batchDocs = batchPaths.map((bp) => ({ path: bp, label: bp.split('/').pop(), doc: JSON.parse(readFileSync(bp, 'utf8')) }));
  for (const b of batchDocs) {
    for (const d of b.doc.drills || []) if (d?.id) laterDrill[d.id] = { ...(laterDrill[d.id] || {}), ...d };
    for (const [id, ov] of Object.entries(b.doc.diagramOverrides || {})) {
      laterDrill[id] = { ...(laterDrill[id] || {}), diagram: (ov && ov.diagram) || ov };
    }
  }
  const failures = [];
  let checked = 0;
  for (const { label, doc: batch } of batchDocs) {
    for (const raw of batch.drills || []) {
      checked++;
      const later = laterDrill[raw.id];
      const d = later ? { ...raw, ...later } : raw;
      const inShown = shown[d.id];
      if (inShown) {
        const diffs = compareBatchToLoaded(d, inShown);
        for (const x of diffs) failures.push({ batch: label, id: d.id, where: 'standalone', ...x });
      } else if (hiddenIds.has(d.id) && pinBy[d.id]) {
        const diffs = compareBatchToLoaded(d, pinBy[d.id]);
        for (const x of diffs) failures.push({ batch: label, id: d.id, where: 'pinned (hidden from standalone)', ...x });
      } else {
        failures.push({
          batch: label,
          id: d.id,
          where: 'standalone',
          path: '(drill)',
          expected: 'present in standalone or hidden+pinned',
          loaded: hiddenIds.has(d.id) ? 'hidden but missing from pinned' : 'absent from standalone and not hidden',
        });
      }
    }
  }

  const brief = (v) => {
    const s = typeof v === 'string' ? v : JSON.stringify(v);
    return String(s ?? '').replace(/\s+/g, ' ').slice(0, 160);
  };
  if (failures.length) {
    console.log(`lint:batch-parity: FAIL ${failures.length} field diffs · ${checked} drills · standalone ${stPath}`);
    for (const f of failures.slice(0, 40)) {
      console.log(`  ✖ ${f.batch} ${f.id} ${f.path} (${f.where})`);
      console.log(`      expected: ${brief(f.expected)}`);
      console.log(`      loaded:   ${brief(f.loaded)}`);
    }
    if (failures.length > 40) console.log(`  … ${failures.length - 40} more`);
    process.exit(1);
  }
  console.log(`lint:batch-parity: OK ${checked} drills · 0 diffs · standalone ${stPath}`);
}

if (process.argv[1] && process.argv[1].endsWith('lint-batch-parity.mjs')) main();
