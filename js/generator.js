import { allowedGameSizes, defaultGameSize, ballSizeForRequest, resolveYouthSsg } from './ages.js';
import { canonicalPhaseId, phaseMatchesRole } from './format-aliases.js';
import { buildAliasMap, resolveDrillId, findDrill, playersFitDrill, drillPlayerBounds, isElevenGameDrill, isFullPitchElevenStyle, areaFitsField } from './drill-ids.js';
import { scrubInternalText } from './coach-text.js';
import { inferTheme, relatedThemes, drillMatchesTopic, normalizeMoment, isGeneralMoment } from './topic.js';
import { tagsForDrill, tagsForTemplate, isContrastiveSub, siblingChipsWithContent, topicGapMessage, parentContentNote, drillMatchesTaxonomy, taxonomyLabel } from './taxonomy.js';
import { buildSessionTimeline } from './timeline.js';
import { fitDrillAreaToPlayers } from './validator.js';

/** A drill the coach can actually run: organisation, coaching points, and a non-empty diagram. */
export function drillIsComplete(d) {
  if (!d) return false;
  const org = d.organisation || d.organization;
  const orgText = org && typeof org === 'object'
    ? String(org.he || org.en || '').trim()
    : String(org || d.howItWorks || d.description || '').trim();
  const hasOrg = !!orgText;
  const pts = d.coachingPoints || d.points;
  let hasPts = false;
  if (Array.isArray(pts)) {
    hasPts = pts.some((x) => x && String(typeof x === 'object' ? (x.he || x.en || x.text || '') : x).trim());
  } else if (pts && typeof pts === 'object') {
    const bag = pts.he || pts.en || [];
    if (Array.isArray(bag)) hasPts = bag.some((x) => x && String(x).trim());
    else hasPts = !!String(pts.he || pts.en || '').trim();
  } else {
    hasPts = !!(pts && String(pts).trim());
  }
  const dia = d.diagram;
  const els = dia && (Array.isArray(dia.elements) ? dia.elements : []);
  const hasDia = !!(dia && dia.kind !== 'empty' && els.length > 0);
  return hasOrg && hasPts && hasDia;
}

export function ensureCompleteDrill(drill, library = [], opts = {}) {
  if (drillIsComplete(drill)) return drill;
  const list = Array.isArray(library) ? library : [];
  const complete = list.filter(drillIsComplete);
  let donor = null;
  const req = opts.request || opts.preferTopic;
  if (req && complete.length) {
    donor = complete.find((d) => drillMatchesTopic(d, req)) || null;
  }
  if (!donor && opts.preferCool) {
    donor = complete.find((d) => /cool-?down/i.test((d.phaseTypes || []).concat(d.phaseRoles || []).join(' ')) || d.drillCategory === 'cooldown') || null;
  }
  if (!donor) donor = complete[0] || list.find(drillIsComplete) || null;
  if (!donor) return drill;
  const clone = typeof structuredClone === 'function' ? structuredClone(donor) : JSON.parse(JSON.stringify(donor));
  if (drill?.durationMin != null) clone.durationMin = drill.durationMin;
  if (drill?.workRest) clone.workRest = drill.workRest;
  clone._completedFrom = drill?.id || 'incomplete';
  return clone;
}

export function ensureSessionDrillsComplete(session, library = []) {
  if (!session?.phases) return session;
  const fromSession = session.phases.flatMap((p) => [
    p.drill,
    ...(p.trainBlocks || []).map((b) => b.drill),
    ...(p.alternatives || []).map((a) => a.drill),
  ].filter(Boolean));
  const lib = (Array.isArray(library) && library.length ? library : []).concat(fromSession);
  const walk = (d) => ensureCompleteDrill(d, lib, { request: session.request });
  for (const p of session.phases) {
    if (p.drill) p.drill = walk(p.drill);
    if (p.trainBlocks) {
      for (const b of p.trainBlocks) if (b.drill) b.drill = walk(b.drill);
    }
    if (p.alternatives) {
      for (const a of p.alternatives) if (a.drill) a.drill = walk(a.drill);
    }
  }
  return session;
}

export function workRestTotalSec(wr) {
  if (!wr) return 0;
  return Number(wr.reps || 0) * (Number(wr.workSec || 0) + Number(wr.restSec || 0));
}

export function workRestForDuration(wr, durationMin) {
  if (!wr || wr.workSec == null) return wr;
  if (durationMin == null) return wr;
  const budget = Math.max(1, Math.round(Number(durationMin) * 60));
  const srcWork = Number(wr.workSec);
  const srcRest = Number(wr.restSec || 0);
  const srcCycle = srcWork + srcRest;
  if (srcCycle <= 0) return wr;

  function pack(reps, scale) {
    let work = Math.max(1, Math.round(srcWork * scale));
    let rest = srcRest > 0 ? Math.max(0, Math.round(srcRest * scale)) : 0;
    while (reps * (work + rest) > budget && work > 1) work -= 1;
    while (reps * (work + rest) > budget && rest > 0) rest -= 1;
    return { work, rest, total: reps * (work + rest) };
  }

  let reps = Math.max(1, Math.round(budget / srcCycle));
  let packed = pack(reps, 1);
  if (packed.total > budget || Math.abs(budget - packed.total) > 60) {
    packed = pack(reps, budget / (reps * srcCycle));
  }
  if (budget - packed.total > 60) {
    const alt = pack(reps + 1, budget / ((reps + 1) * srcCycle));
    if (alt.total <= budget && budget - alt.total <= Math.max(60, budget - packed.total)) {
      reps += 1;
      packed = alt;
    }
  }
  if (packed.total > budget) packed = pack(reps, budget / Math.max(1, reps * srcCycle));
  return {
    ...wr,
    reps,
    workSec: packed.work,
    restSec: packed.rest,
    fillsMin: durationMin,
    filledSec: packed.total,
  };
}

/** Largest even-split outfield shape that includes every arrival, plus GKs. */
export function inclusiveGameShape(outfield, goalkeepers) {
  const n = Math.max(0, Number(outfield) || 0);
  const gk = Math.max(0, Number(goalkeepers) || 0);
  const attack = Math.ceil(n / 2);
  const defense = Math.floor(n / 2);
  return {
    attack,
    defense,
    gk,
    shape: `${attack}v${defense}`,
    gameSize: `${attack}v${defense}`,
    totalOnPitch: n + gk,
    outfield: n,
    gkA: gk >= 1 ? 1 : 0,
    gkB: gk >= 2 ? 1 : 0,
  };
}

/** Rule-of-thumb area: half pitch for ~14–18 outfield, smaller below, large 9v9-ish at 19. */
export function areaForInclusiveShape(shape) {
  const n = Number(shape?.outfield) || 0;
  if (n >= 19) return { length: 70, width: 50, pitchType: 'threeQuarter' };
  if (n >= 14) return { length: 52, width: 68, pitchType: 'half11' };
  if (n >= 11) return { length: 45, width: 32, pitchType: 'half7' };
  if (n >= 8) return { length: 40, width: 30, pitchType: 'small' };
  return { length: 25, width: 20, pitchType: 'mini' };
}

export function countDiagramPlayers(diagram) {
  return (diagram?.elements || []).filter((e) => (e.type || e.kind) === 'player').length;
}

function isGkElement(e) {
  return e.role === 'GK' || e.label === 'GK' || /gk/i.test(String(e.role || e.label || ''));
}

export function syncDiagramPlayers(diagram, shape, area) {
  if (!diagram) return diagram;
  const length = Number(area?.length || diagram.pitch?.lengthM || 50);
  const width = Number(area?.width || diagram.pitch?.widthM || 40);
  const oldL = Number(diagram.canvas?.lengthM || diagram.pitch?.lengthM) || length;
  const oldW = Number(diagram.canvas?.widthM || diagram.pitch?.widthM) || width;
  const sx = length / Math.max(oldL, 0.1);
  const sy = width / Math.max(oldW, 0.1);
  const scaleEl = (el) => ({
    ...el,
    ...(el.x != null ? { x: Number(el.x) * sx } : {}),
    ...(el.y != null ? { y: Number(el.y) * sy } : {}),
    ...(Array.isArray(el.from) ? { from: [Number(el.from[0]) * sx, Number(el.from[1]) * sy] } : {}),
    ...(Array.isArray(el.to) ? { to: [Number(el.to[0]) * sx, Number(el.to[1]) * sy] } : {}),
  });
  const els = (diagram.elements || []).map(scaleEl);
  const others = els.filter((e) => (e.type || e.kind) !== 'player');
  const players = els.filter((e) => (e.type || e.kind) === 'player');
  const gks = players.filter(isGkElement);
  const out = players.filter((e) => !isGkElement(e));
  const teamA = out.filter((e) => e.team === 'A' || e.team === 'attack');
  const teamB = out.filter((e) => e.team === 'B' || e.team === 'defense');
  const poolA = teamA.length ? teamA : out.filter((_, i) => i % 2 === 0);
  const poolB = teamB.length ? teamB : out.filter((_, i) => i % 2 === 1);
  function take(list, n, team, xDefault) {
    const got = list.slice(0, n).map((e, i) => ({ ...e, team, num: e.num || (i + 1) }));
    while (got.length < n) {
      const i = got.length;
      const src = got[i - 1] || { type: 'player', team, x: xDefault, y: width / 2 };
      got.push({
        ...src,
        type: 'player',
        team,
        x: xDefault,
        y: (width * (i + 1)) / (n + 1),
        num: i + 1,
        role: undefined,
        label: undefined,
      });
    }
    return got;
  }
  const aOut = take(poolA, shape.attack, 'A', length * 0.28);
  const bOut = take(poolB, shape.defense, 'B', length * 0.72);
  const gkA = shape.gkA ? [{
    ...(gks.find((e) => e.team === 'A') || { type: 'player' }),
    type: 'player', team: 'A', role: 'GK', label: 'GK', x: length * 0.04, y: width / 2,
  }] : [];
  const gkB = shape.gkB ? [{
    ...(gks.find((e) => e.team === 'B') || { type: 'player' }),
    type: 'player', team: 'B', role: 'GK', label: 'GK', x: length * 0.96, y: width / 2,
  }] : [];
  return {
    ...diagram,
    pitch: { ...(diagram.pitch || {}), lengthM: length, widthM: width },
    canvas: diagram.canvas ? { ...diagram.canvas, lengthM: length, widthM: width } : diagram.canvas,
    elements: [...others, ...gkA, ...gkB, ...aOut, ...bOut],
  };
}

export function adaptedElevenFormatLabel(shape) {
  return {
    he: `משחק ${shape.attack} נגד ${shape.defense} (הותאם למספר שהגיע)`,
    en: `${shape.attack}v${shape.defense} game (adjusted to the numbers that arrived)`,
  };
}

export function inclusiveShapeNote(shape, area, { players, goalkeepers } = {}) {
  const pitchHe = area.pitchType === 'half11' ? 'חצי מגרש' : area.pitchType === 'threeQuarter' ? 'שלושה רבעים מגרש (כ-70×50 מ׳)' : `${area.length}×${area.width}מ׳`;
  const pitchEn = area.pitchType === 'half11' ? 'a half pitch' : area.pitchType === 'threeQuarter' ? 'a three-quarter pitch (~70×50m)' : `a ${area.length}×${area.width}m area`;
  const gkHe = goalkeepers === 1 ? 'שוער אחד' : `${goalkeepers} שוערים`;
  const gkEn = goalkeepers === 1 ? '1 goalkeeper' : `${goalkeepers} goalkeepers`;
  return {
    reason: 'numbers-inclusive',
    players,
    goalkeepers,
    shape: shape.shape,
    he: `הגיעו ${players} שחקני שדה ו${gkHe} , וזה לא מספיק ל-11 נגד 11 מלא (20 שחקני שדה ו-2 שוערים). המשחק המסכם הותאם ל-${shape.attack} נגד ${shape.defense} עם ${gkHe} על ${pitchHe}. כל השחקנים בתוך המשחק, בלי להוציא אף אחד ובלי להחליף את מבנה האימון.`,
    en: `${players} outfield players and ${gkEn} arrived — not enough for a full 11v11 (20+2). The whole game was adjusted to ${shape.attack}v${shape.defense} with ${gkEn} on ${pitchEn}. Everyone is in the game; the session structure is unchanged.`,
  };
}


