#!/usr/bin/env node
/** Gate: every template part and every generated session part is filled only from drills tagged for that part. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildSessionV2 } from '../js/generator-v2.js';
import { setTaxonomyData } from '../js/taxonomy.js';
import { setPartTags, drillFitsPart, isNoSession } from '../js/part-fit.js';
import { combos, loadV2Ctx, topicsOf } from './sweep-v2.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const R = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

const tags = R('data/drill-part-tags.json');
setPartTags(tags);

function templateViolations({ drillsDoc, templatesDoc }) {
  const shown = new Map((drillsDoc.drills || []).map((d) => [d.id, d]));
  const templates = templatesDoc.templates || templatesDoc.sessionTemplates || [];
  const errs = [];
  for (const t of templates) {
    const youth = (t.structureModel === 'PTP-blocks') || (t.formatId === 'ptp') || /ptp|u9|u10|u11|u12/i.test(t.id || '');
    const isPtp = t.structureModel === 'PTP-blocks' || (Array.isArray(t.blocks) && (t.blocks[0]?.id || '').startsWith('P'));
    const parts = isPtp ? (t.blocks || t.parts || []) : (t.parts || t.blocks || []);
    const youthFlag = isPtp;
    parts.forEach((part, i) => {
      const slot = part.id || part.partId || (youthFlag ? ['P1','P2','T1','T2','T3','P3','P4'][i] : ['activation','practice','mainTraining','finalGame'][i]);
      const id = part.drillId;
      if (!id) return;
      const d = shown.get(id);
      if (!d) return; // hidden / not shown: the generator will not use it
      if (!drillFitsPart(d, slot, { youth: youthFlag })) {
        errs.push(`${t.id} ${slot} ${id} is not tagged for that part`);
      }
    });
  }
  return errs;
}

function uncoveredTopicAges({ drillsDoc, templatesDoc, taxonomy }) {
  const ages = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
  const topics = [];
  for (const c of taxonomy.categories || []) {
    for (const s of c.subIds || []) topics.push({ taxonomyCategory: c.id, taxonomySubCategory: s });
    if (!(c.subIds || []).length) topics.push({ taxonomyCategory: c.id });
  }
  const missing = [];
  for (const ageYears of ages) {
    const players = ageYears <= 12 ? 14 : 20;
    const goalkeepers = ageYears <= 12 ? 0 : 2;
    for (const t of topics) {
      const req = { ageYears, durationMin: 90, players, goalkeepers, ...t };
      const s = buildSessionV2(req, { drillsDoc, templatesDoc }, { seed: 1 });
      if (isNoSession(s) || !(s?.blocks || s?.parts || []).length) {
        missing.push(`${t.taxonomySubCategory || t.taxonomyCategory} × U${ageYears <= 18 ? ageYears : '18+'}`);
      }
    }
  }
  return missing;
}

function sweepViolations(ctx) {
  const errs = [];
  let n = 0;
  let noSession = 0;
  for (const { req, seed } of combos({ taxonomy: ctx.taxonomy, sample: 4000 })) {
    n++;
    const s = buildSessionV2(req, ctx, { seed });
    if (isNoSession(s) || !(s?.blocks || s?.parts || []).length) { noSession++; continue; }
    const youth = req.ageYears <= 12;
    for (const item of (youth ? s.blocks : s.parts) || []) {
      const d = (ctx.drillsDoc.drills || []).find((x) => x.id === item.drillId);
      if (!d) { errs.push(`session ${JSON.stringify(req)} ${item.id} missing ${item.drillId}`); continue; }
      if (!drillFitsPart(d, item.id, { youth })) errs.push(`session ${item.id} ${item.drillId} not tagged`);
    }
    if (errs.length > 40) break;
  }
  return { n, noSession, errs };
}

const ctx = loadV2Ctx();
setTaxonomyData(ctx.taxonomy);
setPartTags(tags);
const tplErrs = templateViolations(ctx);
const sweep = sweepViolations(ctx);
const missing = uncoveredTopicAges(ctx);
const report = [
  `lint:part-fit templates ${tplErrs.length} violations`,
  `lint:part-fit sweep ${sweep.n} requests, ${sweep.noSession} no-session, ${sweep.errs.length} violations`,
  `uncovered topic×age: ${missing.length}`,
  missing.length ? `short list: ${missing.slice(0, 40).join('; ')}${missing.length > 40 ? ` … +${missing.length - 40} more` : ''}` : '',
  ...tplErrs.slice(0, 20),
  ...sweep.errs.slice(0, 20),
].filter(Boolean).join('\n');
console.log(report);
if (tplErrs.length || sweep.errs.length) process.exit(1);
