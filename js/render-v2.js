/**
 * Schema-v2 plan rendering (mobile-first, RTL; class names follow the designer's v1 styles).
 * Pure functions: every visible string goes through `face` (Hebrew coach terms scrubber).
 */
import { SCORING_BASIS_LABEL, BLOCK_LABEL, ptpDisplayHeading, PTP_DISPLAY_HEADINGS, ptpHeadingLine } from './generator-v2.js';
import { scrubCoachTerms, pickLocalized, scriptFitsLang } from './coach-text.js';
import { taxonomyLabel } from './taxonomy.js';
import { normalizeDiagram, legendKeys, renderLegendKeys } from './diagram.js';
import { renderDiagramPhases212, wrapDiagramHost212 } from './diagram-phases.js';
import { wrapDiagramFs213 } from './diagram-fs.js';

/** Wrap the app's coach-face function with the extra Hebrew scrubs v2 copy needs. */
export function makeV2Face(baseFace, lang = 'he') {
  return (v) => {
    let out = baseFace(v);
    if (!out) return '';
    if (lang === 'en') return scriptFitsLang(out, 'en') ? out : '';
    if (lang !== 'he') return out;
    out = out.replace(/\bThe\s+(?=FA\b)/g, '');
    out = scrubCoachTerms(out, { lang: 'he' }).replace(/\bThe\s+(?=ה)/g, '');
    return scriptFitsLang(out, 'he') ? out : '';
  };
}

const V2_PRESSURE = {
  passive: { he: 'לחץ פסיבי', en: 'Passive pressure' },
  semiActive: { he: 'לחץ בחצי עצימות', en: 'Semi-active pressure' },
  live: { he: 'לחץ מלא', en: 'Live pressure' },
};
const V2_MODERN_LABEL = {
  scanning: { he: 'סריקה', en: 'Scanning' },
  decisionMaking: { he: 'קבלת החלטות', en: 'Decision making' },
  bodyShape: { he: 'מנח גוף', en: 'Body shape' },
  timing: { he: 'תזמון', en: 'Timing' },
  communication: { he: 'תקשורת', en: 'Communication' },
  spaceExploitation: { he: 'ניצול המרחב', en: 'Space exploitation' },
  transitionReaction: { he: 'תגובה למעברים', en: 'Reaction to transitions' },
  unitCoordination: { he: 'תיאום בין השחקנים', en: 'Unit coordination' },
};
const V2_SURPLUS = {
  targetPlayer: { he: 'שחקנים עודפים: שחקן מטרה', en: 'Surplus → target player' },
  extraNeutral: { he: 'שחקנים עודפים: נייטרל נוסף', en: 'Surplus → extra neutral' },
  waves: { he: 'שחקנים עודפים: משחקים בגלים', en: 'Surplus → waves' },
  rotation: { he: 'שחקנים עודפים: מתחלפים בסבב', en: 'Surplus → rotation' },
};
const V2_AREA_ROLE = {
  main: { he: 'מגרש', en: 'Area' }, station: { he: 'תחנה', en: 'Station' }, waiting: { he: 'ממתינים', en: 'Waiting' },
  wave: { he: 'גל', en: 'Wave' }, waves: { he: 'גלים', en: 'Waves' }, 'wave-opposite': { he: 'גל נגדי', en: 'Opposite wave' }, rotation: { he: 'רוטציה', en: 'Rotation' },
};

export function blockLabel(id, lang = 'he', { index } = {}) {
  const heading = ptpDisplayHeading(index, id);
  if (PTP_DISPLAY_HEADINGS.includes(heading)) return heading;
  return (BLOCK_LABEL[id] || { he: 'בלוק', en: 'Block' })[lang === 'he' ? 'he' : 'en'];
}
export function scoringBasisLabel(basis, lang = 'he') {
  const b = SCORING_BASIS_LABEL[basis];
  return b ? b[lang === 'he' ? 'he' : 'en'] : '';
}

/**
 * RTL: isolate mixed numeric runs («11–12», «20+2», «40×30», «10′», «4+2») in <bdi dir="ltr"> so the bidi algorithm
 * and keepEnglish terms («rest defence», «cut-back») never reverse inside Hebrew text (screen and print). Only text nodes are touched — never tags, attributes,
 * SVG, textarea/option/script/style/title content.
 */