export function adaptedFormatId(shape) {
  return shape?.gameSize || shape?.shape;
}

export function adaptedDrillName(name, shape, area) {
  if (!shape) return name;
  const pitchHe = area?.pitchType === 'half11' ? 'חצי מגרש'
    : area?.pitchType === 'threeQuarter' ? 'מגרש של כ-70×50 מ׳'
    : area ? `${area.length}×${area.width}מ׳` : '';
  const pitchEn = area?.pitchType === 'half11' ? 'half pitch'
    : area?.pitchType === 'threeQuarter' ? 'three-quarter pitch'
    : area ? `${area.length}×${area.width}m` : '';
  const shapeHe = `${shape.attack} נגד ${shape.defense}`;
  const shapeEn = `${shape.attack}v${shape.defense}`;
  const remap = (s, lang) => {
    if (!s) return s;
    let out = String(s);
    if (lang === 'he') {
      out = out.replace(/11\s*נגד\s*11/g, shapeHe).replace(/11v11/gi, shapeHe);
      if (pitchHe && !out.includes(pitchHe) && !/חצי מגרש/.test(out)) out = `${out} · ${pitchHe}`;
    } else {
      out = out.replace(/\b11v11\b/gi, shapeEn).replace(/11\s*v\s*11/gi, shapeEn);
      if (pitchEn && !out.toLowerCase().includes(pitchEn.toLowerCase())) out = `${out} · ${pitchEn}`;
    }
    return out;
  };
  if (typeof name === 'string') return remap(name, /[\u0590-\u05FF]/.test(name) ? 'he' : 'en');
  return {
    ...(name || {}),
    he: remap(name?.he || name?.en || '', 'he'),
    en: remap(name?.en || name?.he || '', 'en'),
  };
}

function kitRequiredBySession(session) {
  const need = {};
  const bump = (counts) => {
    for (const [k, v] of Object.entries(counts || {})) {
      const n = Number(v);
      if (n) need[k] = Math.max(need[k] || 0, n);
    }
  };
  for (const p of session.phases || []) {
    bump(p.drill?.equipmentCounts);
    for (const b of p.trainBlocks || []) bump(b.drill?.equipmentCounts);
  }
  return need;
}

function mergeKit(...sources) {
  const out = {};
  for (const src of sources) {
    for (const [k, v] of Object.entries(src || {})) {
      const n = Number(v);
      if (n) out[k] = Math.max(out[k] || 0, n);
    }
  }
  return out;
}

function scaleEquipmentCounts(counts, ratio) {
  const out = { ...(counts || {}) };
  if (!(ratio < 0.999)) return out;
  for (const k of Object.keys(out)) {
    const n = Number(out[k]);
    if (!n) continue;
    if (k === 'goals' || k === 'miniGoals') continue;
    out[k] = Math.max(1, Math.round(n * ratio));
  }
  return out;
}

function ruleValue(v, fallback) {
  if (v == null) return fallback;
  if (typeof v === 'object' && v.value != null) return v.value;
  return v;
}

/** Rule-based session generator. Pure. Deterministic with seed. */

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function resolveAgeYears(request, agesDoc) {
  if (request.birthYear) {
    const seasonYear = agesDoc.seasonStartYear || new Date().getFullYear();
    // UEFA calendar: U13 in 2026/27 = born 2014 → age = seasonStartYear - birthYear + 1? 
    // birthYearRule in file: U13 = 2026-13+1=2014 → ageBand number = seasonStartYear - birthYear + 1
    return seasonYear - Number(request.birthYear) + 1;
  }
  const id = request.ageCategory || request.ageGroup;
  const cat = (agesDoc.categories || []).find((c) => c.id === id);
  if (cat) return cat.ageMin;
  const m = String(id || '').match(/U?(\d+)/i);
  return m ? Number(m[1]) : 13;
}

export function pickFormat(request, formatsDoc, agesDoc, rules) {
  const age = resolveAgeYears(request, agesDoc);
  const min11 = rules.full11v11MinAge ?? formatsDoc.defaultByAge?.full11v11MinAge ?? 13;
  let formatId = request.formatId || request.sessionFormat || 'ptp';
  if (formatId === 'eleven-v-eleven' && age < min11) {
    formatId = 'ptp'; // force PTP / SSG path
  }
  if (!request.formatId && age >= min11 && (request.prefer11v11 || age >= 16)) {
    formatId = request.formatId || 'eleven-v-eleven';
  }
  if (!request.formatId) formatId = age >= 16 ? 'eleven-v-eleven' : 'ptp';
  if (formatId === 'eleven-v-eleven' && age < min11) formatId = 'ptp';
  const format = (formatsDoc.formats || []).find((f) => f.id === formatId) || formatsDoc.formats[0];
  return format;
}

export function isCooldownDrill(drill) {
  if (!drill) return false;
  const roles = drill.phaseRoles || [];
  const id = String(drill.id || drill.setupId || '');
  return roles.includes('cool-down') || roles.includes('cooldown') || /cooldown|cool-down|walk-with-ball/.test(id);
}

/** Session copy: a live drill used in the cool-down slot, honestly tagged. Does not mutate the library. */
function asCooldownDrill(drill) {
  if (!drill || isCooldownDrill(drill)) return drill;
  return { ...drill, phaseRoles: [...new Set([...(drill.phaseRoles || []), 'cool-down'])] };
}

export function drillMatchesAge(drill, ageCat, ageYears) {
  const bands = [...new Set([
    ...(drill.ageBands || []),
    ...(drill.ages || []),
    ...((Array.isArray(drill.ageRange) ? drill.ageRange : [])),
  ])];
  if (!bands.length) return true;
  if (bands.includes(ageCat)) return true;
  // Single-year ids inside multi-year UEFA bands (local split of expert U11-U12 / U13-U14)
  if (ageCat === 'U11' || ageCat === 'U12') {
    if (bands.includes('U11-U12') || bands.includes('U11') || bands.includes('U12')) return true;
  }
  if (ageCat === 'U13' || ageCat === 'U14') {
    if (bands.includes('U13-U14') || bands.includes('U13') || bands.includes('U14')) return true;
  }
  if (ageCat === 'U9' || ageCat === 'U10' || ageCat === 'U9-U10') {
    if (bands.includes('U9-U10')) return true;
  }
  // age years inside a band like U15-U16
  if (bands.some((b) => {
    const m = String(b).match(/U?(\d+)(?:-U?(\d+))?/i);
    if (!m) return false;
    const a = Number(m[1]); const b2 = m[2] != null ? Number(m[2]) : a;
    return ageYears >= a && ageYears <= b2;
  })) return true;
  if (ageYears >= 18 && bands.includes('senior')) return true;
  return false;
}

function ageBandMidpoint(band) {
  const m = String(band || '').match(/(\d+)/g);
  if (!m || !m.length) return (String(band).toLowerCase().includes('senior') ? 21 : 99);
  return m.map(Number).reduce((a, b) => a + b, 0) / m.length;
}

/** Years between a drill/template age band and the requested age. 0 if it already matches. */
export function drillAgeDistance(drill, ageCat, ageYears) {
  if (drillMatchesAge(drill, ageCat, ageYears)) return 0;
  const bands = [...new Set([
    ...(drill.ageBands || []),
    ...(drill.ages || []),
    ...((Array.isArray(drill.ageRange) ? drill.ageRange : [])),
    ...(drill.ageBand ? [drill.ageBand] : []),
  ])];
  if (!bands.length) return 0;
  const y = Number(ageYears) || 13;
  return Math.min(...bands.map((b) => Math.abs(ageBandMidpoint(b) - y)));
}

const NEARBY_AGE_YEARS = 6;

export function ageAllowed(drill, ageCat, ageYears, { nearby = false } = {}) {
  if (!drill) return false;
  if (isCooldownDrill(drill)) return true;
  if (drillMatchesAge(drill, ageCat, ageYears)) return true;
  if (!nearby) return false;
  return drillAgeDistance(drill, ageCat, ageYears) <= NEARBY_AGE_YEARS;
}

function equipmentOk(drill, eq) {
  const need = drill.equipmentCounts || {};
  for (const [k, v] of Object.entries(need)) {
    if ((eq?.[k] ?? 0) < v) return false;
  }
  return true;
}

function areaOk(drill, field) {
  if (!field) return true;
  return areaFitsField(drill.areaM || {}, field, drill.diagram);
}

function scoreDrill(drill, request, phase, prevSetupId, rng) {
  let s = rng() * 0.2;
  if ((drill.phaseRoles || []).some((r) => phaseMatchesRole(phase, r) || canonicalPhaseId(r)===canonicalPhaseId(phase.phaseRole||phase.id))) s += 5;
  if ((drill.phaseTypes || []).includes(phase.phaseType)) s += 2;
  if ([...(drill.gameMoments || []), drill.gameMoment].filter(Boolean).includes(request.gameMoment)) s += 3;
  if ((drill.principles || []).includes(request.principle)) s += 4;
  if (request.preferPhaseOfPlay && drill.isPhaseOfPlay) s += 6;
  if ((drill.principles || []).includes(request.subPrinciple)) s += 2;
  const roleForMatch = phase.phaseRole || phase.id;
  if (drillMatchesTopic(drill, request, { role: roleForMatch })) s += 8;
  else if (request.taxonomyCategory || request.principle || request.gameMoment) s -= 8;
  if (request.taxonomySubCategory && (tagsForDrill(drill).subCategoryIds || []).includes(request.taxonomySubCategory)) s += 4;
  const role = phase.phaseRole || phase.id;
  if ((role === 'whole-1' || role === 'whole-2' || phase.isGame) && isElevenGameDrill(drill)) s += 16;
  if ((role === 'play-2' || role === 'whole-2' || phase.isGame) && (drill.phaseRoles || []).some((r) => r === 'game' || r === 'play-2' || r === 'whole')) s += 4;
  if (isCooldownDrill(drill) && !/cool/.test(String(role))) s -= 80;
  if (/cool/.test(String(role)) && isCooldownDrill(drill)) s += 20;
  if (prevSetupId && drill.setupId === prevSetupId) s += 2.5;
  if (request.coaches <= 1 && drill.needsParallelStations) s -= 100;
  if (drill.ballLessFitness && resolveAgeYears(request, { seasonStartYear: 2026, categories: [] }) <= 12) s -= 100;
  return s;
}

export function allocateTime(durationMin, phases, rules, { seed = 1 } = {}) {
  const tDefault = ruleValue(rules.transitionMinDefault, 3);
  const waterEvery = ruleValue(rules.drinkBreakEveryMin, ruleValue(rules.waterBreakMin, 18));
  const waterBreakMin = 1; // each scheduled drink break costs 1 integer minute
  const transitions = [];
  let transitionTotal = 0;
  for (let i = 0; i < phases.length; i++) {
    const tm = i < phases.length - 1 ? (phases[i].transitionMin ?? tDefault) : 0;
    transitions.push(tm);
    transitionTotal += tm;
  }
  // Schedule water breaks across the session (not on minute 0); integer minutes
  const waterBreaks = [];
  for (let t = waterEvery; t < durationMin; t += waterEvery) waterBreaks.push(waterBreakMin);
  // Cap water so phases still get at least 1 min each
  let waterTotal = waterBreaks.reduce((a, b) => a + b, 0);
  const minPhaseBudget = phases.length;
  while (durationMin - transitionTotal - waterTotal < minPhaseBudget && waterBreaks.length) {
    waterBreaks.pop();
    waterTotal = waterBreaks.reduce((a, b) => a + b, 0);
  }
  let budget = durationMin - transitionTotal - waterTotal;
  if (budget < minPhaseBudget) {
    // last resort: drop water entirely
    waterBreaks.length = 0;
    waterTotal = 0;
    budget = durationMin - transitionTotal;
  }
  if (budget < minPhaseBudget) {
    // compress transitions deterministically
    for (let i = 0; i < transitions.length && budget < minPhaseBudget; i++) {
      if (transitions[i] > 0) { transitions[i]--; transitionTotal--; budget++; }
    }
  }
  const shares = phases.map((p) => p.timeShare || 1 / phases.length);
  const shareSum = shares.reduce((a, b) => a + b, 0) || 1;
  const raw = shares.map((s) => (budget * s) / shareSum);
  const durations = raw.map((x) => Math.max(1, Math.floor(x)));
  let remainder = budget - durations.reduce((a, b) => a + b, 0);
  // Spread remainder deterministically by largest fractional parts, tie-break by seed+index
  const order = raw
    .map((x, idx) => ({ idx, frac: x - Math.floor(x), key: (hashSeed(String(seed)) + idx * 17) % 1000 }))
    .sort((a, b) => b.frac - a.frac || a.key - b.key);
  let o = 0;
  while (remainder > 0 && o < 1000) {
    durations[order[o % order.length].idx]++;
    remainder--;
    o++;
  }
  const sumPhases = durations.reduce((a, b) => a + b, 0);
  const sumAll = sumPhases + transitionTotal + waterTotal;
  if (sumAll !== durationMin) {
    // final corrective adjust on largest phase
    const diff = durationMin - sumAll;
    const maxIdx = durations.indexOf(Math.max(...durations));
    durations[maxIdx] += diff;
  }
  return {
    durations,
    transitions,
    transitionTotal,
    waterBreaks,
    waterTotal,
    budgetForDrills: durations.reduce((a, b) => a + b, 0),
    totalCheck: durations.reduce((a, b) => a + b, 0) + transitionTotal + waterTotal,
  };
}


