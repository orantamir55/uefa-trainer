#!/usr/bin/env node
/**
 * lint:counts — the player numbers a coach reads must match the diagram and the organisation fields.
 * Blocks release (gates + scripts/release.mjs): exit 1 on any blocking mismatch.
 *   (א) numbers from name · id · essence · description/organisation/flow/howItWorks/procedure:
 *       «X נגד Y», «X על Y», «X מול Y», «XvY», «+N», «+N ש/שוער/שוערים/GK», «+N נייטרל/ים/ג׳וקר/N», «ועוד N נייטרלים»,
 *       «N קבוצות של M», «XvY+GK»
 *   (ב) compared with the v2 diagram per station (attack · defense · neutral · gk by side) and with
 *       organisationNumbers / numericalRatio / playerAllocation.perArea[].breakdown (template blocks)
 *   (ג) generated sessions: every block places exactly the requested squad (§11: rotations and stations included,
 *       nobody waiting), each area's breakdown sums to its players, and each generated station diagram shows them
 *       — on a deterministic sample of the validate-scaling combinations (N × gk) across ages and topics.
 * An id mismatch (e.g. «5v5» in body-t3 whose drill is 4v4+1N) is reported but does not block: ids are stable keys
 * (templates, _drillIdAliases and saved sessions refer to them); the schema has no in-place rename — only a new id in
 * the professor's library with the old one aliased — so the product cannot fix it.
 *   node scripts/lint-counts.mjs [--report FILE] [--sample N] [--quiet]
 *   node scripts/lint-counts.mjs --file|--lib PATH   lint a library or batch JSON in place (not loaded into the live/pinned library)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { normalizeDiagram, isDiagramV2, gkSide, playerCountChannel } from '../js/diagram.js';
import { countStations, wantFromBreakdown, mismatchNote, shapeHe } from '../js/diagram-sync.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const R = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
const he = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v.he : v);

// ---------------------------------------------------------------- (א) number extraction
const WORDNUM = { אחד: 1, אחת: 1, שני: 2, שניים: 2, שתי: 2, שתיים: 2, שלושה: 3, שלוש: 3, ארבעה: 4, ארבע: 4, חמישה: 5, חמש: 5, שישה: 6, שש: 6 };
const NUM = '(\\d{1,2}|אחד|אחת|שני|שניים|שתי|שתיים|שלושה|שלוש|ארבעה|ארבע|חמישה|חמש|שישה|שש)';
const num = (s) => (s == null ? null : /^\d+$/.test(s) ? Number(s) : WORDNUM[s] ?? null);
const NEUTRAL_W = '(?:נייטרלים|נייטרל|ניטרלים|ניטרל|ג[׳\']וקרים|ג[׳\']וקר|neutrals?|jokers?|N\\b|n\\b)';
const GK_W = '(?:שוערים|שוער|ש(?![\\u05D0-\\u05EA])|GKs?|gks?|goalkeepers?)';
// a ratio and its «+» tail
const RATIO = new RegExp(`(?<![\\d×x/]|\\d[.,:])(\\d{1,2})\\s*(?:v|נגד|על|מול|vs\\.?)\\s*(\\d{1,2})(?![\\d×x]|[.,]\\d|\\s*(?:מ[׳']|מטר|דק|ש[׳']|שנ))((?:\\s*(?:\\+|ועוד|ו-?)\\s*${NUM}?\\s*-?\\s*(?:${NEUTRAL_W}|${GK_W}))*)`, 'g');
const TAIL = new RegExp(`(?:\\+|ועוד|ו-?)\\s*${NUM}?\\s*-?\\s*(${NEUTRAL_W}|${GK_W})`, 'g');
const GROUPS = new RegExp(`${NUM}\\s+קבוצות\\s+של\\s+(\\d{1,2})`, 'g');
// a sum over all pitches is accepted only when the text says so explicitly
export const TOTAL = /סה[״"]כ|בסך הכו?ל|בשני (?:ה)?מגרשים|בשלושה מגרשים|ב[־-]?\d+ (?:ה)?מגרשים|בכל המגרשים|על פני (?:כל )?(?:ה)?מגרשים|in total|\btotal\b|across (?:\d+|two|three|both|all(?: the)?) pitches|over (?:\d+|two|three|both) pitches/i;
// sentences that describe a variation, not the drill itself
const VARIANT = /(עוברים|הופך|הופכים|נהיה|משנים|מתקדמים|התקדמות|גרסה|וריאציה|להקל|להקשות|הקלה|הכבדה|אפשר גם|אפשר לעבור|אם יש|אם חסר|כשיש|עם פחות|עם יותר|במקום|למשל|כמו ב|אחר כך|בהמשך|progress|regress|variation|instead|e\.g\.|if )/i;
const SUBSITUATION = /(מצבי|מצב של|דו[- ־]?קרב|בתוך ה|נוצר|נוצרים|יוצרים|ליצור|לייצר|הופך ל|נהיה|רגעי|רגע של|בזמן ההתקפה|כשהכדור|in possession|becomes|creates?|overload of)/i;

/**
 * Phrase structure: the ratio is attached to a secondary / small / numbered-other pitch,
 * not to the main game. Comma allowed: «במגרש הקטן, של 3 נגד 3». «במגרש 1» is the main pitch.
 */
/**
 * A NvM used as a sub-game or zone inside the text is not the whole-drill count:
 * followed by a location/zone qualifier (באגף, במרכז, בעמדת, in the box, …),
 * attached to a numbered/ordinal station or position, or paired with line
 * players / targets. Same rule in English and Hebrew.
 */