const BIDI_RUN = /(?<![\w\u0590-\u05FF#.,])(#?\d+(?:[.,]\d+)?(?:\s*[×x–—\-/:+]\s*\d+(?:[.,]\d+)?)+(?:\s?(?:′|″|%|m(?![a-z])))?|#\d+|\d+(?:[.,]\d+)?\s?(?:′|″|%|m(?![a-zA-Z])))/g;
const BIDI_EN = /(?<![A-Za-z])(rest defence|cut-back)(?![A-Za-z])/g;
export function bidiIsolateHtml(html) {
  const parts = String(html ?? '').split(/(<[^>]*>)/);
  let skip = 0;
  const SKIP = /^<(svg|textarea|option|script|style|title|bdi)\b/i;
  const SKIP_END = /^<\/(svg|textarea|option|script|style|title|bdi)\s*>/i;
  for (let i = 0; i < parts.length; i++) {
    const x = parts[i];
    if (!x) continue;
    if (x[0] === '<') {
      if (SKIP_END.test(x)) skip = Math.max(0, skip - 1);
      else if (SKIP.test(x) && !/\/>$/.test(x)) skip++;
      continue;
    }
    if (skip || (!/\d/.test(x) && !/rest defence|cut-back/i.test(x))) continue;
    parts[i] = x.replace(BIDI_RUN, '<bdi dir="ltr">$1</bdi>').replace(BIDI_EN, '<bdi dir="ltr">$1</bdi>');
  }
  return parts.join('');
}

const v2Esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const v2Pick = (v, lang) => pickLocalized(v, lang);
const v2ListOf = (v, lang) => {
  if (!v) return [];
  if (Array.isArray(v)) return v.map((x) => v2Pick(x, lang)).filter(Boolean);
  if (Array.isArray(v[lang])) return v[lang];
  return [];
};

/** Every player in the block, summed over its areas (outfield + goalkeepers; nobody left out). */
export function allocationTotal(alloc) {
  return (alloc?.perArea || []).reduce((sum, a) => sum + Number(a.total ?? a.players ?? 0), 0);
}

/** The block's headline allocation: «כולם משחקים: 18 = 16 שחקני שדה + 2 שוערים». */
export function allocationSummary(alloc, squad = {}, lang = 'he') {
  const he = lang === 'he';
  const total = allocationTotal(alloc);
  const out = Number(squad.outfield ?? 0); const gk = Number(squad.gk ?? 0);
  const inGoal = (alloc?.perArea || []).reduce((s, a) => s + Number(a.breakdown?.gk || 0), 0);
  const parts = he ? `${out} שחקני שדה${gk ? ` + ${gk === 1 ? 'שוער' : `${gk} שוערים`}` : ''}` : `${out} outfield${gk ? ` + ${gk} GK` : ''}`;
  const gkPlay = gk > inGoal ? (he ? ` · ${gk - inGoal === 1 ? 'שוער אחד משחק כשחקן שדה' : `${gk - inGoal} שוערים משחקים כשחקני שדה`}` : ` · ${gk - inGoal} GK play outfield`) : '';
  const fmt = alloc?.formatLabel ? (alloc.formatLabel[he ? 'he' : 'en'] || '') : '';
  return `${fmt ? `${fmt} · ` : ''}${he ? `כולם משחקים: ${total} = ${parts}${gkPlay}` : `Everyone plays: ${total} = ${parts}${gkPlay}`}`;
}

/** Coach-facing allocation lines built from the breakdown (never raw shape codes). */
export function allocationLines(alloc, lang = 'he') {
  const he = lang === 'he';
  return (alloc?.perArea || []).map((a, i) => {
    const b = a.breakdown || {};
    const bits = [];
    if (b.attack != null || b.defense != null) bits.push(he ? `${b.attack || 0} נגד ${b.defense || 0}` : `${b.attack || 0}v${b.defense || 0}`);
    if (b.neutrals) bits.push(he ? `${b.neutrals} נייטרלים` : `${b.neutrals} neutrals`);
    if (b.gk) bits.push(he ? (b.gk === 1 ? 'שוער' : `${b.gk} שוערים`) : `${b.gk} GK`);
    if (b.targetPlayer) bits.push(he ? `${b.targetPlayer} שחקני מטרה` : `${b.targetPlayer} target players`);
    if (b.wall) bits.push(he ? `${b.wall} שחקני קיר` : `${b.wall} wall players`);
    if (b.endline) bits.push(he ? `${b.endline} בקו הסיום` : `${b.endline} on the end line`);
    if (b.joiners) bits.push(he ? `${b.joiners} מצטרפים` : `${b.joiners} joiners`);
    if (b.line) bits.push(he ? `${b.line} על הקו` : `${b.line} on the line`);
    if (b.waiting) bits.push(he ? `${b.waiting} בגל הבא` : `${b.waiting} in the next wave`);
    const role = (V2_AREA_ROLE[a.role] || V2_AREA_ROLE.main)[he ? 'he' : 'en'];
    const n = a.total ?? a.players;
    return `${role} ${i + 1}: ${bits.join(' · ') || (he ? 'קבוצה' : 'group')} — ${n} ${he ? 'שחקנים' : 'players'}`;
  });
}

const ESSENCE_MAX = 300;
/** First n sentences of a text (Hebrew/English punctuation), capped at max chars on a word boundary. */
/**
 * Sentences of a text; . ! ? inside quotes («…», "…", “…”, '…' as a quotation) never end a sentence.
 * A Hebrew geresh written as ' inside a word (צ'ופר) is not a quote.
 */
export function splitSentences(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const out = []; let cur = ''; let close = null;
  const PAIRS = { '«': '»', '“': '”', '„': '”', '"': '"' };
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    cur += ch;
    if (close) { if (ch === close) close = null; continue; }
    if (PAIRS[ch]) { if (t.indexOf(PAIRS[ch], i + 1) > i) close = PAIRS[ch]; continue; }
    if (ch === "'" && (i === 0 || /[\s(\[]/.test(t[i - 1]))) { const j = t.indexOf("'", i + 1); if (j > i && (j === t.length - 1 || /[\s.,!?;:)\]]/.test(t[j + 1]))) close = "'"; continue; }
    if (/[.!?。]/.test(ch)) {
      while (i + 1 < t.length && /[.!?。]/.test(t[i + 1])) cur += t[++i];
      if (i + 1 >= t.length || t[i + 1] === ' ') { if (cur.trim().length > 1) out.push(cur); cur = ''; }
    }
  }
  if (cur.trim().length > 1) out.push(cur);
  return out;
}

export function firstSentences(text, n = 2, max = ESSENCE_MAX) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const parts = splitSentences(t);
  let out = parts.slice(0, n).join('').trim();
  if (out.length > max) {
    const cut = out.slice(0, max - 1);
    out = `${cut.slice(0, Math.max(cut.lastIndexOf(' '), Math.floor(max * 0.6))).trim()}…`;
  }
  return out;
}

