#!/usr/bin/env node
/**
 * lint:glossary — flag banned forms from hebrew-glossary.json in the product
 * and in batch files. Exit 1 if any remain in display fields.
 *
 * titlesOnly forms are flagged only in name / title / topic-principle labels.
 * Matcher input is excluded by the field-type allowlist MATCHER_INPUT_KEYS
 * (aliases, synonyms, patterns, keywords, match, regex, tokens, terms,
 * parserRules, reason) so coaches who type old forms still get a match.
 * This lint reports those excluded hits and does not fail on them.
 * PARSER_JSON / PARSER_JS are outside the lint corpus for the same reason.
 * Spots left on the manual list (display leftovers) still fail the gate.
 *
 *   node scripts/lint-glossary.mjs [--quiet]
 */
import { readFileSync, existsSync } from 'node:fs';
import {
  loadBanned, gatherProductAndBatches, walkStrings, collectHits, DEFERRED,
  pathIsMatcherInput, MATCHER_INPUT_KEYS, PARSER_JSON, ROOT,
} from './lib/glossary.mjs';
import { resolve } from 'node:path';

const quiet = process.argv.includes('--quiet');
const banned = loadBanned();
const hits = [];
const matcherHits = [];

for (const entry of gatherProductAndBatches()) {
  if (!existsSync(entry.path)) {
    console.error(`missing ${entry.path}`);
    continue;
  }
  const doc = JSON.parse(readFileSync(entry.path, 'utf8'));
  const acc = [];
  walkStrings(doc, entry.file.split('/').pop(), acc, { skipKeys: false });
  for (const { path, text } of acc) {
    const matcher = pathIsMatcherInput(path);
    for (const h of collectHits(text, path, banned)) {
      const rec = { ...h, area: entry.area, file: entry.file, path };
      if (matcher) matcherHits.push(rec);
      else hits.push(rec);
    }
  }
}

function summarize(list) {
  const byForm = new Map();
  for (const h of list) byForm.set(h.form, (byForm.get(h.form) || 0) + 1);
  return byForm;
}

const byForm = summarize(hits);
const product = hits.filter((h) => !String(h.area).startsWith('batch'));
const batches = hits.filter((h) => String(h.area).startsWith('batch'));
const matcherByForm = summarize(matcherHits);
const matcherPaths = new Set(matcherHits.map((h) => `${h.file}::${h.path}`));

if (!quiet) {
  console.log(`lint:glossary: ${hits.length} hits · ${byForm.size} forms · product ${product.length} · batches ${batches.length}`);
  console.log(`  deferred (skipped): ${DEFERRED.map((d) => d.label).join('; ')}`);
  const forms = [...byForm.entries()].sort((a, b) => b[1] - a[1]);
  for (const [form, n] of forms) {
    console.log(`  ${form}: ${n}`);
    for (const h of hits.filter((x) => x.form === form).slice(0, 8)) {
      const ex = (h.excerpt || '').replace(/\s+/g, ' ');
      console.log(`    ${h.file} :: ${h.path}: ${ex}`);
    }
    const extra = hits.filter((x) => x.form === form).length - 8;
    if (extra > 0) console.log(`    … ${extra} more`);
  }
  if (!hits.length) console.log('no banned forms in display fields.');
  console.log(`  matcher-input (excluded by field-type allowlist ${MATCHER_INPUT_KEYS.join(', ')}): ${matcherHits.length} form-hits in ${matcherPaths.size} fields`);
  const mforms = [...matcherByForm.entries()].sort((a, b) => b[1] - a[1]);
  for (const [form, n] of mforms) {
    const unique = new Set(matcherHits.filter((x) => x.form === form).map((x) => `${x.file}::${x.path}`));
    console.log(`    ${form}: ${n} (${unique.size} fields)`);
    for (const h of matcherHits.filter((x) => x.form === form).slice(0, 4)) {
      const ex = (h.excerpt || '').replace(/\s+/g, ' ');
      console.log(`      ${h.file} :: ${h.path}: ${ex}`);
    }
  }
  if (PARSER_JSON.length) {
    console.log(`  also outside lint corpus (parser files, not scanned): ${PARSER_JSON.map((f) => resolve(ROOT, f)).join(', ')}`);
  }
} else {
  console.log(`lint:glossary: ${hits.length} hits · ${byForm.size} forms · product ${product.length} · batches ${batches.length} · matcher-input excluded ${matcherHits.length}`);
}

if (hits.length) process.exit(1);
