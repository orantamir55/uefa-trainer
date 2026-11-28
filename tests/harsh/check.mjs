/**
 * Full-output assertions for the harsh bank. The coach view in v2 is the v2 document only:
 * a v2 plan (7 PTP blocks U9–U12 / 4 parts U13+), or an honest notice with NO plan.
 * DOM-level checks (no old-format cards, labels on screen) live in scripts/harsh-sweep.mjs --browser.
 */
import { taxonomyLabel } from '../../js/taxonomy.js';
import { visibleV2Text, makeV2Face } from '../../js/render-v2.js';
import { PTP_SLOTS, PART_SLOTS, wave2GateMode, expectedSlots } from '../../js/generator-v2.js';
import { validateDocument } from '../../scripts/validate-schema-v2.mjs';
import { data } from '../helpers.js';
import { readFileSync } from 'node:fs';

const LIB = new Map(((data.drills && (data.drills.drills || data.drills)) || []).map((d) => [d.id, d]));
const SCHEMA = JSON.parse(readFileSync(new URL('../../docs/schema-v2/session-v2.schema.json', import.meta.url), 'utf8'));
const MAIN_POOL = new Set(['P1', 'P4', 'activation']);
const asArr = (v) => (v == null ? [] : Array.isArray(v) ? v : String(v).split('|'));
const parentOf = (sub) => (data.taxonomyIndex?.subCategories || []).find((x) => x.id === sub)?.categoryId || null;

/** Every block of a v2 plan stays inside the plan's topic (co-named: the named topic only). */
export function v2BlockScopeFailures(s) {
  const f = [];
  const v2 = s.v2;
  if (!v2) return f;
  const items = v2.blocks || v2.parts || [];
  const main = v2.taxonomy?.mainCategory;
  const sub = v2.taxonomy?.subCategory || null;
  const mode = s.v2Topic?.mode || 'topic';
  for (const it of items) {
    const d = LIB.get(it.drillId);
    if (!d) { f.push(`v2-block-unknown-drill:${it.id}`); continue; }
    const dm = d.taxonomy?.mainCategory; const ds = d.taxonomy?.subCategory;
    if (s.v2Topic?.broader) continue; // v2.4: no content in the requested parent → broader nearest plan, honestly labelled
    if (dm !== main) { f.push(`v2-block-off-parent:${it.id}=${dm}/${ds}`); continue; }
    if (mode === 'co-named' && ds !== sub) f.push(`v2-block-off-named:${it.id}=${ds}`);
    else if (sub && mode !== 'nearest-pool' && ds !== sub && !(MAIN_POOL.has(it.id) && d.poolScope === 'mainCategory')) f.push(`v2-block-off-topic:${it.id}=${ds}`);
  }
  return f;
}

