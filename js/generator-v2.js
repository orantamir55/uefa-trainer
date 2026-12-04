/**
 * Schema-v2 session builder (docs/schema-v2/session-v2.schema.json).
 *
 * The v1 engine (generator.js) still does request normalisation, NLU-driven topic, age and
 * numbers resolution and the honest topic-gap message. This module turns that request into a
 * schema-v2 document built from the professor's library (taxonomy / slotRole / poolScope):
 *   - U9–U12  → structureModel "PTP-blocks", exactly P1,P2,T1,T2,T3,P3,P4 (+ closing 0–5 min)
 *   - U13+    → structureModel "four-part-11v11", exactly activation, practice, mainTraining,
 *               finalGame (no closing, session-level fallback below 20+2)
 * Session #1 (Oran's example) is used as is: his block content is cloned verbatim.
 */
import { allocatePlayers, allocate, allocateRelaxed, shapeLabel, formatLabelFor } from '../scripts/allocate.mjs';
import { syncDiagramPlayers, inclusiveGameShape, hashSeed, generateSession } from './generator.js';
import { syncV2Diagram } from './diagram-sync.js';
import { isElevenGameDrill } from './drill-ids.js';
import { drillFitsPart, isFullPitchEleven, noSessionResult, isNoSession, NO_SESSION_YET, setPartTags, getPartTags } from './part-fit.js';
import { RELEASE_CONFIG, PREVIEW_LABEL } from './release-config.js';
import { DEFAULT_OBJECTIVE_NOTE } from './request-merge.js';
import { taxonomyLabel, isContrastiveSub, contrastiveFamily, parentContentNote, CAT_TO_MOMENT, getTaxonomyIndex, getTaxonomyTags } from './taxonomy.js';

export const PTP_SLOTS = ['P1', 'P2', 'T1', 'T2', 'T3', 'P3', 'P4'];
/** Blocks a v2 session must have: all PTP slots minus a slot dropped for a hidden drill (v2.5, only P3). */
export function expectedSlots(v2, youth) {
  if (!youth) return PART_SLOTS;
  const drop = (v2?.droppedSlots?.slots || []).filter((x) => x === 'P3');
  return PTP_SLOTS.filter((x) => !drop.includes(x));
}
export const PART_SLOTS = ['activation', 'practice', 'mainTraining', 'finalGame'];
const ORAN_ID = 'session-001-oran-example';
const AGE_BANDS = ['U9-U10', 'U11-U12', 'U13', 'U14', 'U15-U16', 'U17-U19', 'senior'];
const AGE_LABEL = {
  'U9-U10': { he: 'בני 9–10', en: 'U9–U10' },
  'U11-U12': { he: 'בני 11–12', en: 'U11–U12' },
  U13: { he: 'בני 13', en: 'U13' },
  U14: { he: 'בני 14', en: 'U14' },
  'U15-U16': { he: 'בני 15–16', en: 'U15–U16' },
  'U17-U19': { he: 'בני 17–19', en: 'U17–U19' },
  senior: { he: 'בוגרים', en: 'Senior' },
};
// Role equivalence when a slot has no exact-role drill on the topic (cross-model reuse).
const ROLE_EQUIV = {
  P1: ['P1', 'activation', 'P2'],
  P2: ['P2', 'activation', 'practice', 'P1'],
  T1: ['T1', 'practice', 'T2'],
  T2: ['T2', 'practice', 'T1', 'T3', 'mainTraining'],
  T3: ['T3', 'mainTraining', 'T2'],
  P3: ['P3', 'mainTraining', 'finalGame', 'T3'],
  P4: ['P4', 'finalGame', 'P3', 'activation'],
  activation: ['activation', 'P1', 'P2'],
  practice: ['practice', 'T1', 'T2', 'P2'],
  mainTraining: ['mainTraining', 'T3', 'T2', 'P3'],
  finalGame: ['finalGame', 'P3', 'P4'],
};
const MAIN_POOL_SLOTS = new Set(['P1', 'P4', 'activation']);
/** Open pools a thin topic may borrow a general game from (honestly noted). */
const V2_GENERIC_MAINS = ['small-sided-games', 'fun-games', 'rondos', 'perception-decision-making'];
const PART_NAMES = {
  activation: { he: 'הפעלה', en: 'Activation' },
  practice: { he: 'תרגול', en: 'Practice' },
  mainTraining: { he: 'אימון מרכזי', en: 'Main training' },
  finalGame: { he: 'משחק סיום', en: 'Final game' },
};
export const PTP_DISPLAY_HEADINGS = ['P1', 'P2', 'T1', 'T2', 'T3', 'P3', 'P4'];

/** Display-only PTP heading. Map by slot id when it is one of the 7; otherwise by position (first 7). Never P5. */
export function ptpDisplayHeading(index, id) {
  const key = String(id || '');
  if (PTP_DISPLAY_HEADINGS.includes(key)) return key;
  const i = Number(index);
  if (Number.isInteger(i) && i >= 0 && i < PTP_DISPLAY_HEADINGS.length) return PTP_DISPLAY_HEADINGS[i];
  return key === 'P5' ? 'P4' : key;
}

/** Display-only descriptive titles after the PTP code (HE/EN). Not library content. */
export const PTP_BLOCK_TITLES = {
  P1: { he: 'משחק פתיחה', en: 'Opening game' },
  P2: { he: 'משחק שני', en: 'Game 2' },
  T1: { he: 'אימון 1', en: 'Train 1' },
  T2: { he: 'אימון 2', en: 'Train 2' },
  T3: { he: 'אימון 3', en: 'Train 3' },
  P3: { he: 'משחק גדול', en: 'Big game' },
  P4: { he: 'משחק סיום: תחרות', en: 'Final fun game' },
};

/** Visible PTP heading: «P1 · משחק פתיחה · 10′». Duration omitted when not passed. */
export function ptpHeadingLine(index, id, lang = 'he', durationMin) {
  const code = ptpDisplayHeading(index, id);
  const title = (PTP_BLOCK_TITLES[code] || {})[lang === 'he' ? 'he' : 'en'] || '';
  const parts = [code, title];
  if (durationMin != null && durationMin !== '') parts.push(`${durationMin}′`);
  return parts.filter(Boolean).join(' · ');
}

export const BLOCK_LABEL = {
  P1: { he: 'P1', en: 'P1' },
  P2: { he: 'P2', en: 'P2' },
  T1: { he: 'T1', en: 'T1' },
  T2: { he: 'T2', en: 'T2' },
  T3: { he: 'T3', en: 'T3' },
  P3: { he: 'P3', en: 'P3' },
  P4: { he: 'P4', en: 'P4' },
  activation: { he: 'הפעלה', en: 'Activation' },
  practice: { he: 'תרגול', en: 'Practice' },
  mainTraining: { he: 'אימון מרכזי', en: 'Main training' },
  finalGame: { he: 'משחק סיום', en: 'Final game' },
};
const PTP_MIN = { P1: 6, P2: 6, T1: 6, T2: 6, T3: 6, P3: 6, P4: 5 };
const PTP_WEIGHT = { P1: 12, P2: 12, T1: 12, T2: 14, T3: 14, P3: 16, P4: 10 };
const PART_MIN = { activation: 8, practice: 10, mainTraining: 12, finalGame: 10 };
const PART_WEIGHT = { activation: 15, practice: 20, mainTraining: 30, finalGame: 25 };
const V2_MODERN = ['scanning', 'decisionMaking', 'bodyShape', 'timing', 'communication', 'spaceExploitation', 'transitionReaction', 'unitCoordination'];
export const SCORING_BASIS = ['uefa-standard', 'national-association', 'expert-recommendation', 'oran-example'];
export const SCORING_BASIS_LABEL = {
  // wording from schema_delta_v2 §11.1 (basisNote.he shown in the app)
  'uefa-standard': { he: 'תקן אופ״א', en: 'UEFA standard' },
  'national-association': { he: 'הנחיית התאחדות', en: 'National-association guideline' },
  'expert-recommendation': { he: 'המלצה מקצועית', en: 'Professional recommendation, not a UEFA standard' },
  'oran-example': { he: 'מתוך האימון של אורן', en: "From Oran's own session" },
};