/**
 * «המהות» of a block/part/drill: essence.he (library, ≤3 sentences) — or, while the drill is not migrated,
 * the first two sentences of its objective / description. Returns { text, source } (source 'essence'|'fallback'|'').
 */
export function essenceOf(item, lang = 'he') {
  const own = v2Pick(item?.essence, lang);
  if (own) return { text: firstSentences(own, 3, 320), source: 'essence', field: 'essence' };
  for (const k of ['objective', 'description', 'gameScenario', 'flow']) {
    const v = v2Pick(item?.[k], lang);
    if (v) return { text: firstSentences(v, 2, ESSENCE_MAX), source: 'fallback', field: k };
  }
  return { text: '', source: '', field: '' };
}

export function renderEssence(item, { lang = 'he', face = (x) => x, testid = 'essence', shownFields = [] } = {}) {
  const e = essenceOf(item, lang);
  if (!e.text) return '';
  // a fallback that only repeats a line the card already shows (e.g. «מטרה») adds nothing — hide it
  if (e.source === 'fallback' && shownFields.includes(e.field)) return '';
  const he = lang === 'he';
  // A fallback (objective/description) is screen + full print only: the one-page field sheet keeps the real essence only.
  return `<p class="v2-essence${e.source === 'fallback' ? ' print-full-only' : ''}" data-testid="${testid}" data-essence-source="${e.source}"><strong>${he ? 'המהות' : 'Essence'}:</strong> ${v2Esc(face(e.text))}</p>`;
}

/**
 * Captain rule (v2.4): an ambiguous request is built from its most reasonable reading, never a question —
 * plus one small line saying how it was read. Shown when the parser met an ambiguous term, or the text did not
 * name the age, the topic or the squad size. meta = parser result ({ ambiguous, detected, raw }).
 */
