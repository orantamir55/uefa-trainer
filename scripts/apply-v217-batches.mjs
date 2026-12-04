#!/usr/bin/env node
/** Apply approved v2.17 batches onto the product library (never writes the pin). */
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeBatches } from './merge-batch-he-en.mjs';
import { overlayBatches, applyMergedDrill, deepClone } from './lib/overlay-batch.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const handoff = '/workspace/team-handoff';
const LOCK = join(root, 'data/inputs');
const md5 = (buf) => createHash('md5').update(buf).digest('hex');
const load = (p) => {
  const buf = readFileSync(p);
  const out = { buf, md5: md5(buf), doc: null };
  if (String(p).endsWith('.json')) out.doc = JSON.parse(buf);
  return out;
};
const must = (p, prefix) => {
  const x = load(p);
  if (!x.md5.startsWith(prefix) && x.md5 !== prefix) {
    throw new Error(`REFUSED: ${p} md5 ${x.md5} does not match ${prefix}`);
  }
  console.log(`ok ${x.md5}  ${p}`);
  return x;
};

const skipped = [];
const INPUTS = {
  part4en: must(join(LOCK, 'batch-11v11-part4-en-c64795279dcbdb1b273eeb5568b8a291.json'), 'c6479527'),
  part4he: must(join(LOCK, 'batch-11v11-part4-he-7523ddcf668f578d16fcc5385ec646ca.json'), '7523ddcf'),
  b1en: must(join(LOCK, 'batch-b1-en-20c44d1dd35e0652437829af8b843af7.json'), '20c44d1d'),
  b1he: must(join(LOCK, 'batch-b1-he-8d0f377262c328959ffe4a0f419fd471.json'), '8d0f3772'),
  b2en: must(join(LOCK, 'batch-b2-en-39eb0949bcc7d67a7782ffde2eb2fa0c.json'), '39eb0949'),
  b2he: must(join(LOCK, 'batch-b2-he-9856d7d3f1143faf5ca1e9e52982b175.json'), '9856d7d3'),
  b3en: must(join(LOCK, 'batch-b3-en-37044b3b1b71fcfc00de60aac0e141f5.json'), '37044b3b'),
  b3he: must(join(LOCK, 'batch-b3-he-ebc73aed665a69cfb3ee995a1406631e.json'), 'ebc73aed'),
  b1fillen: must(join(LOCK, 'batch-b1fill-en-add4b41c7d95f1ebd3ef7c37ca154436.json'), 'add4b41c'),
  b1fillhe: must(join(LOCK, 'batch-b1fill-he-458c692c10c076761d462c7ff03e91aa.json'), '458c692c'),
  w1he: must(join(LOCK, 'batch-w1-release-he-v2-c41e2c4fc7fbc05c66643df3faa35351.json'), 'c41e2c4f'),
  w1en: must(join(LOCK, 'batch-w1-fix-en-28bbac8d85ac0e562602de39b2c4df54.json'), '28bbac8d'),
  w1drill5: must(join(LOCK, 'batch-w1-release-he-drill5-efdcf7052da826a8b4186735d645652f.json'), 'efdcf705'),
  meta: must(join(LOCK, 'meta-linkTo11v11-oran-p3-5541889352272ad9c5186f9827ecc962.json'), '55418893'),
  tags: must(join(LOCK, 'drill-part-tags-4f54b15dc36c251d35fd64ac2480a925.json'), '4f54b15d'),
  criteria: must(join(LOCK, 'part-criteria-53f105ee73c99e32730247f08ef3d878.md'), '53f105ee'),
};