const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
const L = (he, en) => ({ he, en: en ?? he });
/** Half-pitch phase-of-play fallback drill — by its fields, never by the id string. */
const isPopFallback = (d) => d?.isPhaseOfPlay === true && d.slotRole === 'finalGame';
function v2Rng(a) {
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const num = (v) => (typeof v === 'object' && v ? Number(v.count) || 0 : Number(v) || 0);
const locStr = (v) => {
  if (v == null) return null;
  if (typeof v === 'string') return v ? L(v) : null;
  if (typeof v === 'object' && (v.he || v.en)) return { he: v.he || v.en, en: v.en || v.he };
  return null;
};

export function ageBandFor(ageYears) {
  const y = Number(ageYears) || 12;
  if (y <= 10) return 'U9-U10';
  if (y <= 12) return 'U11-U12';
  if (y === 13) return 'U13';
  if (y === 14) return 'U14';
  if (y <= 16) return 'U15-U16';
  if (y <= 19) return 'U17-U19';
  return 'senior';
}
function bandIndex(b) {
  const s = String(b || '');
  let i = AGE_BANDS.indexOf(s);
  if (i >= 0) return i;
  const m = s.match(/U(\d+)/);
  if (m) return AGE_BANDS.indexOf(ageBandFor(Number(m[1])));
  if (/senior|adult/i.test(s)) return 6;
  return -1;
}
function v2AgeDistance(d, band) {
  const want = bandIndex(band);
  const bands = [d.primaryAgeBand, ...(d.ageBands || [])].map(bandIndex).filter((i) => i >= 0);
  if (!bands.length || want < 0) return 3;
  return Math.min(...bands.map((i) => Math.abs(i - want)));
}

function v2List(doc, ...keys) {
  if (Array.isArray(doc)) return doc;
  for (const k of keys) if (Array.isArray(doc?.[k])) return doc[k];
  return [];
}

/** Index: drillId → the authored template block/part that uses it. */
function authoredIndex(templates) {
  const idx = new Map();
  for (const t of templates) {
    if (!t.structureModel) continue;
    for (const it of t.blocks || t.parts || []) {
      if (it.drillId && !idx.has(it.drillId)) idx.set(it.drillId, { template: t, item: it });
    }
  }
  return idx;
}

function categoryOfRequest(request) {
  if (request.taxonomyCategory) return request.taxonomyCategory;
  const m = request.gameMoment;
  for (const [cat, mom] of Object.entries(CAT_TO_MOMENT)) if (mom && mom === m) return cat;
  if (/setPiece/i.test(m || '')) return 'set-pieces';
  return 'in-possession';
}

function contrastConflict(wantSub, drillSub) {
  if (!wantSub || !drillSub || wantSub === drillSub) return false;
  if (!isContrastiveSub(wantSub)) return false;
  const fam = contrastiveFamily(wantSub);
  return !!fam && contrastiveFamily(drillSub) === fam;
}

/**
 * A nearest topic must never INVERT what the coach asked for. Opposite groups (a topic in one group is never
 * replaced by a topic of another group of the same set): press height; set-piece type (each its own group);
 * attacking vs defending 1v1; on regain: go forward vs secure; on loss: press at once vs drop back.
 * Counter-attack ↔ play forward on regain are the same intent (not opposites).
 */
const OPPOSITE_SETS = [
  [['high-press'], ['mid-block'], ['low-block-defending']],
  [['corners-attacking'], ['corners-defending'], ['free-kicks-attacking'], ['free-kicks-defending'], ['throw-ins'], ['pass-in-dribble-in'], ['penalties'], ['goal-kicks']],
  [['dribbling-and-1v1'], ['defending-1v1']],
  [['counter-attack', 'play-forward-on-regain'], ['secure-possession-on-regain']],
  [['counter-press'], ['recover-or-delay']],
];
export function oppositeTopics(a, b) {
  if (!a || !b || a === b) return false;
  for (const set of OPPOSITE_SETS) {
    const ga = set.findIndex((g) => g.includes(a)); const gb = set.findIndex((g) => g.includes(b));
    if (ga >= 0 && gb >= 0 && ga !== gb) return true;
  }
  return false;
}
const isOppositionTopic = (id) => OPPOSITE_SETS.some((set) => set.some((g) => g.includes(id)));

/** Score a library drill for a slot. Returns -Infinity when not allowed. */
function v2ScoreDrill(d, slot, ctx) {
  const tax = d.taxonomy || {};
  if (!ctx.anyMain && tax.mainCategory !== ctx.main) return -Infinity;
  if (ctx.allow && !ctx.allow(d, slot)) return -Infinity;
  if (ctx.maxAgeDist != null && v2AgeDistance(d, ctx.band) > ctx.maxAgeDist) return -Infinity;
  if (contrastConflict(ctx.sub, tax.subCategory)) return -Infinity;
  if (ctx.youth && (d.requiresFull11v11 || d.isFull11v11)) return -Infinity;
  const eq = ROLE_EQUIV[slot] || [slot];
  const ri = eq.indexOf(d.slotRole);
  if (ri < 0) return -Infinity;
  let s = ri === 0 ? 40 : 22 - ri * 3;
  if (ctx.sub && tax.subCategory === ctx.sub) s += 60;
  else if (MAIN_POOL_SLOTS.has(slot) && d.poolScope === 'mainCategory') s += 45;
  else s += 15;
  if (MAIN_POOL_SLOTS.has(slot)) s += d.poolScope === 'mainCategory' ? 12 : 0;
  else s += d.poolScope === 'subCategory' ? 6 : 0;
  s -= v2AgeDistance(d, ctx.band) * 9;
  if (slot === 'finalGame' && !ctx.youth && isFullPitchEleven(d)) s += 40;
  if (slot === 'finalGame' && !ctx.youth && isPopFallback(d)) s -= 20;
  if (d.source === 'oran-example' && ctx.oran) s += 30;
  s += ctx.rng() * 4;
  return s;
}

/** Choose the focus sub-category when the request names only the main category. */
function focusSub(library, main, band, slots) {
  const counts = new Map();
  for (const d of library) {
    if (d.taxonomy?.mainCategory !== main || d.poolScope !== 'subCategory') continue;
    if (!slots.includes(d.slotRole)) continue;
    const sub = d.taxonomy.subCategory;
    const sc = (counts.get(sub) || 0) + 10 - v2AgeDistance(d, band) * 3;
    counts.set(sub, sc);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || null;
}

/** Below U13 a team on one pitch never exceeds the age's game size (7v7 for U9–U10, 9v9 for U11–U12, keeper included). */
function maxSideFor(ctx) {
  if (!ctx?.youth) return null;
  return ctx.band === 'U9-U10' ? 7 : 9;
}

function pickDrills(library, slots, ctx) {
  const used = new Set(ctx.used || []);
  const lvlMemo = new Map();
  const relaxLevel = (d) => {
    if (!lvlMemo.has(d.id)) lvlMemo.set(d.id, allocateRelaxed(d, ctx.total, ctx.goalkeepers || 0, { maxSide: maxSideFor(ctx) }).level);
    return lvlMemo.get(d.id);
  };
  const picks = {};
  const order = [...slots].sort((a, b) => (MAIN_POOL_SLOTS.has(a) ? 1 : 0) - (MAIN_POOL_SLOTS.has(b) ? 1 : 0));
  for (const slot of order) {
    let best = null; let bestS = -Infinity;
    for (const d of library) {
      if (used.has(d.id)) continue;
      if (!drillFitsPart(d, slot, { youth: !!ctx.youth })) continue;
      // An 11v11 final stays a full-pitch 11v11 game even below 20+2; do not rule it out on scaling.
      const fallbackFinal = !ctx.youth && slot === 'finalGame' && (isPopFallback(d) || isElevenGameDrill(d));
      let relaxPenalty = 0;
      if (!fallbackFinal && d.scaling && ctx.total) {
        if (ctx.relaxAlloc) relaxPenalty = relaxLevel(d) * 12;
        else if (!allocate(d, ctx.total, ctx.goalkeepers || 0, { maxSide: maxSideFor(ctx) })) continue;
      }
      const s = v2ScoreDrill(d, slot, ctx) - relaxPenalty;
      if (s > bestS) { bestS = s; best = d; }
    }
    // No cross-topic borrowing: a slot the allowed topic cannot fill means the topic does not fit
    // (the caller then moves to the nearest topic, honestly labelled).
    if (!best) return null;
    used.add(best.id);
    picks[slot] = best;
  }
  return picks;
}

/* ------------------------------ numbers ------------------------------ */
function baseShape(d, item) {
  const on = d.organisationNumbers || item?.organisationNumbers || {};
  const nr = d.numericalRatio || item?.numericalRatio || {};
  const attack = Number(on.attack ?? nr.attack) || 0;
  const defense = Number(on.defense ?? nr.defense) || 0;
  const neutrals = num(on.neutrals ?? nr.neutrals ?? d.neutral);
  const gk = Number(on.gk ?? ((nr.gkAttack || 0) + (nr.gkDefense || 0))) || 0;
  return { attack: Math.max(1, attack || 3), defense: Math.max(1, defense || 3), neutrals, gk: Math.min(2, gk) };
}

export { allocatePlayers, allocate, equipmentFor };

function scaleArea(areaM, basePlayers, areaPlayers) {
  const len = Number(areaM?.length || areaM?.lengthM) || 30;
  const wid = Number(areaM?.width || areaM?.widthM) || 20;
  const f = Math.sqrt(Math.max(1, areaPlayers) / Math.max(1, basePlayers));
  const clampF = Math.min(1.6, Math.max(0.6, f));
  return { length: Math.max(10, Math.round(len * clampF)), width: Math.max(8, Math.round(wid * clampF)) };
}

const BAND_MAX = { 'U9-U10': [45, 35], 'U11-U12': [60, 45], U13: [75, 55] };
function capDims(dims, band, players) {
  const mx = BAND_MAX[band];
  if (!mx) return dims;
  let { length, width } = dims;
  if (width > length) [length, width] = [width, length];
  const f = Math.min(1, mx[0] / length, mx[1] / width);
  const minSide = Math.max(10, Math.round(Math.sqrt(Math.max(1, players) * 12)));
  return { length: Math.max(minSide, Math.round(length * f)), width: Math.max(Math.round(minSide * 0.7), Math.round(width * f)) };
}

function areaText(alloc, dims, lang) {
  const groups = new Map();
  for (const p of alloc.perArea) {
    const key = JSON.stringify(p.breakdown);
    if (!groups.has(key)) groups.set(key, { p, n: 0 });
    groups.get(key).n += 1;
  }
  const parts = [];
  for (const { p, n } of groups.values()) {
    const bd = p.breakdown;
    if (lang === 'he') {
      const bits = [`${bd.attack} נגד ${bd.defense}`];
      if (bd.neutrals) bits.push(`ועוד ${bd.neutrals === 1 ? 'נייטרל אחד' : `${bd.neutrals} נייטרלים`}`);
      if (bd.gk) bits.push(`ועוד ${bd.gk === 1 ? 'שוער' : `${bd.gk} שוערים`}`);
      if (bd.targetPlayer) bits.push(`ועוד ${bd.targetPlayer === 1 ? 'שחקן מטרה בקו הסיום' : `${bd.targetPlayer} שחקני מטרה בקווי הסיום`}`);
      const wait = bd.waiting ? `; ${bd.waiting} נכנסים בגל הבא` : '';
      parts.push(`${n > 1 ? `${n} מגרשים זהים, בכל אחד` : 'מגרש'} ${bits.join(' ')}${wait} (${p.players} שחקנים)`);
    } else {
      const bits = [`${bd.attack}v${bd.defense}`];
      if (bd.neutrals) bits.push(`+ ${bd.neutrals} neutral${bd.neutrals > 1 ? 's' : ''}`);
      if (bd.gk) bits.push(`+ ${bd.gk} GK`);
      if (bd.targetPlayer) bits.push(`+ ${bd.targetPlayer} end-line target player${bd.targetPlayer > 1 ? 's' : ''}`);
      const wait = bd.waiting ? `; ${bd.waiting} enter in the next wave` : '';
      parts.push(`${n > 1 ? `${n} identical areas, each` : 'One area'} ${bits.join(' ')}${wait} (${p.players} players)`);
    }
  }
  const dimHe = `${alloc.perArea.length > 1 ? 'כל מגרש' : 'מגרש'} ${dims.length}×${dims.width} מ'`;
  const dimEn = `${alloc.perArea.length > 1 ? 'Each area' : 'Area'} ${dims.length}×${dims.width} m`;
  return lang === 'he' ? `${dimHe}. ${parts.join('. ')}.` : `${dimEn}. ${parts.join('. ')}.`;
}

function equipmentFor(d, alloc, ballSize, item = null) {
  // per pitch: the drill's equipmentCounts cover its own authored pitches, so divide by them before scaling
  const authored = (item?.playerAllocation?.perArea || []).filter((a) => a.active !== false).length;
  const ownPitches = Math.max(1, authored || Number(d.stations?.count) || (Array.isArray(d.pitches) ? d.pitches.length : 0) || 1);
  const per = Object.fromEntries(Object.entries(d.equipmentCounts || {}).map(([k0, v]) => [k0, Math.ceil(Number(v || 0) / ownPitches)]));
  const k = alloc.perArea.length;
  const N = alloc.perArea.reduce((a, p) => a + p.players, 0);
  // equipmentFormula.perUnit (on alloc.equipment) wins for keys it names, including miniGoals
  const formula = alloc.equipment || {};
  const qty = (key) => (formula[key] != null ? Number(formula[key] || 0) : Number(per[key] || 0) * k);
  const counts = {
    balls: Math.max(qty('balls'), Math.ceil(N / 2)),
    cones: Math.max(qty('cones'), 8 * k),
    bibs: Math.max(qty('bibs'), N),
    goals: qty('goals'),
    miniGoals: qty('miniGoals'),
  };
  const he = [`${counts.balls} כדורים`, `${counts.cones} קונוסים`, `${counts.bibs} גופיות`];
  const en = [`${counts.balls} balls`, `${counts.cones} cones`, `${counts.bibs} bibs`];
  if (counts.goals) { he.push(`${counts.goals} שערים`); en.push(`${counts.goals} goals`); }
  if (counts.miniGoals) { he.push(`${counts.miniGoals} שערים קטנים`); en.push(`${counts.miniGoals} mini-goals`); }
  if (ballSize) { he.push(`כדור מספר ${ballSize}`); en.push(`size ${ballSize} ball`); }
  return { he: he.join(', '), en: en.join(', '), counts };
}

/* ------------------------------ minutes ------------------------------ */
function distribute(budget, slots, mins, weights) {
  const wsum = slots.reduce((a, s) => a + (Number(weights[s]) || 1), 0);
  const raw = slots.map((s) => (budget * (Number(weights[s]) || 1)) / wsum);
  const out = raw.map((x, i) => Math.max(mins[slots[i]], Math.floor(x)));
  let diff = budget - out.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (diff > 0 && guard++ < 1000) {
    let j = 0; let best = -Infinity;
    raw.forEach((x, i) => { const f = x - out[i]; if (f > best) { best = f; j = i; } });
    out[j] += 1; diff -= 1;
  }
  while (diff < 0 && guard++ < 2000) {
    let j = -1; let best = -Infinity;
    out.forEach((x, i) => { const room = x - mins[slots[i]]; const f = x - raw[i]; if (room > 0 && f > best) { best = f; j = i; } });
    if (j < 0) { const k = out.indexOf(Math.max(...out)); if (out[k] <= 5) break; out[k] -= 1; } else out[j] -= 1;
    diff += 1;
  }
  return out;
}

function closingMinutes(durationMin, oran) {
  if (oran && durationMin === 90) return 0;
  if (durationMin >= 105) return 5;
  if (durationMin >= 75) return 3;
  return 0;
}

function transitionFor(durationMin, isLast) {
  if (durationMin >= 75) return isLast ? 1 : 2;
  if (durationMin >= 60) return isLast ? 0 : 1;
  return 0;
}

/* ------------------------------ block content ------------------------------ */
function pickCoachingPoints(d, item) {
  const fromDrill = d.coachingPoints?.he?.length ? d.coachingPoints : null;
  const src = fromDrill || item?.coachingPoints || { he: [], en: [] };
  const he = (src.he || []).filter(Boolean).slice(0, 5);
  const en = (src.en || []).filter(Boolean).slice(0, 5);
  const extraHe = [d.objectives?.he, item?.objective?.he].filter(Boolean);
  const extraEn = [d.objectives?.en, item?.objective?.en].filter(Boolean);
  while (he.length < 3 && extraHe.length) { he.push(extraHe.shift()); en.push(extraEn.shift() || he[he.length - 1]); }
  while (he.length < 3) { he.push('לשמור על קצב משחק ועל מרחקים נכונים'); en.push('Keep game intensity and the right distances'); }
  while (en.length < he.length) en.push(he[en.length]);
  return { he, en: en.slice(0, he.length) };
}

function scoringFor(d, item, oran) {
  const sc = clone(item?.scoring || d.scoring || null) || {};
  if (!sc.text && (sc.he || sc.en)) sc.text = { he: sc.he || sc.en, en: sc.en || sc.he };
  if (!sc.text) {
    const rules = locStr(d.rules) || locStr(item?.rulesConstraints);
    sc.text = rules || L('כל שער שווה נקודה אחת.', 'A goal = 1 point.');
  }
  // schema_delta_v2 §11.1: every scoring object carries basis + basisNote {he, en}
  if (!sc.basis) sc.basis = oran || d.source === 'oran-example' ? 'oran-example' : 'expert-recommendation';
  if (!SCORING_BASIS.includes(sc.basis)) sc.basis = 'expert-recommendation';
  if (!sc.basisNote?.he) sc.basisNote = { ...SCORING_BASIS_LABEL[sc.basis] };
  return sc;
}

function onLossFor(d, item) {
  const rule = clone(item?.onLossRule || d.onLossRule || null);
  const lossObj = clone(item?.onLossOfPossession || d.onLossOfPossession || null);
  const text = locStr(rule) || locStr(lossObj?.text) || L('באיבוד הכדור עוברים מיד למעבר: הקבוצה שאיבדה לוחצת מיד, והקבוצה שחטפה משחקת קדימה.', 'On a loss — immediate transition: the team that lost presses at once, the team that won plays forward.');
  return {
    onLossRule: { type: rule?.type || lossObj?.action || 'immediate-transition', he: text.he, en: text.en },
    onLossOfPossession: { action: lossObj?.action && typeof lossObj.action === 'string' ? lossObj.action : 'immediate-transition', text },
  };
}

function pressureFor(slot, item) {
  const p = item?.pressureLevel;
  if (p && p !== 'none' && ['passive', 'semiActive', 'live'].includes(p)) return p;
  return slot === 'P1' || slot === 'activation' ? 'semiActive' : 'live';
}

function modernFor(d, item, fallbackList) {
  const raw = [...(item?.modernPrinciples || []), ...(d.modernPrinciples || []), ...(fallbackList || [])];
  const out = [...new Set(raw.filter((x) => V2_MODERN.includes(x)))];
  for (const x of ['decisionMaking', 'scanning']) if (out.length < 2 && !out.includes(x)) out.push(x);
  return out.slice(0, 4);
}

function diagramFor(d, alloc, dims) {
  const p = alloc.perArea[0].breakdown;
  const shape = {
    attack: p.attack + (p.neutrals ? Math.ceil(p.neutrals / 2) : 0) + (p.targetPlayer ? 1 : 0),
    defense: p.defense + (p.neutrals ? Math.floor(p.neutrals / 2) : 0) + (p.targetPlayer > 1 ? 1 : 0),
    gkA: p.gk >= 1 ? 1 : 0,
    gkB: p.gk >= 2 ? 1 : 0,
  };
  // Library diagram v2 is authored per base unit: a COPY is synced to the players actually placed (js/diagram-sync.js);
  // when that is not possible the authored diagram stays and the block carries the «התרשים מציג…» note (diagramNoteFor).
  if (d.diagram && Number(d.diagram.version) === 2 && (d.diagram.elements || []).length) return syncV2Diagram(d.diagram, alloc.perArea).diagram;
  const base = d.diagram && (d.diagram.elements || []).length ? d.diagram : {
    pitch: { lengthM: dims.length, widthM: dims.width, kind: 'small-sided', showMarkings: true },
    elements: [{ type: 'zone', x: 0, y: 0, lengthM: dims.length, widthM: dims.width }],
  };
  const flat = { ...clone(base), elements: (base.elements || []).filter((e) => (e.station == null || e.station === 1)) };
  delete flat.stationCount; delete flat.stationOrigins; delete flat.stationSizeM;
  const out = clone(syncDiagramPlayers(flat, shape, dims));
  if (!(out.elements || []).length) out.elements = [{ type: 'zone', x: 0, y: 0, lengthM: dims.length, widthM: dims.width }];
  return out;
}

/** «התרשים מציג X נגד Y. אצלכם: A נגד B.» — only when the v2 diagram could not be synced to the allocation. */
function diagramNoteFor(d, alloc) {
  if (!(d?.diagram && Number(d.diagram.version) === 2 && (d.diagram.elements || []).length)) return undefined;
  const r = syncV2Diagram(d.diagram, alloc.perArea);
  return r.synced ? undefined : r.note;
}

function successFor(d, item, slot) {
  const sc = locStr(item?.successCriteria) || locStr(d.successCriteria);
  if (sc) return sc;
  const obj = locStr(d.objectives) || locStr(item?.objective);
  if (slot === 'P4') {
    return L(`הקבוצה שצוברת יותר נקודות לפי חוק הניקוד מנצחת${obj ? `; הצלחה = ${obj.he}` : ''}.`, `The team with more points under the scoring rule wins${obj ? `; success = ${obj.en}` : ''}.`);
  }
  return L(`לפחות שלוש פעולות בכל סבב שמראות את הנושא${obj ? `: ${obj.he}` : ''}.`, `At least three actions per round that show the topic${obj ? `: ${obj.en}` : ''}.`);
}

function buildItem(slot, d, item, ctx, minutes, transitionMin, isPtp) {
  const base = baseShape(d, item);
  const singleArea = !isPtp && slot === 'finalGame' && (isElevenGameDrill(d) || isPopFallback(d));
  let alloc;
  let fallbackShape = null;
  if (singleArea && ctx.fallbackApplied && ctx.fallback.format === 'largest-possible-game' && isElevenGameDrill(d)) {
    // Arrive-squad allocation may shrink the numbers, but a full-pitch 11v11 final keeps 105×68 (dims below).
    const sh = inclusiveGameShape(ctx.outfield, ctx.goalkeepers);
    alloc = allocatePlayers(ctx.total, ctx.goalkeepers, { attack: sh.attack, defense: sh.defense, neutrals: 0, gk: Math.min(2, ctx.goalkeepers) }, { singleArea: ctx.total <= 24, directional: false });
    fallbackShape = sh;
  } else {
    const aopts = { base, singleArea: singleArea && ctx.total <= 24, maxSide: maxSideFor(ctx) };
    if (ctx.relaxAlloc && !singleArea) {
      const r = allocateRelaxed(d, ctx.total, ctx.goalkeepers, aopts);
      alloc = r.alloc;
      if (r.level > 0) alloc.relaxedLevel = r.level; // adapted beyond the drill's own scaling (shown as an honest note)
    } else {
      alloc = allocate(d, ctx.total, ctx.goalkeepers, aopts) || allocate({ ...d, scaling: undefined }, ctx.total, ctx.goalkeepers, aopts);
    }
  }
  if (!alloc.formatLabel) alloc.formatLabel = formatLabelFor(alloc.perArea.map((p) => ({ attack: p.breakdown.attack, defense: p.breakdown.defense, neutrals: p.breakdown.neutrals, gk: p.breakdown.gk, targets: p.breakdown.targetPlayer || 0 })));
  const b0 = base.attack + base.defense + base.neutrals + base.gk;
  const dims = (!ctx.youth && slot === 'finalGame' && isFullPitchEleven(d))
    ? { length: 105, width: 68 }
    : fallbackShape
    ? (ctx.outfield >= 19 ? { length: 70, width: 50 } : ctx.outfield >= 14 ? { length: 52, width: 40 } : { length: 40, width: 30 })
    : alloc.source === 'scaling' && alloc.units?.[0]?.areaM ? alloc.units[0].areaM
    : capDims(scaleArea(d.areaM || item?.areaM, b0, alloc.perArea[0].players), ctx.band, alloc.perArea[0].players);
  const org = L(areaText(alloc, dims, 'he'), areaText(alloc, dims, 'en'));
  const name = locStr(d.name) || locStr(item?.name) || L(slot);
  const flow = locStr(d.flow) || locStr(item?.flow) || locStr(d.howItWorks) || locStr(d.description) || L('משחק אמיתי לפי החוקים של החלק הזה.', 'A live game under the block rules.');
  const loss = onLossFor(d, item);
  const nCount = alloc.perArea[0].breakdown.neutrals;
  const neutralSrc = d.neutral || d.neutrals || item?.neutral || {};
  const neutral = {
    count: nCount,
    position: ['inside', 'wall', 'endline'].includes(neutralSrc.position) ? neutralSrc.position : 'inside',
    touchLimit: Number.isInteger(neutralSrc.touchLimit) && neutralSrc.touchLimit >= 1 ? neutralSrc.touchLimit : 2,
    canScore: false,
  };
  const bd = alloc.perArea[0].breakdown;
  const common = {
    name,
    essence: locStr(item?.essence) || locStr(d.essence) || undefined, // «המהות»: template block first, then the drill
    durationMin: minutes,
    drillId: d.id,
    organisation: org,
    authoredOrganisation: locStr(d.organisation) || locStr(item?.organisation) || undefined,
    flow,
    scoring: scoringFor(d, item, false),
    ...loss,
    coachingPoints: pickCoachingPoints(d, item),
    playerAllocation: alloc,
    neutral,
    numericalRatio: { attack: bd.attack, defense: bd.defense, neutrals: bd.neutrals, gkAttack: bd.gk >= 1 ? 1 : 0, gkDefense: bd.gk >= 2 ? 1 : 0, shape: alloc.perArea[0].shape },
    areaM: dims,
    pressureLevel: pressureFor(slot, item),
    gameScenario: locStr(item?.gameScenario) || locStr(d.description) || flow,
    diagram: diagramFor(d, alloc, dims),
    diagramNote: diagramNoteFor(d, alloc),
    equipment: equipmentFor(d, alloc, ctx.ballSize, item),
    modernPrinciples: modernFor(d, item, ctx.modernFallback),
    references: Array.isArray(d.references) && d.references.length ? clone(d.references) : undefined,
    workRest: d.workRest || d.timings || undefined,
    variations: d.progressions || d.variations || undefined,
    ageAdapted: v2AgeDistance(d, ctx.band) > 0 ? { fromBand: d.primaryAgeBand || null } : undefined,
  };
  if (isPtp) {
    const out = {
      id: slot, type: slot, tag: slot, order: PTP_SLOTS.indexOf(slot) + 1, index: PTP_SLOTS.indexOf(slot) + 1,
      phaseId: slot, phaseRole: slot, isGame: true,
      ...common,
      transitionMin, transitionMinAfter: 0, // inside the block, never extra minutes
      minDurationMin: PTP_MIN[slot],
      objective: locStr(d.objectives) || locStr(item?.objective) || undefined,
    };
    if (slot === 'P4') out.successCriteria = successFor(d, item, 'P4');
    return out;
  }
  const out = {
    id: slot, partRole: slot, partType: slot, order: PART_SLOTS.indexOf(slot) + 1,
    phaseId: slot, phaseRole: slot, isGame: true,
    ...common,
    name: locStr(d.name) ? { he: `${PART_NAMES[slot].he}: ${d.name.he || d.name.en}`, en: `${PART_NAMES[slot].en}: ${d.name.en || d.name.he}` } : PART_NAMES[slot],
    transitionMin,
    minDurationMin: PART_MIN[slot],
    objective: locStr(item?.objective) || locStr(d.objectives) || L('לתרגל את נושא האימון במשחק.', 'Apply the session topic in a game situation.'),
    procedure: locStr(item?.procedure) || locStr(d.procedure) || flow,
    rulesConstraints: locStr(item?.rulesConstraints) || locStr(d.rules) || common.scoring.text,
    loadProgression: locStr(item?.loadProgression) || progressionText(d) || L('להקל: להוסיף שחקן חופשי לקבוצה עם הכדור. להקשות: לקצר את הסבב ולהקטין את השטח.', 'Easier: add a free player to the team in possession. Harder: shorten the round and reduce the space.'),
  };
  if (slot === 'finalGame') {
    out.successCriteria = successFor(d, item, 'finalGame');
    out.fallbackRef = ctx.fallback.id;
    if (fallbackShape) out.fallbackShape = fallbackShape.shape;
  }
  return out;
}

function progressionText(d) {
  const p = d.progressions || {};
  const e = locStr(p.easier); const h = locStr(p.harder);
  if (!e && !h) return null;
  return { he: [e && `להקל: ${e.he}`, h && `להקשות: ${h.he}`].filter(Boolean).join(' '), en: [e && `Easier: ${e.en}`, h && `Harder: ${h.en}`].filter(Boolean).join(' ') };
}

function bilingualList(list, min, compose) {
  const out = [];
  for (const x of list || []) {
    const v = typeof x === 'string' ? L(x) : locStr(x);
    if (v && !out.some((o) => o.he === v.he)) out.push(v);
  }
  for (const v of compose || []) { if (out.length >= min) break; if (v && !out.some((o) => o.he === v.he)) out.push(v); }
  return out;
}

function questionsFrom(template, picks) {
  const q = template?.questionsForPlayers;
  let list = [];
  if (Array.isArray(q)) list = q.map(locStr).filter(Boolean);
  else if (q && Array.isArray(q.he)) list = q.he.map((he, i) => ({ he, en: (q.en || [])[i] || he }));
  const asPairs = (q) => {
    if (!q) return [];
    if (Array.isArray(q)) return q.map(locStr).filter(Boolean);
    if (Array.isArray(q.he) || Array.isArray(q.en)) {
      const n = Math.max((q.he || []).length, (q.en || []).length);
      return Array.from({ length: n }, (_, i) => ({ he: (q.he || [])[i] || (q.en || [])[i], en: (q.en || [])[i] || (q.he || [])[i] })).filter((v) => v.he);
    }
    const v = locStr(q);
    return v ? [v] : [];
  };
  for (const d of Object.values(picks)) {
    for (const v of asPairs(d.questionsForPlayers)) { if (v && list.length < 4 && !list.some((o) => o.he === v.he)) list.push(v); }
  }
  const generic = [
    L('מתי כדאי לשחק קדימה, ומתי לשמור על הכדור?', 'When should we play forward, and when should we keep the ball?'),
    L('מה ראית לפני שקיבלת את הכדור?', 'What did you see before you received the ball?'),
    L('מה עשינו מיד אחרי איבוד הכדור?', 'What did we do straight after losing the ball?'),
  ];
  for (const g of generic) { if (list.length >= 2) break; list.push(g); }
  return list.slice(0, 4);
}

function referencesFrom(template, picks) {
  const out = [];
  const seen = new Set();
  const add = (r) => {
    if (!r || !r.name) return;
    const key = r.name + (r.url || '');
    if (seen.has(key)) return;
    seen.add(key);
    const ref = { name: r.name, country: r.country || 'International', note: r.note || L('משתמשים בעקרונות בלבד, בלי להעתיק.', 'Principles only, not a copy.') };
    if (r.url) ref.url = r.url;
    out.push(ref);
  };
  for (const r of template?.references || []) add(r);
  for (const d of Object.values(picks)) for (const r of d.references || []) add(r);
  if (!out.length) add({ name: 'UEFA C diploma 2020 (coaching principles only, not a drill catalogue)', url: 'https://editorial.uefa.com/resources/0267-11ec01bba280-63cf6747f768-1000/uefa_diploma_c_2020_en.pdf', country: 'Europe' });
  return out.slice(0, 6);
}

const SESSION_TOPIC = {
  'in-possession': 'inPossession', 'out-of-possession': 'outOfPossession',
  'transition-defence-to-attack': 'transitionDefenceToAttack', 'transition-attack-to-defence': 'transitionAttackToDefence',
  rondos: 'rondo', 'small-sided-games': 'smallSidedGame', finishing: 'finishing', 'set-pieces': 'setPiece',
  goalkeeping: 'goalkeeping', 'ball-conditioning': 'ballConditioning', technique: 'technique',
  'perception-decision-making': 'perceptionDecisionMaking', 'fun-games': 'funGames', 'positional-unit': 'positionalUnit',
  'match-day-minus': 'matchDayMinus',
};

/**
 * Build a schema-v2 session for an already-normalised request (see generateSession in generator.js).
 * @returns {object|null} v2 session, or null when there is no content for the topic at all.
 */
/* --------------------------- topic resolution --------------------------- */
/** Max age-band distance a professor drill may be adapted across (sizes/numbers are re-allocated). */
export const V2_MAX_AGE_DIST = 2;

const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'of', 'to', 'in', 'on', 'a', 'an', 'את', 'של', 'עם', 'על', 'אל', 'או', 'גם']);
function topicTokens(id) {
  const idx = getTaxonomyIndex();
  const rec = (idx?.subCategories || []).find((x) => x.id === id) || (idx?.categories || []).find((x) => x.id === id);
  if (!rec) return new Set();
  const words = [rec.label?.he, rec.label?.en, ...(rec.synonyms?.he || []), ...(rec.synonyms?.en || []), ...String(id).split('-')]
    .filter(Boolean).join(' ').toLowerCase()
    .replace(/[^a-z0-9\u0590-\u05ff\s]/g, ' ').split(/\s+/)
    .map((w) => w.replace(/[ךםןףץ]$/, (c) => ({ 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' })[c]))
    .filter((w) => w.length >= 3 && !STOP.has(w));
  return new Set(words);
}

/**
 * Deterministic «nearest» sibling ranking inside one parent category:
 *   1) drills the auto-tagger put on BOTH sub-topics (co-occurrence), ×10
 *   2) shared vocabulary between the two sub-topics (labels + synonyms + id words), Jaccard ×100
 *   then more professor drills, then id (a–z).
 */
export function topicOverlap(a, b) {
  if (!a || !b) return 0;
  let co = 0;
  for (const rec of Object.values(getTaxonomyTags()?.drills || {})) {
    const subs = rec.subCategoryIds || [];
    if (subs.includes(a) && subs.includes(b)) co += 1;
  }
  const ta = topicTokens(a); const tb = topicTokens(b);
  let inter = 0;
  for (const w of ta) if (tb.has(w)) inter += 1;
  const uni = ta.size + tb.size - inter;
  return co * 10 + (uni ? (100 * inter) / uni : 0);
}

/**
 * avoid = the sub-topic the coach asked for but the library cannot fill: drills of a CONTRASTING sibling
 * (mid block ↔ high press, defending ↔ attacking set piece, secure ↔ play forward on regain …) are never
 * used in its place, in any slot (a nearest topic must not invert what the coach asked for).
 */
function allowFor(mode, main, sub, avoid = null) {
  let base;
  if (mode === 'strict') base = (d) => d.taxonomy?.mainCategory === main && d.taxonomy?.subCategory === sub;
  else if (mode === 'sub') base = (d, slot) => d.taxonomy?.mainCategory === main
    && (d.taxonomy?.subCategory === sub || (MAIN_POOL_SLOTS.has(slot) && d.poolScope === 'mainCategory'));
  else base = (d) => d.taxonomy?.mainCategory === main; // parent pool
  if (!avoid) return base;
  return (d, slot) => base(d, slot) && !oppositeTopics(avoid, d.taxonomy?.subCategory);
}

function fits(library, slots, base, mode, main, sub, avoid = null, knobs = null) {
  const ctx = { ...base, main, sub: mode === 'pool' ? null : sub, allow: knobs?.anyMain ? () => true : allowFor(mode, main, sub, avoid), maxAgeDist: knobs?.maxAgeDist ?? V2_MAX_AGE_DIST, relaxAlloc: !!knobs?.relaxAlloc, anyMain: !!knobs?.anyMain, rng: () => 0.5 };
  return pickDrills(library, slots, ctx);
}

/**
 * Which professor topic the v2 plan is built on.
 *  - wanted sub fits (age band within V2_MAX_AGE_DIST, every slot fillable) → that topic;
 *    a co-named topic (the coach named it next to a topic with no drills) must fill EVERY block itself;
 *  - otherwise the nearest sibling sub in the SAME parent (topicOverlap), then the parent's main pool;
 *  - nothing in the parent → null (honest message only, no plan).
 */
export function resolveV2Topic(request, library, { wanted = null, coNamed = false, emptySub = null } = {}) {
  const ageYears = Number(request.ageYears) || 12;
  const band = ageBandFor(ageYears);
  const youth = ageYears <= 12;
  const slots = youth ? PTP_SLOTS : PART_SLOTS;
  const main = categoryOfRequest(request);
  const gkReq = Math.max(0, Math.min(2, Number(request.goalkeepers) || 0));
  const outfieldReq = Math.max(1, Number(request.players) || 14);
  const base = { band, youth, total: outfieldReq + gkReq, goalkeepers: gkReq, preferPop: !youth && !(outfieldReq >= 20 && gkReq >= 2) };
  const missing = emptySub || wanted || null;
  if (wanted) {
    const mode = coNamed ? 'strict' : 'sub';
    if (fits(library, slots, base, mode, main, wanted)) return { mode: coNamed ? 'co-named' : 'topic', main, sub: wanted, allowMode: mode, missing: coNamed ? emptySub : null };
  }
  const subsInMain = [...new Set(library.filter((d) => d.taxonomy?.mainCategory === main).map((d) => d.taxonomy?.subCategory).filter(Boolean))];
  const count = (id) => library.filter((d) => d.taxonomy?.subCategory === id).length;
  if (!wanted) {
    // category-level request: the sub with most fitting professor drills for this age, then id
    const ranked = subsInMain
      .map((id) => ({ id, n: library.filter((d) => d.taxonomy?.subCategory === id && slots.includes(d.slotRole) && v2AgeDistance(d, band) <= V2_MAX_AGE_DIST).length, dist: Math.min(...library.filter((d) => d.taxonomy?.subCategory === id).map((d) => v2AgeDistance(d, band))) }))
      .sort((a, b) => a.dist - b.dist || b.n - a.n || a.id.localeCompare(b.id));
    for (const r of ranked) if (fits(library, slots, base, 'sub', main, r.id)) return { mode: 'topic', main, sub: r.id, allowMode: 'sub', missing: null };
  } else {
    // Never a contrasting sibling (mid block → high press); a general topic prefers general siblings
    // over a specific tactical variant (closing down → 1v1 defending / compactness before a press height).
    const ranked = subsInMain.filter((id) => id !== wanted && !oppositeTopics(wanted, id))
      .map((id) => ({ id, ov: topicOverlap(wanted, id), n: count(id), tier: !isOppositionTopic(wanted) && isOppositionTopic(id) ? 1 : 0 }))
      .sort((a, b) => a.tier - b.tier || b.ov - a.ov || b.n - a.n || a.id.localeCompare(b.id));
    for (const r of ranked) if (fits(library, slots, base, 'sub', main, r.id, wanted)) return { mode: 'nearest', main, sub: r.id, allowMode: 'sub', missing, overlap: r.ov, avoid: wanted };
  }
  if (fits(library, slots, base, 'pool', main, null, wanted)) return { mode: wanted ? 'nearest-pool' : 'topic', main, sub: null, allowMode: 'pool', missing: wanted ? missing : null, avoid: wanted || null };
  return null;
}

/**
 * v2.4 — «never message-only»: when resolveV2Topic finds nothing, widen step by step until a full plan exists.
 * Order (same parent first, then broader):  for the requested main category, then every other main (open pools first):
 *   1) age distance as small as possible (not capped), exact scaling;
 *   2) the nearest unit-size variant / best fit (allocateRelaxed: more or fewer units, wider unit size, legacy base shape).
 * Last resort: any drill of any category per slot. Never 11v11 below U13 (v2ScoreDrill), never waiting players.
 * Returns { topic, buildReq } (topic carries .knobs for buildSessionV2) or null only when the library has no drills at all.
 */
export function resolveV2Fallback(request, library, { wanted = null, emptySub = null } = {}) {
  const ageYears = Number(request.ageYears) || 12;
  const band = ageBandFor(ageYears);
  const youth = ageYears <= 12;
  const slots = youth ? PTP_SLOTS : PART_SLOTS;
  const main = categoryOfRequest(request);
  const gkReq = Math.max(0, Math.min(2, Number(request.goalkeepers) || 0));
  const outfieldReq = Math.max(1, Number(request.players) || 14);
  const base = { band, youth, total: outfieldReq + gkReq, goalkeepers: gkReq, preferPop: !youth && !(outfieldReq >= 20 && gkReq >= 2) };
  const missing = emptySub || wanted || main;
  const mainsAll = [...new Set(library.map((d) => d.taxonomy?.mainCategory).filter(Boolean))];
  const cnt = (m) => library.filter((d) => d.taxonomy?.mainCategory === m && slots.includes(d.slotRole)).length;
  const gi = (m) => { const i = V2_GENERIC_MAINS.indexOf(m); return i < 0 ? 99 : i; };
  const others = mainsAll.filter((m) => m !== main).sort((a, b) => gi(a) - gi(b) || cnt(b) - cnt(a) || a.localeCompare(b));
  const tiers = [{ maxAgeDist: Infinity, relaxAlloc: false }, { maxAgeDist: Infinity, relaxAlloc: true }];
  const mk = (m, sub, knobs, extra = {}) => ({
    topic: { mode: sub ? 'nearest' : 'nearest-pool', main: m, sub, allowMode: sub ? 'sub' : 'pool', missing, knobs, avoid: m === main ? wanted || null : null, ...extra },
    buildReq: { ...request, taxonomyCategory: m, taxonomySubCategory: sub },
  });
  const subsOf = (m) => [...new Set(library.filter((d) => d.taxonomy?.mainCategory === m).map((d) => d.taxonomy?.subCategory).filter(Boolean))];
  // same parent first (exact, then relaxed). If the family cannot fill every slot, keep the
  // coach's named family and fill from any topic (anyMain) rather than rebranding the plan as
  // another parent just because that parent now has more shown drills.
  for (const knobs of tiers) {
    const avoid = wanted || null;
    const ranked = subsOf(main).filter((id) => !(avoid && (id === avoid || oppositeTopics(avoid, id))))
      .map((id) => ({ id, ov: wanted ? topicOverlap(wanted, id) : 0,
        n: library.filter((d) => d.taxonomy?.subCategory === id && slots.includes(d.slotRole)).length,
        dist: Math.min(...library.filter((d) => d.taxonomy?.subCategory === id).map((d) => v2AgeDistance(d, band))) }))
      .sort((a, b) => b.ov - a.ov || a.dist - b.dist || b.n - a.n || a.id.localeCompare(b.id));
    for (const r of ranked) if (fits(library, slots, base, 'sub', main, r.id, avoid, knobs)) return mk(main, r.id, knobs);
    if (fits(library, slots, base, 'pool', main, null, avoid, knobs)) return mk(main, null, knobs);
  }
  const keepMain = { maxAgeDist: Infinity, relaxAlloc: true, anyMain: true };
  if (fits(library, slots, base, 'pool', main, null, null, keepMain)) return mk(main, null, keepMain, { broader: true });
  // only if even that cannot fill: a different parent that can fill on its own
  for (const m of others) {
    for (const knobs of tiers) {
      const ranked = subsOf(m)
        .map((id) => ({ id, ov: 0,
          n: library.filter((d) => d.taxonomy?.subCategory === id && slots.includes(d.slotRole)).length,
          dist: Math.min(...library.filter((d) => d.taxonomy?.subCategory === id).map((d) => v2AgeDistance(d, band))) }))
        .sort((a, b) => a.dist - b.dist || b.n - a.n || a.id.localeCompare(b.id));
      for (const r of ranked) if (fits(library, slots, base, 'sub', m, r.id, null, knobs)) return mk(m, r.id, knobs, { broader: true });
      if (fits(library, slots, base, 'pool', m, null, null, knobs)) return mk(m, null, knobs, { broader: true });
    }
  }
  return null;
}

/**
 * v2.4 — a professor session template that matches the age band AND the topic is used WHOLE (its own blocks and
 * drills, re-allocated for N), before assembling single drills. Several matches → the one whose title / topic words
 * best match the coach's text, then id. Returns { tpl, picks, items } or null (then drills are assembled).
 */
const TPL_STOP = new Set(['בני', 'בנות', 'אימון', 'session', 'the', 'and', 'for', 'with']);
function tplWords(x) {
  return String(x || '').toLowerCase().replace(/[^a-z0-9\u0590-\u05ff\s]/g, ' ').split(/\s+/)
    .map((w) => w.replace(/^[והבלמש](?=[\u0590-\u05ff]{3,})/, ''))
    .filter((w) => w.length >= 3 && !TPL_STOP.has(w) && !/^\d+$/.test(w));
}
export function wholeTemplateFor(templates, library, { youth, band, main, sub, total, goalkeepers, relaxAlloc = false, text = '' }) {
  const model = youth ? 'PTP-blocks' : 'four-part-11v11';
  const slots = youth ? PTP_SLOTS : PART_SLOTS;
  const byId = new Map(library.map((d) => [d.id, d]));
  const want = new Set(tplWords(text));
  const cands = [];
  for (const t of templates) {
    if (t.id === ORAN_ID || t.structureModel !== model) continue;
    if (bandIndex(t.ageBand || t.ages) !== bandIndex(band)) continue;
    if (t.taxonomy?.mainCategory !== main || (sub && t.taxonomy?.subCategory !== sub)) continue;
    const items = Object.fromEntries((t.blocks || t.parts || []).map((it) => [it.id, it]));
    // a block dropped by data/hidden-drills.json (no approved replacement) → the template runs with one block less
    const tSlots = t.droppedHiddenBlocks?.length ? slots.filter((s) => items[s]) : slots;
    const picks = {};
    let ok = true;
    for (const slot of tSlots) {
      const d = byId.get(items[slot]?.drillId);
      if (!d || (youth && (d.requiresFull11v11 || d.isFull11v11))) { ok = false; break; }
      if (!drillFitsPart(d, slot, { youth })) { ok = false; break; }
      const fallbackFinal = !youth && slot === 'finalGame' && (isPopFallback(d) || isElevenGameDrill(d));
      if (!fallbackFinal && d.scaling && !relaxAlloc && !allocate(d, total, goalkeepers, { maxSide: maxSideFor({ youth, band }) })) { ok = false; break; }
      picks[slot] = d;
    }
    if (!ok || new Set(Object.values(picks).map((d) => d.id)).size !== tSlots.length) continue;
    const words = tplWords([t.title?.he, t.title?.en, t.name?.he, t.mainTopic?.he, t.mainTopic?.en].filter(Boolean).join(' '));
    const hit = words.filter((w) => [...want].some((x) => x === w || (x.length >= 4 && (w.startsWith(x) || x.startsWith(w))))).length;
    cands.push({ tpl: t, picks, items, hit, slots: tSlots });
  }
  // a complete template on the same topic beats one that lost a hidden block (6 blocks only when nothing else fits)
  const short = (c) => (c.slots.length < slots.length ? 1 : 0);
  cands.sort((a, b) => short(a) - short(b) || b.hit - a.hit || a.tpl.id.localeCompare(b.tpl.id));
  return cands[0] || null;
}

export function buildSessionV2(request, { drillsDoc, templatesDoc }, opts = {}) {
  const aliases = templatesDoc?._templateIdAliases || {};
  if (request?.templateId && aliases[request.templateId]) request = { ...request, templateId: aliases[request.templateId] };
  const library = v2List(drillsDoc, 'drills').filter((d) => d && d.slotRole && d.taxonomy?.mainCategory);
  const templates = v2List(templatesDoc, 'templates', 'sessionTemplates');
  const authored = authoredIndex(templates);
  const ageYears = Number(request.ageYears) || 12;
  const youth = ageYears <= 12;
  const band = ageBandFor(ageYears);
  const slots = youth ? PTP_SLOTS : PART_SLOTS;
  const outfield = Math.max(1, Number(request.players) || 14);
  const goalkeepers = Math.max(0, Math.min(2, Number(request.goalkeepers) || 0));
  const total = outfield + goalkeepers;
  const durationMin = Math.max(30, Math.round(Number(request.durationMin) || 60));
  const seed = opts.seed ?? 1;
  const rng = v2Rng(hashSeed(`${seed}|v2`));
  const wantedSub = opts.wanted !== undefined ? opts.wanted : (request.taxonomySubCategory || request.requestedSubCategory || null);
  let topic = opts.topic || resolveV2Topic({ ...request, ageYears }, library, { wanted: wantedSub, coNamed: !!opts.coNamed, emptySub: opts.emptySub || null });
  if (!topic) {
    const oranTplEarly = templates.find((t) => t.id === ORAN_ID);
    const oSub = oranTplEarly?.taxonomy?.subCategory;
    const oMain = oranTplEarly?.taxonomy?.mainCategory;
    if (youth && oranTplEarly && wantedSub && wantedSub === oSub) {
      topic = { mode: 'topic', main: oMain, sub: oSub, allowMode: 'sub' };
      request = { ...request, taxonomyCategory: oMain, taxonomySubCategory: oSub };
    } else {
      return noSessionResult('part-fit');
    }
  }
  const main = topic.main || categoryOfRequest(request);
  const sub = topic.sub;
  const subHasContent = true; // resolveV2Topic only returns topics the library can fill
  const ballSize = Number(request.ballSize?.size || request.ballSize) || (ageYears <= 8 ? 3 : ageYears <= 12 ? 4 : 5);
  const full = outfield >= 20 && goalkeepers >= 2;

  // Oran's session #1 is used as is for its topic and age.
  const oranTpl = templates.find((t) => t.id === ORAN_ID);
  const oranMode = youth && !!oranTpl && sub === oranTpl.taxonomy?.subCategory && main === oranTpl.taxonomy?.mainCategory
    && (band === 'U11-U12' || (wantedSub === oranTpl.taxonomy?.subCategory));

  const ctx = { total, goalkeepers, main, sub, band, youth, rng, oran: oranMode, preferPop: !youth && !full, allow: topic.knobs?.anyMain ? () => true : allowFor(topic.allowMode, main, sub, topic.avoid || null), maxAgeDist: topic.knobs?.maxAgeDist ?? V2_MAX_AGE_DIST, relaxAlloc: !!topic.knobs?.relaxAlloc, anyMain: !!topic.knobs?.anyMain };
  let picks;
  if (oranMode) {
    picks = {};
    for (const b of oranTpl.blocks) {
      const d = library.find((x) => x.id === b.drillId);
      if (d) picks[b.id] = d;
    }
    const missing = (oranTpl.blocks || []).map((b) => b.id).filter((id) => !picks[id]);
    if (missing.length) {
      // Do not invent stubs for hidden drills and do not edit session-001: fill from shown live coverage.
      const rest = pickDrills(library, missing, { ...ctx, used: new Set(Object.values(picks).map((d) => d.id)) })
        || pickDrills(library, missing, { ...ctx, used: new Set(Object.values(picks).map((d) => d.id)), rng: () => 0.5, maxAgeDist: Infinity, relaxAlloc: true, anyMain: true, allow: () => true });
      if (rest) Object.assign(picks, rest);
      else picks = null;
    }
  }
  const tplPick = (oranMode && picks) || opts.noWholeTemplate ? null
    : wholeTemplateFor(templates, library, { youth, band, main, sub, total, goalkeepers, relaxAlloc: ctx.relaxAlloc, text: request.requestText || '' });
  const useSlots = tplPick?.slots || slots;
  if (tplPick) picks = tplPick.picks;
  else if (!(oranMode && picks)) {
    picks = pickDrills(library, slots, ctx) || pickDrills(library, slots, { ...ctx, rng: () => 0.5 });
  }
  if (!picks) return noSessionResult('part-fit');

  // primary template = the authored session most of the picked drills come from
  const tplVotes = new Map();
  for (const d of Object.values(picks)) {
    const a = authored.get(d.id);
    if (a) tplVotes.set(a.template.id, (tplVotes.get(a.template.id) || 0) + 1);
  }
  const primaryId = tplPick ? tplPick.tpl.id : [...tplVotes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const primary = oranMode ? oranTpl : templates.find((t) => t.id === primaryId) || null;
  const topicTemplate = primary && primary.taxonomy?.subCategory === sub ? primary : null;

  // The phase-of-play fallback game stays inside the plan's topic rules (never another topic's drill).
  const fbAllow = (d) => ctx.allow(d, 'finalGame');
  const fallbackDrill = library.find((d) => isPopFallback(d) && d.taxonomy?.mainCategory === main && (!sub || d.taxonomy?.subCategory === sub) && fbAllow(d))
    || library.find((d) => isPopFallback(d) && d.taxonomy?.mainCategory === main && fbAllow(d))
    || null;
  const fallback = {
    id: 'fallback-final-game',
    format: outfield >= 12 ? 'largest-possible-game' : 'phase-of-play',
    drillId: fallbackDrill?.id || primary?.fallback?.drillId || 'pop-6v5-half-01',
    when: 'outfieldPlayers < 20 OR goalkeepers < 2',
  };
  const fbShape = inclusiveGameShape(outfield, goalkeepers);
  fallback.shape = fallback.format === 'largest-possible-game' ? `${fbShape.attack}v${fbShape.defense}${goalkeepers ? `+${goalkeepers}GK` : ''}` : (fallbackDrill?.organisationNumbers?.shape || 'phase-of-play');
  fallback.note = full
    ? L('יש 20 שחקני שדה ו-2 שוערים, ולכן המשחק המסכם הוא 11 נגד 11. אם יגיעו פחות, משחקים את המשחק הגדול ביותר האפשרי או שלב משחק.', 'There are 20+2 — the final game is 11v11. If fewer arrive, it switches to the largest possible game or a phase of play.')
    : fallback.format === 'largest-possible-game'
      ? L(`הגיעו ${outfield} שחקני שדה ו־${goalkeepers} שוערים, פחות מ-20 שחקני שדה ו-2 שוערים. המשחק המסכם הוא המשחק הגדול ביותר האפשרי: ${fbShape.attack} נגד ${fbShape.defense}${goalkeepers ? ` עם ${goalkeepers === 1 ? 'שוער' : `${goalkeepers} שוערים`}` : ''}, וכל השחקנים משחקים.`, `${outfield} outfield players and ${goalkeepers} goalkeepers — fewer than 20+2. The final game is the largest possible game: ${fbShape.attack}v${fbShape.defense}${goalkeepers ? ` with ${goalkeepers} GK` : ''}, everyone in.`)
      : L(`הגיעו ${outfield} שחקני שדה ו־${goalkeepers} שוערים, פחות מ-20 שחקני שדה ו-2 שוערים. המשחק המסכם הוא שלב משחק על חצי מגרש.`, `${outfield} outfield players and ${goalkeepers} goalkeepers — fewer than 20+2. The final game is a phase of play on half a pitch.`);
  fallback.applied = !youth && !full;
  // A final game that is not an 11v11 drill (by its fields, e.g. a 6v5+GK recovery game) keeps its own shape:
  // nothing to fall back from, and it is never turned into an inclusive «largest game».
  if (!youth && picks.finalGame && !isElevenGameDrill(picks.finalGame) && !isPopFallback(picks.finalGame)) {
    const sh = picks.finalGame.organisationNumbers?.shape || picks.finalGame.numericalRatio?.shape || '';
    fallback.applied = false;
    fallback.notNeeded = true;
    if (sh) fallback.shape = sh;
    fallback.note = L(`המשחק המסכם הוא משחק מוקטן מתוך הספרייה${sh ? ` (${sh.replace(/(\d+)v(\d+)/, '$1 נגד $2').replace(/\+GK/, ' ועוד שוער')})` : ''}, ולא 11 נגד 11, ולכן אין צורך בחלופה.`, `The final game is a small-sided game from the library${sh ? ` (${sh})` : ''} — not 11v11, so no fallback is needed.`);
  }
  ctx.fallback = fallback;
  ctx.fallbackApplied = fallback.applied;
  if (!youth && fallback.applied && fallback.format === 'phase-of-play' && fallbackDrill && !Object.values(picks).some((d) => d.id === fallbackDrill.id)) {
    if (!picks.finalGame || !isElevenGameDrill(picks.finalGame)) picks.finalGame = fallbackDrill;
  }
  if (!youth && picks.finalGame && isElevenGameDrill(picks.finalGame)) {
    fallback.keptElevenFinal = true;
  }
  Object.assign(ctx, { outfield, goalkeepers, total, ballSize, modernFallback: primary?.modernPrinciples || [] });

  // minutes
  const closing = youth ? closingMinutes(durationMin, oranMode) : 0;
  const mins = youth
    ? distribute(durationMin - closing, useSlots, PTP_MIN, oranMode ? Object.fromEntries(oranTpl.blocks.map((b) => [b.id, b.durationMin])) : PTP_WEIGHT)
    : distribute(durationMin, useSlots, PART_MIN, PART_WEIGHT);

  let items;
  if (oranMode) {
    items = oranTpl.blocks.map((b, i) => {
      const d = picks[b.id];
      if (!d) return null;
      const blk = clone(b);
      blk.drillId = d.id;
      blk.durationMin = mins[i];
      blk.transitionMin = Math.min(blk.transitionMin ?? 0, Math.max(0, mins[i] - 5));
      blk.transitionMinAfter = 0; // v2: the transition lives inside the block (Oran's own convention)
      blk.minDurationMin = Math.max(PTP_MIN[b.id], Math.min(blk.minDurationMin || PTP_MIN[b.id], mins[i]));
      if (blk.minDurationMin > mins[i]) blk.minDurationMin = PTP_MIN[b.id];
      const sumAlloc = (blk.playerAllocation?.perArea || []).reduce((a, p) => a + (p.total ?? p.players ?? 0), 0) + (blk.playerAllocation?.offArea || 0);
      if (sumAlloc !== total) {
        const alloc = allocatePlayers(total, goalkeepers, baseShape(d, b));
        blk.playerAllocation = { ...alloc, authoredNote: blk.playerAllocation?.discrepancyNote || null };
        blk.allocationAdaptedFor = total;
        // authored organisation/diagram describe the 22-player example; rewrite them to the adapted squad
        if (!blk.authoredOrganisation) blk.authoredOrganisation = locStr(blk.organisation);
        const dims = { length: d.areaM?.length || blk.areaM?.length || 30, width: d.areaM?.width || blk.areaM?.width || 20 };
        blk.organisation = L(areaText(alloc, dims, 'he'), areaText(alloc, dims, 'en'));
        blk.diagram = diagramFor(d, alloc, dims);
        const note = diagramNoteFor(d, alloc);
        if (note) blk.diagramNote = note;
        else delete blk.diagramNote;
      }
      if (!blk.scoring) blk.scoring = {};
      if (!blk.scoring.basis) blk.scoring.basis = 'oran-example';
      if (!blk.scoring.basisNote?.he) blk.scoring.basisNote = { ...SCORING_BASIS_LABEL[blk.scoring.basis] };
      if (!blk.diagram) {
        const dims = { length: d.areaM?.length || 30, width: d.areaM?.width || 20 };
        blk.diagram = diagramFor(d, blk.playerAllocation, dims);
        const note = diagramNoteFor(d, blk.playerAllocation);
        if (note) blk.diagramNote = note;
      }
      if (b.id === 'P4' && !blk.successCriteria) blk.successCriteria = successFor(d, b, 'P4');
      if (!blk.coachingPoints?.he?.length) blk.coachingPoints = pickCoachingPoints(d, b);
      if (blk.pressureLevel === 'none' || !blk.pressureLevel) blk.pressureLevel = pressureFor(b.id, null);
      if (!blk.gameScenario) blk.gameScenario = locStr(d.description) || blk.flow;
      if (!blk.workRest && (d.workRest || d.timings)) blk.workRest = clone(d.workRest || d.timings); // §11.2
      if (!blk.essence && d?.essence) blk.essence = locStr(d.essence);
      blk.organisationIsOran = true;
      return blk;
    }).filter(Boolean);
  } else {
    items = useSlots.map((slot, i) => {
      const d = picks[slot];
      const a = tplPick ? { template: tplPick.tpl, item: tplPick.items[slot] } : authored.get(d.id);
      const tm = Math.min(transitionFor(durationMin, i === useSlots.length - 1), Math.max(0, mins[i] - 5));
      return buildItem(slot, d, a?.item, ctx, mins[i], tm, youth);
    });
  }

  const topicLabelHe = taxonomyLabel(sub, 'he') || taxonomyLabel(main, 'he') || 'אימון';
  const topicLabelEn = taxonomyLabel(sub, 'en') || taxonomyLabel(main, 'en') || 'Session';
  const ageLab = AGE_LABEL[band];
  const title = oranMode ? clone(oranTpl.title) : L(`${topicLabelHe} — ${ageLab.he}`, `${topicLabelEn} — ${ageLab.en}`);
  const mainTopic = locStr(topicTemplate?.mainTopic) || L(topicLabelHe, topicLabelEn);
  const objectives = (() => {
    const so = topicTemplate?.sessionObjectives;
    let list = Array.isArray(so) ? so.map(locStr).filter(Boolean) : (so?.he || []).map((he, i) => ({ he, en: (so.en || [])[i] || he }));
    if (!list.length) list = items.map((it) => it.objective).filter(Boolean).slice(0, 3);
    if (!list.length) list = [L(`לתרגל את «${topicLabelHe}» במצבי משחק אמיתיים`, `Apply “${topicLabelEn}” in real game situations`)];
    return list.slice(0, 4);
  })();
  const blockNamesHe = items.map((it) => `${BLOCK_LABEL[it.id].he}: ${(it.name?.he || '').replace(/^[^:]+:\s*/, '')}`);
  const professionalSummary = locStr(topicTemplate?.professionalSummary) && topicTemplate === primary && !opts.composeSummary
    ? L(`${topicTemplate.professionalSummary.he} ${youth ? 'שבעה בלוקים' : 'ארבעה חלקים'} מהפשוט למורכב: ${blockNamesHe.join(' · ')}.`, `${topicTemplate.professionalSummary.en || topicTemplate.professionalSummary.he} ${youth ? 'Seven blocks' : 'Four parts'} from simple to complex: ${items.map((it) => `${BLOCK_LABEL[it.id].en}: ${(it.name?.en || '').replace(/^[^:]+:\s*/, '')}`).join(' · ')}.`)
    : L(`אימון «${topicLabelHe}» ל${ageLab.he}: ${youth ? 'שבעה בלוקים' : 'ארבעה חלקים'} מהפשוט למורכב, תחת לחץ של משחק אמיתי: ${blockNamesHe.join(' · ')}.`, `A “${topicLabelEn}” session for ${ageLab.en}: ${youth ? 'seven blocks' : 'four parts'} from simple to complex under real game pressure — ${items.map((it) => `${BLOCK_LABEL[it.id].en}: ${(it.name?.en || '').replace(/^[^:]+:\s*/, '')}`).join(' · ')}.`);

  const notes = [];

  const adaptedBands = [...new Set(Object.values(picks).filter((d) => v2AgeDistance(d, band) > 0).map((d) => d.primaryAgeBand).filter(Boolean))];
  if (!oranMode && adaptedBands.length) {
    notes.push(L(`חלק מהתרגילים נכתבו במקור ל${adaptedBands.map((b) => AGE_LABEL[ageBandFor(Number((b.match(/\d+/) || [12])[0]))]?.he || b).join(', ')}; הגדלים והמספרים הותאמו ל${ageLab.he}.`, `Some drills were written for ${adaptedBands.join(', ')}; sizes and numbers were adapted to ${ageLab.en}.`));
  }
  const offSub = sub ? items.filter((it) => !MAIN_POOL_SLOTS.has(it.id) && picks[it.id]?.taxonomy?.subCategory && picks[it.id].taxonomy.subCategory !== sub && picks[it.id].poolScope === 'subCategory') : [];
  if (!oranMode && offSub.length) {
    const subsHe = [...new Set(offSub.map((it) => taxonomyLabel(picks[it.id].taxonomy.subCategory, 'he')).filter(Boolean))];
    const subsEn = [...new Set(offSub.map((it) => taxonomyLabel(picks[it.id].taxonomy.subCategory, 'en')).filter(Boolean))];
    notes.push(L(`עדיין אין מספיק תרגילים ל«${topicLabelHe}» בגיל הזה: ${offSub.map((it) => BLOCK_LABEL[it.id].he).join(', ')} מגיעים מתת־נושא קרוב (${subsHe.join(', ')}).`, `Not enough “${topicLabelEn}” drills for this age yet: ${offSub.map((it) => it.id).join(', ')} come from a related sub-topic (${subsEn.join(', ')}).`));
  }
  if (!oranMode && ctx.borrowed?.length) {
    const nSub = Object.values(picks).filter((d) => d.taxonomy?.subCategory === sub).length;
    notes.push(L(`במאגר יש כרגע רק ${nSub} תרגילים ל«${topicLabelHe}» שמתאימים לגיל הזה, ולכן ${ctx.borrowed.map((x) => BLOCK_LABEL[x].he).join(', ')} הם משחק כללי מהמאגר הפתוח.`, `The library has only ${nSub} “${topicLabelEn}” drills for this age, so ${ctx.borrowed.map((x) => BLOCK_LABEL[x].en).join(', ')} use a general game from the open pool.`));
  }
  const relaxedItems = items.filter((it) => it.playerAllocation?.relaxedLevel);
  if (!oranMode && relaxedItems.length) {
    const squadHe = `${outfield} שחקני שדה${goalkeepers ? ` ו${goalkeepers === 1 ? 'שוער' : `־${goalkeepers} שוערים`}` : ''}`;
    const squadEn = `${outfield} outfield players${goalkeepers ? ` and ${goalkeepers} GK` : ''}`;
    notes.push(L(`עם ${squadHe} חילקנו מחדש את הקבוצה ב${relaxedItems.map((it) => BLOCK_LABEL[it.id].he).join(', ')}, כי המספר הזה לא תואם לטווח ש${relaxedItems.length === 1 ? 'התרגיל נכתב' : 'התרגילים נכתבו'} לו. כולם משחקים ואף אחד לא מחכה.`, `With ${squadEn} the group was re-split in ${relaxedItems.map((it) => BLOCK_LABEL[it.id].en).join(', ')}, because that number is outside the range ${relaxedItems.length === 1 ? 'the drill is' : 'the drills are'} written for. Everyone plays, nobody waits.`));
  }
  if (fallback.applied) notes.push(fallback.note);

  const session = {
    schemaVersion: '2.0',
    id: `v2-${band}-${sub || main}-${total}p-${durationMin}m-${seed}`,
    templateId: primary?.id || null,
    source: oranMode ? 'oran-example' : 'generated',
    structureModel: youth ? 'PTP-blocks' : 'four-part-11v11',
    format: youth ? 'block-session' : '11v11',
    formatId: youth ? 'pt-blocks' : '11v11',
    formatLabel: youth ? L('משחק–אימון–משחק (7 בלוקים)', 'Play–Train–Play (7 blocks)') : L('אימון 11 נגד 11 בארבעה חלקים', 'Four-part 11v11 session'),
    title,
    ages: band,
    ageBand: band,
    ageCategory: request.ageCategory || request.ageGroup || band,
    ageYears,
    numberOfPlayers: total,
    players: total,
    plannedPlayers: total,
    outfieldPlayers: outfield,
    goalkeepers,
    duration: durationMin,
    durationMin,
    mainTopic,
    centralFocus: mainTopic,
    emphasis: mainTopic,
    sessionObjectives: objectives,
    professionalSummary,
    sessionSummary: professionalSummary,
    targetLicenceLevel: 'C',
    references: referencesFrom(oranMode ? null : topicTemplate || primary, oranMode ? {} : picks),
    taxonomy: { mainCategory: main, subCategory: sub || null },
    sessionTopic: SESSION_TOPIC[main] || 'inPossession',
    gameMoment: request.gameMoment || CAT_TO_MOMENT[main] || null,
    ballSize: [3, 4, 5].includes(ballSize) ? ballSize : 4,
    seed: typeof seed === 'number' || typeof seed === 'string' ? seed : null,
    generatedAt: new Date().toISOString(),
    contentNotes: notes,
    requestedSubCategory: wantedSub || null,
  };
  if (!session.references.length || oranMode) {
    if (oranMode) delete session.references; // Oran's example carries no public references
  }
  if (session.taxonomy.subCategory == null) {
    const votes = new Map();
    for (const d of Object.values(picks)) if (d.taxonomy?.subCategory) votes.set(d.taxonomy.subCategory, (votes.get(d.taxonomy.subCategory) || 0) + 1);
    session.taxonomy.subCategory = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || primary?.taxonomy?.subCategory;
    if (!session.taxonomy.subCategory) delete session.taxonomy.subCategory;
  }
  if (youth) {
    session.structure = items.map((it) => it.id);
    session.structureCodes = items.map((it) => it.id);
    // v2.5: a block whose drill is hidden (data/hidden-drills.json) with no approved replacement is dropped
    const dropped = PTP_SLOTS.filter((x) => !items.some((it) => it.id === x));
    if (dropped.length) session.droppedSlots = { slots: dropped, reason: { he: 'התרגיל של הבלוק הוסתר זמנית ואין לו תחליף מאושר, ולכן הזמן חולק בין שאר הבלוקים.', en: 'This block\'s drill is hidden in v2.5 with no approved replacement; its minutes went to the other blocks.' } };
    session.blocks = items;
    session.closing = { durationMin: closing, label: L('שחרור ושיחה', 'Cool-down & talk') };
    session.questionsForPlayers = questionsFrom(oranMode ? oranTpl : topicTemplate || primary, picks);
    session.time = {
      accounting: 'blocks-include-transitions',
      durationMin,
      blockMinutes: items.map((b) => b.durationMin),
      closingMin: closing,
      transitionTotal: items.reduce((a, b) => a + (b.transitionMin || 0), 0),
      totalCheck: items.reduce((a, b) => a + b.durationMin, 0) + closing,
    };
    if (oranMode && oranTpl.editorNotes) session.editorNotes = clone(oranTpl.editorNotes);
  } else {
    session.parts = items;
    session.requirements = { minOutfieldPlayers: 20, minGoalkeepers: 2, fallbackFormat: fallback.format };
    session.fallback = fallback;
    const tplForLists = topicTemplate || primary || {};
    const cpPool = items.flatMap((it) => (it.coachingPoints.he || []).map((he, i) => ({ he, en: it.coachingPoints.en?.[i] || he })));
    session.keyPrinciples = bilingualList(tplForLists.keyPrinciples, 3, cpPool);
    session.commonMistakes = bilingualList(tplForLists.commonMistakes, 3, [
      L('השחקנים מחכים לכדור במקום לנוע לפני המסירה', 'Players wait for the ball instead of moving before the pass'),
      L('השחקנים לא מסתכלים סביב לפני קבלת הכדור, ולכן ההחלטה מאחרת', 'No scan before receiving — the decision comes late'),
      L('אחרי איבוד הכדור הקבוצה עוצרת במקום להגיב מיד', 'After a loss the team stops instead of reacting at once'),
    ]);
    session.coachingCues = bilingualList(tplForLists.coachingCues, 3, [L('מסתכלים לפני הקבלה!', 'Look before!'), L('קדימה כשאפשר', 'Forward when you can'), L('איבדנו? מגיבים מיד!', 'React straight after a loss!')]);
    session.modernPrinciples = [...new Set(items.flatMap((it) => it.modernPrinciples))];
    session.questionsForPlayers = questionsFrom(tplForLists, picks);
    session.time = {
      accounting: 'parts-include-transitions',
      durationMin,
      partMinutes: items.map((p) => p.durationMin),
      transitionTotal: items.reduce((a, b) => a + (b.transitionMin || 0), 0),
      totalCheck: items.reduce((a, b) => a + b.durationMin, 0),
    };
  }
  // review wave: wave 1 = four-part 11v11 sessions + Oran's session-001; PTP plans otherwise are wave 2 (preview)
  session.review = (youth && !oranMode)
    ? { wave: 2, approved: false, label: { ...PREVIEW_LABEL } }
    : { wave: 1, approved: true };
  const sameTopicTpl = topicTemplate ? { ...topicTemplate, __sameTopic: true } : null;
  addLayoutAndStaff(session, oranMode ? { template: oranTpl, copyTemplate: total === Number(oranTpl.players || 0) + Number(oranTpl.goalkeepers || 0) || !items.some((x) => x.allocationAdaptedFor) } : { template: sameTopicTpl });
  return session;
}


/* ---------------- round-4 fields: sessionLayout, coachesRequired, staff, equipmentJustification, gkNote ---------------- */
const DISC_COLOURS = [['לבן', 'white'], ['צהוב', 'yellow'], ['כתום', 'orange'], ['אדום', 'red'], ['כחול', 'blue'], ['ירוק', 'green'], ['סגול', 'purple'], ['ורוד', 'pink'], ['שחור', 'black'], ['תכלת', 'light blue'], ['חום', 'brown'], ['אפור', 'grey'], ['זהב', 'gold'], ['כסף', 'silver']];
const FIELD = { lengthM: 105, widthM: 68 };
const GAP_M = 3;
function shelfPack(sizes) {
  // place rectangles row by row inside the 105×68 field; returns origins or null when they do not fit
  const out = []; let x = 0; let y = 0; let rowH = 0;
  for (const { lengthM: L0, widthM: W0 } of sizes) {
    if (x > 0 && x + L0 > FIELD.lengthM) { x = 0; y += rowH + GAP_M; rowH = 0; }
    if (L0 > FIELD.lengthM || y + W0 > FIELD.widthM) return null;
    out.push({ x, y }); x += L0 + GAP_M; rowH = Math.max(rowH, W0);
  }
  return out;
}
/** Adds the professor's round-4 fields to a generated document (Oran's session keeps his authored values). */
export function addLayoutAndStaff(session, { template = null, copyTemplate = false } = {}) {
  const items = session.blocks || session.parts || [];
  const areas = [];
  const layoutBlocks = [];
  for (const it of items) {
    const per = it.playerAllocation?.perArea || [];
    const dims = it.areaM || { length: 30, width: 20 };
    let sizes = per.map((a) => ({ lengthM: Math.min(FIELD.lengthM, Number(a.areaM?.length || dims.length) || 30), widthM: Math.min(FIELD.widthM, Number(a.areaM?.width || dims.width) || 20) }));
    let origins = shelfPack(sizes);
    if (!origins) { // too big together: shrink every pitch evenly until they fit (never overlap)
      for (let f = 0.95; f > 0.3 && !origins; f -= 0.05) {
        const sz = sizes.map((z) => ({ lengthM: Math.max(10, Math.floor(z.lengthM * f)), widthM: Math.max(8, Math.floor(z.widthM * f)) }));
        const o = shelfPack(sz);
        if (o) { sizes = sz; origins = o; }
      }
      origins = origins || sizes.map(() => ({ x: 0, y: 0 }));
    }
    const ids = [];
    per.forEach((a, i) => {
      const z = sizes[i]; const o = origins[i];
      // same size + same spot as an area already marked → reuse it (no discs move between blocks)
      let ar = areas.find((r) => r.lengthM === z.lengthM && r.widthM === z.widthM && r.originM.x === o.x && r.originM.y === o.y && !ids.includes(r.id));
      if (!ar) {
        const c = DISC_COLOURS[areas.length % DISC_COLOURS.length];
        ar = { id: `area-${areas.length + 1}`, lengthM: z.lengthM, widthM: z.widthM, originM: { x: o.x, y: o.y }, colour: { he: c[0], en: c[1] }, cones: z.lengthM >= 30 || z.widthM >= 30 ? 6 : 4, usedBy: [] };
        areas.push(ar);
      }
      ar.usedBy.push(`${it.id}:${a.areaId || `pitch-${i + 1}`}`);
      if (copyTemplate) { ids.push(ar.id); return; } // Oran's authored allocation stays exactly as written
      a.layoutAreaId = ar.id;
      if (i > 0 && !a.restart) a.restart = { mode: 'self', he: 'הקבוצה שספגה שער, או שהכדור יצא לטובתה, מחדשת את המשחק מהקו שלה בלי המאמן.', en: 'The team that conceded, or whose ball went out, restarts from its own line, without the coach.' };
      ids.push(ar.id);
    });
    const counts = it.equipment?.counts || {};
    const cones = Math.max(Number(counts.cones || 0), ids.reduce((x, id) => x + (areas.find((r) => r.id === id)?.cones || 4), 0));
    const miniGoals = Number(counts.miniGoals || 0);
    if (!copyTemplate || it.coachesRequired == null) it.coachesRequired = 1; // secondary pitches restart themselves
    if (!copyTemplate || !it.staff) {
      it.staff = {
        required: it.coachesRequired,
        ideal: per.length > 1 ? 2 : 1,
        note: per.length > 1
          ? L('מאמן אחד עומד במגרש הראשי, ובשאר המגרשים השחקנים מחדשים לבד מהקו. מאמן שני יכול לעזור, אבל הוא לא חובה.', 'One coach on the main pitch; the other pitches restart themselves from the line. A second coach helps but is not required.')
          : L('יש מגרש אחד, ולכן מאמן אחד מספיק.', 'One coach is enough — one pitch.'),
      };
    }
    if ((cones > 25 || miniGoals > 4) && !it.equipmentJustification) {
      it.equipmentJustification = {
        reason: 'parallel-pitches', pitches: per.length, miniGoals, cones, alternative: 'tall-cone-gates-2m',
        he: `${per.length} מגרשים פועלים במקביל כדי שאף שחקן לא ימתין, ולכן ${miniGoals ? `${miniGoals} שערים קטנים ו־` : ''}${cones} צלחות סימון. אם אין מספיק שערים קטנים, אפשר לבנות שער משני קונוסים גבוהים ברוחב 2 מטרים במקום כל שער קטן חסר.`,
        en: `${per.length} pitches run in parallel so that no player waits, hence ${miniGoals ? `${miniGoals} mini-goals and ` : ''}${cones} marker discs. Alternative with fewer mini-goals: a 2 m gate of tall cones in place of every extra mini-goal.`,
        basis: 'expert-recommendation',
      };
    }
    layoutBlocks.push({ block: it.id, areas: ids, cones, miniGoals, coachesRequired: it.coachesRequired });
  }
  const coaches = Math.max(1, ...items.map((x) => x.coachesRequired || 1));
  if (copyTemplate && template?.sessionLayout) session.sessionLayout = clone(template.sessionLayout);
  else {
    session.sessionLayout = {
      field: { ...FIELD }, premarked: true, areas, blocks: layoutBlocks,
      totals: { cones: areas.reduce((x, a) => x + a.cones, 0), miniGoals: Math.max(0, ...layoutBlocks.map((b) => b.miniGoals)), coachesRequired: coaches },
      note: L('מסמנים את כל האזורים לפני האימון, וכל אזור בצבע צלחות משלו. בין החלקים לא מזיזים צלחות, רק שערים קטנים. זמן המעבר כלול בזמן של כל חלק.', 'Every area is marked before the session, each in its own disc colour. Between parts no discs move, only mini-goals; the transition is counted inside the part.'),
      basis: 'expert-recommendation',
    };
  }
  session.coachesRequired = copyTemplate && template?.coachesRequired != null ? template.coachesRequired : coaches;
  session.staff = copyTemplate && template?.staff ? clone(template.staff) : {
    required: coaches, ideal: Math.max(coaches, ...items.map((x) => x.staff?.ideal || 1)),
    note: L('מאמן אחד מספיק לכל האימון. מאמן שני יכול לעזור במגרשים המקבילים.', 'One coach is enough for the whole session; a second coach helps on the parallel pitches.'),
  };
  // keepers who play outfield in some blocks
  const gk = Number(session.goalkeepers) || 0;
  if (copyTemplate && template?.gkNote) session.gkNote = clone(template.gkNote);
  else if (gk > 0) {
    const outfield = items.filter((it) => !(it.playerAllocation?.perArea || []).some((a) => (a.breakdown?.gk || 0) > 0));
    if (outfield.length) {
      const he = outfield.map((x) => BLOCK_LABEL[x.id]?.he || x.id).join(', ');
      const en = outfield.map((x) => BLOCK_LABEL[x.id]?.en || x.id).join(', ');
      const mins = outfield.reduce((x, it) => x + (it.durationMin || 0), 0);
      session.gkNote = L(`${gk === 1 ? 'השוער משחק כשחקן שדה' : 'השוערים משחקים כשחקני שדה'} בבלוקים: ${he} (${mins} דקות בסך הכול).`, `The goalkeeper${gk === 1 ? ' plays' : 's play'} outfield in: ${en} (${mins} min in total).`);
    }
  }
  if (template?.windowNote && (copyTemplate || template.__sameTopic)) session.windowNote = clone(template.windowNote);
  return session;
}

/** Steps for the field timer: one per block/part, transitions inside the block time. */
export function v2FieldSteps(session) {
  const items = session?.blocks || session?.parts || [];
  return items.map((it, i) => ({ item: it, idx: i, count: items.length, durationMin: it.durationMin }));
}

/** Move minutes into/out of one block while keeping the session total and every minimum. */
export function rebalanceV2(session, itemId, delta) {
  const items = session.blocks || session.parts || [];
  const target = items.find((x) => x.id === itemId);
  if (!target || !delta) return session;
  const minOf = (x) => x.minDurationMin || (session.blocks ? PTP_MIN[x.id] : PART_MIN[x.id]) || 5;
  if (delta < 0 && target.durationMin - 1 < minOf(target)) return session;
  const others = items.filter((x) => x !== target).sort((a, b) => b.durationMin - a.durationMin);
  const donor = delta > 0 ? others.find((x) => x.durationMin - 1 >= minOf(x)) : others[others.length - 1];
  if (!donor) return session;
  target.durationMin += delta > 0 ? 1 : -1;
  donor.durationMin += delta > 0 ? -1 : 1;
  for (const x of items) if ((x.transitionMin || 0) > x.durationMin - 5) { x.transitionMin = Math.max(0, x.durationMin - 5); }
  if (session.time) {
    if (session.blocks) session.time.blockMinutes = items.map((x) => x.durationMin);
    else session.time.partMinutes = items.map((x) => x.durationMin);
    session.time.totalCheck = items.reduce((a, x) => a + x.durationMin, 0) + (session.closing?.durationMin || 0);
    session.time.transitionTotal = items.reduce((a, x) => a + (x.transitionMin || 0), 0);
  }
  return session;
}

/** Full v2 generation: v1 engine for the request (NLU, ages, numbers) + the v2 document / honest notice. */
export function generateSessionV2(request, ctx, opts = {}) {
  const s = generateSession(request, ctx, opts);
  return attachV2Doc(s, { drillsDoc: ctx.drillsDoc, templatesDoc: ctx.templatesDoc });
}

function topicName(id, lang) {
  return taxonomyLabel(id, lang) || (lang === 'he' ? 'הנושא' : 'the topic');
}

/** Honest notice for the coach view: which topic was missing and which one the plan uses. */
export function v2TopicNotice(topic, { wanted = null, emptySub = null, main = null, contrast = [] } = {}) {
  const missing = topic?.missing || emptySub || wanted;
  const P = topic?.main || main;
  if (!topic && missing && contrast.length) {
    const he = contrast.map((id) => `«${topicName(id, 'he')}»`).join(' או ');
    const en = contrast.map((id) => `“${topicName(id, 'en')}”`).join(' or ');
    return {
      mode: 'clarify', missing, used: null, chips: contrast.map(topicChip),
      he: `לנושא «${topicName(missing, 'he')}» אין עדיין תרגילים שמתאימים לגיל ולמספר השחקנים שלכם. בנושא הזה יש רק ${he}. זה נושא אחר, ולכן לא בנינו עליו. לבנות על אחד מהם?`,
      en: `The professor's library has no “${topicName(missing, 'en')}” drills that fit this age and player count yet. The main topic only has ${en} — that is something different, so no session was built on it. Build on one of them?`,
    };
  }
  if (!topic) {
    const what = missing || P;
    return {
      mode: 'none', missing: missing || null, used: null,
      he: missing
        ? `לנושא «${topicName(missing, 'he')}» אין עדיין תרגילים, וגם בנושא הרחב «${topicName(P, 'he')}» אין תרגילים שמתאימים לגיל ולמספר השחקנים שלכם, ולכן לא בנינו אימון.`
        : `לנושא «${topicName(what, 'he')}» אין עדיין תרגילים בספריית הפרופסור שמתאימים לגיל ולמספר השחקנים שלכם, ולכן לא בנינו אימון.`,
      en: missing
        ? `The professor's library has no drills yet for “${topicName(missing, 'en')}”, and none in the main topic “${topicName(P, 'en')}” that fit this age and player count — so no session was built.`
        : `The professor's library has no drills yet for “${topicName(what, 'en')}” that fit this age and player count — so no session was built.`,
    };
  }
  if (topic.mode === 'co-named') {
    return {
      mode: 'co-named', missing, used: topic.sub,
      he: `לנושא «${topicName(missing, 'he')}» אין עדיין תרגילים. בנינו את כל האימון על «${topicName(topic.sub, 'he')}», שגם אותו ביקשתם.`,
      en: `The professor's library has no drills yet for “${topicName(missing, 'en')}”. The whole session is built on “${topicName(topic.sub, 'en')}”, which you also asked for.`,
    };
  }
  if (topic.mode === 'alt-named') {
    const usedHe = topic.altIsCategory && topic.sub ? `«${topicName(topic.main, 'he')}» (${topicName(topic.sub, 'he')})` : topic.sub ? `«${topicName(topic.sub, 'he')}»` : `«${topicName(topic.main, 'he')}»`;
    const usedEn = topic.altIsCategory && topic.sub ? `“${topicName(topic.main, 'en')}” (${topicName(topic.sub, 'en')})` : topic.sub ? `“${topicName(topic.sub, 'en')}”` : `“${topicName(topic.main, 'en')}”`;
    return {
      mode: 'alt-named', missing, used: topic.sub || topic.main,
      label: { he: `בנינו על נושא נוסף שביקשת: ${usedHe}`, en: `Built on another topic you asked for: ${usedEn}` },
      he: `לנושא «${topicName(missing, 'he')}» אין עדיין תרגילים שמתאימים לגיל ולמספר השחקנים שלכם. בנינו על ${usedHe}, שגם אותו ביקשתם.`,
      en: `The professor's library has no “${topicName(missing, 'en')}” drills that fit this age and player count yet. The session is built on ${usedEn}, which you also asked for.`,
    };
  }
  if (topic.mode === 'nearest' || topic.mode === 'nearest-pool') {
    const usedHe = topic.sub ? `«${topicName(topic.sub, 'he')}»` : `«${topicName(P, 'he')}» (הנושא הרחב)`;
    const usedEn = topic.sub ? `“${topicName(topic.sub, 'en')}”` : `“${topicName(P, 'en')}” (general)`;
    return {
      mode: topic.mode, missing, used: topic.sub || P, ...(topic.broader ? { broader: true } : {}),
      label: { he: `הנושא הקרוב ביותר: ${usedHe}`, en: `Nearest topic: ${usedEn}` },
      he: `לנושא «${topicName(missing, 'he')}» אין עדיין תרגילים שמתאימים לגיל ולמספר השחקנים שלכם. הנושא הקרוב ביותר: ${usedHe}, ועליו בנינו את האימון.`,
      en: `The professor's library has no “${topicName(missing, 'en')}” drills that fit this age and player count yet. Nearest topic: ${usedEn} — the session below is built on it.`,
    };
  }
  return null;
}

/**
 * The coach view's only plan source (shared by the app, generateSessionV2 and the tests):
 * builds the v2 document for the engine's request, or — when the professor's library cannot —
 * leaves session.v2 null with an honest topic notice. Never an old-format plan.
 */
export function wave2GateMode(opts = {}) {
  const g = opts.wave2Gate || RELEASE_CONFIG.wave2Gate;
  return g === 'hard' ? 'hard' : g === 'preview' ? 'preview' : 'off';
}

/** Contrasting siblings that exist in the parent (offered to the coach as a clarifying choice, never substituted). */
function topicChip(id) {
  const idx = getTaxonomyIndex() || {};
  const sub = (idx.subCategories || []).find((x) => x.id === id);
  return { id, subCategoryId: sub ? id : null, categoryId: sub ? sub.categoryId : id, label: { he: topicName(id, 'he'), en: topicName(id, 'en') } };
}

function contrastSiblings(library, main, wanted) {
  if (!wanted) return [];
  return [...new Set(library.filter((d) => d.taxonomy?.mainCategory === main).map((d) => d.taxonomy?.subCategory)
    .filter((id) => id && oppositeTopics(wanted, id)))].sort();
}

/**
 * Wave-2 hard gate (U9–U12): the only approved plan below U13 is Oran's session-001 (wave 1, PTP).
 * Fallback policy on allowed content only: its topic → the plan; same parent → «הנושא הקרוב ביותר»;
 * a co-named topic → built on it; otherwise an honest message, no plan. Never 11v11.
 */
function gatedYouthTopic(req, r, wanted, emptySub, library, templatesDoc) {
  const oran = v2List(templatesDoc, 'templates', 'sessionTemplates').find((t) => t.id === ORAN_ID);
  if (!oran) return null;
  const oMain = oran.taxonomy?.mainCategory; const oSub = oran.taxonomy?.subCategory;
  const main = categoryOfRequest(req);
  const missing = wanted || emptySub || null;
  const build = (mode, extra = {}) => ({ topic: { mode, main: oMain, sub: oSub, allowMode: 'sub', missing: mode === 'topic' ? null : missing, ...extra }, buildReq: { ...req, taxonomyCategory: oMain, taxonomySubCategory: oSub } });
  if (main === oMain && (!wanted || wanted === oSub)) return emptySub ? build('co-named', { missing: emptySub }) : build('topic');
  if (main === oMain && !oppositeTopics(wanted, oSub)) return build('nearest', { avoid: wanted });
  if ((r.taxonomyAlternates || []).includes(oSub)) return build('alt-named', { missing: missing || main, missingMain: main, altIsCategory: false });
  // v2.4: never message-only — the approved session is the nearest plan, with the honest «הנושא הקרוב ביותר» note.
  return build('nearest', { missing: missing || main });
}

export function attachV2Doc(s, { drillsDoc, templatesDoc }, opts = {}) {
  if (!s) return s;
  s.v2 = null;
  s.v2Topic = null;
  const r = s.request || {};
  const gap = s.topicGap || null;
  const coNamed = !gap && !!r.taxonomyEmptySub && !!r.taxonomySubCategory;
  const wanted = gap ? (gap.subCategoryId || null) : (r.taxonomySubCategory || r.requestedSubCategory || null);
  const emptySub = coNamed ? r.taxonomyEmptySub : null;
  const req = {
    ...r,
    taxonomyCategory: gap?.categoryId || r.taxonomyCategory,
    taxonomySubCategory: wanted,
    ageYears: s.ageYears ?? r.ageYears,
    ballSize: s.ballSize?.size || s.ballSize,
  };
  const library = v2List(drillsDoc, 'drills').filter((d) => d && d.slotRole && d.taxonomy?.mainCategory);
  const main = categoryOfRequest(req);
  const youth = (Number(req.ageYears) || 12) <= 12;
  const gateMode = wave2GateMode(opts);
  const hard = gateMode === 'hard';
  let topic = null;
  let buildReq = req;
  if (youth && hard) {
    const g = gatedYouthTopic(req, r, wanted, emptySub, library, templatesDoc);
    if (g) { topic = g.topic; buildReq = g.buildReq; }
  } else {
    // Oran's approved session-001 is THE plan for its own topic below U13 (also when the wave-2 gate is open).
    const oranFirst = youth && wanted && !coNamed ? gatedYouthTopic(req, r, wanted, emptySub, library, templatesDoc) : null;
    const oranTopic = oranFirst && oranFirst.topic.mode === 'topic' ? oranFirst : null;
    if (oranTopic) { topic = oranTopic.topic; buildReq = oranTopic.buildReq; } else topic = resolveV2Topic(req, library, { wanted, coNamed, emptySub });
    // The chosen topic has content and the coach ALSO named a sibling with no drills at all («לחץ, כיסוי ואיזון
    // וגם לחיצה גבוהה»): say so — a co-named plan whose every block is the chosen topic.
    if (!oranTopic && topic && topic.mode === 'topic' && wanted && !coNamed) {
      const has = new Set(library.map((d) => d.taxonomy?.subCategory));
      const idx = getTaxonomyIndex() || {};
      const sibling = (r.taxonomyAlternates || []).find((id) => (idx.subCategories || []).some((x) => x.id === id && x.categoryId === main) && !has.has(id));
      if (sibling) {
        const t = resolveV2Topic(req, library, { wanted, coNamed: true, emptySub: sibling });
        if (t && t.mode === 'co-named') topic = t;
      }
    }
    if (!topic) {
      // Never an empty plan when the coach ALSO named a topic that has content: build on it, with an honest note.
      const idx = getTaxonomyIndex() || {};
      const subParent = new Map((idx.subCategories || []).map((x) => [x.id, x.categoryId]));
      const isCat = new Set((idx.categories || []).map((x) => x.id));
      for (const alt of r.taxonomyAlternates || []) {
        if (alt === wanted || alt === emptySub) continue;
        if (wanted && oppositeTopics(wanted, alt)) continue;
        // A goalkeeper-subject request never leaves the goalkeeper family through an alternate.
        if (r.taxonomySubject && (subParent.get(alt) || alt) !== r.taxonomySubject) continue;
        const altReq = subParent.has(alt)
          ? { ...req, taxonomyCategory: subParent.get(alt), taxonomySubCategory: alt }
          : isCat.has(alt) && alt !== main ? { ...req, taxonomyCategory: alt, taxonomySubCategory: null } : null;
        if (!altReq) continue;
        const t = resolveV2Topic(altReq, library, { wanted: altReq.taxonomySubCategory || null });
        if (t && t.mode === 'topic') {
          topic = { ...t, mode: 'alt-named', missing: wanted || emptySub || main, missingMain: main, altIsCategory: !subParent.has(alt) };
          buildReq = altReq;
          break;
        }
      }
    }
  }
  let v2 = null;
  if (topic) {
    try { v2 = buildSessionV2(buildReq, { drillsDoc, templatesDoc }, { seed: s.seed, topic, wanted: buildReq.taxonomySubCategory ?? wanted }); } catch (err) { v2 = null; }
    if (v2 && v2.noSession) { /* keep the sentinel */ }
    else if (v2 && !(v2.blocks || v2.parts || []).length) v2 = null;
  }
  // Hard rules on whatever was built: no 11v11 below U13; no unapproved wave-2 plan when the gate is on.
  if (v2 && youth && (v2.structureModel !== 'PTP-blocks' || v2.parts)) v2 = null;
  if (v2 && hard && v2.review?.wave === 2) v2 = null;
  // A subject family (the goalkeeper) is kept when its drills can fill every block; otherwise the nearest plan below.
  if (v2 && r.taxonomySubject && v2.taxonomy?.mainCategory !== r.taxonomySubject) v2 = null;
  if (v2 && v2.noSession) {
    const n = { mode: 'part-fit', ...NO_SESSION_YET };
    s.v2 = null;
    s.v2Topic = n;
    s.noSessionYet = true;
    s.topicGap = { categoryId: main, subCategoryId: wanted || emptySub || null, message: { he: n.he, en: n.en }, chips: [], noPlan: true, reason: 'part-fit' };
    return s;
  }
  // v2.4 binding rule: NEVER a message without a session. Widen step by step (resolveV2Fallback) until a full plan exists.
  if (!v2) {
    const fb = resolveV2Fallback(req, library, { wanted: wanted || null, emptySub });
    if (fb) {
      try { v2 = buildSessionV2(fb.buildReq, { drillsDoc, templatesDoc }, { seed: s.seed, topic: fb.topic, wanted: fb.buildReq.taxonomySubCategory ?? null }); } catch (err) { v2 = null; }
      if (v2 && !(v2.blocks || v2.parts || []).length) v2 = null;
      if (v2 && youth && (v2.structureModel !== 'PTP-blocks' || v2.parts)) v2 = null;
      if (v2 && hard && v2.review?.wave === 2) v2 = null;
      if (v2) topic = { ...fb.topic, main: v2.taxonomy?.mainCategory || fb.topic.main, sub: v2.taxonomy?.subCategory || null, broader: (v2.taxonomy?.mainCategory || fb.topic.main) !== main };
    }
  }
  // v2.4: gate open → EVERY youth PTP session (old and newly imported templates alike) is approved and visible, no label.
  if (v2 && gateMode === 'off' && v2.review?.wave === 2) v2.review = { wave: 2, approved: true, openedBy: 'release-config wave2Gate=off (v2.4)' };
  if (!v2) {
    const contrast = contrastSiblings(library, main, wanted || emptySub);
    const n = youth && hard
      ? v2GateNotice({ wanted: wanted || emptySub, main, templatesDoc, named: requestedTopics(r, wanted, emptySub, main) })
      : v2TopicNotice(null, { wanted: wanted || emptySub, main, contrast });
    s.v2Topic = n;
    s.topicGap = { ...(gap || {}), categoryId: gap?.categoryId || main, subCategoryId: wanted || emptySub || null, message: { he: n.he, en: n.en }, chips: n.chips || gap?.chips || [], noPlan: true, ...(youth && hard ? { gate: 'wave2' } : {}) };
    return s;
  }
  s.v2 = v2;
  if (r.objectiveDefaulted) v2.contentNotes = [{ ...DEFAULT_OBJECTIVE_NOTE }, ...(v2.contentNotes || [])];
  // Invariant: a plan whose topic differs from the requested one ALWAYS carries the visible nearest-topic note.
  const planSub = v2.taxonomy?.subCategory || null;
  const planMain = v2.taxonomy?.mainCategory || null;
  const libById = new Map(library.map((d) => [d.id, d]));
  const items = v2.blocks || v2.parts || [];
  const mixedParent = items.some((it) => {
    const dm = libById.get(it.drillId)?.taxonomy?.mainCategory;
    return dm && planMain && dm !== planMain;
  });
  if (mixedParent || (main && planMain && planMain !== main)) {
    topic = { ...topic, broader: true, main: planMain || topic.main, sub: planSub, missing: topic.missing || wanted || emptySub || main };
  }
  const NOTED = new Set(['nearest', 'nearest-pool', 'co-named', 'alt-named']);
  if (!NOTED.has(topic.mode) && ((wanted && planSub !== wanted) || (main && planMain && planMain !== main) || mixedParent)) {
    topic = { ...topic, mode: 'nearest', main: planMain, sub: planSub, missing: wanted || main };
  }
  const n = v2TopicNotice(topic, { wanted, emptySub, main });
  s.v2Topic = n;
  // A plan exists: the honest notice (nearest / co-named) rides on v2Topic; no gap banner without a plan.
  s.topicGap = null;
  return s;
}

/** Honest message under the wave-2 hard gate (no approved plan for this young age and topic). */
/** The topics the coach actually asked for: the chosen one, a co-named empty one, and named siblings in the same family. */
export function requestedTopics(r = {}, wanted = null, emptySub = null, main = null) {
  const idx = getTaxonomyIndex() || {};
  const parent = new Map((idx.subCategories || []).map((x) => [x.id, x.categoryId]));
  const fam = main || (wanted && parent.get(wanted)) || null;
  const out = [wanted, emptySub, ...((r.taxonomyAlternates || []).filter((id) => fam && parent.get(id) === fam))].filter(Boolean);
  return [...new Set(out)];
}

export function v2GateNotice({ wanted = null, main = null, templatesDoc = null, named = null } = {}) {
  const oran = v2List(templatesDoc, 'templates', 'sessionTemplates').find((t) => t.id === ORAN_ID);
  const oSub = oran?.taxonomy?.subCategory;
  const what = wanted || main;
  const list = (named && named.length ? named : [what]).filter(Boolean);
  const nameHe = list.length > 1 && main ? `«${topicName(main, 'he')}» (${list.map((id) => `«${topicName(id, 'he')}»`).join(', ')})` : list.length ? `«${topicName(list[0], 'he')}»` : '';
  const nameEn = list.length > 1 && main ? `“${topicName(main, 'en')}” (${list.map((id) => `“${topicName(id, 'en')}”`).join(', ')})` : list.length ? `“${topicName(list[0], 'en')}”` : '';
  const okHe = oSub ? ` בינתיים אפשר לקבל אימון על «${topicName(oSub, 'he')}», או לבחור גיל U13 ומעלה.` : '';
  const okEn = oSub ? ` Right now only the “${topicName(oSub, 'en')}” session is approved for these ages — you can ask for it, or choose U13 and above.` : '';
  return {
    mode: 'gate', missing: what || null, named: list, used: null, gate: 'wave2',
    he: `לגילאי U9–U12${nameHe ? ` בנושא ${nameHe}` : ''} עדיין אין אימון מאושר, כי מאמן השטח עדיין בודק אותו.${okHe}`,
    en: `Play–Train–Play sessions for U9–U12${nameEn ? ` on ${nameEn}` : ''} are still under field-coach review and not approved — so no session is shown.${okEn}`,
    chips: oSub ? [topicChip(oSub)] : [],
  };
}