export function interpretationLine(session, request = {}, meta = {}, { lang = 'he', face = (x) => x } = {}) {
  if (!session) return '';
  const he = lang === 'he';
  const det = meta?.detected || {};
  const raw = String(meta?.raw ?? request?.requestText ?? '').trim();
  const hasTopic = !!(det.gameMoment || det.principle || det.subPrinciple || det.taxonomyCategory || det.topic);
  const hasAge = !!(det.ageCategory || det.ageGroup || det.ageYears || det.birthYear);
  const hasPlayers = det.players != null || det.outfieldPlayers != null;
  const ambiguous = (meta?.ambiguous || []).length > 0;
  const guessed = ambiguous || request?.objectiveDefaulted || (raw && (!hasTopic || !hasAge || !hasPlayers));
  if (!guessed) return '';
  const ageLab = {
    'U9-U10': T2(he, 'בני 9–10', 'U9–U10'), 'U11-U12': T2(he, 'בני 11–12', 'U11–U12'), U13: T2(he, 'בני 13', 'U13'), U14: T2(he, 'בני 14', 'U14'),
    'U15-U16': T2(he, 'בני 15–16', 'U15–U16'), 'U17-U19': T2(he, 'בני 17–19', 'U17–U19'), senior: T2(he, 'בוגרים', 'seniors'),
  }[session.ageBand] || '';
  const topic = taxonomyLabel(session.taxonomy?.subCategory, lang) || taxonomyLabel(session.taxonomy?.mainCategory, lang) || face(v2Pick(session.mainTopic, lang) || v2Pick(session.title, lang));
  const outfield = session.outfieldPlayers ?? ((session.players || 0) - (session.goalkeepers || 0));
  const gk = session.goalkeepers || 0;
  const squad = he ? `${outfield} שחקנים${gk ? ` ו${gk === 1 ? 'שוער' : `־${gk} שוערים`}` : ''}` : `${outfield} players${gk ? ` + ${gk} GK` : ''}`;
  const bits = [ageLab, topic && (he ? `נושא: ${topic}` : `topic: ${topic}`), squad, session.durationMin ? (he ? `${session.durationMin} דקות` : `${session.durationMin} min`) : ''].filter(Boolean);
  return `<p class="v2-interpretation muted" data-testid="v2-interpretation">${he ? 'הבנו את הבקשה כך' : 'We read the request as'}: ${v2Esc(bits.join(', '))}</p>`;
}
function T2(he, h, e) { return he ? h : e; }

function v2Row(testid, label, text, cls = '') {
  if (!text) return '';
  return `<p${cls ? ` class="${cls}"` : ''} data-testid="${testid}"><strong>${v2Esc(label)}:</strong> ${text}</p>`;
}

/**
 * One block / part card.
 * opts: { lang, face, renderDiagram, depth, readOnly, debug }
 */