export function isSubGameClaim(before, after, sent) {
  const aft = String(after || '');
  const pre = String(before || '');
  const s = String(sent || '');
  if (/^\s*(?:באגף|במרכז|בצד|באזור|ברחבה|בתיבה|בעמדת|בעמדה|בשליש|במסדרון|בכנף|בקצה|בפינה|בין ה|בתוך ה|במוקד)/.test(aft)) return true;
  if (/^\s*(?:on the|in the|at the|in a|inside the|into the|in)\s+(?:box|area|penalty(?:\s+area)?|flank|wing|centre|center|middle|channel|zone|half|position|pocket|end(?:\s+zone)?)/i.test(aft)) return true;
  if (/(?:עמדה|תחנה|station|position)\s*(?:מס['׳]?\s*)?(?:\d+|הראשונה|השנייה|השלישית|הראשון|השני|השלישי|שלישית|first|second|third)\b/i.test(pre)
    || /(?:a\s+)?(?:third|second|first|3rd|2nd|1st)\s+station\b/i.test(pre)
    || /עמדה\s+שלישית|תחנה\s+שלישית/.test(pre)) return true;
  if (/(?:שחקנ(?:י|ים|ו)?(?:\s+ה)?(?:קו|מטרה)|שחקן קו|line players?|line player|\+\s*lines?\b)/i.test(s)) return true;
  return false;
}

export function otherPitchScope(before, sent) {
  const lead = String(before || '');
  if (/במגרש(?:\s+ה)?(?:קטן|נוסף|משני|שני|שלישי|אחר)\s*,?\s*(?:של\s*)?$/i.test(lead)) return 'other';
  if (/במגרש\s*[2-9]\s*,?\s*(?:של\s*|משחקים\s*|משחק\s*)?$/i.test(lead)) return 'other';
  if (/(?:על|ב)(?:\s+)?המגרש(?:\s+ה)?(?:קטן|נוסף|משני|שני|שלישי)\b/i.test(lead) && /(?:קטן|נוסף|משני|שני|שלישי)\s*,?\s*(?:של\s*)?$/i.test(lead)) return 'other';
  if (/(?:on|in|at)\s+the\s+(?:smaller|small|extra|second|third|other|secondary)(?:\s+\d+\s+(?:versus|v)\s+\d+)?(?:\s+pitch)?\s*,?\s*(?:of\s+|with\s+)?$/i.test(lead)) return 'other';
  return null;
}

export function claimsIn(text, { field, isId = false } = {}) {
  const out = [];
  if (!text) return out;
  const s = isId ? String(text).replace(/-plus-(\d)-?(n|gk|gks|neutrals?|jokers?)\b/gi, '+$1$2').replace(/-plus-(n|gk)\b/gi, '+$1') : String(text);
  const sentences = isId ? [s] : s.split(/(?<=[.!?;])\s+|\n+/);
  for (const sent of sentences) {
    for (const m of sent.matchAll(RATIO)) {
      const x = Number(m[1]); const y = Number(m[2]);
      if (x > 11 || y > 11 || x + y < 2) continue;
      const before = sent.slice(0, m.index);
      const isVariant = !isId && VARIANT.test(sent);
      const isSub = !isId && (SUBSITUATION.test(before.slice(-28)) || /(?:^|[\s(])(?:ל|ה|מ|ב|של|שה|מה|לה|בה)[-־]?$/.test(before.slice(-4)));
      const viaAl = /על/.test(m[0].replace(m[3] || '', '')) && !/נגד|v|מול/.test(m[0]);
      if (viaAl && (/[×x]/.test(sent.slice(m.index - 3, m.index + m[0].length + 3)) || /מגרש|שטח|ריבוע|אזור/.test(before.slice(-12)))) continue;
      let n = null; let g = null; let gWord = false;
      for (const t of (m[3] || '').matchAll(TAIL)) {
        const k = num(t[1]) ?? 1;
        if (new RegExp(`^${GK_W}$`, 'i').test(t[2])) { g = (g || 0) + k; gWord = t[1] == null; } else n = (n || 0) + k;
      }
      const after = sent.slice(m.index + m[0].length, m.index + m[0].length + 6);
      const ctx = before.slice(-30);
      const conditional = !isId && (/(?:^|[\s(])ו?(?:ב[־-]?\d|מגיל|בגיל|עד גיל|בגילאים|אם\s|כש|לפי|ליד|ולידו|בריבוע|ריבוע|באזור|אזור|במגרש השני|מגרש שני|מגרש שלישי|מגרש נוסף|קטן של|תחנת|בתחנה|מחליפים|טווח|רחבת|גיבוי|חלופה|לאימון|למשחק|הגשר|בשלישי|בשניים|ובשלישי|באחד|FA|IFA|ההתאחדות)/.test(ctx) || /^\s*(?:של ההתאחדות|IFA|FA)/.test(sent.slice(m.index + m[0].length, m.index + m[0].length + 16)) || /(?:^|\s)או\s*$/.test(before) || /^\s*או\s/.test(after));
      const negated = !isId && /(?:^|[\s(])(?:לא|בלי|ללא|אין|במקום|לא\s+ל|ולא)[־-]?\s*(?:של\s+)?(?:משחק\s+)?$/.test(before);
      // the same filters for English text: another area, a bridge/link, a duel inside the game, a negation
      const enCtx = before.slice(-50);
      const enOther = !isId && (/(?:next to it|beside it|alongside|another|second|third|other|wide zone|zone with|square with|corridor with|where|bridge to|link(?:ed)? to|toward|towards|fallback|when an?|than|instead of|if )[^.;]*$/i.test(enCtx)
        || /(?:defends?|defending|duels?|isolated|in a|into the box and|and a)\s*$/i.test(enCtx)
        || /^\s*(?:duels?|situations?|moments?|inside|within)\b/i.test(after + sent.slice(m.index + m[0].length, m.index + m[0].length + 12)));
      const enNegated = !isId && /(?:^|[\s(])(?:no|not|without|never)\s+(?:an?\s+)?(?:full\s+)?$/i.test(before);
      // a claim scoped to another / smaller pitch («במגרש הקטן, של X נגד Y», «במגרש 2 …»)
      // is checked against that pitch, not treated as the main game (and not ignored).
      const otherPitch = !isId && otherPitchScope(before, sent);
      const afterClip = sent.slice(m.index + m[0].length);
      const subGame = !isId && isSubGameClaim(before, afterClip, sent);
      out.push({ field, raw: m[0].trim(), x, y, n, g, gGeneric: gWord, total: !isId && TOTAL.test(sent), variant: isVariant || isSub || conditional || negated || enOther || enNegated || subGame, otherPitch, subGame, sentence: sentences.indexOf(sent) });
    }
    if (!isId) for (const m of sent.matchAll(GROUPS)) out.push({ field, raw: m[0].trim(), groups: num(m[1]), size: Number(m[2]), variant: VARIANT.test(sent) });
  }
  return out;
}

// ---------------------------------------------------------------- (ב) truth: diagram / organisation
const LEGACY_TEAM = { attack: 'A', attackers: 'A', A: 'A', defense: 'B', defence: 'B', defenders: 'B', B: 'B', neutral: 'N', neutrals: 'N', N: 'N', gk: 'GK', gks: 'GK', GK: 'GK' };
/** Players drawn in a library diagram that is not v2 yet: {type:'player', team, role} or {kind:'players', team, count}. */
function legacyCounts(spec) {
  const els = Array.isArray(spec?.elements) ? spec.elements : null;
  if (!els) return null;
  const by = new Map(); let any = false;
  const at = (st) => { if (!by.has(st)) by.set(st, { A: 0, B: 0, N: 0, GK: 0, GKa: 0, GKd: 0, targets: 0, joiners: 0 }); return by.get(st); };
  for (const e of els) {
    const one = e.type === 'player' || e.kind === 'player';
    const group = e.kind === 'players' || e.type === 'players';
    if (!one && !group) continue;
    any = true;
    const k = group ? (Number(e.count) || (Array.isArray(e.positions) ? e.positions.length : 0)) : 1;
    const c = at(Number(e.station) || 1);
    const team = LEGACY_TEAM[e.team] || (e.team === 'W' ? 'W' : null);
    const role = String(e.role || '').toLowerCase();
    const ch = playerCountChannel(e);
    if (ch === 'targets' || team === 'W' || role === 'wall' || role === 'line' || role === 'target') c.targets += k;
    else if (ch === 'joiners' || role === 'joiner') c.joiners += k;
    else if (team === 'N') c.N += k; // a neutral keeper (team neutrals, role GK) is a neutral
    else if (role === 'gk' || team === 'GK') { c.GK += k; if (team === 'A') c.GKa += k; else if (team === 'B') c.GKd += k; }
    else if (team) c[team] += k;
  }
  if (!any) return null;
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([station, c]) => ({ station, ...c }));
}
/** Players per station in the library diagram itself (v2 or legacy), before any diagram-sync. */
export function diagramCounts(spec) {
  if (!spec || typeof spec !== 'object') return null;
  if (!isDiagramV2(spec)) return legacyCounts(spec);
  const norm = normalizeDiagram(spec);
  const by = new Map();
  for (const e of norm.elements) {
    if (e.type !== 'player') continue;
    const st = e.station ?? 1;
    if (!by.has(st)) by.set(st, { A: 0, B: 0, N: 0, GK: 0, GKa: 0, GKd: 0, targets: 0, joiners: 0 });
    const c = by.get(st);
    const ch = playerCountChannel(e);
    if (ch === 'targets') c.targets++;
    else if (ch === 'joiners') c.joiners++;
    else if (e.team === 'GK') { c.GK++; const sd = gkSide(e.side); if (sd === 'A') c.GKa++; else if (sd === 'B') c.GKd++; }
    else c[e.team] = (c[e.team] || 0) + 1;
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([station, c]) => ({ station, ...c }));
}
const nval = (v) => (v == null ? 0 : typeof v === 'number' ? v : Number(v.count) || 0);
function shapeChannels(s) {
  const t = String(s || '');
  return {
    walls: /\+\s*walls?\b/i.test(t) || /\+\s*1\s+wall\b/i.test(t) ? 1 : 0,
    lines: /\+\s*(?:a\s+)?line(?:s|\s*players?|players?)?\b/i.test(t) ? 1 : 0,
    joiners: /\+\s*\d*\s*joiners?\b/i.test(t) ? (Number((t.match(/\+\s*(\d+)\s*joiners?\b/i) || [])[1]) || 1) : 0,
  };
}
export function orgCounts(o) {
  if (!o || typeof o !== 'object') return null;
  const gkA = Number(o.gkAttack) || 0; const gkD = Number(o.gkDefense) || 0;
  const st = Array.isArray(o.perStation) && o.perStation[0] ? o.perStation[0] : null;
  const fromShape = shapeChannels(o.shape || o.label || o.effectiveLabel);
  let walls = nval(o.walls) + nval(o.linePlayers) + nval(o.linePlayer) + nval(o.line);
  if (!walls && st) walls = nval(st.walls) + nval(st.linePlayers) + nval(st.line);
  if (!walls) walls = fromShape.walls + fromShape.lines;
  let joiners = nval(o.joiners) + nval(o.joiner);
  if (!joiners && st) joiners = nval(st.joiners) + nval(st.joiner);
  if (!joiners) joiners = fromShape.joiners;
  let N = nval(o.neutrals ?? o.neutral) + nval(o.jokers);
  if (o.neutral != null && o.neutrals != null && nval(o.neutral) !== nval(o.neutrals)) N = nval(o.neutral) + nval(o.jokers);
  if (st && st.neutrals != null) N = nval(st.neutrals) + nval(o.jokers);
  else if ((walls || joiners) && N >= walls + joiners) N -= (walls + joiners);
  const extras = Number(o.extras) || 0;
  let targets = extras;
  if (walls) targets = targets && targets !== walls ? targets + walls : walls;
  return { A: Number(o.attack) || 0, B: Number(o.defense) || 0, N, GK: Math.max(Number(o.gk) || 0, gkA + gkD), GKa: gkA, GKd: gkD, targets, joiners };
}
const fmt = (c) => `${c.A} נגד ${c.B}${c.N ? ` + ${c.N} נייטרל${c.N > 1 ? 'ים' : ''}` : ''}${c.GK ? ` + ${c.GK} שוער${c.GK > 1 ? 'ים' : ''}${c.GKa || c.GKd ? ` (${c.GKa} להתקפה, ${c.GKd} להגנה)` : ''}` : ''}`;

/** Does the claim fit these counts under any accepted reading (gk inside or outside, neutrals with attack, either order)? */
export function fits(cl, c, { parallel = false } = {}) {
  if (parallel && cl.groups == null && cl.x && cl.y) {
    // «1 נגד 1 במסדרונות»: the diagram shows k identical units side by side
    for (const [a, b] of [[c.A, c.B], [c.B, c.A]]) if (a % cl.x === 0 && b % cl.y === 0 && a / cl.x === b / cl.y && a / cl.x >= 2 && cl.n == null) return true;
  }
  if (cl.groups != null) {
    const total = c.A + c.B + c.N + c.GK + (c.targets || 0);
    return [c.A, c.B].includes(cl.size) && (cl.groups * cl.size === total || cl.groups * cl.size === c.A + c.B + c.N || cl.groups * cl.size === c.A + c.B);
  }
  const gkU = c.GK - c.GKa - c.GKd;
  const sideOk = (want, out, gkSide, other) => want === out || want === out + gkSide || (gkU > 0 && (want === out + gkU || want === out + 1)) || (cl.n == null && other && want === out + c.N) || (cl.n == null && other && want === out + c.N + gkSide);
  const orient = (X, Y, a, b, ga, gd) => sideOk(X, a, ga, true) && sideOk(Y, b, gd, false);
  const ratioOk = orient(cl.x, cl.y, c.A, c.B, c.GKa, c.GKd) || orient(cl.y, cl.x, c.A, c.B, c.GKa, c.GKd) || orient(cl.x, cl.y, c.B, c.A, c.GKd, c.GKa);
  if (!ratioOk) return false;
  if (cl.n != null && cl.n !== c.N) return false;
  if (cl.g != null && !(cl.g === c.GK || (cl.gGeneric && c.GK >= 1))) return false;
  return true;
}

// ---------------------------------------------------------------- (ב) per item
const TEXT_FIELDS = ['name', 'essence', 'description', 'organisation', 'flow', 'howItWorks', 'procedure'];
const ruleOf = (s) => s;
function itemFindings(kind, id, item, drill, { oran = false, squad = 0 } = {}) {
  const rows = [];
  const diag = diagramCounts(item.diagram?.version === 2 ? item.diagram : drill?.diagram);
  const org = orgCounts(item.organisationNumbers);
  const ratio = orgCounts(item.numericalRatio);
  const truths = [];
  if (diag) for (const st of diag) truths.push({ src: diag.length > 1 ? `תרשים, תחנה ${st.station}` : 'תרשים', c: st });
  if (org) truths.push({ src: 'organisationNumbers', c: org });
  for (const a of item.playerAllocation?.perArea || []) {
    const b = a.breakdown || {};
    const extra = Object.entries(b).filter(([k, v]) => typeof v === 'number' && !['attack', 'defense', 'neutrals', 'gk', 'waiting', 'goals', 'miniGoals', 'balls', 'cones'].includes(k)).reduce((s0, [k, v]) => s0 + (k === 'pairs' ? 2 * v : v), 0);
    truths.push({ src: `playerAllocation ${a.areaId || ''}`.trim(), c: { A: b.attack || 0, B: b.defense || 0, N: (b.neutrals || 0), GK: b.gk || 0, GKa: 0, GKd: 0, targets: extra }, players: a.players ?? a.total, waiting: b.waiting || 0 });
  }
  const push = (field, written, shown, suggestion, blocking = true) => rows.push({ kind, id, field, written, shown, suggestion, blocking });

  // diagram ↔ organisation fields, pitch by pitch (strict: same team counts in every station of the library diagram)
  const dA = (d) => [d.A, d.A + (d.joiners || 0)];
  const sameTeams = (d, c, { n = true, gk = true } = {}) => [[c.A, c.B], [c.B, c.A]].some(([a, b]) => dA(d).includes(a) && d.B === b)
    && (!n || d.N === c.N) && (!gk || d.GK === c.GK);
  const stName = (d) => (diag.length > 1 ? `תרשים, תחנה ${d.station}` : 'תרשים');
  const areas = item.playerAllocation?.perArea || [];
  if (diag) {
    const identical = diag.every((d) => sameTeams(d, diag[0]) && (d.targets || 0) === (diag[0].targets || 0));
    const checkSt = identical ? diag : diag.slice(0, 1);
    if (org) for (const d of checkSt) if (!sameTeams(d, org)) push('organisationNumbers', fmt(org), `${stName(d)}: ${fmt(d)}`, 'ליישר את organisationNumbers לתרשים או להוסיף/להסיר שחקנים בתרשים');
    if (ratio && item.numericalRatio) for (const d of checkSt) if (!sameTeams(d, ratio, { gk: false })) push('numericalRatio', fmt(ratio), `${stName(d)}: ${fmt(d)}`, 'ליישר את numericalRatio לתרשים');
    // stations ↔ allocation pitches, by matching not by index. The library diagram is the drill as
    // authored (design-size stations, often plus a small side pitch). A template's playerAllocation
    // is for that template's squad: it may use fewer of the same game, and may add a leftover
    // complement that is not one of the authored stations. Unused authored stations are not an error.
    // When nothing in the allocation resembles the diagram, keep the strict 1:1 / count report.
    if (areas.length && diag.length) {
      const areaWant = (a) => {
        const b = a.breakdown || {};
        const tg = ['wall', 'line', 'targetPlayer'].reduce((s0, k) => s0 + (Number(b[k]) || 0), 0) + 2 * (Number(b.pairs) || 0);
        return { A: b.attack || 0, B: b.defense || 0, N: b.neutrals || 0, GK: b.gk || 0, targets: tg, joiners: Number(b.joiners) || 0 };
      };
      const fitsArea = (d, want) => {
        const okTeams = [[want.A, want.B], [want.B, want.A]].some(([a, bb]) => (d.A === a || d.A + (d.joiners || 0) === a + (want.joiners || 0)) && d.B === bb);
        const okTot = d.A + d.B + d.N + d.GK + (d.targets || 0) + (d.joiners || 0) === want.A + want.B + want.N + want.GK + (want.targets || 0) + (want.joiners || 0);
        return okTeams && d.N === want.N && d.GK === want.GK && okTot;
      };
      const wants = areas.map(areaWant);
      const unused = [...diag];
      const unmatched = [];
      for (const want of wants) {
        const i = unused.findIndex((d) => fitsArea(d, want));
        if (i >= 0) unused.splice(i, 1);
        else unmatched.push(want);
      }
      if (unmatched.length && unmatched.length === wants.length) {
        if (areas.length === diag.length) {
          diag.forEach((d, i) => {
            const want = wants[i];
            if (!fitsArea(d, want)) push(`תרשים ↔ playerAllocation ${areas[i].areaId || i + 1}`, `${stName(d)}: ${fmt(d)}${d.targets ? ` + ${d.targets} קיר/קו` : ''}${d.joiners ? ` + ${d.joiners} מצטרפים` : ''}`, `playerAllocation ${areas[i].areaId || i + 1}: ${fmt(want)}${want.targets ? ` + ${want.targets} קיר/קו` : ''}${want.joiners ? ` + ${want.joiners} מצטרפים` : ''}`, 'לצייר בתרשים של הספרייה את החלוקה של המגרש הזה');
          });
        } else if (diag.length > 1) {
          push('תרשים ↔ playerAllocation', `${diag.length} תחנות בתרשים`, `${areas.length} מגרשים ב-playerAllocation`, 'מספר התחנות בתרשים צריך להיות שווה למספר המגרשים');
        }
      }
    }
  }
  // organisationNumbers describes one game: when every pitch plays the same game it must equal each pitch
  if (org && areas.length > 1) {
    const w = areas.map((a) => a.breakdown || {});
    const same = w.every((b) => ['attack', 'defense', 'neutrals', 'gk'].every((k) => (b[k] || 0) === (w[0][k] || 0)));
    const c = { A: w[0].attack || 0, B: w[0].defense || 0, N: w[0].neutrals || 0, GK: w[0].gk || 0 };
    if (same && !([[c.A, c.B], [c.B, c.A]].some(([a, b]) => a === org.A && b === org.B) && c.N === org.N && c.GK === org.GK)) push('organisationNumbers ↔ playerAllocation', fmt(org), `כל מגרש (${areas.length}): ${fmt(c)}`, 'organisationNumbers מתאר משחק אחד: ליישר למגרש, או לכתוב במפורש שזה סה״כ');
  }
  for (const t of truths) if (t.players != null) {
    const sum = t.c.A + t.c.B + t.c.N + t.c.GK + (t.c.targets || 0) + (t.waiting || 0);
    if (sum !== t.players) push(`${t.src}.players`, `${t.players} שחקנים`, `breakdown: ${sum}`, 'סכום החלוקה במגרש צריך להיות שווה למספר השחקנים בו');
  }
  // stations: players per station vs one station of the diagram
  if (diag && item.stations?.playersPerStation && diag.length === 1) {
    const d0 = diag[0]; const tot = d0.A + d0.B + d0.N + d0.GK;
    const ppsRaw = item.stations.playersPerStation;
    const pps = Array.isArray(ppsRaw) ? (ppsRaw.length === 1 ? Number(ppsRaw[0]) : NaN) : Number(ppsRaw);
    if (pps && Math.abs(pps - tot) > (org?.targets || 0)) push('stations.playersPerStation', `${pps} שחקנים בתחנה`, `תרשים: ${tot} שחקנים`, 'ליישר את playersPerStation לתרשים');
  }
  // text claims: Hebrew and English (every .en and *En field), shapes, the id and, for a block, its drillId
  const en = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v.en : null);
  const fields = [['id', id, true]];
  if (kind === 'block' && item.drillId) fields.push(['drillId', item.drillId, true]);
  for (const f of [...TEXT_FIELDS, 'title']) { fields.push([f, he(item[f]), false]); fields.push([`${f}.en`, en(item[f]), false]); }
  for (const [k, v] of Object.entries(item)) if (/(?:En|_en)$/.test(k) && typeof v === 'string') fields.push([k, v, false]);
  fields.push(['organisationNumbers.shape', item.organisationNumbers?.shape, true], ['numericalRatio.shape', item.numericalRatio?.shape, true]);
  if (item.numericalRatio?.label && item.numericalRatio.label !== item.numericalRatio.shape) fields.push(['numericalRatio.label', item.numericalRatio.label, true]);
  const allText = [...TEXT_FIELDS, 'title'].map((f) => `${he(item[f]) || ''} ${en(item[f]) || ''}`).join(' ');
  const parallel = /מסדרון|זוגות|בכל זוג|זוג:|תחנות|בכל מגרש|בכל אזור|במקביל|corridor|channels|in pairs|each pitch|stations/i.test(allText);
  const pool = truths.filter((t) => !t.src.startsWith('playerAllocation') || !truths.some((u) => u.src === 'תרשים'));
  const sum = (list) => list.reduce((c, t) => ({ A: c.A + t.c.A, B: c.B + t.c.B, N: c.N + (t.c.N || 0), GK: c.GK + (t.c.GK || 0), GKa: 0, GKd: 0, targets: c.targets + (t.c.targets || 0) }), { A: 0, B: 0, N: 0, GK: 0, GKa: 0, GKd: 0, targets: 0 });
  for (const [field, text, isId] of fields) {
    if (!text || typeof text !== 'string') continue;
    const cls = claimsIn(text, { field, isId }).filter((c) => !c.variant);
    // the first number in a field states the drill's own shape; later ones describe other areas, sub-situations or
    // rotations. Instruction fields (flow/howItWorks/procedure) count only when the shape opens the text.
    const primary = cls.filter((c) => c.groups == null).slice(0, 1).concat(cls.filter((c) => c.groups != null).slice(0, 1))
      .filter((c) => !['flow', 'howItWorks', 'procedure'].map((f) => [f, `${f}.en`]).flat().includes(field) || c.sentence === 0);
    // a later sentence «במגרש הקטן, של XvY» is scoped to that pitch and is still checked (not dropped as a follow-on).
    const toCheck = [...primary];
    for (const c of cls) if (c.otherPitch && !toCheck.includes(c)) toCheck.push(c);
    for (const cl of toCheck) {
      let bad = pool.filter((t) => !fits(cl, t.c, { parallel }));
      if (!bad.length) continue;
      // «XvY+N» describes one game (one pitch / one station). A sum over all pitches counts only when the text says so
      // («סה״כ», «בשני מגרשים», «in total», «across 2 pitches»).
      const areaTruths = truths.filter((t) => t.src.startsWith('playerAllocation'));
      const stTruths = truths.filter((t) => t.src.startsWith('תרשים, תחנה'));
      if (cl.total) for (const g of [areaTruths, stTruths]) if (g.length > 1 && fits(cl, sum(g))) bad = bad.filter((t) => !g.includes(t));
      if (!bad.length) continue;
      // a pitch-by-pitch text may name one of its pitches (one pitch, never a sum): it has to fit one station of the
      // diagram and one pitch of the allocation; station ↔ pitch differences are reported by the strict check above
      if (areaTruths.length > 1 || stTruths.length > 1) {
        const okSt = !stTruths.length ? !bad.some((t) => t.src === 'תרשים') : stTruths.some((t) => fits(cl, t.c));
        const okAr = !areaTruths.length || areaTruths.some((t) => fits(cl, t.c));
        if (okSt && okAr && !bad.some((t) => t.src === 'organisationNumbers')) continue;
      }
      // «במגרש הקטן, של XvY» (and the same phrase structure in English): scope to a
      // station / allocation pitch that fits; do not require the main organisationNumbers.
      if (cl.otherPitch) {
        const okSt = !stTruths.length || stTruths.some((t) => fits(cl, t.c));
        const okAr = !areaTruths.length || areaTruths.some((t) => fits(cl, t.c));
        if (okSt && okAr) continue;
        // a real mismatch on the scoped pitch: report only station / area truths, not the main game
        bad = [...stTruths, ...areaTruths].filter((t) => !fits(cl, t.c, { parallel }));
        if (!bad.length) continue;
      }
      const idLike = isId && (field === 'id' || field === 'drillId');
      const block = !idLike || oran;
      for (const t of bad) push(field, `«${cl.raw}»`, `${t.src}: ${fmt(t.c)}`, idLike ? (oran ? 'אימון לדוגמה של אורן: גם המזהה חוסם. לתקן את התרגיל/התרשים, או id חדש עם alias מהישן (_drillIdAliases או aliases בתרגיל)' : 'מזהה קבוע: לתקן את השם/התרשים או לרשום alias. לא חוסם') : `לתקן את הטקסט ל«${fmt(t.c)}» או את ${t.src.startsWith('תרשים') ? 'התרשים' : t.src}`, block);
    }
  }
  // Oran's example sessions: every block plays the whole squad
  if (oran && kind === 'block' && squad) {
    const alloc = areas.reduce((s0, a) => s0 + (Number(a.players ?? a.total) || 0), 0);
    if (!areas.length || alloc !== squad) push('playerAllocation (סגל)', `${alloc} שחקנים במגרשים`, `סגל האימון: ${squad}`, 'בכל בלוק משחק כל הסגל');
    if (diag) {
      const drawn = diag.reduce((s0, d) => s0 + d.A + d.B + d.N + d.GK + (d.targets || 0) + (d.joiners || 0), 0);
      if (drawn !== squad) push('תרשים (סגל)', `${drawn} שחקנים בתרשים (${diag.length} תחנות)`, `סגל האימון: ${squad}`, 'התרשים של הספרייה צריך לצייר את כל הסגל');
    }
  }
  return rows;
}

// The library is the live (pinned) framework written by `npm run library:load`, not the app's merged data files,
// which also carry product overlays and local templates.
export const LIVE = 'data/session_framework.pinned.json';
export function liveLibrary(doc = R(LIVE)) { return { drillsDoc: { drills: doc.drills || [], _drillIdAliases: doc._drillIdAliases || {} }, templatesDoc: { templates: doc.sessionTemplates || [] } }; }

/** Items listed in data/hidden-drills.json (cover drills, v2.6 overlays and local templates) are not shown to the coach and do not block. */
export function hiddenItemIds(hiddenDoc = existsR('data/hidden-drills.json')) {
  const ids = new Set();
  for (const h of hiddenDoc.hidden || []) if (h && h.id) ids.add(h.id);
  for (const h of hiddenDoc.hiddenTemplates || []) if (h && h.id) ids.add(h.id);
  return ids;
}
function existsR(p) { try { return R(p); } catch { return {}; } }

/** Items only in the app's shown data files, not in the live library. Hidden items are excluded. Remaining shown items use the same blocking rules as the live library (they do block a release). */
export function localMismatches({ liveDoc = R(LIVE), drillsDoc = R('data/drills.json'), templatesDoc = R('data/session-templates.json') } = {}) {
  const liveDrills = new Set((liveDoc.drills || []).map((d) => d.id));
  const liveTpl = new Set((liveDoc.sessionTemplates || []).map((t) => t.id));
  const hidden = hiddenItemIds();
  const isShownLocal = (id) => {
    const base = String(id || '').split('/')[0];
    return !liveDrills.has(base) && !liveTpl.has(base) && !hidden.has(base);
  };
  const drills = (drillsDoc.drills || []).filter((d) => isShownLocal(d.id));
  const templates = (templatesDoc.templates || []).filter((t) => isShownLocal(t.id));
  const rows = libraryMismatches({ drillsDoc: { drills: drillsDoc.drills || [] }, templatesDoc: { templates } })
    .filter((r) => isShownLocal(r.id));
  return { rows: rows.map((r) => ({ ...r, local: true, suggestion: `מוצג למאמן אך לא בספרייה החיה: ${r.suggestion}` })), drills: drills.map((d) => d.id), templates: templates.map((t) => t.id) };
}


/** Flatten a professor batch or a live library document so lint:counts can run it without writing the live/pinned snapshot. */
export function normalizeCountsItem(d) {
  if (!d || typeof d !== 'object') return d;
  const n = d.numbers || {};
  const name = d.name || (d.nameEn || d.nameHe ? { en: d.nameEn, he: d.nameHe } : d.name);
  return {
    ...d,
    organisationNumbers: d.organisationNumbers || n.organisationNumbers,
    numericalRatio: d.numericalRatio || n.numericalRatio,
    name,
  };
}
export function libraryFromFile(doc, { liveTemplates = [] } = {}) {
  const drills = (doc.drills || []).map(normalizeCountsItem);
  let templates = (doc.sessionTemplates || doc.templates || []).map((t) => ({
    ...t,
    blocks: (t.blocks || t.parts || []).map((b) => normalizeCountsItem(b)),
  }));
  if (!templates.length && liveTemplates.length) templates = liveTemplates;
  return { drillsDoc: { drills, _drillIdAliases: doc._drillIdAliases || {} }, templatesDoc: { templates } };
}

/** Oran's example sessions (session-001-oran-example and any other «oran» example): id mismatches block, every block plays the squad. */
export const isOranExample = (t) => /(?:^|[-_])oran(?:[-_]|$)/i.test(t?.id || '') || /oran/i.test(JSON.stringify(t?.alsoKnownAs || ''));
export function libraryMismatches({ drillsDoc, templatesDoc } = liveLibrary()) {
  const drills = drillsDoc.drills || [];
  const byId = new Map(drills.map((d) => [d.id, d]));
  // an old drill id resolves through _drillIdAliases or a drill's aliases[]
  const alias = { ...(drillsDoc._drillIdAliases || {}) };
  for (const d of drills) for (const a of d.aliases || []) alias[a] = d.id;
  const drillOf = (id) => byId.get(id) || byId.get(alias[id]);
  const rows = [];
  for (const d of drills) rows.push(...itemFindings('drill', d.id, d, d));
  for (const t of templatesDoc.templates || templatesDoc.sessionTemplates || []) {
    const oran = isOranExample(t);
    const squad = Number(t.players ?? t.plannedPlayers ?? t.numberOfPlayers) || 0;
    for (const b of t.blocks || t.parts || []) rows.push(...itemFindings('block', `${t.id}/${b.id}`, b, drillOf(b.drillId), { oran, squad }));
  }
  const seen = new Set();
  return rows.filter((r) => { const k = `${r.id}|${r.field}|${r.written}|${r.shown}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

// ---------------------------------------------------------------- (ג) generated sessions
export async function sessionMismatches({ sample = 240 } = {}) {
  const { buildSessionV2 } = await import('../js/generator-v2.js');
  const { setTaxonomyData } = await import('../js/taxonomy.js');
  const { isNoSession, setPartTags } = await import('../js/part-fit.js');
  const { allocate } = await import('./allocate.mjs');
  const drillsDoc = R('data/drills.json'); const templatesDoc = R('data/session-templates.json'); const taxonomy = R('data/taxonomy-index.json');
  try { setTaxonomyData?.(taxonomy); } catch {}
  try { setPartTags(R('data/drill-part-tags.json')); } catch {}
  const topics = [];
  for (const c of taxonomy.categories) { topics.push({ taxonomyCategory: c.id }); for (const s of (c.subIds || []).slice(0, 1)) topics.push({ taxonomyCategory: c.id, taxonomySubCategory: s }); }
  // the validate-scaling (N, gk) grid, sampled deterministically, crossed with ages and topics
  const combos = []; for (let N = 6; N <= 30; N++) for (let gk = 0; gk <= 2; gk++) combos.push([N, gk]);
  const AGES = [8, 10, 11, 12, 13, 15, 17];
  const rows = []; let built = 0; let blocks = 0; let noted = 0;
  const maxTries = Math.max(sample * 25, 500);
  for (let i = 0; built < sample && i < maxTries; i++) {
    const [N, gk] = combos[(i * 37) % combos.length];
    const ageYears = AGES[(i * 5) % AGES.length];
    const topic = topics[(i * 11) % topics.length];
    const req = { ageYears, players: N, goalkeepers: gk, durationMin: [60, 75, 90][i % 3], ...topic };
    let s; try { s = buildSessionV2(req, { drillsDoc, templatesDoc }, { seed: 1 + (i % 3) }); } catch (e) { rows.push({ kind: 'session', id: `גיל ${ageYears} · ${N}+${gk} · ${topic.taxonomySubCategory || topic.taxonomyCategory}`, field: 'build', written: `${N}+${gk}`, shown: String(e.message).slice(0, 80), suggestion: 'בדיקת מחולל', blocking: true }); continue; }
    if (!s || isNoSession(s)) continue;
    built++;
    const total = N + gk;
    for (const it of s.blocks || s.parts || []) {
      blocks++;
      const id = `גיל ${ageYears} · ${N}+${gk} · ${topic.taxonomySubCategory || topic.taxonomyCategory} · ${it.id} (${it.drillId || ''})`;
      const pa = it.playerAllocation || {};
      const placed = (pa.perArea || []).reduce((a, x) => a + (x.total ?? x.players ?? 0), 0) + (pa.offArea || 0);
      if (placed !== total) rows.push({ kind: 'session', id, field: 'playerAllocation', written: `סגל ${total}`, shown: `בבלוק ${placed}`, suggestion: 'כל הסגל צריך להיות בבלוק (סבב או תחנות), §11', blocking: true });
      const waiting = (pa.waiting || 0);
      if (waiting) rows.push({ kind: 'session', id, field: 'playerAllocation.waiting', written: '0 ממתינים', shown: `${waiting} ממתינים`, suggestion: '§11: אף אחד לא מחכה', blocking: true });
      for (const a of pa.perArea || []) {
        const b = a.breakdown || {};
        const sum = Object.entries(b).filter(([k, v]) => typeof v === 'number' && !['goals', 'miniGoals', 'balls', 'cones'].includes(k)).reduce((s0, [k, v]) => s0 + (k === 'pairs' ? 2 * v : v), 0);
        if (sum !== (a.total ?? a.players)) rows.push({ kind: 'session', id, field: `perArea ${a.areaId || ''}`, written: `${a.total ?? a.players} שחקנים`, shown: `breakdown ${sum}`, suggestion: 'סכום החלוקה במגרש', blocking: true });
      }
      // the generated diagram per station must show each area's breakdown, team by team — or carry the exact note
      const dg = countStations(it.diagram);
      if (dg && (pa.perArea || []).length) {
        const want = dg.map((_, k) => wantFromBreakdown((pa.perArea[k] || pa.perArea[0]).breakdown));
        const drawn = dg.map(({ station, ...c }) => c);
        const bad = drawn.map((c, k) => ['A', 'B', 'N', 'GK'].every((t) => c[t] === want[k][t]) ? null : k).filter((k) => k != null);
        if (bad.length) {
          const exp = mismatchNote(drawn[0], want[0]).he;
          const note = he(it.diagramNote);
          if (note !== exp) {
            for (const k of bad) rows.push({ kind: 'session', id, field: `diagram תחנה ${k + 1}`, written: `ארגון: ${shapeHe(want[k])}`, shown: `תרשים: ${shapeHe(drawn[k])}${note ? ` · שורה: «${note}»` : ''}`, suggestion: note ? `השורה מתחת לתרשים צריכה להיות «${exp}»` : 'לסנכרן את התרשים לחלוקה (js/diagram-sync.js) או להוסיף את שורת ההסבר', blocking: true });
          } else noted++;
        }
      }
      // the generated organisation text «X נגד Y ועוד …» per area
      const org = he(it.organisation);
      if (org && (pa.perArea || []).length) {
        for (const cl of claimsIn(org, { field: 'organisation' })) {
          if (cl.variant) continue;
          const ok = pa.perArea.some((a) => { const b = a.breakdown || {}; return fits(cl, { A: b.attack || 0, B: b.defense || 0, N: b.neutrals || 0, GK: b.gk || 0, GKa: 0, GKd: 0, targets: b.targetPlayer || 0 }); });
          if (!ok) rows.push({ kind: 'session', id, field: 'organisation', written: `«${cl.raw}»`, shown: pa.perArea.map((a) => `${a.breakdown?.attack} נגד ${a.breakdown?.defense}`).join(', '), suggestion: 'טקסט הארגון שנוצר צריך לתאר את החלוקה', blocking: true });
        }
      }
    }
  }
  return { rows, built, blocks, sample, noted };
}

// ---------------------------------------------------------------- main
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const filePath = opt('--file') || opt('--lib');
  const report = opt('--report', filePath ? '/tmp/lint-counts-file.md' : '/workspace/release-notes/v2.6-count-mismatches.md');
  const live = R(LIVE);
  let lib, loc, fileMode = false, fileDoc = null;
  if (filePath) {
    fileMode = true;
    fileDoc = JSON.parse(readFileSync(resolve(filePath), 'utf8'));
    lib = libraryMismatches(libraryFromFile(fileDoc));
    loc = { rows: [], drills: [], templates: [] };
  } else {
    lib = libraryMismatches(liveLibrary(live));
    loc = localMismatches({ liveDoc: live });
  }
  const ses = fileMode ? { rows: [], built: 0, blocks: 0, sample: 0, noted: 0 } : await sessionMismatches({ sample: Number(opt('--sample', 240)) });
  const all = [...lib, ...ses.rows, ...loc.rows].sort((a, b) => a.id.localeCompare(b.id) || a.field.localeCompare(b.field));
  const blocking = all.filter((r) => r.blocking);
  const idOnly = all.filter((r) => !r.blocking);
  const md5 = createHash('md5').update(readFileSync(resolve(ROOT, LIVE))).digest('hex');
  const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = [
    '# v2.6: אי-התאמות במספרי שחקנים (lint:counts)', '',
    `ספרייה חיה (${LIVE}, אחרי \`npm run library:load\`): md5 \`${md5}\` · ${(live.drills || []).length} תרגילים · ${(live.sessionTemplates || []).length} תבניות.`,
    `מקומי ועדיין מוצג למאמן (לא בספרייה החיה; חוסם שחרור לפי אותם כללים): ${loc.drills.length} תרגילים, ${loc.templates.length} תבניות${loc.templates.length ? ` (${loc.templates.join(', ')})` : ''}. פריטים מוסתרים (data/hidden-drills.json) לא נבדקים ולא חוסמים.`,
    `נוצר ב-${new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })} (שעון ישראל) על ידי \`npm run lint:counts\`.`, '',
    `**סה״כ ${all.length} אי-התאמות: ${blocking.length} חוסמות שחרור, ${idOnly.length} לא חוסמות (${idOnly.filter((r) => !r.local).length} במזהה (id) בלבד, ${loc.rows.length} מקומיות).**`, '',
    '- (א) מספרים מתוך השם, המזהה, המהות והטקסט (תיאור, ארגון, מהלך, הוראות): «X נגד Y», «X על Y», «XvY», «+N», «+N שוער/ש/GK», «+N נייטרלים/ג׳וקר», «ועוד N …», «N קבוצות של M».',
    '- (ב) מול התרשים (v2, לפי קבוצה ולפי תחנה: התקפה, הגנה, נייטרלים, שוערים לכל צד) ומול organisationNumbers, numericalRatio ו-playerAllocation.perArea.',
    `- (ג) אימונים שנוצרו: ${ses.built} אימונים (${ses.blocks} בלוקים) מתוך מדגם של ${ses.sample} צירופי N × שוערים של validate-scaling, בגילאים ובנושאים שונים. בכל בלוק כל הסגל משחק, כולל סבבים ותחנות (§11, אף אחד לא מחכה).`,
    '- «XvY+N» בשם (עברית ואנגלית), ב-numericalRatio.shape, בטקסט ובמזהה מתאר משחק אחד: מגרש אחד או תחנה אחת. סכום על כל המגרשים מתקבל רק כשהטקסט אומר זאת במפורש («סה״כ», «בשני מגרשים», «in total», «across 2 pitches»). לכן «5v5+2 neutrals» עם נייטרל אחד בכל מגרש חוסם.',
    '- נבדקים גם הטקסטים באנגלית: כל שדה en, ו-nameEn/titleEn.',
    '- התרשים נספר כמו שהוא בספרייה (v2 או הפורמט הישן, לפני diagram-sync), תחנה מול מגרש: כל תחנה מול המגרש שלה ב-playerAllocation, מול organisationNumbers ומול השם.',
    '- אימון לדוגמה של אורן (session-001-oran-example): גם אי-התאמה במזהה (id, drillId) חוסמת, ובכל בלוק סך השחקנים במגרשים ובתרשים חייב להיות שווה לסגל (22). שינוי id נעשה עם alias מהישן (_drillIdAliases או aliases בתרגיל), והמייבא מפנה אליו את הבלוקים.',
    '- משפט שמתאר גרסה (התקדמות, הקלה/הקשה, «עוברים ל…») או מצב בתוך המשחק («נוצר 3 נגד 2») לא נבדק.',
    '- **מזהה (id):** נכלל בדוח אבל לא חוסם. המזהה הוא מפתח קבוע: תבניות, aliases ואימונים שמורים מפנים אליו. הסכמה לא מגדירה שינוי של id במקום. אפשר רק להוסיף id חדש בספרייה ולהפנות אליו את הישן ב-_drillIdAliases, וזה שינוי של הפרופסור ולא של המוצר. לכן שורת id היא הערה לפרופסור.', '',
    ...(() => {
      const sd = ses.rows.filter((r) => r.field.startsWith('diagram'));
      void sd;
      const libB = lib.filter((r) => r.blocking).length;
      return [
        '## סיכום לפי מקור', '',
        `| מקור | חוסמות | לא חוסמות (id) |`, '|---|---|---|',
        `| ספרייה חיה: תרגילים ובלוקים בתבניות (טקסט מול תרשים/ארגון) | ${libB} | ${lib.filter((r) => !r.blocking).length} |`,
        `| מקומי ועדיין מוצג (לא בספרייה החיה) | ${loc.rows.filter((r) => r.blocking).length} | ${loc.rows.filter((r) => !r.blocking).length} |`,
        `| אימונים שנוצרו (מחולל) | ${ses.rows.length} | 0 |`, '',
        ...(sd.length ? [`**${sd.length} שורות של תרשים באימונים שנוצרו:** התרשים לא תואם לחלוקה, ואין את שורת ההסבר המדויקת. התרשים מסונכרן ב-js/diagram-sync.js.`, ''] : []),
        `התרשים באימונים שנוצרו מסונכרן לחלוקה בפועל (js/diagram-sync.js). ${ses.noted ? `ב-${ses.noted} בלוקים הפער גדול מ-50% מגודל הבסיס, ולכן התרשים נשאר כמו בספרייה ומתחתיו מופיעה השורה «התרשים מציג X נגד Y. אצלכם: A נגד B.». הבדיקה מקבלת בלוק כזה רק כשהשורה קיימת ומדויקת.` : 'אין בלוקים שהתרשים שלהם נשאר עם שורת הסבר.'}`, '',
      ];
    })(),
    ...(() => {
      const by = new Map(); for (const r of blocking) { if (!by.has(r.id)) by.set(r.id, []); by.get(r.id).push(r); }
      return by.size ? ['## חוסמות לפי פריט (לפרופסור)', '', ...[...by.entries()].map(([id, rs]) => `- \`${id}\` (${rs.length}): ${[...new Set(rs.map((r) => r.field))].join(', ')}`), ''] : [];
    })(),
    '| # | id | שדה | כתוב | תרשים / ארגון מראה | הצעה | חוסם |', '|---|---|---|---|---|---|---|',
    ...all.map((r, i) => `| ${i + 1} | \`${esc(r.id)}\` | ${esc(r.field)} | ${esc(r.written)} | ${esc(r.shown)} | ${esc(r.suggestion)} | ${r.blocking ? 'כן' : r.local ? 'לא (מקומי, id)' : 'לא (id)'} |`), '',
  ].join('\n');
  mkdirSync(dirname(report), { recursive: true });
  writeFileSync(report, md);
  const scope = fileMode ? `file ${filePath} · ${(fileDoc.drills || []).length} drills / ${((fileDoc.sessionTemplates || fileDoc.templates || []).length)} templates in file` : `live ${(live.drills || []).length} drills / ${(live.sessionTemplates || []).length} templates`;
  console.log(`lint:counts: ${all.length} mismatches · blocking ${blocking.length} · not blocking ${idOnly.length} (id ${idOnly.filter((r) => !r.local).length}, local ${loc.rows.length}) · library rows ${lib.length} (${scope}) · local rows ${loc.rows.length} · sessions ${ses.built} built / ${ses.blocks} blocks, rows ${ses.rows.length}, diagram notes ${ses.noted}`);
  if (!args.includes('--quiet')) for (const r of blocking.slice(0, 40)) console.log(`   ✖ ${r.id} · ${r.field}: ${r.written} ≠ ${r.shown}`);
  console.log(`   report → ${report}`);
  // --report-only (library:load): refresh the report after every load without failing the load itself
  process.exitCode = blocking.length && !args.includes('--report-only') ? 1 : 0;
}
