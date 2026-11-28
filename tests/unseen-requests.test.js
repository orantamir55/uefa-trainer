import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseFreeText } from '../js/parser.js';
import { generateSession } from '../js/generator.js';
import { validateSession } from '../js/validator.js';
import { drillMatchesTopic } from '../js/topic.js';
import { isContrastiveSub, coverageGaps } from '../js/taxonomy.js';
import { visibleSessionText, scanHebrewLatin } from '../js/coach-text.js';
import { drillIsComplete } from '../js/generator.js';
import { isElevenGameDrill } from '../js/drill-ids.js';
import { data } from './helpers.js';
import { mergeRequest } from '../js/request-merge.js';
import { attachV2Doc, buildSessionV2 } from '../js/generator-v2.js';
import { visibleV2Text, makeV2Face } from '../js/render-v2.js';
import { organisationForSession } from '../js/coach-text.js';
import { validateDocument } from '../scripts/validate-schema-v2.mjs';
import { structureErrors } from '../scripts/sweep-v2.mjs';
import { generateUnseenBank, splitDevHeldOut, resolveUnseenSeed } from './unseen/generate-requests.mjs';

const V2_SCHEMA = (await import('./helpers.js')).load('docs/schema-v2/session-v2.schema.json');
const ctx = {
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
};

function ageFamily(id) {
  const s = String(id || '');
  if (/senior/i.test(s)) return 'senior';
  if (/U9|U10/.test(s)) return 'U9-U10';
  if (/\bU11\b/.test(s) || s === 'U11') return 'U11';
  if (/\bU12\b/.test(s) || s === 'U12') return 'U12';
  if (/\bU13\b/.test(s) || s === 'U13') return 'U13';
  if (/\bU14\b/.test(s) || s === 'U14') return 'U14';
  if (/U15|U16/.test(s)) return 'U15-U16';
  if (/U17|U18|U19/.test(s)) return 'U17-U19';
  return s;
}