export function renderV2Card(item, session, opts) {
  const { lang = 'he', face, renderDiagram, readOnly = false, debug = false } = opts;
  const he = lang === 'he';
  const id = item.id;
  const isPtp = !!session.blocks;
  const T = (h, e) => (he ? h : e);
  const points = v2ListOf(item.coachingPoints, lang).slice(0, 5).map((x) => face(x));
  const alloc = allocationLines(item.playerAllocation, lang).map((x) => v2Esc(face(x)));
  const basis = item.scoring?.basis ? scoringBasisLabel(item.scoring.basis, lang) : '';
  const scoringText = face(item.scoring?.text || item.scoring);
  const pressure = V2_PRESSURE[item.pressureLevel] ? V2_PRESSURE[item.pressureLevel][he ? 'he' : 'en'] : '';
  const modern = (item.modernPrinciples || []).map((m) => (V2_MODERN_LABEL[m] || {})[he ? 'he' : 'en']).filter(Boolean);
  const minutesWord = T('דק׳', 'min');
  const surplus = V2_SURPLUS[item.playerAllocation?.surplusHandling];
  const squad = { outfield: Number(session.outfieldPlayers ?? ((session.players || 0) - (session.goalkeepers || 0))), gk: Number(session.goalkeepers ?? 0) };
  const squadN = squad.outfield + squad.gk;
  const diagramOpts = {
    lang,
    widthPx: (typeof window !== 'undefined' && window.innerWidth) || 360,
    context: { age: item.age || opts.age || session?.age || session?.ageBand, isPhaseOfPlay: item.isPhaseOfPlay, phaseRole: item.phaseRole || item.phaseId || item.slotRole || item.id || opts.phaseRole, moment: item.moment, outfield: item.outfield, gk: item.gk, isFull11v11: item.isFull11v11 },
    drillId: item.drillId || item.id,
    hostTestId: `diagram-${id}`,
  };
  const diagramSvg = item.diagram ? renderDiagramPhases212(item.diagram, diagramOpts, renderDiagram) : '';
  const orgMain = item.organisationIsOran ? face(item.organisation) : face(item.organisation);
  const name = face(item.name);
  return `
  <article class="card phase-card v2-card" data-testid="phase-${id}" data-phase-id="${id}" data-v2-item="${id}" data-block-count="1" data-pressure="${v2Esc(item.pressureLevel || '')}">
    <h3 data-testid="phase-title-${id}">${v2Esc(session.blocks ? ptpHeadingLine(opts.blockIndex, id, lang, item.durationMin) : `${blockLabel(id, lang)} · ${item.durationMin}′`)}${debug ? ` <span class="dev-seed">[${v2Esc(id)}]</span>` : ''}</h3>
    ${readOnly ? '' : `<div class="stepper no-print" data-testid="phase-time-${id}">
      <button type="button" data-testid="phase-time-dec-${id}" data-v2time="${id}" data-dir="-1" aria-label="${T('פחות דקה', 'One minute less')}">−</button>
      <span class="val">${item.durationMin}</span>
      <button type="button" data-testid="phase-time-inc-${id}" data-v2time="${id}" data-dir="1" aria-label="${T('עוד דקה', 'One minute more')}">+</button>
    </div>`}
    <h3 data-testid="drill-name-${id}">${v2Esc(name)}</h3>
    ${renderEssence(item, { lang, face, testid: `essence-${id}`, shownFields: item.objective ? ['objective'] : [] })}
    ${wrapDiagramFs213(diagramSvg, `diagram-${id}`, item.diagram, lang)}${item.diagramNote ? `
    <p class="diagram-note" data-testid="diagram-note-${id}">${v2Esc(face(v2Pick(item.diagramNote, lang)))}</p>` : ''}
    <p data-testid="drill-time-${id}"><strong>${item.durationMin} ${minutesWord}</strong><span class="alloc-inline" data-testid="alloc-inline-${id}" data-alloc-total="${allocationTotal(item.playerAllocation)}"> · ${v2Esc(item.playerAllocation?.formatLabel?.[he ? 'he' : 'en'] || '')} · ${allocationTotal(item.playerAllocation)} ${T('שחקנים, וכולם משחקים', 'players, all playing')}</span>${item.transitionMin ? ` · ${T('כולל', 'incl.')} ${item.transitionMin} ${T('דקות מעבר', 'min transition')}` : ''}${pressure ? ` · <span data-testid="pressure-${id}">${v2Esc(pressure)}</span>` : ''}</p>
    ${item.coachesRequired ? `<p class="v2-staff" data-testid="staff-${id}"><strong>${T('מאמנים', 'Coaches')}:</strong> ${item.coachesRequired}${item.staff?.ideal && item.staff.ideal > item.coachesRequired ? ` ${T(`(מומלץ ${item.staff.ideal})`, `(ideally ${item.staff.ideal})`)}` : ''}</p>` : ''}
    ${item.workRest?.reps && item.workRest?.workSec ? `<p class="v2-staff print-full-only" data-testid="workrest-${id}"><strong>${T('עבודה ומנוחה', 'Work / rest')}:</strong> ${item.workRest.reps}×${item.workRest.workSec}${T(' שניות', 's')} / ${item.workRest.restSec ?? 0}${T(' שניות מנוחה פעילה', 's active rest')}</p>` : ''}
    ${item.equipmentJustification ? `<details class="v2-equip-why print-full-only" data-testid="equip-why-${id}"><summary>${T('למה הציוד הזה?', 'Why this equipment?')}</summary><p>${v2Esc(face(v2Pick(item.equipmentJustification, lang)))}</p></details>` : ''}
    ${item.objective ? v2Row(`part-objective-${id}`, T('מטרה', 'Objective'), v2Esc(face(item.objective)), isPtp ? 'print-full-only' : '') : ''}
    ${v2Row(`drill-groups-${id}`, T('ארגון', 'Organisation'), v2Esc(orgMain))}
    <ul class="alloc" data-testid="allocation-${id}" data-alloc-total="${allocationTotal(item.playerAllocation)}" data-squad="${squadN}"><li data-testid="allocation-total-${id}"><strong>${v2Esc(allocationSummary(item.playerAllocation, squad, lang))}</strong></li>${alloc.map((x) => `<li class="print-full-only">${x}</li>`).join('')}${surplus && (item.playerAllocation?.perArea || []).some((a) => (a.breakdown?.targetPlayer || a.breakdown?.waiting || a.breakdown?.wall)) ? `<li class="muted">${v2Esc(surplus[he ? 'he' : 'en'])}</li>` : ''}</ul>
    ${item.neutral?.count ? v2Row(`neutrals-${id}`, T('נייטרלים', 'Neutrals'), v2Esc(he ? `${item.neutral.count} נייטרלים, ${typeof item.neutral.touchLimit === 'object' && item.neutral.touchLimit ? face(item.neutral.touchLimit) : `עד ${item.neutral.touchLimit || 2} נגיעות`}, לא מבקיעים` : `${item.neutral.count} neutrals, ${typeof item.neutral.touchLimit === 'object' && item.neutral.touchLimit ? face(item.neutral.touchLimit) : `max ${item.neutral.touchLimit || 2} touches`}, cannot score`), 'print-full-only') : ''}
    ${v2Row(`drill-equipment-${id}`, T('ציוד', 'Equipment'), v2Esc(face(item.equipment)), 'print-full-only')}
    ${v2Row(`drill-how-${id}`, isPtp ? T('מהלך', 'Flow') : T('מהלך התרגיל', 'Procedure'), v2Esc(face(isPtp ? item.flow : (item.procedure || item.flow))))}
    <p data-testid="scoring-${id}"><strong>${T('ניקוד', 'Scoring')}:</strong> ${v2Esc(scoringText)}${basis ? ` <span class="basis-label" data-testid="scoring-basis-${id}" data-basis="${v2Esc(item.scoring.basis)}">${v2Esc(basis)}</span>` : ''}</p>
    ${v2Row(`onloss-${id}`, T('באיבוד', 'On a loss'), v2Esc(face(item.onLossRule || item.onLossOfPossession?.text)), 'print-full-only')}
    ${v2Row(`scenario-${id}`, T('מצב במשחק', 'Game scenario'), v2Esc(face(item.gameScenario)), 'print-full-only')}
    ${!isPtp ? v2Row(`rules-${id}`, T('חוקים והגבלות', 'Rules / constraints'), v2Esc(face(item.rulesConstraints)), 'print-full-only') : ''}
    <p><strong>${T('דגשים', 'Coaching points')}</strong></p>
    <ul class="points" data-testid="drill-points-${id}">${points.map((x) => `<li>${v2Esc(x)}</li>`).join('')}</ul>
    ${item.successCriteria ? v2Row(`success-${id}`, T('איך יודעים שהתרגיל הצליח', 'Success criteria'), v2Esc(face(item.successCriteria))) : ''}
    ${!isPtp ? v2Row(`load-${id}`, T('להקל ולהקשות', 'Load / progression'), v2Esc(face(item.loadProgression)), 'print-full-only') : ''}
    ${modern.length ? v2Row(`modern-${id}`, T('עוד דגשים', 'Modern principles'), v2Esc(modern.join(' · ')), 'print-full-only') : ''}
    ${debug && (item.playerAllocation?.discrepancyNote || item.playerAllocation?.authoredNote || item.playerAllocation?.note) ? `<p class="dev-seed" data-testid="debug-alloc-note-${id}">${v2Esc(v2Pick(item.playerAllocation.discrepancyNote || item.playerAllocation.authoredNote || item.playerAllocation.note, lang))}</p>` : ''}
    ${debug ? `<p class="dev-seed" data-testid="debug-drill-${id}">${v2Esc(item.drillId || '')}</p>` : ''}
  </article>`;
}