export function resolveTemplateId(id, templatesDoc) {
  if (!id) return id;
  const map = templatesDoc?._templateIdAliases || {};
  return map[id] || id;
}

export function pickSessionTemplate(request, templatesDoc, formatId, ageYears, ageCat, library = []) {
  const list = templatesDoc?.templates || templatesDoc || [];
  if (!list.length) return null;
  if (request.templateId) {
    const want = resolveTemplateId(request.templateId, templatesDoc);
    return list.find((t) => t.id === want) || null;
  }
  const shownIds = new Set((Array.isArray(library) ? library : []).map((d) => d && d.id).filter(Boolean));
  const designated = (t) => [
    ...(t.blocks || []).map((b) => b.drillId),
    ...(t.parts || []).map((b) => b.drillId),
    ...(t.phases || []).map((b) => b.drillId),
    ...(t.trainDrills || []).map((x) => x.drillId || x.id || x),
  ].filter(Boolean);
  const shownRatio = (t) => {
    const ids = designated(t);
    if (!ids.length || !shownIds.size) return 0;
    return ids.filter((id) => shownIds.has(id)).length / ids.length;
  };
  const preferShown = (arr) => {
    if (!arr.length || !shownIds.size) return arr;
    const ranked = [...arr].sort((a, b) => shownRatio(b) - shownRatio(a) || a.id.localeCompare(b.id));
    const best = shownRatio(ranked[0]);
    const hits = ranked.filter((t) => shownRatio(t) === best);
    return hits;
  };
  const wantEleven = formatId === 'eleven-v-eleven';
  const formatMatch = (t) => {
    const eleven = t.format === 'eleven-v-eleven' || t.formatRaw === '11v11' || t.format === '11v11';
    return wantEleven ? eleven : !eleven;
  };
  const ageMatch = (t) => drillMatchesAge({ ageBands: t.ageBands || (t.ageBand ? [t.ageBand] : []) }, ageCat, ageYears);
  const dist = (t) => drillAgeDistance({ ageBands: t.ageBands || (t.ageBand ? [t.ageBand] : []) }, ageCat, ageYears);
  const preferAge = (arr) => {
    if (!arr.length) return [];
    const exact = arr.filter(ageMatch);
    if (exact.length) return exact;
    const best = Math.min(...arr.map(dist));
    return arr.filter((t) => dist(t) === best);
  };
  const fmt = list.filter(formatMatch);
  const cat = request.taxonomyCategory;
  const sub = request.taxonomySubCategory;
  const subMatch = (t) => sub && (tagsForTemplate(t).subCategoryIds || []).includes(sub);
  const catMatch = (t) => cat && (tagsForTemplate(t).categoryIds || []).includes(cat);
  // Topic beats same-age but off-topic templates: use the closest-age template of the requested sub/category.
  if (sub) {
    const tagged = preferShown(preferAge(fmt.filter(subMatch)));
    if (tagged.length) return tagged[0];
  }
  if (cat) {
    const tagged = preferShown(preferAge(fmt.filter(catMatch)));
    if (tagged.length) return tagged[0];
  }
  let candidates = preferShown(preferAge(fmt));
  const theme = inferTheme(request);
  if (theme) {
    const related = relatedThemes(theme);
    const hit = candidates.find((t) => t.theme === theme)
      || candidates.find((t) => related.includes(t.theme));
    if (hit) return hit;
  }
  return candidates[0] || null;
}

function applyDefaultField(request, rules, { canFull } = {}) {
  if (request.fieldExplicit) return request;
  const chips = rules.pitchChips || {};
  if (canFull && (request.formatId === 'eleven-v-eleven' || request.prefer11v11 || request.gameSize === '11v11')) {
    const full = chips.full11 || { lengthM: 105, widthM: 68 };
    return {
      ...request,
      pitchType: 'full11',
      field: { lengthM: full.lengthM || 105, widthM: full.widthM || 68 },
    };
  }
  if (request.pitchType && chips[request.pitchType]?.lengthM) {
    const c = chips[request.pitchType];
    return { ...request, field: { lengthM: c.lengthM, widthM: c.widthM } };
  }
  return request;
}

function resolveGameSizeForSession(request, ageYears, rules, { canFull, min11 } = {}) {
  const allowed = allowedGameSizes(ageYears, rules);
  let gs = request.gameSize || request.ssgFormat;
  if (ageYears < (min11 ?? 13)) {
    return resolveYouthSsg(request, ageYears, rules);
  }
  // U13+: 11v11 allowed when numbers fit; otherwise phase-of-play / SSG (do not reject 6v5)
  if (canFull && (request.formatId === 'eleven-v-eleven' || request.prefer11v11 || gs === '11v11')) {
    return { gameSize: allowed.includes('11v11') ? '11v11' : gs, note: null };
  }
  if (gs === '11v11' && !canFull) {
    if (allowed.includes('phase-of-play')) return { gameSize: 'phase-of-play', note: null };
    return { gameSize: allowed.find((x) => x !== '11v11') || allowed[0] || 'phase-of-play', note: null };
  }
  if (gs && allowed.includes(gs)) return { gameSize: gs, note: null };
  // An older group may always play the smaller game the coach named («two 7v7 games»).
  if (request.gameSizeExplicit && /^(5v5|7v7|9v9)$/.test(String(gs || ''))) return { gameSize: gs, note: null };
  if (allowed.includes('phase-of-play')) return { gameSize: 'phase-of-play', note: null };
  return { gameSize: allowed.find((x) => x !== '11v11') || defaultGameSize(ageYears, rules) || allowed[0], note: null };
}


export function elevenV11FallbackNote(reason = 'numbers', opts = {}) {
  const minOut = opts.minOutfield ?? 20;
  const minGk = opts.minGK ?? 2;
  const out = opts.players;
  const gk = opts.goalkeepers;
  const ageYears = opts.ageYears;
  const ageBitHe = (ageYears != null && Number(ageYears) < 13) ? 'גיל U13 ומעלה, ' : 'גיל U13 ומעלה, ';
  const ageBitEn = 'U13 or older, ';
  let haveHe = '';
  let haveEn = '';
  if (out != null || gk != null) {
    const o = out != null ? Number(out) : null;
    const g = gk != null ? Number(gk) : null;
    const missOut = o != null ? Math.max(0, minOut - o) : 0;
    const missGk = g != null ? Math.max(0, minGk - g) : 0;
    const gkHe = g === 1 ? 'שוער אחד' : `${g ?? '—'} שוערים`;
    const gkEn = g === 1 ? '1 goalkeeper' : `${g ?? '—'} goalkeepers`;
    haveHe = `יש ${o ?? '—'} שחקני שדה ו${g === 1 ? 'שוער אחד' : '־' + gkHe}. `;
    haveEn = `You have ${o ?? '—'} outfield players and ${gkEn}. `;
    const missing = [];
    const missingEn = [];
    if (Number(ageYears) < 13) {
      missing.push('גיל U13 ומעלה');
      missingEn.push('U13 or older');
    }
    if (missOut) { missing.push(`${missOut} שחקני שדה`); missingEn.push(`${missOut} outfield player${missOut === 1 ? '' : 's'}`); }
    if (missGk) { missing.push(missGk === 1 ? 'שוער אחד' : `${missGk} שוערים`); missingEn.push(`${missGk} goalkeeper${missGk === 1 ? '' : 's'}`); }
    const missHe = missing.length ? `חסר: ${missing.join(', ')}. ` : '';
    const missEn = missingEn.length ? `Missing: ${missingEn.join(', ')}. ` : '';
    return {
      reason,
      players: o,
      goalkeepers: g,
      he: `${haveHe}${missHe}אימון 11 נגד 11 מלא דורש ${ageBitHe}לפחות ${minOut} שחקני שדה, ו־${minGk} שוערים בדיוק. לכן התאמנו את האימון לגיל ולמספר השחקנים.`,
      en: `${haveEn}${missEn}A full 11v11 session needs ${ageBitEn}at least ${minOut} outfield players, and exactly ${minGk} goalkeepers. The session was adjusted to fit the age and numbers.`,
    };
  }
  return {
    reason,
    he: 'אימון 11 נגד 11 מלא דורש גיל U13 ומעלה, לפחות 20 שחקני שדה, ו־2 שוערים בדיוק. לכן התאמנו את האימון לגיל ולמספר השחקנים.',
    en: 'A full 11v11 session needs U13 or older, at least 20 outfield players, and exactly 2 goalkeepers. The session was adjusted to fit the age and numbers.',
  };
}


function humanOrganisationShape(shape, lang = 'he') {
  const s = String(shape || '');
  const nvn = s.match(/^(\d+)\s*v\s*(\d+)$/i);
  if (nvn) return lang === 'he' ? `${nvn[1]} נגד ${nvn[2]}` : `${nvn[1]}v${nvn[2]}`;
  const known = {
    'three-lines-of-two': { he: 'שלושה טורים של שניים', en: 'three lines of two' },
    'three-player-combo': { he: 'שלישייה משולבת', en: 'three-player combination' },
    'walk-with-ball': { he: 'הליכה עם כדור', en: 'walk with a ball' },
    '1v1': { he: '1 נגד 1', en: '1v1' },
    '4v4': { he: '4 נגד 4', en: '4v4' },
    '2v2': { he: '2 נגד 2', en: '2v2' },
    '4v3': { he: '4 נגד 3', en: '4v3' },
    '6v5': { he: '6 נגד 5', en: '6v5' },
  };
  if (known[s]) return known[s][lang] || known[s].he;
  return lang === 'he' ? 'המערך' : s.replace(/[-_]/g, ' ');
}