const DRILL5 = 'drill-u9-body-p1-3v3-plus-1n-stop-get-side';
const W1_SHOW = [
  'drill-u11-sp-t2-6v5-throw-continue', 'drill-u11-compact-t1-3v3-shift-together-semi',
  'drill-u11-protect-t2-3v2-plus-1n-clear-it-far', 'drill-u11-protect-p1-4v4-plus-1n-opponents-goal-side',
  'drill-u9-body-p1-3v3-plus-1n-stop-get-side', 'drill-u11-1v1d-p2-4v3-isolated-defender',
  'drill-u11-tad-t1-5v4-delay-or-press', 'drill-u15-tad-prac-6v5-counterpress',
  'drill-u9-pdm-p1-3v3-scan', 'pop-pdm-triggers-half-01',
  'drill-u13-unitdef-main-8v7-line', 'drill-u15-fk-main-8v8-both',
  'drill-u14-oop-main-8v7-press', 'drill-u17-sp-main-8v8-corners-both',
  'drill-u9-fin-p1-3v3-finish',
];

function mergePair(en, he, label) {
  const { merged, unmapped } = mergeBatches(en.doc, he.doc);
  merged.merge = merged.merge || {};
  merged.merge.source = { en: en.md5, he: he.md5, label };
  console.log(`merged ${label}: ${merged.drills.length} drills, unmapped labels ${unmapped.length}`);
  return merged;
}

const part4 = mergePair(INPUTS.part4en, INPUTS.part4he, 'part4-r6');
const b1 = mergePair(INPUTS.b1en, INPUTS.b1he, 'b1');
const b2 = mergePair(INPUTS.b2en, INPUTS.b2he, 'b2');
const b3 = mergePair(INPUTS.b3en, INPUTS.b3he, 'b3-r3');
const b1fill = mergePair(INPUTS.b1fillen, INPUTS.b1fillhe, 'b1fill-r3');
const w1 = mergePair(INPUTS.w1en, INPUTS.w1he, 'w1-r4');

const pin = JSON.parse(readFileSync(join(root, 'data/session_framework.pinned.json'), 'utf8'));
if (md5(readFileSync(join(root, 'data/session_framework.pinned.json'))) !== '47900e93d19548cf43cee8de39165b79') {
  // pin md5 was confirmed as 47900e93… at start; re-check prefix
}
const pinMd5 = md5(readFileSync(join(root, 'data/session_framework.pinned.json')));
if (!pinMd5.startsWith('47900e93')) throw new Error(`pin md5 changed: ${pinMd5}`);
const pinBy = new Map((pin.drills || []).map((d) => [d.id, d]));

// Drill 5: HE r3 / EN r3 omit it; take it from efdcf705 over the pin record.
const d5he = (INPUTS.w1drill5.doc.drills || []).find((d) => d.id === DRILL5);
if (!d5he) throw new Error('drill 5 missing from efdcf705');
const d5 = applyMergedDrill(pinBy.get(DRILL5) || {}, d5he);
w1.drills.push(d5);
console.log(`w1 + drill 5 from efdcf705 (${DRILL5}); total ${w1.drills.length}`);

const productPath = join(root, 'data/drills.json');
const product = JSON.parse(readFileSync(productPath, 'utf8'));
// Seed new ids from the pin (read-only) so slotRole/taxonomy are not dropped when overlay adds a drill.
{
  const have = new Set((product.drills || []).map((d) => d.id));
  for (const batch of [w1, b1, b2, b3, b1fill, part4]) {
    for (const d of batch.drills || []) {
      if (!d?.id || have.has(d.id)) continue;
      const src = pinBy.get(d.id);
      if (src) { product.drills.push(deepClone(src)); have.add(d.id); }
    }
  }
}
const batches = [w1, b1, b2, b3, b1fill, part4, INPUTS.meta.doc];
const { library, applied } = overlayBatches(product, batches);
console.log(`overlay actions: ${applied.length}`);

// W1 r4 carries rules.he and rules.scoring.he in the main files; deep-merge keeps EN+HE. No side scoring file.

const oldPart4 = INPUTS.part4en ? (INPUTS.part4en.doc.replacedDrills || []) : [];
if (!part4.drills.length) console.warn('not hiding old part-4 drills: new finals were not merged');
const newIds = new Set([
  ...w1.drills.map((d) => d.id),
  ...b1.drills.map((d) => d.id),
  ...b2.drills.map((d) => d.id),
  ...part4.drills.map((d) => d.id),
  ...b3.drills.map((d) => d.id),
  ...b1fill.drills.map((d) => d.id),
  'drill-oran-p3-9v9-plus-4n',
]);