export function renderV2Header(session, opts) {
  const { lang = 'he', face } = opts;
  const he = lang === 'he';
  const T = (h, e) => (he ? h : e);
  const objectives = v2ListOf(session.sessionObjectives, lang);
  const outfield = session.outfieldPlayers ?? (session.players - (session.goalkeepers || 0));
  const gk = session.goalkeepers || 0;
  const ageLab = { 'U9-U10': T('בני 9–10', 'U9–U10'), 'U11-U12': T('בני 11–12', 'U11–U12'), U13: T('בני 13', 'U13'), U14: T('בני 14', 'U14'), 'U15-U16': T('בני 15–16', 'U15–U16'), 'U17-U19': T('בני 17–19', 'U17–U19'), senior: T('בוגרים', 'Senior') }[session.ageBand] || '';
  const model = session.blocks ? T('משחק–אימון–משחק · 7 בלוקים', 'Play–Train–Play · 7 blocks') : T('11 נגד 11 · 4 חלקים', '11v11 · 4 parts');
  return `
  <section class="card v2-header" data-testid="v2-header" data-structure-model="${v2Esc(session.structureModel)}">
    ${session.review?.wave === 2 && session.review?.label ? `<p class="preview-label" data-testid="preview-label">${v2Esc(v2Pick(session.review.label, lang))}</p>` : ''}
    <h2 data-testid="v2-title">${v2Esc(face(session.title))}</h2>
    <p class="v2-squad" data-testid="plan-squad" data-squad="${outfield + gk}"><strong>${he ? `${outfield} שחקנים${gk ? ` + ${gk === 1 ? 'שוער' : `${gk} שוערים`}` : ''}` : `${outfield} players${gk ? ` + ${gk} GK` : ''}`}</strong></p>
    <p data-testid="plan-summary" class="v2-meta">${v2Esc(model)} · ${v2Esc(ageLab)} · ${outfield} ${T('שחקני שדה', 'outfield')}${gk ? ` + ${gk} ${he ? (gk === 1 ? 'שוער' : 'שוערים') : 'GK'}` : ''} · ${session.durationMin}′${(() => { const tx = session.taxonomy || {}; const labs = [...new Set([taxonomyLabel(tx.subCategory, lang), taxonomyLabel(tx.mainCategory, lang)].filter(Boolean))]; return labs.length ? ` · ${labs.map((x) => v2Esc(x)).join(' · ')}` : ''; })()}</p>
    ${v2Row('v2-main-topic', T('נושא האימון', 'Main topic'), v2Esc(face(session.mainTopic)))}
    ${objectives.length ? `<p class="print-full-only"><strong>${T('מטרות האימון', 'Session objectives')}</strong></p><ul class="points print-full-only" data-testid="v2-objectives">${objectives.map((x) => `<li>${v2Esc(face(x))}</li>`).join('')}</ul>` : ''}
    ${v2Row('v2-summary', T('סיכום האימון', 'Professional summary'), v2Esc(face(session.professionalSummary)), 'print-full-only')}
    ${renderV2Layout(session, opts)}
    ${session.gkNote ? `<p class="v2-note" data-testid="v2-gk-note"><strong>${T('שוערים', 'Goalkeepers')}:</strong> ${v2Esc(face(v2Pick(session.gkNote, lang)))}</p>` : ''}
    ${session.windowNote ? `<p class="v2-note print-full-only" data-testid="v2-window-note">${v2Esc(face(v2Pick(session.windowNote, lang)))}</p>` : ''}
  </section>`;
}