export function leftoverForDrill(outfield, goalkeepers, drill) {
  const n = Number(outfield) || 0;
  const gk = Number(goalkeepers) || 0;
  const org = drill?.organisationNumbers || {};
  const shape = String(org.shape || '');
  const stations = Number(drill?.diagram?.stationCount || drill?.stationCount || 0);
  if (isCooldownDrill(drill) || shape === 'walk-with-ball') {
    const balls = Math.max(1, Math.ceil((n + gk) / 2));
    return {
      kind: 'all-walk',
      extras: 0,
      outfield: n,
      goalkeepers: gk,
      he: `כולם הולכים עם כדור (כדור לכל שניים, כ־${balls} כדורים). אין שחקנים עודפים.`,
      en: `Everyone walks with a ball (one ball per pair, about ${balls} balls). No leftovers.`,
    };
  }
  const perStation = (Number(org.attack || 0) + Number(org.defense || 0)) || (shape === '1v1' ? 2 : 0);
  const isPitchOrStation = stations > 1 || shape === '1v1' || shape === '4v4'
    || /1v1|channel|rondo|station|opening-play|4v4/.test(`${shape || ''} ${drill?.areaType || ''} ${drill?.setupId || ''} ${drill?.drillCategory || ''}`); // fields only, never the id
  if (isPitchOrStation && perStation > 0) {
    const maxSt = Number(drill?.diagram?.maxStationCount || drill?.maxStations || Math.max(stations || 1, 4));
    let st = Math.min(maxSt, Math.max(1, Math.floor(n / perStation) || 1));
    if (stations > st && stations * perStation - n < perStation) st = Math.min(maxSt, stations);
    const active = st * perStation;
    const extra = Math.max(0, n - active);
    const rawLabel = shape || `${Math.ceil(perStation / 2)}v${Math.floor(perStation / 2)}`;
    const labelHe = humanOrganisationShape(rawLabel, 'he');
    const labelEn = humanOrganisationShape(rawLabel, 'en');
    return {
      kind: 'station-rotation',
      stations: st,
      active,
      waiting: extra,
      extras: extra,
      outfield: n,
      goalkeepers: gk,
      he: extra
        ? `${st}×${labelHe} — ${active} פעילים, ${extra} ג׳וקרים או מחליפים בסבב על המגרשים. כולם בתוך התרגיל, ואף אחד לא עומד בחוץ.`
        : `${st}×${labelHe} — ${active} פעילים על ${st} מגרשים או תחנות. כולם בתוך התרגיל, ואף אחד לא עומד בחוץ.`,
      en: extra
        ? `${st}×${labelEn} — ${active} playing, ${extra} jokers/rotation around the pitches. Everyone is in the activity, not left over.`
        : `${st}×${labelEn} — ${active} playing across ${st} pitches/stations. Everyone is in the activity — no leftovers.`,
    };
  }
  const attack = Number(org.attack || 0);
  const defense = Number(org.defense || 0);
  const onPitchOut = (attack + defense) || (org.totalOnPitch ? Number(org.totalOnPitch) - Number(org.gk || 0) : 0);
  if (onPitchOut > 0 && n > onPitchOut) {
    const extra = n - onPitchOut;
    return {
      kind: 'rotation-joker',
      extras: extra,
      outfield: n,
      goalkeepers: gk,
      he: `${extra} שחקנים עודפים משמשים כמחליפים, כג׳וקר או כנייטרל, ומתחלפים כל כמה דקות כדי שכולם ייגעו בכדור.`,
      en: `${extra} spare players: rotate / joker / neutral — swap every few minutes so everyone touches the ball.`,
    };
  }
  return unusualNumbersAdaptation(n, gk);
}

function isTrainLikePhase(phase, template) {
  const id = canonicalPhaseId(phase.id || phase.phaseRole);
  const want = canonicalPhaseId(template?.trainPhaseId || 'train');
  return id === want || id === 'train' || id === 'part';
}

function scaleMinutes(blocks, target) {
  const sum = blocks.reduce((a, b) => a + b.durationMin, 0);
  if (!blocks.length || sum === target) return blocks;
  if (target < blocks.length) {
    return blocks.map((b, i) => ({ ...b, durationMin: i === 0 ? Math.max(1, target - (blocks.length - 1)) : 1 }));
  }
  const raw = blocks.map((b) => (b.durationMin / sum) * target);
  const floors = raw.map((x) => Math.max(1, Math.floor(x)));
  let rem = target - floors.reduce((a, b) => a + b, 0);
  let i = 0;
  while (rem > 0) { floors[i % floors.length]++; rem--; i++; }
  while (rem < 0) {
    const idx = floors.findIndex((x) => x > 1);
    if (idx < 0) break;
    floors[idx]--; rem++;
  }
  return blocks.map((b, i) => ({ ...b, durationMin: floors[i] }));
}

/**
 * Generate a complete session for one UEFA format (all phases).
 */
