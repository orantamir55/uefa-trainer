#!/usr/bin/env node
/**
 * Offline schema-v2 validator (no dependencies).
 *
 *   node scripts/validate-schema-v2.mjs [file ...] [--json] [--quiet]
 *
 * Default inputs: the professor's library (/workspace/uefa-framework/session_framework.json)
 * and the three examples in docs/schema-v2/. For each file it runs:
 *   1. JSON Schema (draft 2020-12 subset used by docs/schema-v2/session-v2.schema.json):
 *      $ref, type, enum, const, required, properties, additionalProperties, items, prefixItems,
 *      min/maxItems, uniqueItems, minLength, pattern, minimum, maximum, exclusiveMinimum,
 *      allOf, anyOf, oneOf, not, if/then/else. `deprecated: true` → warning.
 *   2. Depth rules (schema_delta_v2.md): exact duration sums, playerAllocation sums,
 *      exactly 7 PTP blocks (P1,P2,T1,T2,T3,P3,P4) or 4 parts (activation, practice,
 *      mainTraining, finalGame), 3–5 coaching points per block/part, successCriteria on the
 *      last block/part, references unless source "oran-example", deprecated `summary` = warning.
 * Exit code 1 when any file has errors (warnings never fail).
 */
import { readFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { resolveDiagramCanvas, V2_KINDS, V2_TEAMS, V2_ARROW_STYLES, pickLabel } from '../js/diagram.js';
import { splitSentences } from '../js/render-v2.js';

const ROOT = '/workspace/soccer-trainer-v2';
const SCHEMA_PATH = resolve(ROOT, 'docs/schema-v2/session-v2.schema.json');
const LIVE_LIBRARY = '/workspace/uefa-framework/session_framework.json';
const DEFAULT_INPUTS = [
  resolve(ROOT, 'data/session_framework.pinned.json'), // the snapshot builds use (last valid)
  resolve(ROOT, 'docs/schema-v2/example-session-u10-play-forward-60.json'),
  resolve(ROOT, 'docs/schema-v2/example-session-u12-overload-90.json'),
  resolve(ROOT, 'docs/schema-v2/example-session-u14-build-up-11v11-90.json'),
];

// ---------------- minimal JSON Schema engine ----------------
const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
function typeMatches(t, v) {
  if (t === 'integer') return typeof v === 'number' && Number.isInteger(v);
  if (t === 'number') return typeof v === 'number' && Number.isFinite(v);
  return typeOf(v) === t;
}
function deepEqual(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

export function makeValidator(rootSchema) {
  const reCache = new Map();
  function resolveRef(ref) {
    if (!ref.startsWith('#/')) throw new Error(`unsupported $ref ${ref}`);
    return ref.slice(2).split('/').reduce((o, k) => o?.[k.replace(/~1/g, '/').replace(/~0/g, '~')], rootSchema);
  }
  function re(p) {
    if (!reCache.has(p)) { try { reCache.set(p, new RegExp(p, 'u')); } catch { reCache.set(p, new RegExp(p)); } }
    return reCache.get(p);
  }
  // Returns {errors:[{path,msg}], warnings:[...]}
  function check(schema, v, path, out) {
    if (schema === true || schema == null) return;
    if (schema === false) { out.errors.push({ path, msg: 'not allowed' }); return; }
    if (schema.$ref) check(resolveRef(schema.$ref), v, path, out);
    if (schema.deprecated && v !== undefined) out.warnings.push({ path, msg: 'deprecated field' });
    if (schema.type) {
      const ts = Array.isArray(schema.type) ? schema.type : [schema.type];
      if (!ts.some((t) => typeMatches(t, v))) { out.errors.push({ path, msg: `type ${typeOf(v)} is not ${ts.join('|')}` }); return; }
    }
    if (schema.enum && !schema.enum.some((e) => deepEqual(e, v))) out.errors.push({ path, msg: `value ${JSON.stringify(v)} not in enum` });
    if ('const' in schema && !deepEqual(schema.const, v)) out.errors.push({ path, msg: `must equal ${JSON.stringify(schema.const)}` });
    if (typeof v === 'string') {
      if (schema.minLength != null && [...v].length < schema.minLength) out.errors.push({ path, msg: `shorter than ${schema.minLength}` });
      if (schema.pattern && !re(schema.pattern).test(v)) out.errors.push({ path, msg: `does not match ${schema.pattern}` });
    }
    if (typeof v === 'number') {
      if (schema.minimum != null && v < schema.minimum) out.errors.push({ path, msg: `< minimum ${schema.minimum}` });
      if (schema.maximum != null && v > schema.maximum) out.errors.push({ path, msg: `> maximum ${schema.maximum}` });
      if (schema.exclusiveMinimum != null && v <= schema.exclusiveMinimum) out.errors.push({ path, msg: `<= exclusiveMinimum ${schema.exclusiveMinimum}` });
    }
    if (Array.isArray(v)) {
      if (schema.minItems != null && v.length < schema.minItems) out.errors.push({ path, msg: `fewer than ${schema.minItems} items` });
      if (schema.maxItems != null && v.length > schema.maxItems) out.errors.push({ path, msg: `more than ${schema.maxItems} items` });
      if (schema.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) out.errors.push({ path, msg: 'items not unique' });
      const pre = schema.prefixItems || [];
      pre.forEach((s, i) => { if (i < v.length) check(s, v[i], `${path}[${i}]`, out); });
      if (schema.items !== undefined) for (let i = pre.length; i < v.length; i++) check(schema.items, v[i], `${path}[${i}]`, out);
    }
    if (typeOf(v) === 'object') {
      for (const k of schema.required || []) if (!(k in v)) out.errors.push({ path, msg: `missing required "${k}"` });
      const props = schema.properties || {};
      for (const [k, val] of Object.entries(v)) {
        if (k in props) check(props[k], val, `${path}.${k}`, out);
        else if (schema.additionalProperties === false) out.errors.push({ path, msg: `unexpected property "${k}"` });
        else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') check(schema.additionalProperties, val, `${path}.${k}`, out);
      }
    }
    for (const s of schema.allOf || []) check(s, v, path, out);
    if (schema.anyOf) {
      const subs = schema.anyOf.map((s) => run(s, v, path));
      if (!subs.some((r) => !r.errors.length)) out.errors.push({ path, msg: `matches none of anyOf: ${bestHint(subs)}` });
      else out.warnings.push(...subs.find((r) => !r.errors.length).warnings);
    }
    if (schema.oneOf) {
      const subs = schema.oneOf.map((s) => run(s, v, path));
      const ok = subs.filter((r) => !r.errors.length);
      if (ok.length !== 1) out.errors.push({ path, msg: ok.length ? `matches ${ok.length} of oneOf (needs exactly 1)` : `matches none of oneOf: ${bestHint(subs)}` });
      else out.warnings.push(...ok[0].warnings);
    }
    if (schema.not && !run(schema.not, v, path).errors.length) out.errors.push({ path, msg: 'matches a forbidden (not) schema' });
    if (schema.if) {
      const cond = !run(schema.if, v, path).errors.length;
      if (cond && schema.then) check(schema.then, v, path, out);
      if (!cond && schema.else) check(schema.else, v, path, out);
    }
  }
  function bestHint(subs) {
    const best = subs.slice().sort((a, b) => a.errors.length - b.errors.length)[0];
    return best?.errors.slice(0, 2).map((e) => `${e.path} ${e.msg}`).join('; ') || '';
  }
  function run(schema, v, path = '$') {
    const out = { errors: [], warnings: [] };
    check(schema, v, path, out);
    return out;
  }
  return { run, def: (name) => rootSchema.$defs?.[name] };
}

// ---------------- depth rules ----------------
const PTP_IDS = ['P1', 'P2', 'T1', 'T2', 'T3', 'P3', 'P4'];
const PART_IDS = ['activation', 'practice', 'mainTraining', 'finalGame'];
const he = (o) => (o && typeof o === 'object' ? o.he : o);

function modelOf(s) {
  if (s.structureModel === 'PTP-blocks' || s.structureModel === 'PTP') return 'ptp';
  if (s.structureModel === 'four-part-11v11') return 'four-part';
  if (s.parts?.length) return 'four-part';
  if (s.blocks?.length) return 'ptp';
  return 'legacy';
}

function pointsOf(item, drillsById) {
  let cp = item.coachingPoints;
  if (Array.isArray(cp)) return cp;
  if (cp && typeof cp === 'object' && Array.isArray(cp.he) && cp.he.length) return cp.he;
  const d = drillsById.get(item.drillId || item.drill?.id);
  cp = d?.coachingPoints;
  if (Array.isArray(cp)) return cp;
  return (cp && Array.isArray(cp.he)) ? cp.he : [];
}

export function depthRulesForSession(s, { drillsById = new Map(), path = `session ${s.id}` } = {}) {
  const errors = [];
  const warnings = [];
  const oran = s.source === 'oran-example';
  const model = modelOf(s);
  if ('summary' in s) warnings.push(`${path}: deprecated "summary" (use professionalSummary)`);
  if (!oran && !(Array.isArray(s.references) && s.references.length)) errors.push(`${path}: references required (source is not oran-example)`);
  if (model === 'legacy') { warnings.push(`${path}: legacy v1 session (no blocks/parts) — depth rules skipped`); return { errors, warnings, model }; }

  const items = model === 'ptp' ? (s.blocks || []) : (s.parts || []);
  const ids = items.map((b) => (model === 'ptp' ? (b.id || b.tag || b.type) : (b.partType || b.partRole || b.id)));
  // v2.5: P3 may be dropped (hidden drill, no approved replacement) — only when the session says so
  const dropP3 = model === 'ptp' && (s.droppedSlots?.slots || []).length === 1 && s.droppedSlots.slots[0] === 'P3';
  const want = model === 'ptp' ? PTP_IDS.filter((x) => !(dropP3 && x === 'P3')) : PART_IDS;
  if (JSON.stringify(ids) !== JSON.stringify(want)) {
    errors.push(`${path}: ${model === 'ptp' ? 'PTP needs exactly 7 blocks' : 'four-part needs exactly 4 parts'} ${want.join(',')} (got ${ids.join(',') || 'none'})`);
  }

  const dur = s.durationMin ?? s.duration;
  const closing = Number(s.closing?.durationMin || 0);
  const sum = items.reduce((a, b) => a + Number(b.durationMin || 0), 0);
  if (model === 'four-part' && s.closing && closing) errors.push(`${path}: four-part session must not add closing minutes`);
  if (dur != null && sum + (model === 'ptp' ? closing : 0) !== Number(dur)) {
    errors.push(`${path}: minutes ${sum}${model === 'ptp' ? ` + closing ${closing}` : ''} != durationMin ${dur}`);
  }
  if (s.duration != null && s.durationMin != null && s.duration !== s.durationMin) errors.push(`${path}: duration and durationMin disagree`);

  const players = s.players ?? s.plannedPlayers ?? s.numberOfPlayers;
  for (const k of ['plannedPlayers', 'numberOfPlayers']) {
    if (s[k] != null && players != null && s[k] !== players) errors.push(`${path}: ${k} ${s[k]} != players ${players}`);
  }
  items.forEach((b, i) => {
    const bid = ids[i] || `#${i}`;
    const pa = b.playerAllocation;
    if (!pa || !Array.isArray(pa.perArea) || !pa.perArea.length) errors.push(`${path} ${bid}: playerAllocation.perArea required`);
    else if (players != null) {
      const areas = pa.perArea.reduce((a, x) => a + Number(x.total ?? x.players ?? 0), 0);
      const off = Number(typeof pa.offArea === 'number' ? pa.offArea : (pa.offArea?.count ?? pa.offArea?.players ?? 0));
      if (areas + off !== Number(players)) errors.push(`${path} ${bid}: playerAllocation ${areas}${off ? ` + offArea ${off}` : ''} != players ${players}`);
    }
    const n = pointsOf(b, drillsById).length;
    if (n < 3 || n > 5) errors.push(`${path} ${bid}: needs 3–5 coaching points (has ${n})`);
    if ('summary' in b) warnings.push(`${path} ${bid}: deprecated "summary"`);
  });
  // schema_delta_v2 §11.1: scoring.basis + basisNote.he on every scoring object (error)
  items.forEach((b, i) => {
    const bid = ids[i] || `#${i}`;
    if (!b.scoring) return;
    if (!b.scoring.basis) errors.push(`${path} ${bid}: scoring.basis required (§11.1)`);
    if (!he(b.scoring.basisNote)) errors.push(`${path} ${bid}: scoring.basisNote.he required (§11.1)`);
  });
  // schema_delta_v2 §12 (round 4): sessionLayout, coachesRequired, staff, transitionMin, equipmentJustification
  if (!s.sessionLayout || !Array.isArray(s.sessionLayout.areas) || !Array.isArray(s.sessionLayout.blocks)) errors.push(`${path}: sessionLayout required (§12, one per session)`);
  else {
    const F = s.sessionLayout.field || { lengthM: 105, widthM: 68 };
    for (const a of s.sessionLayout.areas) {
      if (a.originM && (a.originM.x + a.lengthM > F.lengthM + 0.01 || a.originM.y + a.widthM > F.widthM + 0.01)) errors.push(`${path}: layout ${a.id} outside the ${F.lengthM}×${F.widthM} field`);
    }
  }
  items.forEach((b, i) => {
    const bid = ids[i] || `#${i}`;
    if (!Number.isInteger(b.coachesRequired) || b.coachesRequired < 1) errors.push(`${path} ${bid}: coachesRequired required (§12)`);
    if (!b.staff || !Number.isInteger(b.staff.required) || !Number.isInteger(b.staff.ideal)) errors.push(`${path} ${bid}: staff{required, ideal} required (§12)`);
    const t = b.transitionMin; const dur0 = Number(b.durationMin || 0);
    if (t == null || !(t >= 0 && t < dur0)) errors.push(`${path} ${bid}: transitionMin ${t} must be 0 ≤ t < durationMin ${dur0} (§12)`);
    // A block with its own equipment text (and no counts) is not the drill's
    // reference-squad equipmentCounts (those can be a 22-player list).
    const eq = b.equipment?.counts
      || ((b.equipment && (b.equipment.he || b.equipment.en)) ? null : drillsById.get(b.drillId)?.equipmentCounts)
      || {};
    const just = b.equipmentJustification;
    if (eq && ((eq.cones || 0) > 25 || (eq.miniGoals || 0) > 4) && !(just && just.he && just.en)) errors.push(`${path} ${bid}: ${eq.cones || 0} discs / ${eq.miniGoals || 0} mini-goals without equipmentJustification (§12)`);
  });
  // schema_delta_v2 §11.3 (R3-WAIT): zero players waiting — active players per block = squad; §11.2 workRest per block/drill
  const WAIT_RE = /מחכים|ממתינים|בתור|נכנס אחרי|הגל הבא|גל כניסה|נחים בצד|עומדים בצד|\bwaiting\b|\bqueue\b|\bin line\b|enters after|next wave|entry wave|resting players/i;
  const WAIT_NEG = /(?:בלי|ללא|לא|אין) תור|לא בתור|אף אחד לא מחכ(?:ה|ים)|לא מחכ(?:ה|ים)|אין ממתינים|(?:nobody|no one|no-one) (?:is )?wait(?:s|ing)?|(?:is )?not waiting|\bno queue|\bnot (?:in|from) an? (?:[a-z]+ )?queue|wait for the trigger|wait(?:s|ing)? in (?:a |their |his |the )?(?:compact )?shape|מחכים במערך|מחכים במבנה|wait(?:s|ing)? for the (?:two )?recovering teammates|wait(?:s|ing)? for the recoverers|wait(?:s|ing)? until (?:the |their )?(?:two )?recoverers|wait(?:s|ing)? as the counter players|in line with|ממתינים ל־?\d* ?החברים שחוזרים|ממתינים כשחקני התקפת הנגד/gi;
  // Oran's own session #1 is kept exactly as he wrote it (his waves included) — R3-WAIT applies to everything else.
  if (s.id !== 'session-001-oran-example') items.forEach((b, i) => {
    const bid = ids[i] || `#${i}`;
    const pa = b.playerAllocation || {};
    const n = (v) => Number(typeof v === 'object' && v ? (v.count ?? v.players ?? 0) : (v || 0));
    if (n(pa.waiting) > 0 || n(pa.resting) > 0 || n(pa.offArea) > 0) errors.push(`${path} ${bid}: players waiting/resting/off-area (§11.3 R3-WAIT)`);
    if ((pa.perArea || []).some((a) => a.active === false || a.role === 'wave')) errors.push(`${path} ${bid}: inactive or wave area (§11.3 R3-WAIT)`);
    const txt = JSON.stringify([b.procedure, b.organisation, b.flow, b.rulesConstraints]).replace(WAIT_NEG, '');
    if (WAIT_RE.test(txt)) errors.push(`${path} ${bid}: waiting wording (§11.3 R3-WAIT)`);
    const wr = b.workRest || drillsById.get(b.drillId)?.workRest;
    if (wr && !(Number(wr.reps) >= 1 && Number(wr.workSec) > 0 && Number(wr.restSec) >= 0)) errors.push(`${path} ${bid}: workRest needs reps/workSec/restSec (§11.2)`);
  });
  for (const k of ['gkNote', 'windowNote']) if (s[k] != null && !(he(s[k]) && s[k].en)) errors.push(`${path}: ${k} needs he + en (§12)`);
  const last = items[items.length - 1];
  if (last && !(he(last.successCriteria) && (typeof last.successCriteria !== 'object' || last.successCriteria.en))) {
    errors.push(`${path} ${ids[ids.length - 1]}: successCriteria (he+en) required on the last ${model === 'ptp' ? 'block (P4)' : 'part (finalGame)'}`);
  }
  return { errors, warnings, model };
}

export function depthRulesForDrill(d) {
  const errors = [];
  const warnings = [];
  const path = `drill ${d.id}`;
  if ('summary' in d) warnings.push(`${path}: deprecated "summary"`);
  if (d.source !== 'oran-example' && !(Array.isArray(d.references) && d.references.length)) errors.push(`${path}: references required (source is not oran-example)`);
  const n = pointsOf(d, new Map()).length;
  if (n < 3 || n > 5) errors.push(`${path}: needs 3–5 coaching points (has ${n})`);
  return { errors, warnings };
}

// ---------------- diagram v2 + essence (library contract 2026-11, variant A) ----------------
const DIRS = ['up', 'down', 'left', 'right', 'both'];
const FACINGS = ['up', 'down', 'left', 'right'];
const GOAL_STYLES = ['full', '5x2'];
const num = (v) => typeof v === 'number' && Number.isFinite(v);
export const ESSENCE_MAX_CHARS = 320;
export function sentenceCount(t) { return splitSentences(t).length; }

/** A short trailing "N players" / «יחד N שחקנים» line is a numbers note, not a fourth essence sentence. */
export function isPlayerTotalSentence(s) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (!t || [...t].length > 80) return false;
  return /(?:^|\s)(?:\d+\s+(?:שחקנים|players)|יחד\s+\d+|מפעיל(?:ה|ות|ים)?\s+\d+\s+שחקנים)/.test(t)
    && !/(?:נגד|versus|v\d|משחק(?:ים)?\s+\d|רונדו|הגבה|מסיר)/.test(t);
}
export function essenceSentenceCount(t) {
  const parts = splitSentences(t);
  if (parts.length && isPlayerTotalSentence(parts[parts.length - 1])) return parts.length - 1;
  return parts.length;
}

/** Problems of one essence ({he, en?}); [] when fine. */
export function essenceIssues(ess) {
  if (ess == null) return ['missing essence'];
  const he = typeof ess === 'string' ? ess : ess.he;
  if (typeof he !== 'string' || !he.trim()) return ['essence.he must be a non-empty string'];
  const out = [];
  const n = essenceSentenceCount(he);
  if (n > 3) out.push(`essence has ${n} sentences (max 3)`);
  if ([...he].length > ESSENCE_MAX_CHARS) out.push(`essence is ${[...he].length} chars (max ~${ESSENCE_MAX_CHARS})`);
  return out;
}

/** Rule check of a version:2 diagram → list of error strings (empty when valid). */
export function diagramV2Issues(dg) {
  const errs = [];
  if (!dg || typeof dg !== 'object') return ['diagram missing'];
  const c = dg.canvas || {};
  if (!(num(c.lengthM) && c.lengthM > 0 && num(c.widthM) && c.widthM > 0)) errs.push('canvas.lengthM / canvas.widthM must be positive numbers');
  if (dg.direction != null && !DIRS.includes(dg.direction)) errs.push(`direction "${dg.direction}" not in ${DIRS.join('|')}`);
  if (dg.teamLabels != null) {
    if (typeof dg.teamLabels !== 'object') errs.push('teamLabels must be an object {attack?, defense?, neutral?}');
    else for (const [k, v] of Object.entries(dg.teamLabels)) {
      if (!['attack', 'defense', 'neutral'].includes(k)) { errs.push(`teamLabels.${k} not in attack|defense|neutral`); continue; }
      for (const t of typeof v === 'string' ? [v] : Object.values(v || {})) if (typeof t !== 'string' || !t.trim() || [...t].length > 12) errs.push(`teamLabels.${k} must be 1–12 chars`);
    }
  }
  const els = Array.isArray(dg.elements) ? dg.elements : [];
  if (!els.length) errs.push('elements must be a non-empty array');
  if (errs.length) return errs;
  const cv = resolveDiagramCanvas({ ...c, canvas: c });
  const L = cv.lengthM; const W = cv.widthM; const tol = 0.5;
  const multi = cv.stationCount > 1;
  const stations = multi ? cv.origins.map((o) => ({ id: o.station, x0: o.x, y0: o.y, L: cv.stationSizeM.lengthM, W: cv.stationSizeM.widthM })) : [{ id: 1, x0: 0, y0: 0, L, W }];
  const inCanvas = (x, y) => num(x) && num(y) && x >= -tol && x <= L + tol && y >= -tol && y <= W + tol;
  const stationOf = (e, x, y) => {
    if (e.station != null) return Number(e.station);
    const s = stations.find((st) => x >= st.x0 - tol && x <= st.x0 + st.L + tol && y >= st.y0 - tol && y <= st.y0 + st.W + tol);
    return s ? s.id : 1;
  };
  const per = new Map(stations.map((st) => [st.id, { ball: 0, pass: 0, move: 0 }]));
  els.forEach((e, i) => {
    const at = `elements[${i}]`;
    if (!e || typeof e !== 'object') { errs.push(`${at}: not an object`); return; }
    if (!e.kind) { errs.push(`${at}: needs "kind" (v2 uses kind, not type)`); return; }
    if (!V2_KINDS.includes(e.kind)) { errs.push(`${at}: kind "${e.kind}" not in ${V2_KINDS.join('|')}`); return; }
    if (e.station != null && !(Number.isInteger(e.station) && e.station >= 1 && e.station <= cv.stationCount)) errs.push(`${at}: station ${e.station} outside 1..${cv.stationCount}`);
    if (e.kind === 'arrow') {
      if (!V2_ARROW_STYLES.includes(e.style)) errs.push(`${at}: arrow style "${e.style}" not in ${V2_ARROW_STYLES.join('|')}`);
      if (!inCanvas(e.x1, e.y1) || !inCanvas(e.x2, e.y2)) errs.push(`${at}: arrow x1,y1,x2,y2 must be numbers inside the ${L}×${W} canvas`);
      if (!(Number.isInteger(e.order) && e.order >= 1)) errs.push(`${at}: arrow needs order (integer ≥ 1)`);
      const st = per.get(stationOf(e, e.x1, e.y1));
      if (st && e.style === 'pass') st.pass += 1;
      if (st && e.style === 'move') st.move += 1;
      return;
    }
    if (e.kind === 'line') {
      if (!inCanvas(e.x1, e.y1) || !inCanvas(e.x2, e.y2)) errs.push(`${at}: line x1,y1,x2,y2 must be numbers inside the ${L}×${W} canvas`);
      if (e.style != null && !['solid', 'dashed'].includes(e.style)) errs.push(`${at}: line style "${e.style}" not in solid|dashed`);
      return;
    }
    if (e.kind === 'zone') {
      const zl = e.length ?? e.lengthM; const zw = e.width ?? e.widthM;
      if (!inCanvas(e.x, e.y) || !(num(zl) && num(zw)) || !inCanvas(e.x + zl, e.y + zw)) errs.push(`${at}: zone x,y,length,width must lie inside the canvas`);
      for (const k of ['label', 'rule']) {
        const t = typeof e[k] === 'string' ? e[k] : e[k]?.he;
        if (t && [...t].length > 26) errs.push(`${at}: zone ${k} longer than 26 chars (short text inside the zone)`);
      }
      return;
    }
    if (!inCanvas(e.x, e.y)) errs.push(`${at}: ${e.kind} x,y must be numbers inside the ${L}×${W} canvas`);
    if (e.kind === 'player') {
      if (!V2_TEAMS.includes(e.team)) errs.push(`${at}: player team "${e.team}" not in attack|defense|neutral|gk`);
      if (e.label != null) {
        const lab = pickLabel(e.label, 'he') || pickLabel(e.label, 'en');
        if ([...String(lab)].length > 2) errs.push(`${at}: player label "${lab}" longer than 2 chars`);
      }
      if (e.side != null && !['attack', 'defense', 'A', 'B'].includes(e.side)) errs.push(`${at}: player side "${e.side}" not in attack|defense`);
    }
    if (e.kind === 'goal' && e.style != null && !GOAL_STYLES.includes(e.style)) errs.push(`${at}: goal style "${e.style}" not in full|5x2`);
    if ((e.kind === 'goal' || e.kind === 'miniGoal') && e.facing != null && !FACINGS.includes(e.facing)) errs.push(`${at}: facing "${e.facing}" not in ${FACINGS.join('|')}`);
    if (e.kind === 'ball') { const st = per.get(stationOf(e, e.x, e.y)); if (st) st.ball += 1; }
  });
  for (const [id, c2] of per) {
    const where = multi ? `station ${id}` : 'pitch';
    if (!c2.ball) errs.push(`${where}: needs ≥1 ball`);
    if (!c2.pass) errs.push(`${where}: needs ≥1 pass arrow`);
    if (!c2.move) errs.push(`${where}: needs ≥1 move arrow`);
  }
  if (dg.phases != null) errs.push(...phasesIssues212(dg.phases, els).map((m) => `phases: ${m}`));
  return errs;
}

/** Drill / block: v2 diagram rules are errors; not-yet-migrated drills only count towards a summary warning. */
export function diagramAndEssenceRules(obj, path, { requireMigration = false } = {}) {
  const errors = []; const warnings = [];
  const migrated = Number(obj?.diagram?.version) === 2;
  if (migrated) {
    for (const m of diagramV2Issues(obj.diagram)) errors.push(`${path}: diagram v2: ${m}`);
    for (const m of essenceIssues(obj.essence)) errors.push(`${path}: ${m}`);
  } else {
    if (obj?.essence != null) for (const m of essenceIssues(obj.essence)) warnings.push(`${path}: ${m}`);
    if (requireMigration) warnings.push(`${path}: diagram not yet v2`);
  }
  return { errors, warnings, migrated, hasEssence: obj?.essence != null };
}

// ---------------- file driver ----------------
export function validateDocument(doc, schema) {
  const v = makeValidator(schema);
  const isLibrary = Array.isArray(doc.drills) && Array.isArray(doc.sessionTemplates);
  const kind = isLibrary ? 'library' : 'session';
  const res = v.run(v.def(isLibrary ? 'sessionFramework' : 'session'), doc, '$');
  const errors = [...new Set(res.errors.map((e) => `schema ${e.path}: ${e.msg}`))];
  const warnings = [...new Set(res.warnings.map((e) => `schema ${e.path}: ${e.msg}`))];
  const models = {};
  const info = [];
  if (isLibrary) {
    const drillsById = new Map(doc.drills.map((d) => [d.id, d]));
    for (const s of doc.sessionTemplates) {
      const r = depthRulesForSession(s, { drillsById });
      models[r.model] = (models[r.model] || 0) + 1;
      errors.push(...r.errors); warnings.push(...r.warnings);
    }
    for (const d of doc.drills) {
      const r = depthRulesForDrill(d);
      errors.push(...r.errors); warnings.push(...r.warnings);
    }
    // diagram v2 + essence: errors for migrated (version:2) drills/blocks, one summary warning for the rest
    const pending = [];
    for (const d of doc.drills) {
      const r = diagramAndEssenceRules(d, `drill ${d.id}`);
      errors.push(...r.errors); warnings.push(...r.warnings);
      if (!r.migrated) pending.push(d.id);
    }
    for (const s of doc.sessionTemplates) {
      for (const b of [...(s.blocks || []), ...(s.parts || [])]) {
        const r = diagramAndEssenceRules(b, `session ${s.id} ${b.id}`);
        errors.push(...r.errors); warnings.push(...r.warnings);
      }
    }
    // migration progress is information, not a warning: pin-framework pins only 0-warning libraries
    if (pending.length) info.push(`diagram v2: ${doc.drills.length - pending.length}/${doc.drills.length} drills migrated; ${pending.length} not yet (e.g. ${pending.slice(0, 3).join(', ')})`);
  } else {
    const r = depthRulesForSession(doc);
    models[r.model] = 1;
    errors.push(...r.errors); warnings.push(...r.warnings);
  }
  return {
    kind, errors, warnings, info, models,
    counts: isLibrary ? { sessions: doc.sessionTemplates.length, drills: doc.drills.length } : { sessions: 1 },
  };
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const quiet = args.includes('--quiet');
  const files = args.filter((a) => !a.startsWith('--'));
  const inputs = files.length ? files.map((f) => resolve(f)) : DEFAULT_INPUTS;
  const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
  const report = [];
  let failed = 0;
  for (const f of inputs) {
    let r;
    try { r = validateDocument(JSON.parse(readFileSync(f, 'utf8')), schema); }
    catch (e) { r = { kind: '?', errors: [`cannot read/parse: ${e.message}`], warnings: [], models: {}, counts: {} }; }
    if (r.errors.length) failed += 1;
    report.push({ file: f, ...r });
    if (!json) {
      console.log(`${r.errors.length ? 'FAIL' : 'OK  '} ${basename(f)} [${r.kind}${r.counts.drills != null ? ` · ${r.counts.sessions} sessions · ${r.counts.drills} drills` : ''}] errors ${r.errors.length} · warnings ${r.warnings.length}`);
      if (!quiet) {
        for (const e of r.errors.slice(0, 40)) console.log(`   ✖ ${e}`);
        if (r.errors.length > 40) console.log(`   … ${r.errors.length - 40} more errors`);
        for (const w of r.warnings.slice(0, 15)) console.log(`   ⚠ ${w}`);
        for (const w of r.info || []) console.log(`   ℹ ${w}`);
        if (r.warnings.length > 15) console.log(`   … ${r.warnings.length - 15} more warnings`);
      }
    }
  }
  if (json) console.log(JSON.stringify(report, null, 2));
  if (!files.length && !json) {
    // informational: the professor's live file (not used by builds while it fails)
    try {
      const live = validateDocument(JSON.parse(readFileSync(LIVE_LIBRARY, 'utf8')), schema);
      console.log(`INFO live ${basename(LIVE_LIBRARY)}: ${live.errors.length ? `FAIL ${live.errors.length} errors (not used — builds use the pinned snapshot)` : 'OK'}`);
    } catch (e) { console.log(`INFO live library unreadable: ${e.message}`); }
  }
  process.exitCode = failed ? 1 : 0;
}

import { pathToFileURL } from 'node:url';
import { phasesIssues212 } from '../js/diagram-phases.js';
if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