/** sessionLayout (schema_delta_v2 §12): one compact line + a collapsible list of the pre-marked areas. */
export function renderV2Layout(session, opts) {
  const L0 = session.sessionLayout;
  if (!L0 || !Array.isArray(L0.areas)) return '';
  const { lang = 'he', face } = opts;
  const he = lang === 'he';
  const T = (h, e) => (he ? h : e);
  const cones = L0.totals?.cones ?? L0.areas.reduce((a, x) => a + (x.cones || 0), 0);
  const req = session.coachesRequired || session.staff?.required || 1;
  const ideal = session.staff?.ideal;
  const usedBy = (a) => [...new Set((a.usedBy || []).map((u) => blockLabel(String(u).split(':')[0], lang)))].join(', ');
  return `<details class="v2-layout" data-testid="v2-session-layout">
      <summary>${T('מה מסמנים מראש', 'Pre-marked')}: ${L0.areas.length} ${T('אזורים', 'areas')} · ${cones} ${T('צלחות', 'discs')} · ${T('מאמנים', 'coaches')}: ${req}${ideal && ideal > req ? ` ${T(`(מומלץ ${ideal})`, `(ideally ${ideal})`)}` : ''}</summary>
      <ul class="v2-layout-areas">${L0.areas.map((a) => `<li data-testid="layout-${v2Esc(a.id)}">${v2Esc(v2Pick(a.colour, lang) || a.id)} · ${a.lengthM}×${a.widthM} ${T('מ׳', 'm')} · ${v2Esc(usedBy(a))}</li>`).join('')}</ul>
      ${L0.note ? `<p class="muted">${v2Esc(face(v2Pick(L0.note, lang)))}</p>` : ''}
    </details>`;
}

export function renderV2Footer(session, opts) {
  const { lang = 'he', face, debug = false } = opts;
  const he = lang === 'he';
  const T = (h, e) => (he ? h : e);
  const qs = v2ListOf(session.questionsForPlayers, lang);
  const lists = [
    ['keyPrinciples', T('מה חשוב לראות', 'Key principles to see')],
    ['commonMistakes', T('טעויות נפוצות', 'Common mistakes to correct')],
    ['coachingCues', T('משפטים קצרים לשחקנים', 'Short coaching cues')],
  ].filter(([k]) => session[k]);
  const refs = [...new Set((session.references || []).map((r) => (he ? face(v2Pick(r.note, 'he')) : String(r.name || '').replace(/\b([a-z]+)-of-([a-z]+)\b/g, '$1 of $2'))).filter(Boolean))].map(v2Esc);
  return `
  ${session.closing ? `<p class="banner" data-testid="v2-closing"><strong>${T('סיום', 'Closing')}:</strong> ${session.closing.durationMin ? `${session.closing.durationMin} ${T('דקות שחרור ושיחה', 'min cool-down & talk')}` : T('אין סיום נפרד: השיחה מתקיימת בבלוק האחרון', 'No separate closing — the talk is inside P4').replace('P4', he ? 'המשחק המסכם' : 'P4')}</p>` : ''}
  ${qs.length ? `<section class="card print-full-only" data-testid="v2-questions"><h3>${T('שאלות לשחקנים', 'Questions for players')}</h3><ul class="points">${qs.map((x) => `<li>${v2Esc(face(x))}</li>`).join('')}</ul></section>` : ''}
  ${lists.map(([k, label]) => `<section class="card print-full-only" data-testid="v2-${k}"><h3>${v2Esc(label)}</h3><ul class="points">${v2ListOf(session[k], lang).map((x) => `<li>${v2Esc(face(x))}</li>`).join('')}</ul></section>`).join('')}
  ${session.fallback ? `<p class="banner${session.fallback.applied ? ' warn' : ''}" data-testid="v2-fallback" data-applied="${session.fallback.applied ? '1' : '0'}">${v2Esc(face(session.fallback.note))}</p>` : ''}
  ${refs.length ? `<p class="muted print-full-only" data-testid="v2-references"><strong>${T('מקורות', 'References')}:</strong> ${refs.join(' · ')}</p>` : ''}
  ${debug && session.editorNotes ? `<p class="dev-seed" data-testid="debug-editor-notes">${v2Esc(v2Pick(session.editorNotes, lang))}</p>` : ''}`;
}