export function generateSession(request, { drillsDoc, formatsDoc, agesDoc, rules, principlesDoc, templatesDoc }, opts = {}) {
  if (request && request.gameMoment) request.gameMoment = normalizeMoment(request.gameMoment) || request.gameMoment;
  const seed = opts.seed != null ? Number(opts.seed) : hashSeed(JSON.stringify({
    age: request.ageCategory || request.ageGroup,
    players: request.players,
    moment: request.gameMoment,
    principle: request.principle,
    duration: request.durationMin,
    format: request.formatId,
  }));
  const rng = mulberry32(seed);
  const ageYears = resolveAgeYears(request, agesDoc);
  const min11Early = ruleValue(rules.full11v11MinAge, 13);
  const reqs = rules.full11v11Requirements || {};
  const minOut = ruleValue(rules.full11v11MinOutfield ?? reqs.minOutfieldPlayers, 20);
  const minGk = ruleValue(rules.full11v11MinGK ?? reqs.minGoalkeepers, 2);
  let phaseOfPlayRedirect = null;
  let templateFallbackApplied = null;
  let hardError = null;
  const wanted11 = (request.formatId === 'eleven-v-eleven' || request.prefer11v11 || request.gameSize === '11v11');
  const playersN = Number(request.players || 0);
  const gkN = Number(request.goalkeepers || 0);
  const numbersOkFor11 = playersN >= minOut && gkN >= minGk;

  function pickElevenTemplate() {
    const list = templatesDoc?.templates || templatesDoc || [];
    const elev = list.filter((t) => t.format === 'eleven-v-eleven' || t.formatRaw === '11v11' || t.format === '11v11');
    if (request.templateId) {
      const want = resolveTemplateId(request.templateId, templatesDoc);
      return elev.find((t) => t.id === want) || list.find((t) => t.id === want) || null;
    }
    const ageId = request.ageCategory || request.ageGroup || '';
    const hit = elev.find((t) => (t.ageBands || []).includes(ageId) || t.ageBand === ageId || (t.ageBands || []).some((b) => String(b).includes(String(ageYears))));
    return hit || elev[0] || null;
  }

  function fallbackValid(fb) {
    return !!(fb && fb.format === 'phase-of-play' && (fb.organisation || fb.description || fb.areaM));
  }

  if (wanted11 && ageYears < min11Early) {
    phaseOfPlayRedirect = {
      he: `בגיל הזה מתרגלים שלבי משחק ממוקדים שמחוברים ל-11 נגד 11 (ולא אימון 11 נגד 11 מלא). אימון מלא מותר מ-U${min11Early}.`,
      en: `At this age we train focused phases of play linked to 11v11 (not a full 11v11 session). Allowed from U${min11Early}.`,
      productMinAge: min11Early,
      minOutfield: minOut,
      minGK: minGk,
      reason: 'age',
    };
    request = { ...request, formatId: 'ptp', preferPhaseOfPlay: true };
  } else if (wanted11 && !numbersOkFor11) {
    const tmpl = pickElevenTemplate();
    const fb = tmpl?.fallback || null;
    if (!fallbackValid(fb)) {
      hardError = {
        code: 'AC-PRO-11',
        message: `Full 11v11 needs ≥${minOut} outfield players and ≥${minGk} goalkeepers (got ${playersN}+${gkN}); template ${tmpl?.id || '(none)'} has no valid phase-of-play fallback`,
      };
      // keep format for validator to also flag, but mark preferPhaseOfPlay false
      phaseOfPlayRedirect = {
        he: (reqs.note?.he) || `11 נגד 11 מלא דורש לפחות ${minOut} שחקני שדה ו-${minGk} שוערים. אין לתבנית חלופה מתאימה.`,
        en: (reqs.note?.en) || `A full 11v11 needs at least ${minOut} outfield and ${minGk} GKs. No valid template fallback.`,
        reason: 'numbers-no-fallback',
        minOutfield: minOut,
        minGK: minGk,
      };
    } else {
      templateFallbackApplied = { templateId: tmpl.id, fallback: fb };
      const area = fb.areaM || { length: 50, width: 64 };
      phaseOfPlayRedirect = {
        he: fb.description?.he || `אין מספיק שחקנים ל-11 נגד 11 מלא (נדרשים ${minOut} שחקני שדה ו-${minGk} שוערים). לכן עברנו לשלב משחק.`,
        en: fb.description?.en || `Not enough players for a full 11v11 (${minOut} outfield and ${minGk} GKs required). Switched to the template phase-of-play fallback (${tmpl.id}).`,
        reason: 'numbers',
        minOutfield: minOut,
        minGK: minGk,
        templateId: tmpl.id,
        autoPhase: true,
      };
      request = {
        ...request,
        formatId: 'ptp',
        preferPhaseOfPlay: true,
        gameSize: 'phase-of-play',
        field: { lengthM: area.length, widthM: area.width },
        pitchType: 'half11',
        templateFallback: fb,
        preferredDrillId: tmpl.fallbackDrillId || fb.drillId,
        fieldExplicit: true,
      };
    }
  }
  // sessionConstraints from free-text contextTerms
  if (request.soloCoach || request.constraints?.staffing === 'soloCoach') {
    request = { ...request, coaches: 1, soloCoach: true };
  }
  if (request.constraints?.environment === 'indoor' || request.pitchType === 'indoor') {
    const preset = rules.pitchPresetsM?.indoor || rules.pitchChips?.indoor || { length: 40, width: 20 };
    request = {
      ...request,
      pitchType: 'indoor',
      field: {
        lengthM: preset.lengthM || preset.length || 40,
        widthM: preset.widthM || preset.width || 20,
      },
    };
  }
  const format = pickFormat(request, formatsDoc, agesDoc, rules);
  const canFull = ageYears >= min11Early && numbersOkFor11 && format.id === 'eleven-v-eleven';
  if (!request.fieldExplicit) {
    request = applyDefaultField(request, rules, { canFull });
  }
  const allowedSizes = allowedGameSizes(ageYears, rules);
  let sized = resolveGameSizeForSession(request, ageYears, rules, { canFull, min11: min11Early });
  let resolvedGameSize = sized.gameSize;
  let gameSizeNote = sized.note || null;
  if (!allowedSizes.includes(resolvedGameSize) && ageYears < min11Early) {
    sized = resolveYouthSsg({ ...request, gameSize: undefined, ssgFormat: undefined }, ageYears, rules);
    resolvedGameSize = sized.gameSize;
    gameSizeNote = sized.note || null;
  }
  if (phaseOfPlayRedirect) {
    gameSizeNote = elevenV11FallbackNote(phaseOfPlayRedirect.reason || 'numbers', { players: playersN, goalkeepers: gkN, ageYears, minOutfield: minOut, minGK: minGk });
  } else if (request.gameSizeNote?.en || request.gameSizeNote?.he) {
    gameSizeNote = request.gameSizeNote;
  }
  request = { ...request, gameSize: resolvedGameSize };

  const phasesDef = format.phases || [];
  let { durations, transitions, transitionTotal, budgetForDrills, waterBreaks, waterTotal, totalCheck } = allocateTime(
    request.durationMin || 60,
    phasesDef,
    rules,
    { seed }
  );
  const sessionTemplate = pickSessionTemplate(request, templatesDoc, format.id, ageYears, request.ageCategory || request.ageGroup, drillsDoc?.drills || drillsDoc || []);
  if (sessionTemplate?.trainDrills?.length) {
    const trainIdx = phasesDef.findIndex((ph) => isTrainLikePhase(ph, sessionTemplate));
    const authored = sessionTemplate.trainDrills.reduce((a, td) => a + (Number(td.durationMin) || 0), 0);
    // Template minutes are authored for the template's own duration (e.g. 90). For a shorter or
    // longer request, keep the template's proportion instead of its absolute minutes, so the
    // play phases are never squeezed to 1–2 minutes.
    const tplDur = Number(sessionTemplate.durationMin || sessionTemplate.duration || 0);
    const reqDur = Number(request.durationMin || 60);
    const exact = tplDur > 0 && tplDur !== reqDur ? Math.round((authored * reqDur) / tplDur) : authored;
    const floors = phasesDef.map((ph, i) => {
      if (i === trainIdx) return 0;
      const id = String(ph.id || ph.phaseId || ph.role || '');
      const floor = /cool|closing/i.test(id) ? 1 : 5;
      return Math.min(durations[i], floor);
    });
    if (trainIdx >= 0 && exact > 0) {
      const floorSum = floors.reduce((a, b) => a + b, 0);
      if (exact <= budgetForDrills - floorSum) {
        const current = durations[trainIdx];
        let left = current - exact; // positive = take from train, give to others
        durations = durations.slice();
        durations[trainIdx] = exact;
        const order = durations.map((_, i) => i).filter((i) => i !== trainIdx);
        let guard = 0;
        while (left !== 0 && order.length && guard < 500) {
          guard++;
          let moved = false;
          for (const i of order) {
            if (left === 0) break;
            if (left > 0) { durations[i]++; left--; moved = true; }
            else if (durations[i] > Math.max(1, floors[i])) { durations[i]--; left++; moved = true; }
          }
          if (!moved) break;
        }
        budgetForDrills = durations.reduce((a, b) => a + b, 0);
        totalCheck = budgetForDrills + transitionTotal + waterTotal;
      }
    }
  }

  const library = drillsDoc.drills || drillsDoc;
  const reservedTrainIds = new Set();
  if (sessionTemplate?.trainDrills?.length) {
    const earlyMap = buildAliasMap(drillsDoc);
    for (const td of sessionTemplate.trainDrills) {
      const d = findDrill(library, td.drillId || td.id, earlyMap);
      if (d) reservedTrainIds.add(d.id);
    }
  }
  const reservedElevenIds = new Set();
  const elevenFormat = format.id === 'eleven-v-eleven' || request.formatId === 'eleven-v-eleven' || request.prefer11v11;
  if (elevenFormat) {
    for (const d of (Array.isArray(library) ? library : [])) {
      if (isElevenGameDrill(d)) reservedElevenIds.add(d.id);
    }
  }
  const altN = ruleValue(rules.alternativesPerPhase, 3);
  const min11 = ruleValue(rules.full11v11MinAge, 13);
  const ageCat = request.ageCategory || request.ageGroup;

  let topicGap = null;
  let contentNote = request.contentNote || null;
  let allowNearbyAge = false;
  const askedRequest = { ...request };
  if (request.taxonomyCategory) {
    const canUse = (d, role, req) => {
      if (!d || !drillIsComplete(d)) return false;
      if (!ageAllowed(d, ageCat, ageYears, { nearby: true }) && !isCooldownDrill(d)) return false;
      if (!playersFitDrill(d, request)) return false;
      if (ageYears < min11 && (d.isFull11v11 || d.requiresFull11v11 || d.ssgFormat === '11v11')) return false;
      // Same hard filters the phase picker applies — otherwise «content exists» but no train drill is picked.
      if (ageYears <= 12 && isFullPitchElevenStyle(d)) return false;
      if ((request.coaches || 1) <= 1 && d.needsParallelStations) return false;
      if (d.ballLessFitness && ageYears <= ruleValue(rules.forbidBallLessFitnessMaxAge, 12)) return false;
      return drillMatchesTopic(d, req, { role });
    };
    const hasTrainContent = library.some((d) => canUse(d, 'train', request) || canUse(d, 'part', request));
    const hasExactAgeTopic = library.some((d) => (
      (drillMatchesAge(d, ageCat, ageYears) || isCooldownDrill(d))
      && drillIsComplete(d) && playersFitDrill(d, request)
      && (drillMatchesTopic(d, request, { role: 'train' }) || drillMatchesTopic(d, request, { role: 'part' }))
    ));
    allowNearbyAge = !hasExactAgeTopic && hasTrainContent;
    if (hasTrainContent && request.taxonomyEmptySub && request.taxonomySubCategory) {
      contentNote = coNamedTopicNote(request.taxonomyEmptySub, request.taxonomySubCategory);
    }
    if (!hasTrainContent) {
      // Never an empty session: retarget to the nearest live coverage (parent, sibling, moment, then any)
      // and label it «הנושא הקרוב ביותר» / «Nearest topic».
      const wantedSub = request.taxonomySubCategory;
      const wantedCat = request.taxonomyCategory;
      const nearest = findNearestLiveCoverage(request, library, canUse);
      if (nearest) {
        contentNote = nearestTopicNote(wantedSub || wantedCat, nearest.taxonomySubCategory || nearest.taxonomyCategory || wantedCat);
        request = {
          ...request,
          requestedSubCategory: wantedSub,
          requestedCategory: wantedCat,
          ...nearest,
        };
        allowNearbyAge = true;
      } else {
        topicGap = buildTopicGap(request, library, canUse);
      }
    }
  }


  const phasesSlots = new Array(phasesDef.length).fill(null);
  let prevSetup = null;
  const sessionUsedIds = new Set(); // no drill twice in a session (primaries + alternatives)
  const drillWarnings = [];
  const phaseFillRank = (ph) => {
    const r = String(ph.phaseRole || ph.id || '');
    if (/cool/.test(r)) return 40;
    if (isTrainLikePhase(ph, sessionTemplate) || (/\b(train|practice|main|part)\b/.test(r) && !/play/.test(r))) return 0;
    if (/play-1|warm|activation/.test(r)) return 20;
    if (/play-2|final|whole/.test(r)) return 30;
    return 20;
  };
  const fillOrder = phasesDef.map((_, idx) => idx).sort((a, b) => phaseFillRank(phasesDef[a]) - phaseFillRank(phasesDef[b]) || a - b);
  for (const i of fillOrder) {
    const phase = phasesDef[i];
    const role = phase.phaseRole || phase.id;
    const pType = phase.phaseType || canonicalPhaseId(role);

    function roleOrTypeMatch(d) {
      const roles = d.phaseRoles || [];
      const types = d.phaseTypes || [];
      if (roles.some((r) => phaseMatchesRole(phase, r) || canonicalPhaseId(r) === canonicalPhaseId(role))) return true;
      if (types.includes(pType) || types.includes(canonicalPhaseId(pType)) || types.includes(role)) return true;
      return false;
    }

    const aliasMap = buildAliasMap(drillsDoc);
    const isCool = /cool/.test(String(phase.phaseRole || phase.id || ''));
    const topicLocked = !isGeneralMoment(request) && !!(request.gameMoment || request.principle || request.taxonomyCategory);
    const requireTopic = !isCool && topicLocked;

    const isWhole = /whole/.test(String(role));
    const allowElevenReuse = (d) => isWhole && isElevenGameDrill(d)
      && (request.formatId === 'eleven-v-eleven' || request.prefer11v11);
    function isOk(d, { skipRange = false, requireTopic: reqTopic = false, skipEquipment = false, skipArea = false, allowTopicReuse = false } = {}) {
      if (!d) return false;
      if (sessionUsedIds.has(d.id) && !(isCool && isCooldownDrill(d)) && !allowElevenReuse(d) && !allowTopicReuse) return false;
      if (reservedTrainIds.has(d.id) && !isTrainLikePhase(phase, sessionTemplate)) return false;
      if (reservedElevenIds.has(d.id) && !isWhole && !isCool) return false;
      if (isCooldownDrill(d) && !isCool) return false;
      if (ageYears <= 12 && isFullPitchElevenStyle(d)) return false;
      if (isCool && isElevenGameDrill(d)) return false;
      if (!ageAllowed(d, ageCat, ageYears, { nearby: allowNearbyAge }) && !isCooldownDrill(d)) return false;
      if (!playersFitDrill(d, request)) {
        if (!skipRange) return false;
        // designated fallback may go below minPlayers, never above maxPlayers
        if (Number(request.players || 0) > (d.maxPlayers ?? 99)) return false;
      }
      if (!skipEquipment && !equipmentOk(d, request.equipment)) return false;
      if (!skipArea && !areaOk(d, request.field)) return false;
      if (ageYears < min11 && (d.isFull11v11 || d.requiresFull11v11 || d.ssgFormat === '11v11')) return false;
      if ((request.coaches || 1) <= 1 && d.needsParallelStations) return false;
      if (d.ballLessFitness && ageYears <= ruleValue(rules.forbidBallLessFitnessMaxAge, 12)) return false;
      if (reqTopic && !isCool && !drillMatchesTopic(d, request, { role })) return false;
      return true;
    }

    function resolveNamed(id, opts = {}) {
      const d = findDrill(library, id, aliasMap);
      if (d && isOk(d, opts)) return d;
      if (d?.fallbackDrillId) {
        const fb = findDrill(library, d.fallbackDrillId, aliasMap);
        if (fb && isOk(fb, { ...opts, skipRange: true })) return fb;
      }
      if (sessionTemplate?.fallbackDrillId) {
        const fb = findDrill(library, sessionTemplate.fallbackDrillId, aliasMap);
        if (fb && isOk(fb, { ...opts, skipRange: true })) return fb;
      }
      return d && isOk(d, { ...opts, skipRange: true }) ? d : null;
    }

    const baseFilter = (d, s) => {
      if (s <= -50) return false;
      return isOk(d, { requireTopic });
    };

    // Prefer drills whose phaseTypes/phaseRoles match this template phase
    let candidates = library
      .map((d) => ({ d, s: scoreDrill(d, { ...request, ageYears }, phase, prevSetup, rng) }))
      .filter(({ d, s }) => baseFilter(d, s) && roleOrTypeMatch(d))
      .sort((a, b) => b.s - a.s);

    let pool = candidates.map((c) => c.d);
    let nearestNote = null;
    let fallbackWarning = null;
    let trainBlocks = null;
    if (isTrainLikePhase(phase, sessionTemplate) && sessionTemplate?.trainDrills?.length) {
      trainBlocks = [];
      const trainOpts = { requireTopic: false, skipRange: true, skipEquipment: true, skipArea: true };
      for (const td of sessionTemplate.trainDrills) {
        const d = resolveNamed(td.drillId || td.id, trainOpts);
        if (d && !trainBlocks.some((b) => b.drill.id === d.id)) {
          trainBlocks.push({
            drill: d,
            durationMin: Number(td.durationMin) || 0,
            order: td.order,
          });
        }
      }
      // Designated drills may be hidden: fill the remaining train slots from shown live coverage.
      if (trainBlocks.length < sessionTemplate.trainDrills.length) {
        const want = sessionTemplate.trainDrills.length;
        for (const d of library) {
          if (trainBlocks.length >= want) break;
          if (!isOk(d, trainOpts)) continue;
          if (trainBlocks.some((b) => b.drill.id === d.id)) continue;
          const td = sessionTemplate.trainDrills[trainBlocks.length];
          trainBlocks.push({
            drill: d,
            durationMin: Number(td?.durationMin) || 0,
            order: td?.order,
          });
        }
      }
      if (!trainBlocks.length) trainBlocks = null;
      if (trainBlocks && trainBlocks.length) {
        const allocated = durations[i];
        trainBlocks = scaleMinutes(trainBlocks, allocated);
        for (const b of trainBlocks) sessionUsedIds.add(b.drill.id);
        const extra = library
          .map((d) => ({ d, s: scoreDrill(d, { ...request, ageYears }, phase, prevSetup, rng) }))
          .filter(({ d, s }) => baseFilter(d, s) && roleOrTypeMatch(d))
          .sort((a, b) => b.s - a.s)
          .map((c) => c.d);
        pool = [trainBlocks[0].drill, ...extra];
      }
    }
    if (request.preferredDrillId && (request.preferPhaseOfPlay || isTrainLikePhase(phase, sessionTemplate))) {
      const pref = resolveNamed(request.preferredDrillId, { skipRange: true });
      if (pref && !pool.some((d) => d.id === pref.id)) pool.unshift(pref);
    }
    if (!pool.length) {
      // relax: any unused drill matching soft filters (still honor maxPlayers / topic for train)
      candidates = library
        .map((d) => ({ d, s: scoreDrill(d, { ...request, ageYears }, phase, prevSetup, rng) }))
        .filter(({ d, s }) => baseFilter(d, s))
        .sort((a, b) => b.s - a.s);
      pool = candidates.map((c) => c.d);
      // Equipment is often lean in defaults — skip it so real drills can be picked
      // (validator AC-COACH-03 then lets the UI retry with richer kit).
      if (!pool.length) {
        candidates = library
          .map((d) => ({ d, s: scoreDrill(d, { ...request, ageYears }, phase, prevSetup, rng) }))
          .filter(({ d, s }) => isOk(d, { requireTopic, skipEquipment: true }) && s > -50)
          .sort((a, b) => b.s - a.s);
        pool = candidates.map((c) => c.d);
      }
      // An on-topic drill that does not fit the pitch is not used here; the
      // nearest-with-area fallback below may still fill the phase. Only the
      // last-resort pool may skip area.
      // Play / warm-up / final phases: fall back to the NEAREST content rather than dropping the
      // phase (a missing P1/P2 left a broken plan): parent topic, then the game moment, then any
      // age- and count-fit game. The train phase never leaves the topic.
      if (!pool.length && requireTopic && !isCool && !isTrainLikePhase(phase, sessionTemplate)) {
        const near = (pred) => library
          .map((d) => ({ d, s: scoreDrill(d, { ...request, ageYears }, phase, prevSetup, rng) }))
          .filter(({ d, s }) => s > -50 && isOk(d, { skipEquipment: true }) && pred(d))
          .sort((a, b) => (roleOrTypeMatch(b.d) ? 1 : 0) - (roleOrTypeMatch(a.d) ? 1 : 0) || b.s - a.s)
          .map((c) => c.d);
        const parentReq = { ...request, taxonomySubCategory: null };
        const momentReq = { ...request, taxonomyCategory: null, taxonomySubCategory: null };
        pool = near((d) => drillMatchesTopic(d, parentReq, { role, loose: true }));
        if (!pool.length) {
          // same topic from a neighbouring age band before leaving the topic
          pool = library
            .filter((d) => !sessionUsedIds.has(d.id) && drillIsComplete(d) && !isCooldownDrill(d)
              && ageAllowed(d, ageCat, ageYears, { nearby: true }) && playersFitDrill(d, request)
              && areaOk(d, request.field)
              && !(ageYears <= 12 && isFullPitchElevenStyle(d)) && !(ageYears < min11 && (d.isFull11v11 || d.requiresFull11v11))
              && !reservedTrainIds.has(d.id) && !(reservedElevenIds.has(d.id) && !isWhole)
              && (drillMatchesTopic(d, request, { role }) || drillMatchesTopic(d, parentReq, { role, loose: true })))
            .sort((a, b) => (roleOrTypeMatch(b) ? 1 : 0) - (roleOrTypeMatch(a) ? 1 : 0));
        }
        if (!pool.length && request.gameMoment) pool = near((d) => drillMatchesTopic(d, momentReq, { role }));
        if (!pool.length) pool = near((d) => roleOrTypeMatch(d));
        if (pool.length) {
          nearestNote = {
            he: 'אין בספרייה תרגיל בנושא המבוקש לשלב הזה בגיל ובמספר השחקנים האלה , ולכן נבחר התרגיל הקרוב ביותר.',
            en: 'No drill on the requested topic fits this phase at this age and player count — the nearest drill was chosen.',
          };
        }
      }
      // last resort: a full session from the nearest live coverage, never an empty/short plan.
      // Prefer unused shown drills (topic relaxed, kit/area relaxed); only then allow reuse.
      if (!pool.length && !isCool) {
        const looseKeepArea = { requireTopic: false, skipEquipment: true, skipRange: true };
        const loose = { ...looseKeepArea, skipArea: true };
        // Prefer a drill that still fits the pitch; skip area only if nothing does.
        pool = library.filter((d) => isOk(d, looseKeepArea) && (!d.isFull11v11 || ageYears >= min11));
        if (!pool.length) {
          pool = library.filter((d) => isOk(d, loose) && (!d.isFull11v11 || ageYears >= min11));
        }
        if (!pool.length) {
          pool = library.filter((d) => isOk(d, { ...loose, allowTopicReuse: true }) && !isCooldownDrill(d) && (!d.isFull11v11 || ageYears >= min11));
        }
        if (pool.length && !nearestNote) {
          nearestNote = {
            he: 'אין בספרייה תרגיל בנושא המבוקש לשלב הזה בגיל ובמספר השחקנים האלה , ולכן נבחר התרגיל הקרוב ביותר.',
            en: 'No drill on the requested topic fits this phase at this age and player count — the nearest drill was chosen.',
          };
        }
      }
      if (!pool.length && !requireTopic) {
        pool = library.filter((d) => isOk(d, { skipEquipment: true }) && (!d.isFull11v11 || ageYears >= min11));
      }
      fallbackWarning = {
        code: 'DRILL-FALLBACK',
        phaseId: phase.id,
        message: `No phase-matched unused drill for ${phase.id}; using fallback (never duplicate)`,
      };
      drillWarnings.push(fallbackWarning);
    }

    if (isCool) {
      const cool = library.find((d) => isCooldownDrill(d) && drillMatchesAge(d, ageCat, ageYears));
      if (cool && !pool.some((d) => d.id === cool.id)) pool.unshift(cool);
    }
    if (isWhole && (request.formatId === 'eleven-v-eleven' || request.prefer11v11) && ageYears >= min11) {
      const elev = library.filter((d) => isElevenGameDrill(d)
        && ageAllowed(d, ageCat, ageYears, { nearby: allowNearbyAge })
        && (!requireTopic || drillMatchesTopic(d, request, { role })));
      const elevScore = (d) => (sessionUsedIds.has(d.id) ? 10 : 0)
        + ((request.taxonomySubCategory && (tagsForDrill(d).subCategoryIds || []).includes(request.taxonomySubCategory)) ? 4 : 0);
      elev.sort((a, b) => elevScore(a) - elevScore(b));
      for (const d of elev) {
        if (!pool.some((x) => x.id === d.id)) pool.unshift(d);
      }
    }

    const picked = [];
    if (trainBlocks?.length) picked.push(trainBlocks[0].drill);
    for (const d of pool) {
      if (sessionUsedIds.has(d.id) && !(isCool && isCooldownDrill(d)) && !allowElevenReuse(d)) continue;
      if (picked.some((x) => x.id === d.id)) continue;
      picked.push(d);
      if (!(isWhole && isElevenGameDrill(d))) sessionUsedIds.add(d.id);
      else sessionUsedIds.add(d.id); // still mark used for other phases; whole-2 may reuse via allowElevenReuse
      if (picked.length >= altN) break;
    }
    if (!picked.length) {
      const coolFb = library.find((d) => isCooldownDrill(d) && drillIsComplete(d))
        || library.find((d) => isCooldownDrill(d));
      if (isCool && coolFb) {
        picked.push(ensureCompleteDrill(coolFb, library, { request, preferCool: true }));
        sessionUsedIds.add(picked[0].id);
      } else if (!requireTopic) {
        const fb = ensureCompleteDrill(null, library, { request });
        if (fb && drillIsComplete(fb) && !sessionUsedIds.has(fb.id)) {
          picked.push(fb);
          sessionUsedIds.add(fb.id);
          drillWarnings.push({ code: 'DRILL-FALLBACK-COMPLETE', phaseId: phase.id, message: 'Inserted complete library alternative; no unique match left' });
        }
      }
    }
    for (let pi = 0; pi < picked.length; pi++) {
      picked[pi] = ensureCompleteDrill(picked[pi], library, { request, preferCool: isCool });
    }
    if (trainBlocks) {
      for (const b of trainBlocks) b.drill = ensureCompleteDrill(b.drill, library, { request });
    }

    if (isCool && picked[0]) picked[0] = asCooldownDrill(picked[0]);
    const primary = picked[0];
    prevSetup = primary?.setupId || prevSetup;
    const link = ageYears < min11
      ? (primary?.link11v11Principle || request.principle || request.link11v11Principle)
      : (primary?.link11v11Principle || null);

    if (trainBlocks) {
      for (const b of trainBlocks) sessionUsedIds.add(b.drill.id);
    }
    phasesSlots[i] = {
      phaseId: phase.id,
      phaseRole: phase.phaseRole || phase.id,
      phaseType: phase.phaseType,
      label: phase.label,
      purpose: phase.purpose,
      durationMin: durations[i],
      transitionMinAfter: transitions[i],
      isGame: !!phase.isGame,
      drill: primary ? { ...primary, workRest: workRestForDuration(primary.workRest, durations[i]) } : primary,
      trainBlocks: (trainBlocks || undefined) && trainBlocks.map((b) => ({ ...b, drill: { ...b.drill, workRest: workRestForDuration(b.drill.workRest, b.durationMin) } })),
      alternatives: picked.slice(1).map((d) => ({
        drill: d,
        link11v11Principle: ageYears < min11 ? (d.link11v11Principle || link) : d.link11v11Principle || null,
        linkTo11v11Text: d.linkTo11v11Text || ((d.linkTo11v11He || d.linkTo11v11)
          ? { he: d.linkTo11v11He || (d.linkTo11v11 && d.linkTo11v11.he) || null, en: (d.linkTo11v11 && d.linkTo11v11.en) || (typeof d.linkTo11v11 === 'string' ? d.linkTo11v11 : null) }
          : null),
      })),
      link11v11Principle: link,
      ...(nearestNote && primary ? { drillSwitchNote: nearestNote, nearestFallback: true } : {}),
      objective: {
        he: (phase.purpose?.he || '').trim(),
        en: (phase.purpose?.en || '').trim(),
      },
    };
  }


  // Drop phases that never received a complete drill. Never leave drill: undefined
  // for the UI or tests to trip over, and never wipe a session that already has
  // on-topic cards just because a later phase ran out of unique drills.
  const rawPhases = phasesSlots.filter(Boolean);
  const keptPhases = [];
  let droppedMin = 0;
  for (const p of rawPhases) {
    const hasDrill = !!(p.drill && p.drill.id);
    const hasBlocks = (p.trainBlocks || []).some((b) => b && b.drill && b.drill.id);
    const isCool = /cool/.test(String(p.phaseRole || p.phaseId || ''));
    if (hasDrill || hasBlocks || (isCool && p.drill)) keptPhases.push(p);
    else droppedMin += Number(p.durationMin || 0) + Number(p.transitionMinAfter || 0);
  }
  transitionTotal = keptPhases.reduce((a, p) => a + Number(p.transitionMinAfter || 0), 0);
  const targetMin = Number(request.durationMin || 0);
  const currentMin = keptPhases.reduce((a, p) => a + Number(p.durationMin || 0), 0) + transitionTotal + Number(waterTotal || 0);
  const need = targetMin ? (targetMin - currentMin) : droppedMin;
  if (need && keptPhases.length) {
    const tidx = keptPhases.findIndex((p) => /train|practice|main|\bpart\b/.test(String(p.phaseRole || p.phaseId || '')) && !/play/.test(String(p.phaseRole || p.phaseId || '')));
    const idx = tidx >= 0 ? tidx : 0;
    keptPhases[idx].durationMin = Math.max(1, Number(keptPhases[idx].durationMin || 0) + need);
    const p = keptPhases[idx];
    if (p.drill) p.drill = { ...p.drill, workRest: workRestForDuration(p.drill.workRest, p.durationMin) };
    if (p.trainBlocks?.length) {
      p.trainBlocks = scaleMinutes(p.trainBlocks, p.durationMin).map((b) => ({
        ...b,
        drill: { ...b.drill, workRest: workRestForDuration(b.drill.workRest, b.durationMin) },
      }));
    }
  }
  budgetForDrills = keptPhases.reduce((a, p) => a + Number(p.durationMin || 0), 0);
  durations = keptPhases.map((p) => p.durationMin);
  totalCheck = budgetForDrills + transitionTotal + Number(waterTotal || 0);
  const phases = keptPhases;

  const hasOnTopicCard = phases.some((p) => {
    const isCool = /cool/.test(String(p.phaseRole || p.phaseId || ''));
    if (isCool) return false;
    return !!(p.drill && p.drill.id) || (p.trainBlocks || []).some((b) => b && b.drill && b.drill.id);
  });
  const topicForMatch = askedRequest;
  for (const p of phases) {
    if (/cool/i.test(String(p.phaseRole || p.phaseId || ''))) continue;
    const ds = [p.drill, ...(p.trainBlocks || []).map((b) => b.drill)].filter(Boolean);
    if (ds.length && ds.some((d) => !drillMatchesTopic(d, topicForMatch, { role: p.phaseRole || p.phaseId }))) p.nearestFallback = true;
  }
  if (hasOnTopicCard && phases.some((p) => p.nearestFallback) && !contentNote
      && (topicForMatch.taxonomyCategory || topicForMatch.taxonomySubCategory || topicForMatch.gameMoment)) {
    contentNote = nearestTopicNote(
      topicForMatch.requestedSubCategory || topicForMatch.taxonomySubCategory || topicForMatch.taxonomyCategory,
      request.taxonomySubCategory || request.taxonomyCategory || topicForMatch.taxonomyCategory,
    );
  }
  // v2.4: never a message without a session. Cards from nearest live coverage stay; topicGap is only for a truly empty plan.
  if (hasOnTopicCard) topicGap = null;
  else if (!topicGap) topicGap = buildTopicGap(topicForMatch, library, null);

      const areaCfg = rules.areaPerPlayerByType || {};
  function fitOne(d) {
    if (!d?.areaM) return d;
    // Full 11v11 conditioned games stay on a 105×68 pitch (v2.17). New finals
    // often omit areaType; do not squash them to the directional-ssg m² range.
    if (isElevenGameDrill(d) || isFullPitchElevenStyle(d)) return d;
    const range = areaCfg[d.areaType] || areaCfg['directional-ssg'] || areaCfg.possession;
    if (!range) return d;
    return fitDrillAreaToPlayers(d, request.players, request.field, range).drill;
  }
  const phasesWithAdapt = phases.map((p) => {
    const drill = fitOne(p.drill);
    return {
      ...p,
      drill,
      trainBlocks: p.trainBlocks?.map((b) => ({ ...b, drill: fitOne(b.drill) })),
      alternatives: p.alternatives?.map((a) => ({ ...a, drill: fitOne(a.drill) })),
      numbersAdaptation: leftoverForDrill(request.players, request.goalkeepers || 0, drill),
    };
  });

  const sessionOut = {
    request: { ...askedRequest, requestedSubCategory: askedRequest.taxonomySubCategory, requestedCategory: askedRequest.taxonomyCategory },
    formatId: format.id,
    formatLabel: format.label,
    seed,
    ageYears,
    time: { durationMin: request.durationMin, transitionTotal, waterTotal, waterBreaks, budgetForDrills, durations, totalCheck },
    phases: phasesWithAdapt,
    generatedAt: new Date().toISOString(),
    detailDepth: request.detailDepth || rules.detailDepthDefault || 'brief',
    phaseOfPlayRedirect,
    drillWarnings,
    templateFallbackApplied,
    hardError,
    gameSize: resolvedGameSize,
    gameSizeNote,
    ballSize: ballSizeForRequest({ ...request, ageYears }, agesDoc),
    templateId: sessionTemplate?.id || null,
    topicGap,
    contentNote,
    ageClampNote: request.ageClampNote || null,
  };
  sessionOut.timeline = buildSessionTimeline(sessionOut, { startHour: 17, startMin: 0 });
  return ensureSessionDrillsComplete(sessionOut, library);
}