export function checkSession(item, { parsed, clarify, session: s }) {
  const e = item.expect;
  const f = [];
  if ((parsed?.ambiguous || []).length && e.noClarify) f.push(`clarify-chip: ${(parsed.ambiguous || []).map((a) => a.term).join(',')}`);
  if (clarify) { if (!e.clarifyOk) f.push(`clarify:${clarify}`); return f; }
  const r = s.request || {};
  const v2 = s.v2;
  const n = s.v2Topic;
  const items = v2 ? (v2.blocks || v2.parts || []) : [];

  // ---- structure of whatever the coach sees
  if (v2) {
    const youth = Number(v2.ageYears ?? s.ageYears) <= 12;
    const want = expectedSlots(v2, youth);
    const got = items.map((it) => it.id);
    if (got.join(',') !== want.join(',')) f.push(`v2-structure: ${got.join(',')} want ${want.join(',')}`);
    f.push(...v2BlockScopeFailures(s));
    const res = validateDocument(JSON.parse(JSON.stringify(v2)), SCHEMA);
    const errs = res.errors || res.hard || [];
    if (errs.length) f.push(`v2-schema: ${errs.slice(0, 2).map((x) => x.message || x).join(' | ')}`);
    let txt = '';
    try { txt = visibleV2Text(v2, { lang: 'he', face: makeV2Face((x) => (typeof x === 'string' ? x : (x?.he || x?.en || '')), 'he') }); } catch (err) { f.push(`v2-render-error: ${err.message}`); }
    const raw = txt.match(/\b(?:ifa-[a-z]+|age-U\d+|(?:ip|oop|tda|tad|sp)-[a-z][a-z-]+)\b/g);
    if (raw) f.push(`v2-raw-id: ${[...new Set(raw)].join(',')}`);
    // HARD: below U13 never 11v11 (structure, 11v11 drill, or an 11-a-side area); never an unapproved wave-2 plan
    if (Number(s.ageYears ?? r.ageYears) <= 12) {
      if (v2.structureModel !== 'PTP-blocks') f.push(`u12-not-ptp: ${v2.structureModel}`);
      for (const it of items) {
        const d = LIB.get(it.drillId);
        if (d && (d.isFull11v11 || d.requiresFull11v11 || d.drillCategory === 'full-11v11')) f.push(`u12-11v11-drill:${it.id}`);
        for (const a of it.playerAllocation?.perArea || []) if ((a.breakdown?.attack || 0) >= 11 || (a.breakdown?.defense || 0) >= 11) f.push(`u12-11-a-side:${it.id}`);
      }
    }
    if (v2.review?.wave === 2 && wave2GateMode() === 'hard') f.push('wave2-plan-shown-under-hard-gate');
  } else {
    // no plan → an honest notice is mandatory
    const he = s.topicGap?.message?.he || '';
    if (!s.topicGap || !he) f.push('no-plan-and-no-honest-message');
  }
  if (n && (n.mode === 'nearest' || n.mode === 'nearest-pool')) {
    if (!n.label?.he || !n.label.he.startsWith('הנושא הקרוב ביותר:')) f.push('nearest-label-missing');
    if (!n.he.includes(taxonomyLabel(n.missing, 'he') || '@@')) f.push('nearest-message-missing-topic');
    if (!n.broader && n.missing && parentOf(n.missing) && v2 && v2.taxonomy?.mainCategory !== parentOf(n.missing)) f.push(`nearest-outside-parent: ${v2.taxonomy?.mainCategory} vs ${parentOf(n.missing)}`);
  }
  if (n && n.mode === 'alt-named') {
    // built on another topic the coach named: say so, name the missing topic, and the used topic must be in the request
    if (!n.label?.he) f.push('alt-label-missing');
    if (!n.he.includes(taxonomyLabel(n.missing, 'he') || '@@')) f.push('alt-message-missing-topic');
    const alts = r.taxonomyAlternates || [];
    if (v2 && !alts.includes(v2.taxonomy?.subCategory) && !alts.includes(v2.taxonomy?.mainCategory)) f.push(`alt-not-requested: ${v2.taxonomy?.mainCategory}/${v2.taxonomy?.subCategory}`);
  }

  // ---- expectations
  if (e.gap) {
    const want = asArr(e.gap);
    const missing = n?.missing || s.topicGap?.subCategoryId || null;
    if (v2 && (!n || !['nearest', 'nearest-pool', 'co-named', 'alt-named'].includes(n.mode))) f.push(`silent-fallback: wanted honest notice for ${want.join('|')}, got plan on ${v2.taxonomy?.subCategory}`);
    else if (!want.includes(missing)) f.push(`gap-wrong-sub: ${missing} (want ${want.join('|')})`);
    const he = (v2 ? n?.he : s.topicGap?.message?.he) || '';
    if (!want.some((id) => he.includes(taxonomyLabel(id, 'he')))) f.push('gap-message-missing-label');
    for (const c of s.topicGap?.chips || []) if (!c.label?.he || /^[a-z0-9-]+$/i.test(c.label.he)) f.push(`gap-chip-raw:${c.id}`);
    return f;
  }
  if (e.plan && !v2 && !(s.topicGap?.noPlan && s.topicGap?.message?.he)) f.push('empty-plan');
  if (e.sub) {
    const want = asArr(e.sub);
    const gotSub = r.taxonomySubCategory || r.requestedSubCategory || s.topicGap?.subCategoryId || null;
    if (!want.includes(gotSub) && !want.includes(r.taxonomyEmptySub)) f.push(`topic: got ${gotSub || '-'}/${r.taxonomyCategory || '-'} want ${want.join('|')}`);
    if (v2) {
      const onWanted = want.includes(v2.taxonomy?.subCategory);
      const honest = n && ['nearest', 'nearest-pool'].includes(n.mode) && want.includes(n.missing);
      const coNamed = n && (n.mode === 'co-named' || n.mode === 'alt-named');
      if (!onWanted && !honest && !coNamed) f.push(`v2-topic: got ${v2.taxonomy?.subCategory} want ${want.join('|')}`);
    }
  }
  if (e.parent) {
    const want = asArr(e.parent);
    if (!want.includes(r.taxonomyCategory)) f.push(`parent: got ${r.taxonomyCategory} want ${want.join('|')}`);
    if (v2 && !want.includes(v2.taxonomy?.mainCategory)) f.push(`v2-parent: got ${v2.taxonomy?.mainCategory}`);
  }
  if (e.age && (r.ageCategory || r.ageGroup) !== e.age) f.push(`age: got ${r.ageCategory} want ${e.age}`);
  if (e.players != null && Number(r.players) !== e.players) f.push(`players: got ${r.players} want ${e.players}`);
  if (e.goalkeepers != null && Number(r.goalkeepers) !== e.goalkeepers) f.push(`gk: got ${r.goalkeepers} want ${e.goalkeepers}`);
  if (v2 && e.players != null && Number(v2.outfieldPlayers) !== e.players) f.push(`v2-players: ${v2.outfieldPlayers} want ${e.players}`);
  if (e.gameSize && s.gameSize !== e.gameSize) f.push(`shape: got ${s.gameSize} want ${e.gameSize}`);
  if (e.notGameSize && s.gameSize === e.notGameSize) f.push(`shape: must not be ${e.notGameSize}`);
  if (e.gameSize === '11v11' && v2 && v2.structureModel !== 'four-part-11v11') f.push('v2-not-11v11-model');
  return f;
}