export function renderV2Notes(session, opts) {
  const { lang = 'he', face } = opts;
  const notes = (session.contentNotes || []).map((n) => face(n)).filter(Boolean);
  if (!notes.length) return '';
  return `<div class="banner warn" data-testid="v2-content-notes">${notes.map((n) => `<p>${v2Esc(n)}</p>`).join('')}</div>`;
}

/** One compact legend line for the print pitch sheet: only the symbols used across the whole plan. */
export function renderSheetLegend(session, { lang = 'he' } = {}) {
  const items = session.blocks || session.parts || [];
  const keys = new Set();
  for (const it of items) if (it.diagram) for (const k of legendKeys(normalizeDiagram(it.diagram))) keys.add(k);
  keys.delete('direction'); keys.delete('pitch');
  if (!keys.size) return '';
  return renderLegendKeys([...keys], { lang, cls: 'dg-legend dg-legend-sheet', testid: 'dg-legend-sheet' });
}

/** v2.5: one line on the plan when a block was dropped (hidden drill, no approved replacement). Screen + full print only. */
export function renderDroppedLine(session, opts = {}) {
  if (!session?.droppedSlots?.slots?.length) return '';
  const he = (opts.lang || 'he') === 'he';
  const n = session.droppedSlots.slots.length;
  const txt = he ? (n === 1 ? 'בלוק אחד הושמט זמנית, והזמן חולק בין שאר הבלוקים.' : `${n} בלוקים הושמטו זמנית, והזמן חולק בין שאר הבלוקים.`)
    : (n === 1 ? 'One block was left out for now; its time went to the other blocks.' : `${n} blocks were left out for now; their time went to the other blocks.`);
  return `<p class="v2-dropped muted print-full-only" data-testid="v2-dropped">${v2Esc(txt)}</p>`;
}

export function renderV2Plan(session, opts) {
  const items = session.blocks || session.parts || [];
  return `${renderV2Header(session, opts)}
  ${renderV2Notes(session, opts)}
  ${renderDroppedLine(session, opts)}
  ${renderSheetLegend(session, opts)}
  <div data-testid="session-output" data-structure-model="${v2Esc(session.structureModel)}">
    ${items.map((it, i) => renderV2Card(it, session, { ...opts, blockIndex: i })).join('')}
  </div>
  ${renderV2Footer(session, opts)}`;
}

/** All coach-visible text of a v2 plan (for language/raw-token checks). */
export function visibleV2Text(session, opts) {
  const html = renderV2Plan(session, { ...opts, debug: false, renderDiagram: () => '' });
  return html.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

/** Field-mode pseudo drill for one v2 item. */
export function v2ItemAsDrill(item) {
  const prog = item.variations || {};
  return {
    id: item.drillId,
    name: item.name,
    diagram: item.diagram,
    essence: item.essence,
    objective: item.objective,
    equipmentCounts: item.equipment?.counts || {},
    organisation: item.organisation,
    coachingPoints: item.coachingPoints,
    workRest: item.workRest,
    variations: { easier: [prog.easier].filter(Boolean), harder: [prog.harder].filter(Boolean) },
  };
}

/** Honest topic notice above a v2 plan: which topic was missing and which one the plan uses. */
export function renderV2TopicNotice(notice, { lang = 'he' } = {}) {
  if (!notice || !notice.mode || notice.mode === 'none') return '';
  const text = lang === 'he' ? notice.he : (notice.en || notice.he);
  const tid = notice.mode === 'co-named' ? 'v2-co-named-topic' : notice.mode === 'alt-named' ? 'v2-alt-topic' : 'v2-nearest-topic';
  const ltid = notice.mode === 'alt-named' ? 'v2-alt-label' : 'v2-nearest-label';
  const label = notice.label ? `<p class="v2-nearest-label" data-testid="${ltid}"><strong>${v2Esc(lang === 'he' ? notice.label.he : (notice.label.en || notice.label.he))}</strong></p>` : '';
  return `<div class="banner warn" data-testid="${tid}" data-topic-mode="${v2Esc(notice.mode)}" data-missing="${v2Esc(notice.missing || '')}" data-used="${v2Esc(notice.used || '')}">${label}<p>${v2Esc(text)}</p></div>`;
}