/** Honest no-content result: message + chips for the nearest topics that have content. */
function coNamedTopicNote(empty, used) {
  return {
    he: `לנושא «${taxonomyLabel(empty, 'he') || 'הנושא המשני'}» אין עדיין תרגילים בספרייה. האימון נבנה על «${taxonomyLabel(used, 'he')}», שגם אותו ביקשתם.`,
    en: `The library has no drills yet for “${taxonomyLabel(empty, 'en') || 'the sub-topic'}”. The session is built on “${taxonomyLabel(used, 'en')}”, which you also asked for.`,
  };
}

function findNearestLiveCoverage(request, library, canUse) {
  const usable = (req) => library.some((d) => canUse(d, 'train', req) || canUse(d, 'part', req));
  if (request.taxonomySubCategory) {
    const parentReq = { ...request, taxonomySubCategory: null };
    if (usable(parentReq)) return { taxonomyCategory: request.taxonomyCategory, taxonomySubCategory: null };
  }
  const chips = request.taxonomyCategory
    ? siblingChipsWithContent(request.taxonomyCategory, request.taxonomySubCategory)
    : [];
  for (const chip of chips) {
    const req = {
      ...request,
      taxonomyCategory: chip.categoryId || request.taxonomyCategory,
      taxonomySubCategory: chip.subCategoryId ?? null,
    };
    if (usable(req)) return { taxonomyCategory: req.taxonomyCategory, taxonomySubCategory: req.taxonomySubCategory };
  }
  if (request.gameMoment || request.principle) {
    const momentReq = { ...request, taxonomyCategory: null, taxonomySubCategory: null };
    if (usable(momentReq)) return { taxonomyCategory: null, taxonomySubCategory: null };
  }
  const loose = { ...request, taxonomyCategory: null, taxonomySubCategory: null, principle: null };
  if (usable(loose)) return { taxonomyCategory: null, taxonomySubCategory: null, principle: null };
  const any = { ...loose, gameMoment: null };
  if (usable(any)) return { taxonomyCategory: null, taxonomySubCategory: null, principle: null, gameMoment: null };
  return null;
}