function evaluateItem(item) {
  const parsed = parseFreeText(item.text, {
    lexicon: data.lexicon,
    vocabulary: data.vocabulary,
    defaults: data.defaults,
    rules: data.rules,
    ageCategories: data.ages,
  });
  const req = mergeRequest({
    defaults: {
      ...data.defaults,
      formatId: data.defaults.formatId || 'ptp',
      equipment: { balls: 20, cones: 40, bibs: 20, miniGoals: 4, goals: 2 },
    },
    parsed: parsed.detected,
    request: {},
    chipSources: {},
  });
  req.equipment = req.equipment || { balls: 20, cones: 40, bibs: 20, miniGoals: 4, goals: 2 };
  if (!req.formatId) req.formatId = 'ptp';
  const session = generateSession(req, ctx, { seed: 11 });
  session.validation = validateSession(session, session.request || req, data.rules, {});
  const gotCat = session.request?.taxonomyCategory || parsed.detected?.taxonomyCategory;
  const gotSub = session.request?.taxonomySubCategory || session.request?.requestedSubCategory || parsed.detected?.taxonomySubCategory;
  const gap = session.topicGap;
  const hasPlan = (session.phases || []).some((p) => p.drill);

  let topicOk = false;
  if (gap) {
    topicOk = gap.categoryId === item.categoryId && !hasPlan;
  } else if (gotCat === item.categoryId) {
    if (!item.subCategoryId) topicOk = true;
    else if (gotSub === item.subCategoryId) topicOk = true;
    else if (session.contentNote && !isContrastiveSub(item.subCategoryId)) topicOk = true;
    else if (item.subIsGap && session.contentNote) topicOk = true;
  }

  const structural = { ok: true, reasons: [] };
  const det = parsed.detected || {};
  const sessReq = session.request || req;

  const gotAge = ageFamily(sessReq.ageCategory || sessReq.ageGroup || det.ageCategory);
  if (item.expectedAge && gotAge !== ageFamily(item.expectedAge)) {
    structural.ok = false;
    structural.reasons.push(`age expected ${item.expectedAge} (${ageFamily(item.expectedAge)}) got ${sessReq.ageCategory || det.ageCategory} (${gotAge})`);
  }
  if (item.expectedPlayers != null && Number(sessReq.players ?? det.players) !== Number(item.expectedPlayers)) {
    structural.ok = false;
    structural.reasons.push(`players expected ${item.expectedPlayers} got ${sessReq.players ?? det.players}`);
  }
  if (item.expectedGoalkeepers != null && Number(sessReq.goalkeepers ?? det.goalkeepers ?? data.defaults.goalkeepers) !== Number(item.expectedGoalkeepers)) {
    structural.ok = false;
    structural.reasons.push(`gk expected ${item.expectedGoalkeepers} got ${sessReq.goalkeepers ?? det.goalkeepers}`);
  }
  if (item.expectedDuration != null && Number(sessReq.durationMin ?? det.durationMin) !== Number(item.expectedDuration)) {
    structural.ok = false;
    structural.reasons.push(`duration expected ${item.expectedDuration} got ${sessReq.durationMin ?? det.durationMin}`);
  }

  if (hasPlan) {
    const ids = [];
    for (const p of session.phases || []) {
      const role = p.phaseRole || p.phaseId;
      const drills = p.trainBlocks?.length ? p.trainBlocks.map((b) => b.drill) : (p.drill ? [p.drill] : []);
      for (const d of drills) {
        if (!d) continue;
        // whole–part–whole: the same 11v11 game may open and close an 11v11 session
        if (!(isElevenGameDrill(d) && /whole|play/.test(String(role)))) ids.push(d.id);
        if (!/cool/.test(String(role)) && !p.nearestFallback && sessReq.taxonomyCategory && !drillMatchesTopic(d, sessReq, { role })) {
          structural.ok = false;
          structural.reasons.push(`tag mismatch ${d.id} in ${role}`);
        }
        if (!drillIsComplete(d)) {
          structural.ok = false;
          structural.reasons.push(`incomplete card ${d.id}`);
        }
      }
    }
    const primaries = ids.filter(Boolean);
    const uniq = new Set(primaries);
    if (uniq.size !== primaries.length) {
      structural.ok = false;
      structural.reasons.push(`repeated drills ${primaries.join(',')}`);
    }
    const heText = visibleSessionText(session, 'he');
    const latin = scanHebrewLatin(heText);
    if (latin.length) {
      structural.ok = false;
      structural.reasons.push(`english in Hebrew UI: ${latin.slice(0, 8).join(', ')}`);
    }
    // schema v2: what the coach view renders — the same call as app.js attachV2 (v2 plan or honest notice)
    const view = attachV2Doc({ ...session, request: { ...sessReq } }, { drillsDoc: data.drills, templatesDoc: data.templates });
    const v2 = view.v2;
    if (!v2) {
      if (!(view.topicGap?.noPlan && view.topicGap?.message?.he)) { structural.ok = false; structural.reasons.push('no v2 document and no honest message'); }
    } else {
      const v2req = { ...sessReq, ageYears: v2.ageYears, players: Number(sessReq.players), goalkeepers: Number(sessReq.goalkeepers) || 0, durationMin: Number(sessReq.durationMin) };
      const v2errs = [...validateDocument(v2, V2_SCHEMA).errors, ...structureErrors(v2, v2req)];
      if (v2errs.length) { structural.ok = false; structural.reasons.push(`v2: ${v2errs.slice(0, 3).join('; ')}`); }
      if (sessReq.taxonomyCategory && v2.taxonomy?.mainCategory !== sessReq.taxonomyCategory && !view.v2Topic?.broader /* v2.4: a broader nearest plan is honest and labelled */) { structural.ok = false; structural.reasons.push(`v2 topic ${v2.taxonomy?.mainCategory}`); }
      const honestNearest = ['nearest', 'nearest-pool'].includes(view.v2Topic?.mode) && view.v2Topic?.label?.he;
      if (gotSub && isContrastiveSub(gotSub) && v2.taxonomy?.subCategory !== gotSub && !honestNearest) { structural.ok = false; structural.reasons.push(`v2 sub ${v2.taxonomy?.subCategory}≠${gotSub}`); }
      const face = makeV2Face((v) => organisationForSession(v == null ? '' : typeof v === 'string' ? v : (v.he || v.en || ''), { lang: 'he', players: sessReq.players, goalkeepers: sessReq.goalkeepers }), 'he');
      const v2latin = scanHebrewLatin(visibleV2Text(v2, { lang: 'he', face }) + ' ' + (view.v2Topic?.he || ''));
      if (v2latin.length) { structural.ok = false; structural.reasons.push(`english in Hebrew v2: ${v2latin.slice(0, 6).join(', ')}`); }
    }
  } else if (gap) {
    const heText = `${gap.message?.he || ''}`;
    const latin = scanHebrewLatin(heText);
    if (latin.length) {
      structural.ok = false;
      structural.reasons.push(`english in gap: ${latin.join(', ')}`);
    }
  }

  return { item, topicOk, structural, gotCat, gotSub, gap: !!gap, hasPlan, parsed };
}