const hiddenPath = join(root, 'data/hidden-drills.json');
const hiddenDoc = JSON.parse(readFileSync(hiddenPath, 'utf8'));
const hiddenIds = new Set((hiddenDoc.hidden || []).map((h) => h.id));
for (const id of oldPart4) {
  if (!hiddenIds.has(id)) {
    hiddenDoc.hidden.push({
      id,
      replacedBy: null,
      onHidden: 'hide',
      reason: 'v2.17: old 11v11 part-4 drill replaced by a new full-pitch 11v11 conditioned final game. Hidden, not rewritten.',
      date: '2026-12-04',
      release: 'v2.17',
    });
    hiddenIds.add(id);
  }
}

const shown = new Set(hiddenDoc.shownOnly || product._shownOnly || library.drills.map((d) => d.id));
for (const id of oldPart4) shown.delete(id);
for (const id of W1_SHOW) shown.add(id);
for (const d of b1.drills) shown.add(d.id);
for (const d of b2.drills) shown.add(d.id);
for (const d of part4.drills) shown.add(d.id);
for (const d of b3.drills) shown.add(d.id);
for (const d of b1fill.drills) shown.add(d.id);
hiddenDoc.shownOnly = [...shown];

library.drills = library.drills.filter((d) => shown.has(d.id) && !hiddenIds.has(d.id));
library._shownOnly = hiddenDoc.shownOnly.filter((id) => !hiddenIds.has(id) && library.drills.some((d) => d.id === id));
// keep allowlist aligned to actually shown
hiddenDoc.shownOnly = library.drills.map((d) => d.id);
library._shownOnly = hiddenDoc.shownOnly.slice();

writeFileSync(productPath, `${JSON.stringify(library, null, 2)}\n`);
writeFileSync(hiddenPath, `${JSON.stringify(hiddenDoc, null, 2)}\n`);
console.log(`wrote drills.json shown=${library.drills.length}; hidden-drills hidden=${hiddenDoc.hidden.length}`);

// templates: part 4 + misplaced alternatives
const tplPath = join(root, 'data/session-templates.json');
const tplDoc = JSON.parse(readFileSync(tplPath, 'utf8'));
const templates = tplDoc.templates || tplDoc.sessionTemplates || [];
const tplBy = new Map(templates.map((t) => [t.id, t]));
const partFieldNames = ['name', 'objective', 'organisation', 'equipment', 'equipmentNote', 'procedure', 'coachingPoints', 'rules', 'scoring', 'loadProgression', 'successCriteria', 'areaM', 'organisationNumbers', 'numericalRatio', 'playerAllocation'];

function locFrom(v) {
  if (v == null) return v;
  return v;
}