function nearestTopicNote(sub, cat) {
  const wantHe = taxonomyLabel(sub, 'he') || 'הנושא המשני';
  const wantEn = taxonomyLabel(sub, 'en') || 'the sub-topic';
  const catHe = taxonomyLabel(cat, 'he') || 'הנושא הראשי';
  const catEn = taxonomyLabel(cat, 'en') || 'the parent topic';
  return {
    he: `הנושא הקרוב ביותר: «${catHe}». לנושא «${wantHe}» אין בספרייה תרגיל שמתאים לגיל ולמספר השחקנים שביקשת, ולכן בנינו את האימון על הנושא הקרוב.`,
    en: `Nearest topic: “${catEn}”. The library has no “${wantEn}” drill that fits this age and player count, so the session is built on the nearest topic.`,
  };
}

function buildTopicGap(request, library, canUse) {
  const cat = request.taxonomyCategory || null;
  const sub = request.taxonomySubCategory || null;
  const siblings = cat ? siblingChipsWithContent(cat, sub) : [];
  const chips = [...siblings];
  // The parent topic as an explicit, labelled choice — only when it has content for this age/count.
  if (sub && cat) {
    const parentHasContent = typeof canUse === 'function'
      ? library.some((d) => canUse(d, 'train', { ...request, taxonomySubCategory: null }) || canUse(d, 'part', { ...request, taxonomySubCategory: null }))
      : siblings.length > 0;
    if (parentHasContent) {
      const he = taxonomyLabel(cat, 'he');
      const en = taxonomyLabel(cat, 'en');
      chips.push({
        id: cat,
        categoryId: cat,
        subCategoryId: null,
        label: { he: `${he} (כללי)`, en: `${en} (general)` },
      });
    }
  }
  return {
    categoryId: cat,
    subCategoryId: sub,
    message: topicGapMessage(request, { siblings: chips }),
    chips,
  };
}

export function swapPhaseDrill(session, phaseId, alternativeIndex) {
  const phases = session.phases.map((p) => {
    if (p.phaseId !== phaseId) return p;
    const alts = p.alternatives || [];
    const alt = alts[alternativeIndex];
    if (!alt) return p;
    const old = p.drill;
    const newDrill = alt.drill;
    const newAlts = alts.filter((_, i) => i !== alternativeIndex).concat([{ drill: old, link11v11Principle: p.link11v11Principle }]);
    const trainBlocks = p.trainBlocks
      ? [{ ...p.trainBlocks[0], drill: newDrill }, ...p.trainBlocks.slice(1)]
      : p.trainBlocks;
    return {
      ...p,
      drill: newDrill,
      trainBlocks,
      link11v11Principle: alt.link11v11Principle || newDrill.link11v11Principle || p.link11v11Principle,
      alternatives: newAlts,
    };
  });
  return { ...session, phases };
}

/** Recalculate groups/area/equipment for actual arrivals.
 *  Keep the same drills. Below 20+2, a whole 11v11 game shrinks to the largest
 *  format that includes every arrival (even outfield split + GKs), with a new
 *  area and equipment — it does not swap to a 6v5 fallback or drop the format. */
