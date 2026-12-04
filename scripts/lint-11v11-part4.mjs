#!/usr/bin/env node
/** Gate: every U13+ 11v11 session's part 4 is a full 11v11 conditioned game on a full pitch. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildSessionV2 } from '../js/generator-v2.js';
import { setTaxonomyData } from '../js/taxonomy.js';
import { isElevenGameDrill } from '../js/drill-ids.js';
import { isFullPitchEleven, isNoSession, setPartTags } from '../js/part-fit.js';
import { combos, loadV2Ctx } from './sweep-v2.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const R = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
setPartTags(R('data/drill-part-tags.json'));

function areaOf(d) {
  const a = d?.areaM || d?.area || {};
  return { length: Number(a.length ?? a.lengthM ?? 0), width: Number(a.width ?? a.widthM ?? 0) };
}

function isFull11Final(d) {
  return !!(d && isElevenGameDrill(d) && isFullPitchEleven(d));
}

function templateErrs(ctx) {
  const shown = new Map((ctx.drillsDoc.drills || []).map((d) => [d.id, d]));
  const errs = [];
  for (const t of (ctx.templatesDoc.templates || ctx.templatesDoc.sessionTemplates || [])) {
    const isPtp = t.structureModel === 'PTP-blocks' || (Array.isArray(t.blocks) && (t.blocks[0]?.id || '').startsWith('P'));
    if (isPtp) continue;
    const parts = t.parts || t.blocks || [];
    const part = parts[3] || parts.find((p) => p.id === 'finalGame');
    if (!part?.drillId) continue;
    const d = shown.get(part.drillId);
    if (!d) continue;
    if (!isFull11Final(d)) errs.push(`${t.id} part 4 ${part.drillId} is not a full-pitch 11v11 game (${JSON.stringify(areaOf(d))} ${d.organisationNumbers?.shape || ''})`);
  }
  return errs;
}

function sweepErrs(ctx) {
  const lib = new Map((ctx.drillsDoc.drills || []).map((d) => [d.id, d]));
  const errs = [];
  let n = 0;
  let plans = 0;
  for (const { req, seed } of combos({ taxonomy: ctx.taxonomy, sample: 4000 })) {
    if (req.ageYears <= 12) continue;
    n++;
    const s = buildSessionV2(req, ctx, { seed });
    if (isNoSession(s) || !(s?.parts || []).length) continue;
    plans++;
    const part = (s.parts || []).find((p) => p.id === 'finalGame') || s.parts?.[3];
    const d = lib.get(part?.drillId);
    if (!isFull11Final(d)) {
      errs.push(`U${req.ageYears} ${req.taxonomySubCategory || req.taxonomyCategory} part 4 ${part?.drillId} not full 11v11`);
      if (errs.length > 30) break;
    }
  }
  return { n, plans, errs };
}

const ctx = loadV2Ctx();
setTaxonomyData(ctx.taxonomy);
const tErrs = templateErrs(ctx);
const sw = sweepErrs(ctx);
console.log(`lint:11v11-part4 templates ${tErrs.length} violations; sweep ${sw.n} U13+ requests, ${sw.plans} plans, ${sw.errs.length} violations`);
for (const e of [...tErrs, ...sw.errs].slice(0, 25)) console.log(e);
if (tErrs.length || sw.errs.length) process.exit(1);
