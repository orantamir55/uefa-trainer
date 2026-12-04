#!/usr/bin/env node
/**
 * Schema-v2 sweep: ages × durations 45–120 × players 8–30 × GK 0–2 × topics (main + sub) × seeds.
 * Every generated document must pass scripts/validate-schema-v2.mjs (validateDocument) with 0 errors,
 * plus the structural release rules (exact slots, exact minute sums, allocation sums, fallback below 20+2).
 *   node scripts/sweep-v2.mjs            full sweep
 *   node scripts/sweep-v2.mjs --sample N deterministic sample of N combinations
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSessionV2, resolveV2Topic, PTP_SLOTS, PART_SLOTS, SCORING_BASIS, expectedSlots } from '../js/generator-v2.js';
import { setTaxonomyData } from '../js/taxonomy.js';
import { isNoSession } from '../js/part-fit.js';
import { validateDocument } from './validate-schema-v2.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R = (p) => JSON.parse(readFileSync(ROOT + p, 'utf8'));

export function loadV2Ctx() {
  const drillsDoc = R('data/drills.json');
  const templatesDoc = R('data/session-templates.json');
  const taxonomy = R('data/taxonomy-index.json');
  try { setTaxonomyData?.(taxonomy); } catch {}
  return { drillsDoc, templatesDoc, taxonomy, schema: R('docs/schema-v2/session-v2.schema.json') };
}

export const AGES = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 25];
export const DURATIONS = [45, 50, 60, 75, 90, 105, 120];
export const PLAYERS = Array.from({ length: 23 }, (_, i) => 8 + i); // 8..30
export const GKS = [0, 1, 2];
export const SEEDS = [1, 7, 42]; // rotated per combination (every seed meets every axis value)

export function topicsOf(taxonomy) {
  const out = [];
  for (const c of taxonomy.categories) {
    out.push({ taxonomyCategory: c.id });
    for (const s of (c.subIds || []).slice(0, 2)) out.push({ taxonomyCategory: c.id, taxonomySubCategory: s });
  }
  return out;
}

/** Players placed by a block's allocation (areas + off-area rotation). */
export const allocTotal = (pa) => (pa?.perArea || []).reduce((a, x) => a + (x.total ?? x.players ?? 0), 0) + (pa?.offArea || 0);

/** Structural release rules on top of the JSON-schema validator. Returns a list of error strings. */
export function structureErrors(s, req) {
  const e = [];
  if (!s) return ['no document'];
  const youth = req.ageYears <= 12;
  const items = youth ? s.blocks : s.parts;
  const slots = expectedSlots(s, youth);
  if (s.structureModel !== (youth ? 'PTP-blocks' : 'four-part-11v11')) e.push(`structureModel ${s.structureModel}`);
  if (!Array.isArray(items) || items.map((x) => x.id).join(',') !== slots.join(',')) return [...e, `slots ${(items || []).map((x) => x.id)}`];
  const closing = s.closing?.durationMin || 0;
  const sum = items.reduce((a, x) => a + x.durationMin, 0) + closing;
  if (sum !== req.durationMin) e.push(`minutes ${sum}≠${req.durationMin}`);
  if (!youth && closing) e.push('four-part has closing');
  if (youth && (closing < 0 || closing > 5)) e.push(`closing ${closing}`);
  const total = req.players + req.goalkeepers;
  for (const x of items) {
    if ((x.transitionMin || 0) > x.durationMin) e.push(`${x.id} transition outside block`);
    if (x.pressureLevel === 'none' || !x.pressureLevel) e.push(`${x.id} pressure ${x.pressureLevel}`);
    const cp = (x.coachingPoints?.he || x.coachingPoints || []).length;
    if (youth && (cp < 3 || cp > 5)) e.push(`${x.id} coachingPoints ${cp}`);
    if (x.scoring?.basis && !SCORING_BASIS.includes(x.scoring.basis)) e.push(`${x.id} basis ${x.scoring.basis}`);
    const at = allocTotal(x.playerAllocation);
    if (at !== total) e.push(`${x.id} allocation ${at}≠${total}`);
    if (youth && (x.durationMin < (x.id === 'P4' ? 5 : 6))) e.push(`${x.id} ${x.durationMin}′ under minimum`);
  }
  const last = items[items.length - 1];
  if (!last.successCriteria || !(last.successCriteria.he || last.successCriteria).length) e.push('no successCriteria on last item');
  if (!youth) {
    for (const k of ['keyPrinciples', 'commonMistakes', 'coachingCues']) {
      const n = (s[k]?.he || s[k] || []).length;
      if (n < 3) e.push(`${k} ${n}`);
    }
    const full = req.players >= 20 && req.goalkeepers >= 2;
    if (!s.fallback) e.push('no fallback object');
    else if (s.fallback.applied === full && !(s.fallback.notNeeded && !full)) e.push(`fallback.applied=${s.fallback.applied} for ${req.players}+${req.goalkeepers}`);
  }
  return e;
}