function summarize(rows, label) {
  const byCat = new Map();
  let topicHits = 0;
  let structFails = 0;
  for (const r of rows) {
    if (!byCat.has(r.item.categoryId)) byCat.set(r.item.categoryId, { n: 0, topic: 0, structFail: 0 });
    const b = byCat.get(r.item.categoryId);
    b.n += 1;
    if (r.topicOk) { b.topic += 1; topicHits += 1; }
    if (!r.structural.ok) { b.structFail += 1; structFails += 1; }
  }
  const per = [...byCat.entries()].map(([id, b]) => ({
    id,
    n: b.n,
    topic: b.topic,
    topicPct: b.n ? (100 * b.topic / b.n) : 0,
    structFail: b.structFail,
  })).sort((a, b) => a.topicPct - b.topicPct || a.id.localeCompare(b.id));
  return {
    label,
    n: rows.length,
    topicHits,
    topicPct: rows.length ? (100 * topicHits / rows.length) : 0,
    structFails,
    per,
    worst3: per.slice(0, 3),
  };
}

const SEED = resolveUnseenSeed();
const bank = generateUnseenBank({ seed: SEED, perCategory: 50 });
const { dev, held } = splitDevHeldOut(bank, SEED);
const report = { devRows: null, heldRows: null, devSum: null, heldSum: null };

describe('unseen request bank', () => {
  it('has ≥50 paraphrases for each of the 15 categories and a dev/held-out split', () => {
    const cats = new Map();
    for (const it of bank) cats.set(it.categoryId, (cats.get(it.categoryId) || 0) + 1);
    assert.equal(cats.size, 15);
    for (const [id, n] of cats) assert.ok(n >= 50, `${id} has ${n}`);
    assert.ok(dev.length >= 15 * 25, `dev ${dev.length}`);
    assert.ok(held.length >= 15 * 25, `held ${held.length}`);
    assert.equal(dev.length + held.length, bank.length);
  });

  it('reports per-category accuracy on dev and held-out', () => {
    report.devRows = dev.map(evaluateItem);
    report.heldRows = held.map(evaluateItem);
    report.devSum = summarize(report.devRows, 'dev');
    report.heldSum = summarize(report.heldRows, 'held-out');
    const devSum = report.devSum;
    const heldSum = report.heldSum;
    globalThis.__UNSEEN_REPORT__ = { seed: SEED, dev: devSum, held: heldSum, gaps: coverageGaps() };
    console.log(JSON.stringify({
      seed: SEED,
      dev: { n: devSum.n, topicPct: devSum.topicPct.toFixed(1), structFails: devSum.structFails, worst3: devSum.worst3 },
      held: { n: heldSum.n, topicPct: heldSum.topicPct.toFixed(1), structFails: heldSum.structFails, worst3: heldSum.worst3 },
      perCategory: {
        dev: devSum.per.map((p) => `${p.id}:${p.topicPct.toFixed(0)}%`),
        held: heldSum.per.map((p) => `${p.id}:${p.topicPct.toFixed(0)}%`),
      },
    }, null, 2));
    assert.ok(devSum.n > 0 && heldSum.n > 0);
  });

  it('held-out topic accuracy is ≥ 95% and structural checks are 100%', () => {
    const heldSum = report.heldSum;
    const heldRows = report.heldRows;
    assert.ok(heldSum, 'report missing — previous test must run first');
    if (heldSum.structFails) {
      const sample = heldRows.filter((r) => !r.structural.ok).slice(0, 8)
        .map((r) => `${r.item.id} ${r.structural.reasons.join('; ')} :: ${r.item.text}`);
      console.error('structural failures:\n' + sample.join('\n'));
    }
    const topicFails = heldRows.filter((r) => !r.topicOk).slice(0, 8)
      .map((r) => `${r.item.id} expected ${r.item.categoryId}/${r.item.subCategoryId} got ${r.gotCat}/${r.gotSub} gap=${r.gap} :: ${r.item.text}`);
    if (topicFails.length) console.error('topic failures (sample):\n' + topicFails.join('\n'));
    assert.equal(heldSum.structFails, 0, `held-out structural failures: ${heldSum.structFails}`);
    assert.ok(heldSum.topicPct >= 95, `held-out topic accuracy ${heldSum.topicPct.toFixed(1)}% < 95%`);
  });
});