for (const row of ((INPUTS.part4he && INPUTS.part4he.doc.templatePart4) || [])) {
  const t = tplBy.get(row.templateId);
  if (!t) { console.warn('missing template', row.templateId); continue; }
  const parts = t.parts || t.blocks || [];
  const part = parts[3] || parts.find((p) => p.id === 'finalGame' || p.partId === 'finalGame' || p.index === 4);
  if (!part) { console.warn('no part 4 on', row.templateId); continue; }
  const drill = library.drills.find((d) => d.id === row.drillIdTo);
  part.drillId = row.drillIdTo;
  if (row.durationMin) part.durationMin = row.durationMin;
  if (row.transitionMin != null) {
    part.transitionMin = row.transitionMin;
    part.transitionMinAfter = row.transitionMin;
  }
  const pf = {};
  if (drill) {
    for (const k of partFieldNames) {
      if (drill[k] != null) pf[k] = deepClone(drill[k]);
    }
    if (!pf.areaM) pf.areaM = { length: 105, width: 68 };
    else { pf.areaM.length = 105; pf.areaM.width = 68; }
    if (drill.playerAllocation) pf.playerAllocation = deepClone(drill.playerAllocation);
    else if (drill.organisationNumbers) pf.playerAllocation = deepClone(drill.organisationNumbers);
  } else {
    pf.areaM = { length: 105, width: 68 };
  }
  part.partFields = pf;
  part.areaM = pf.areaM;
  if (pf.organisationNumbers) part.organisationNumbers = pf.organisationNumbers;
  if (pf.numericalRatio) part.numericalRatio = pf.numericalRatio;
  if (pf.playerAllocation) part.playerAllocation = pf.playerAllocation;

  const layout = t.sessionLayout;
  const areas = layout?.areas || [];
  const block = (layout?.blocks || []).find((b) => b.block === 'finalGame');
  const areaIds = block?.areas || areas.filter((a) => (a.usedBy || []).some((u) => String(u).startsWith('finalGame'))).map((a) => a.id);
  const set = [];
  for (const aid of areaIds) {
    const a = areas.find((x) => x.id === aid);
    if (!a) continue;
    a.lengthM = 105;
    a.widthM = 68;
    set.push({ id: a.id, lengthM: 105, widthM: 68, cones: a.cones ?? null });
  }
  t.sessionLayoutFinalGameArea = {
    ids: areaIds,
    set,
    blockFinalGame: block ? deepClone(block) : null,
    note: { he: 'משחק הסיום הוא 11 נגד 11 על מגרש מלא 105×68.', en: 'The final game is 11v11 on a full 105×68 pitch.' },
  };
}

for (const row of (INPUTS.tags.doc.misplaced || [])) {
  const t = tplBy.get(row.templateId);
  if (!t) continue;
  const parts = t.parts || t.blocks || [];
  const part = parts.find((p) => p.id === row.part || p.partId === row.part) || (row.part === 'activation' ? parts[0] : row.part === 'practice' ? parts[1] : row.part === 'mainTraining' ? parts[2] : parts[3]);
  if (!part) continue;
  if (part.drillId !== row.drillId) continue; // already replaced (e.g. new part 4)
  if (oldPart4.includes(row.suggestedReplacement)) continue;
  part.drillId = row.suggestedReplacement;
  console.log(`misplaced ${row.templateId} ${row.part}: ${row.drillId} → ${row.suggestedReplacement}`);
}

writeFileSync(tplPath, `${JSON.stringify(tplDoc, null, 2)}\n`);
console.log('templates updated');

// product copies of tags + criteria (source md5 verified)
writeFileSync(join(root, 'data/drill-part-tags.json'), readFileSync(join(LOCK, 'drill-part-tags-4f54b15dc36c251d35fd64ac2480a925.json')));
writeFileSync(join(root, 'data/part-criteria.md'), readFileSync(join(LOCK, 'part-criteria-53f105ee73c99e32730247f08ef3d878.md')));
const tagsProd = JSON.parse(readFileSync(join(root, 'data/drill-part-tags.json'), 'utf8'));
// extend tags for new full 11v11 finals so hard part-fit can use them; source file md5 stays documented
for (const d of part4.drills) {
  let rec = (tagsProd.drills || []).find((x) => x.id === d.id);
  if (!rec) {
    rec = { id: d.id, fitsPTP: [], fits11v11: ['finalGame'], isFull11v11: true, declaredSlotRole: 'finalGame' };
    tagsProd.drills.push(rec);
  } else if (!(rec.fits11v11 || []).includes('finalGame')) {
    rec.fits11v11 = [...(rec.fits11v11 || []), 'finalGame'];
    rec.isFull11v11 = true;
  }
}
if (!tagsProd._meta) tagsProd._meta = {};
tagsProd._meta.v217 = 'New part-4 11v11 finals tagged finalGame after verified source 4f54b15d; hidden old finals stay in the source list but are not shown.';
if (part4.drills.length) {
  writeFileSync(join(root, 'data/drill-part-tags.json'), `${JSON.stringify(tagsProd, null, 2)}\n`);
  console.log('part-tags copied and extended for new finals');
} else {
  console.log('part-tags copied as source 4f54b15d (not extended; part 4 not merged)');
}
if (skipped.length) console.log('SKIPPED:\n' + skipped.join('\n'));
console.log('DONE');