export function* combos({ taxonomy, sample = 0 }) {
  const topics = topicsOf(taxonomy);
  const all = [];
  for (const ageYears of AGES) for (const durationMin of DURATIONS) for (const players of PLAYERS)
    for (const goalkeepers of GKS) for (const t of topics) all.push([ageYears, durationMin, players, goalkeepers, t, SEEDS[all.length % SEEDS.length]]);
  if (!sample) { yield* all.map(toReq); return; }
  let h = 2166136261; // deterministic stride sample
  const step = Math.max(1, Math.floor(all.length / sample));
  for (let i = 0; i < sample; i++) { h = Math.imul(h ^ i, 16777619) >>> 0; yield toReq(all[(i * step + (h % step)) % all.length]); }
}
const toReq = ([ageYears, durationMin, players, goalkeepers, t, seed]) => ({ req: { ageYears, durationMin, players, goalkeepers, ...t }, seed });

const MAIN_POOL = new Set(['P1', 'P4', 'activation']);
/** Every block inside the plan's topic: same parent category; same sub (or a main-pool slot) unless parent-pool. */
export function scopeErrors(s, topic, lib) {
  const e = [];
  for (const x of s.blocks || s.parts || []) {
    const d = lib.get(x.drillId);
    if (!d) { e.push(`${x.id} unknown drill ${x.drillId}`); continue; }
    if (d.taxonomy?.mainCategory !== topic.main) e.push(`${x.id} off-parent ${d.taxonomy?.mainCategory}`);
    else if (topic.sub && topic.allowMode !== 'pool' && d.taxonomy?.subCategory !== topic.sub && !(topic.allowMode === 'sub' && MAIN_POOL.has(x.id) && d.poolScope === 'mainCategory')) e.push(`${x.id} off-topic ${d.taxonomy?.subCategory}`);
  }
  return e;
}

export function runSweep({ sample = 0 } = {}) {
  const ctx = loadV2Ctx();
  const library = (ctx.drillsDoc.drills || []).filter((d) => d && d.slotRole && d.taxonomy?.mainCategory);
  const lib = new Map(library.map((d) => [d.id, d]));
  let n = 0; let honestNone = 0; let nearest = 0; const failures = [];
  for (const { req, seed } of combos({ taxonomy: ctx.taxonomy, sample })) {
    n++;
    const topic = resolveV2Topic(req, library, { wanted: req.taxonomySubCategory || null });
    const s = buildSessionV2(req, ctx, { seed });
    if (isNoSession(s)) { honestNone++; continue; }
    if (!topic) {
      // Honest no-session (part-fit) is counted above. A leftover empty plan is still an error.
      if (!s || !((s.blocks || s.parts || []).length)) {
        failures.push({ req, seed, errs: ['empty plan'] });
      } else {
        nearest++;
        const errs = [...validateDocument(s, ctx.schema).errors, ...structureErrors(s, req)];
        if (errs.length) failures.push({ req, seed, errs: errs.slice(0, 4) });
      }
      continue;
    }
    if (topic.mode.startsWith('nearest')) nearest++;
    const errs = s ? [...validateDocument(s, ctx.schema).errors, ...structureErrors(s, req), ...(topic.broader ? [] : scopeErrors(s, topic, lib))] : ['no document'];
    if (errs.length) failures.push({ req, seed, errs: errs.slice(0, 4) });
  }
  return { n, failures, honestNone, nearest };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const i = process.argv.indexOf('--sample');
  const t0 = Date.now();
  const { n, failures, honestNone, nearest } = runSweep({ sample: i > 0 ? Number(process.argv[i + 1]) : 0 });
  console.log(`sweep-v2: ${n} requests, ${n - honestNone} plans (${nearest} nearest-topic), ${honestNone} honest no-plan, ${failures.length} with errors, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  for (const f of failures.slice(0, 15)) console.log(JSON.stringify(f));
  process.exit(failures.length ? 1 : 0);
}