export function recalculateForFewerPlayers(session, actualPlayers, rules = {}, ctx = null, opts = {}) {
  const planned = session.request?.players;
  const actual = Math.max(6, Math.min(26, Number(actualPlayers)));
  const gk = opts.goalkeepers != null ? Number(opts.goalkeepers) : Number(session.request?.goalkeepers || 0);
  const min11 = ruleValue(rules.full11v11MinAge, 13);
  const reqs = rules.full11v11Requirements || {};
  const minOut = ruleValue(rules.full11v11MinOutfield ?? reqs.minOutfieldPlayers, 20);
  const minGk = ruleValue(rules.full11v11MinGK ?? reqs.minGoalkeepers, 2);
  const age = session.ageYears ?? session.request?.ageYears;
  const was11 = session.formatId === 'eleven-v-eleven' || session.gameSize === '11v11';
  const canFull = Number(age) >= min11 && actual >= minOut && gk >= minGk;
  const youth = Number(age) <= 10 ? resolveYouthSsg({ ...(session.request || {}), players: actual, goalkeepers: gk }, age, rules) : null;
  const sizeWouldChange = youth && youth.gameSize && youth.gameSize !== session.gameSize && !was11;
  const library = (ctx && (ctx.drillsDoc?.drills || ctx.drillsDoc)) || [];
  const aliasMap = library.length ? buildAliasMap(ctx.drillsDoc) : {};
  const reqNow = { players: actual, goalkeepers: gk };
  const incl = (!canFull && was11) ? inclusiveGameShape(actual, gk) : null;
  const inclArea = incl ? areaForInclusiveShape(incl) : null;
  const onHand = mergeKit(session.equipmentOnHand, session.request?.equipment, kitRequiredBySession(session));

  function switchIfInvalid(source, phase) {
    if (!source) return { drill: source, switched: null };
    const role = String(phase?.phaseRole || phase?.phaseId || '');
    // 11v11 family by the drill's fields (isFull11v11 / requiresFull11v11 / drillCategory / shape) — never by the id string
    const family = isElevenGameDrill(source)
      || /^11v11$/.test(String(source.ssgFormat || ''))
      || (source.drillCategory === 'phase-of-play' && Number(source.minPlayers) >= 17 && Number(source.maxPlayers) >= 20);
    const declaredSmall = (source.isFull11v11 === false && source.requiresFull11v11 === false)
      || /^(ssg|ssg-small|rondo|duel-1v1|technique|finishing|finishing-crossing|cooldown|transition|defending-unit|set-pieces)$/.test(String(source.drillCategory || ''));
    const elevenish = family || (!declaredSmall && /whole|play-1|play-2/.test(role));
    if (incl && elevenish) return { drill: source, switched: null, adaptInclusive: true };
    const fit = playersFitDrill(source, reqNow);
    if (fit) return { drill: source, switched: null };
    if (source.fallbackDrillId && library.length && !isElevenGameDrill(source)) {
      const fb = findDrill(library, source.fallbackDrillId, aliasMap);
      if (fb && playersFitDrill(fb, reqNow)) {
        return {
          drill: { ...fb, switchedFrom: source.id },
          switched: { from: source.id, to: fb.id, reason: 'fallback' },
        };
      }
    }
    if (source.smallerVariant && !isElevenGameDrill(source)) {
      const next = { ...source, ...source.smallerVariant, id: source.id, smallerApplied: true, originalMinPlayers: source.minPlayers };
      if (playersFitDrill(next, reqNow)) {
        return { drill: next, switched: { from: source.id, to: source.id, reason: 'smallerVariant' } };
      }
    }
    // When an 11v11 session shrinks, also shrink any leftover drill whose
    // player range no longer includes the arrived roster.
    const tooBig = Number(source.minPlayers || 0) > actual
      || Number(source.minOutfieldPlayers || 0) > actual;
    if (incl && tooBig) {
      return { drill: source, switched: null, adaptInclusive: true };
    }
    return { drill: source, switched: null };
  }

  const ratio = planned > 0 ? actual / planned : 1;
  const areaCfg = rules.areaPerPlayerByType || {};
  const switchedNotes = [];
  const phases = (session.phases || []).map((p) => {
    const hit = switchIfInvalid(p.drill, p);
    let source = hit.drill;
    if (hit.switched && hit.switched.from !== hit.switched.to) switchedNotes.push(hit.switched);
    const d = { ...source };
    const groups = d.groups || 2;
    const base = Math.floor(actual / groups);
    const rem = actual % groups;
    let adaptation = null;
    if (rem === 1) adaptation = d.adaptations?.oddPlayer || 'joker';
    if (actual <= planned - 3) adaptation = d.adaptations?.shortNumbers || 'shrink-area';
    const teamSizes = incl
      ? [incl.attack + incl.gkA, incl.defense + incl.gkB]
      : Array.from({ length: groups }, (_, i) => base + (i < rem ? 1 : 0));
    let areaM = d.areaM ? { ...d.areaM } : null;
    let diagram = d.diagram;
    let equipmentCounts = { ...(d.equipmentCounts || {}) };
    let organisationNumbers = d.organisationNumbers;

    if (hit.adaptInclusive && incl && inclArea) {
      // Numbers may shrink to the arrived squad; a full 11v11 game keeps 105×68.
      const keepFull = isElevenGameDrill(d) || isFullPitchElevenStyle(d) || d.drillCategory === 'full-11v11'
        || (Number(d.areaM?.length) >= 100 && Number(d.areaM?.width) >= 60)
        || (Number(d.diagram?.canvas?.lengthM) >= 100 && Number(d.diagram?.canvas?.widthM) >= 60);
      const useArea = keepFull ? { length: 105, width: 68, pitchType: 'full11' } : inclArea;
      areaM = { length: useArea.length, width: useArea.width };
      organisationNumbers = {
        ...(d.organisationNumbers || {}),
        attack: incl.attack,
        defense: incl.defense,
        gk: incl.gk,
        extras: 0,
        shape: incl.shape,
        totalOnPitch: incl.totalOnPitch,
      };
      diagram = syncDiagramPlayers(d.diagram, incl, useArea);
      equipmentCounts = scaleEquipmentCounts({
        ...equipmentCounts,
        bibs: Math.min(Number(equipmentCounts.bibs || incl.outfield), incl.outfield) || incl.outfield,
        balls: Math.max(1, Math.min(Number(equipmentCounts.balls || 6), 6)),
      }, ratio);
      d.name = adaptedDrillName(d.name || d.title, incl, useArea);
      d.title = d.title ? adaptedDrillName(d.title, incl, useArea) : d.title;
      d.minPlayers = incl.totalOnPitch;
      d.maxPlayers = incl.totalOnPitch;
      d.minOutfieldPlayers = incl.outfield;
      d.maxOutfieldPlayers = incl.outfield;
      d.minGoalkeepers = incl.gk;
      d.requiredGoalkeepers = incl.gk;
      d.requiresFull11v11 = false;
      d.isFull11v11 = false;
      d.ssgFormat = incl.gameSize;
      d.adaptedFrom11v11 = true;
      adaptation = 'inclusive-shape';
    } else if (areaM && ratio < 0.999) {
      const type = d.areaType || 'directional-ssg';
      const range = areaCfg[type] || areaCfg.possession || { min: 30, max: 150 };
      const scale = Math.sqrt(ratio);
      let length = Math.max(8, Math.round(areaM.length * scale));
      let width = Math.max(8, Math.round(areaM.width * scale));
      const per = (length * width) / Math.max(1, actual);
      if (per < range.min) {
        const side = Math.sqrt(range.min * actual);
        length = Math.round(side);
        width = Math.round(side);
      }
      if (per > range.max * 1.2) {
        const side = Math.sqrt(range.max * actual);
        length = Math.round(side);
        width = Math.round(side);
      }
      const maxL = Number(session.request?.field?.lengthM) || 105;
      const maxW = Number(session.request?.field?.widthM) || 68;
      if (length > maxL) length = maxL;
      if (width > maxW) width = maxW;
      areaM = { length, width };
      if (diagram) {
        const oldL = Number(diagram.canvas?.lengthM || diagram.pitch?.lengthM) || length;
        const oldW = Number(diagram.canvas?.widthM || diagram.pitch?.widthM) || width;
        const isMulti = (diagram.stationCount || 0) > 1;
        const newL = isMulti ? Math.round(oldL * scale * 10) / 10 : length;
        const newW = isMulti ? Math.round(oldW * scale * 10) / 10 : width;
        const mapX = (x) => (Number(x) * newL) / Math.max(oldL, 0.1);
        const mapY = (y) => (Number(y) * newW) / Math.max(oldW, 0.1);
        const mapPair = (pair) => (Array.isArray(pair) ? [mapX(pair[0]), mapY(pair[1])] : pair);
        diagram = {
          ...diagram,
          pitch: { ...(diagram.pitch || {}), lengthM: isMulti ? (diagram.canvas?.lengthM ? newL : length) : length, widthM: isMulti ? (diagram.canvas?.widthM ? newW : width) : width },
          canvas: diagram.canvas ? { ...diagram.canvas, lengthM: newL, widthM: newW } : diagram.canvas,
          elements: (diagram.elements || []).map((el) => ({
            ...el,
            ...(el.x != null ? { x: mapX(el.x) } : {}),
            ...(el.y != null ? { y: mapY(el.y) } : {}),
            ...(el.from ? { from: mapPair(el.from) } : {}),
            ...(el.to ? { to: mapPair(el.to) } : {}),
          })),
        };
      }
      if (ratio < 0.999) {
        for (const k of ['bibs', 'balls']) {
          if (equipmentCounts[k]) equipmentCounts[k] = Math.max(1, Math.round(equipmentCounts[k] * ratio));
        }
      }
      adaptation = adaptation || 'shrink-area';
    }
    const drill = {
      ...d,
      areaM: areaM || d.areaM,
      diagram: diagram || d.diagram,
      equipmentCounts: hit.adaptInclusive ? equipmentCounts : scaleEquipmentCounts(equipmentCounts, ratio),
      organisationNumbers: organisationNumbers || d.organisationNumbers,
      workRest: workRestForDuration(d.workRest, p.durationMin),
      adaptedShape: hit.adaptInclusive ? incl : d.adaptedShape,
    };
    const switchNote = hit.switched && hit.switched.from !== hit.switched.to ? {
      he: 'התרגיל הזה כבר לא מתאים למספר שהגיע, ולכן הוחלף בגרסה מתאימה.',
      en: 'This drill no longer fits the numbers that arrived, so it was switched to a suitable fallback.',
    } : (hit.adaptInclusive && incl ? {
      he: `המשחק המסכם הותאם ל-${incl.attack} נגד ${incl.defense} עם ${incl.gk} שוערים, וכולם משחקים.`,
      en: `The whole game was adjusted to ${incl.attack}v${incl.defense} with ${incl.gk} goalkeepers — everyone is in the game.`,
    } : null);
    return {
      ...p,
      drill,
      trainBlocks: p.trainBlocks?.map((b) => {
        const sub = switchIfInvalid(b.drill, p);
        return { ...b, drill: { ...sub.drill, ...(sub.drill?.id === drill.id ? { diagram: drill.diagram, areaM: drill.areaM, equipmentCounts } : {}) } };
      }),
      numbersAdaptation: leftoverForDrill(actual, gk, drill),
      drillSwitchNote: switchNote,
      organisationLive: {
        plannedPlayers: planned,
        actualPlayers: actual,
        teamSizes,
        adaptation,
        areaM,
        note: {
          he: switchNote?.he
            || (adaptation === 'joker' ? "שחקן עודף = ג'וקר" : adaptation === 'coach-plays' ? 'המאמן משתתף' : adaptation === 'shrink-area' ? `השטח עודכן ל-${areaM ? areaM.length + '×' + areaM.width + 'מ׳' : 'מצומצם'}` : ''),
          en: switchNote?.en
            || (adaptation === 'joker' ? 'Odd player = joker' : adaptation === 'coach-plays' ? 'Coach plays in' : adaptation === 'shrink-area' ? `Area updated to ${areaM ? areaM.length + '×' + areaM.width + 'm' : 'shrunk'}` : ''),
        },
      },
    };
  });

  let formatId = session.formatId;
  let gameSize = session.gameSize;
  let gameSizeNote = session.gameSizeNote;
  let formatLabel = session.formatLabel;
  let adaptedFrom11v11 = !!session.adaptedFrom11v11;
  if (was11 && !canFull && incl) {
    // Keep WPW phase structure, but formatId must follow the real shape (6v6, 9v8, …).
    formatId = incl.gameSize;
    gameSize = incl.gameSize;
    formatLabel = adaptedElevenFormatLabel(incl);
    gameSizeNote = inclusiveShapeNote(incl, inclArea, { players: actual, goalkeepers: gk });
    adaptedFrom11v11 = true;
  } else if (sizeWouldChange) {
    gameSize = youth.gameSize;
    gameSizeNote = youth.note || gameSizeNote;
  }

  const out = {
    ...session,
    formatId,
    formatLabel,
    gameSize,
    gameSizeNote,
    adaptedFrom11v11,
    request: {
      ...session.request,
      players: actual,
      goalkeepers: gk,
      actualPlayers: actual,
      originalPlayers: planned,
      originalGoalkeepers: session.request?.goalkeepers,
      gameSize,
      formatId,
    },
    phases,
    drillsSwitched: switchedNotes,
    fewerPlayersApplied: actual,
    equipmentOnHand: onHand,
  };
  return ensureSessionDrillsComplete(out, library);
}

export function totalSessionMinutes(session) {
  const t = session.time || {};
  const drillSum = (session.phases || []).reduce((a, p) => a + (p.durationMin || 0), 0);
  return drillSum + (t.transitionTotal || 0) + (t.waterTotal || 0);
}


/** Change one phase duration; rebalance others so total drills+transitions+water stays = durationMin. */
export function rebalancePhaseDuration(session, phaseId, newDurationMin) {
  const phases = session.phases.map((p) => ({ ...p }));
  const idx = phases.findIndex((p) => p.phaseId === phaseId);
  if (idx < 0) return session;
  const durationMin = session.time?.durationMin || session.request?.durationMin;
  const transitionTotal = session.time?.transitionTotal || 0;
  const waterTotal = session.time?.waterTotal || 0;
  const budget = durationMin - transitionTotal - waterTotal;
  const next = Math.max(1, Math.round(Number(newDurationMin)));
  const others = phases.filter((_, i) => i !== idx);
  const othersSum = others.reduce((a, p) => a + p.durationMin, 0);
  const remaining = budget - next;
  if (remaining < others.length) {
    // cannot rebalance cleanly — clamp and warn
    const clamped = budget - others.length;
    phases[idx].durationMin = Math.max(1, clamped);
    phases[idx].rebalanceWarning = {
      he: 'אי אפשר לאזן את הזמנים בדיוק, ולכן משך השלב הוגבל.',
      en: 'Could not rebalance exactly — phase duration was clamped.',
    };
    // set others to 1
    phases.forEach((p, i) => { if (i !== idx) p.durationMin = 1; });
  } else {
    phases[idx].durationMin = next;
    // distribute remaining proportionally
    const raw = others.map((p) => (othersSum > 0 ? (remaining * p.durationMin) / othersSum : remaining / others.length));
    const floors = raw.map((x) => Math.max(1, Math.floor(x)));
    let rem = remaining - floors.reduce((a, b) => a + b, 0);
    const order = raw.map((x, i) => ({ i, frac: x - Math.floor(x) })).sort((a, b) => b.frac - a.frac);
    let k = 0;
    while (rem > 0) { floors[order[k % order.length].i]++; rem--; k++; }
    let oi = 0;
    phases.forEach((p, i) => { if (i !== idx) p.durationMin = floors[oi++]; });
  }
  const drillSum = phases.reduce((a, p) => a + p.durationMin, 0);
  return {
    ...session,
    phases,
    time: {
      ...session.time,
      durations: phases.map((p) => p.durationMin),
      budgetForDrills: drillSum,
      totalCheck: drillSum + transitionTotal + waterTotal,
    },
  };
}

/** Build automatic adaptation note for unusual outfield counts (6–26) × GK. */
export function unusualNumbersAdaptation(outfield, goalkeepers = 0) {
  const n = Number(outfield);
  const gk = Number(goalkeepers) || 0;
  const even = n % 2 === 0;
  let kind = 'balanced';
  let he = '';
  let en = '';
  if (!even) {
    kind = 'joker';
    he = `התאמה: שחקן ג׳וקר, כי יש ${n} שחקני שדה`;
    en = `Adaptation: joker/neutral player because ${n} outfield players`;
  } else if (n % 3 === 0) {
    kind = 'groups-of-3';
    he = `התאמה: חלוקה לקבוצות של 3 (${n} שחקני שדה)`;
    en = `Adaptation: groups of 3 (${n} outfield)`;
  } else if (n === 7 || n === 11 || n === 13 || n === 17 || n === 19 || n === 23) {
    kind = 'uneven-format';
    he = `התאמה: משחק לא מאוזן (למשל 4 נגד 3), כי יש ${n} שחקני שדה`;
    en = `Adaptation: uneven format (e.g. 4v3) because ${n} outfield players`;
  }
  if (gk === 0) {
    he += (he ? ' · ' : '') + 'בלי שוער: משחקים לשערים קטנים או עם שוער מתחלף';
    en += (en ? ' · ' : '') + 'No GK — mini-goals or rotating GK';
  } else if (gk === 2) {
    he += (he ? ' · ' : '') + 'שני שוערים זמינים למשחק המסכם';
    en += (en ? ' · ' : '') + 'Two GKs available for the final game';
  }
  return { kind, he, en, outfield: n, goalkeepers: gk };
}
