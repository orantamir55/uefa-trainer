/** Professor taxonomy as the single source of truth for session topics. */

let INDEX = null;
let TAGS = null;

export function setTaxonomyData(index, tags) {
  INDEX = index || INDEX;
  TAGS = tags || TAGS;
}

export function getTaxonomyIndex() {
  if (!INDEX && globalThis.__INLINE_DATA__?.taxonomyIndex) {
    INDEX = globalThis.__INLINE_DATA__.taxonomyIndex;
    TAGS = globalThis.__INLINE_DATA__.taxonomyTags || TAGS;
  }
  return INDEX;
}

export function getTaxonomyTags() {
  if (!TAGS && globalThis.__INLINE_DATA__?.taxonomyTags) {
    TAGS = globalThis.__INLINE_DATA__.taxonomyTags;
  }
  return TAGS;
}

export const CAT_TO_MOMENT = {
  'in-possession': 'inPossession',
  'out-of-possession': 'outOfPossession',
  'transition-defence-to-attack': 'transitionDefenceToAttack',
  'transition-attack-to-defence': 'transitionAttackToDefence',
  'set-pieces': 'setPieces',
  'technique': null,
  'rondos': 'inPossession',
  'small-sided-games': null,
  'finishing': 'inPossession',
  'goalkeeping': null,
  'ball-conditioning': null,
  'positional-unit': null,
  'match-day-minus': null,
  'perception-decision-making': null,
  'fun-games': null,
};

/** Contrastive families that must not collapse into a sibling. */
export const CONTRASTIVE = {
  pressHeight: ['high-press', 'mid-block', 'low-block-defending'],
  setPieceType: ['corners-attacking', 'corners-defending', 'free-kicks-attacking', 'free-kicks-defending', 'throw-ins', 'pass-in-dribble-in', 'penalties', 'goal-kicks'],
  oneVone: ['dribbling-and-1v1', 'defending-1v1'],
  transitionDir: ['counter-attack', 'play-forward-on-regain', 'secure-possession-on-regain', 'counter-press', 'recover-or-delay', 'rest-defence'],
};

export function isContrastiveSub(subId) {
  return contrastiveFamily(subId) != null;
}

export function contrastiveFamily(subId) {
  for (const [name, ids] of Object.entries(CONTRASTIVE)) {
    if (ids.includes(subId)) return name;
  }
  return null;
}

export function parentCategoryOf(subId) {
  const idx = getTaxonomyIndex();
  const sub = (idx?.subCategories || []).find((s) => s.id === subId);
  return sub?.categoryId || null;
}

export function taxonomyLabel(id, lang = 'he') {
  const idx = getTaxonomyIndex();
  if (!idx || !id) return '';
  const rec = (idx.categories || []).find((c) => c.id === id)
    || (idx.subCategories || []).find((s) => s.id === id);
  if (!rec) return '';
  const lab = rec.label || {};
  if (lab[lang]) return lab[lang];
  return '';
}

export function tagsFromAuthoredTaxonomy(obj) {
  const tax = obj && obj.taxonomy;
  if (!tax || !tax.mainCategory) return null;
  return {
    categoryIds: [tax.mainCategory],
    subCategoryIds: tax.subCategory ? [tax.subCategory] : [],
    poolScope: obj.poolScope || null,
    slotRole: obj.slotRole || null,
    source: 'professor',
  };
}

export function tagsForDrill(drill) {
  const obj = typeof drill === 'string' ? null : drill;
  const authored = tagsFromAuthoredTaxonomy(obj);
  // Professor-authored taxonomy on the drill is the source of truth.
  if (authored) return authored;
  const id = obj?.id || drill;
  const rec = (getTaxonomyTags()?.drills || {})[id];
  if (!rec) return { categoryIds: [], subCategoryIds: [] };
  return {
    categoryIds: rec.categoryIds || [],
    subCategoryIds: rec.subCategoryIds || [],
  };
}

export function tagsForTemplate(template) {
  const obj = typeof template === 'string' ? null : template;
  const authored = tagsFromAuthoredTaxonomy(obj);
  if (authored) return authored;
  const id = obj?.id || template;
  const rec = (getTaxonomyTags()?.templates || {})[id];
  return rec || { categoryIds: [], subCategoryIds: [] };
}

export function coverageGaps() {
  return (getTaxonomyTags()?.coverageGaps || []).slice();
}

export function untaggedDrills() {
  return (getTaxonomyTags()?.untaggedDrills || []).slice();
}

export function roleAllowsParentCategory(role, drill) {
  const r = String(role || '');
  if (/play-1|activation|play-2|final|whole|cool|warm|game/i.test(r)) return true;
  if (!role && drill) {
    const hint = (drill.phaseRoles || []).concat(drill.phaseTypes || []).join(' ');
    return /play-1|activation|play-2|final|whole|cool|warm|game/i.test(hint);
  }
  return false;
}

export function isTrainLikeRole(role) {
  const r = String(role || '');
  return /train|practice|main|part|tactical/i.test(r) && !/play-1|play-2|whole|cool/i.test(r);
}

/** Hyphen-aware term match (Latin word boundaries; 1v1 must not hit 11v11). */
export function hayContainsTerm(hay, term) {
  if (!hay || !term) return false;
  const h = String(hay);
  const t0 = String(term).toLowerCase();
  if (/^\d+\s*(v|על|נגד)\s*\d+$/i.test(t0) || /^\d+v\d+$/i.test(t0.replace(/\s+/g, ''))) {
    const escaped = t0.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
    return new RegExp('(?<![\\d])' + escaped + '(?![\\d])', 'i').test(h);
  }
  if (/^[a-z][a-z0-9'-]*(?:\s+[a-z0-9][a-z0-9'-]*)*$/i.test(t0)) {
    return latinTermRe(t0).test(h);
  }
  return h.toLowerCase().includes(t0);
}

const LATIN_RE_CACHE = new Map();
/** Word-bounded English phrase with light inflection (switch→switching, cross→crosses, winger→wingers). */
function latinTermRe(t0) {
  let re = LATIN_RE_CACHE.get(t0);
  if (re) return re;
  const SUF = "(?:s|es|ed|ing|'s)?";
  const words = t0.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[-\\s]?').replace(/e$/, 'e?'));
  re = new RegExp('(?<![A-Za-z-])' + words.join(SUF + '[\\s-]+') + SUF + '(?![A-Za-z-])', 'i');
  LATIN_RE_CACHE.set(t0, re);
  return re;
}

/** Index of the first match of a term in a haystack (-1 when absent). */
function termIndex(hay, term) {
  const h = String(hay || '');
  const t0 = String(term || '').toLowerCase();
  if (!h || !t0) return -1;
  if (/^[a-z][a-z0-9'-]*(?:\s+[a-z0-9][a-z0-9'-]*)*$/i.test(t0) && !/^\d+\s*(v|על|נגד)\s*\d+$/i.test(t0)) {
    const m = latinTermRe(t0).exec(h);
    return m ? m.index : -1;
  }
  return h.toLowerCase().indexOf(t0);
}

const NEG_BEFORE = /(?:^|\s)(?:not|no|without|never|rather\s+than|instead\s+of|don'?t|do\s+not|avoid|לא|ולא|בלי|ללא|במקום|אבל\s+לא|אסור)\s+(?:\S+\s+){0,2}$/i;
const FOCUS_BEFORE = /(?:^|\s)(?:only|just|mainly|mostly|primarily|especially|focus\s+on|רק|בעיקר|במיוחד|בעיקרון)\s+(?:\S+\s+){0,1}$/i;
const FOCUS_AFTER = /^\s*(?:only|בלבד|mainly|mostly|בעיקר|in\s+particular|במיוחד)(?![A-Za-z\u0590-\u05FF])/i;

function clauseBefore(hay, idx) {
  const before = String(hay).slice(Math.max(0, idx - 40), idx);
  const cut = Math.max(before.lastIndexOf(','), before.lastIndexOf('.'), before.lastIndexOf(';'), before.lastIndexOf(':'),
    before.lastIndexOf('—'), before.lastIndexOf('–'), before.lastIndexOf('!'), before.lastIndexOf('?'), before.lastIndexOf('\n'));
  return cut >= 0 ? before.slice(cut + 1) : before;
}

/** Was the term at idx negated in its own clause («not a high press», «ולא הוצאות חוץ»)? */
export function negatedAt(hay, idx) {
  if (idx < 0) return false;
  return NEG_BEFORE.test(clauseBefore(hay, idx));
}

function focusedAt(hay, idx, len) {
  if (idx < 0) return false;
  return FOCUS_BEFORE.test(clauseBefore(hay, idx)) || FOCUS_AFTER.test(String(hay).slice(idx + len, idx + len + 14));
}

/** First non-negated regex match in the text (null when every mention is negated). */
function positiveMatch(re, text) {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  let m;
  while ((m = g.exec(text))) {
    if (!negatedAt(text, m.index)) return m;
    if (m[0] === '') g.lastIndex += 1;
  }
  return null;
}

const HE_FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
/** Spelling fold: geresh/quotes, Hebrew final letters (קרן ↔ קרנות), plene spelling (בנייה ↔ בניה). */
function fold(s) {
  return String(s || '')
    .replace(/[׳’'"`״]/g, '')
    .replace(/[ךםןףץ]/g, (c) => HE_FINALS[c])
    .replace(/יי/g, 'י')
    .replace(/וו/g, 'ו')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Punctuation-free, connector-free variant: «pressure, cover and balance» ≈ «pressure cover balance». */
function looseFold(s) {
  return fold(s)
    .replace(/[,.;:!?()[\]{}"“”«»/\\|—–+]+/g, ' ')
    .replace(/(?<![A-Za-z])(?:and|&)(?![A-Za-z])/g, ' ')
    .replace(/(^|\s)ו(?=[\u0590-\u05FF]{3,})/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const WIN_EVENT = [
  'חטיפה', 'זכייה', 'זכייה בכדור', 'חוטפים', 'שמחזירים את הכדור', 'אחרי שחוטפים',
  'זוכים בכדור', 'שזוכים', 'זכינו בכדור', 'מחזירים את הכדור', 'משיגים את הכדור', 'החזרת כדור', 'כשחוטפים',
  'winning the ball', 'after we win', 'after winning', 'on the regain', 'on the steal',
  'after the steal', 'after a regain', 'when we win it', 'interception',
  'win it back', 'win the ball back', 'win the ball', 'regain', 'recover the ball', 'once we win',
];
const LOSS_EVENT = [
  'איבוד', 'איבוד כדור', 'שאיבדנו', 'ברגע האיבוד', 'אחרי איבוד', 'אחרי שאיבדנו',
  'losing the ball', 'after we lose', 'after losing', 'after a loss', 'after a turnover',
  'after losing it', 'when we lose it', 'turnover',
];
const COUNTER_INTENT = [
  'קונטרה', 'התקפת נגד', 'קאונטר', 'לשבור קדימה', 'לצאת מהר', 'לעלות מהר קדימה',
  'מסירה ראשונה קדימה', 'מהירות קדימה',
  'counter-attack', 'counter attack', 'counterattack', 'break forward', 'go counter',
  'play forward', 'look forward', 'pass forward', 'run forward', 'fast break',
  'קדימה', 'go forward', 'get forward', 'forward quickly', 'attack quickly', 'straight forward',
];
const SECURE_INTENT = [
  'לאבטח', 'לאבטח אחרי חטיפה', 'אם הקונטרה סגורה', 'לא לאבד בחיפזון',
  'secure possession', 'keep it after the regain', 'if the break is off', "don't force the counter",
];
const PRESS_AGAIN_INTENT = [
  'לחץ מחדש', 'לחיצה מחדש', 'ללחוץ מיד', 'לחיצה מיידית', 'פרס אחרי איבוד', 'לחץ נגדי',
  'קאונטר-פרס', 'קאונטר פרס', 'גגנפרס',
  'counter-press', 'counter press', 'counterpress', 'gegenpress', 'press again',
  'press immediately', 'immediate press', 'press after loss', 'react after losing',
  'nearest player', 'closest player', 'jump on the ball', 'jumps on the ball', 'jump on it', 'swarm',
  'win it straight back', 'win it back immediately', 'press straight away', 'press right away',
  'השחקן הקרוב', 'הכי קרוב', 'קופץ', 'קופצים', 'לוחץ מיד', 'לוחצים מיד', 'מיד לוחצים', 'להחזיר מיד', 'לחטוף מיד',
];
const RECOVER_INTENT = [
  'לחזור למבנה', 'חזרה למבנה', 'להשהות', 'ריצות חזרה',
  'recover shape', 'get back into shape', 'delay the attack', 'recovery after losing',
];
const REST_DEF_INTENT = [
  'הגנת מנוחה', 'הגנה מאחורי הכדור', 'מבנה בזמן התקפה', 'רסט דיפנס', 'רסט-דיפנס',
  'rest defence', 'rest defense', 'rest-defence', 'defensive rest', 'structure behind the attack',
];

function hasAny(hay, terms) {
  return terms.some((t) => hayContainsTerm(hay, t) || hayContainsTerm(fold(hay), fold(t)));
}

function scoreSynonyms(hays, synonyms, rec = null) {
  let score = 0;
  const hits = [];
  const negated = [];
  const bag = (synonyms?.he || []).concat(synonyms?.en || []);
  const uniq = [];
  const seen = new Set();
  for (const s of bag) {
    const k = fold(s);
    if (!k || k.length < 2 || seen.has(k)) continue;
    seen.add(k);
    uniq.push(s);
  }
  uniq.sort((a, b) => fold(b).length - fold(a).length);
  for (const syn of uniq) {
    const k = fold(syn);
    if (k.length < 3 && !/^(קרן|אגף|1v1|\d+v\d+)$/i.test(k)) continue;
    // Weak English unigrams that steal the wrong family
    if (/^(break|block|cross|tackle|restart|press|play|playing|cover|delay|moves|cues|wall)$/i.test(k)) continue;
    const recId = rec?.id || '';
    const recCat = rec?.categoryId || rec?.id || '';
    if (/^(שוערים|שוער|גולקיפר|goalkeeping|goalkeepers?|keepers?|gks?)$/i.test(k)
        && recId !== 'goalkeeping' && recCat !== 'goalkeeping') continue;
    // A Hebrew term written with a final letter (מגן, קרן) is word-final: after folding it may only be
    // followed by an inflection (מגנים, קרנות) — never by more stem letters (מגניב).
    const finalRe = /[\u0590-\u05FF]/.test(k) && /[ךםןףץ]$/.test(String(syn).trim())
      ? new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:ים|ימ|ות|ה|ת|י|יו|יה)?(?![\u0590-\u05FF])') : null;
    const hitHay = finalRe
      ? hays.find((h) => finalRe.test(h) || h.includes(String(syn).toLowerCase()))
      : hays.find((h) => hayContainsTerm(h, k) || hayContainsTerm(h, syn.toLowerCase()));
    if (hitHay != null) {
      const at = termIndex(hitHay, k) >= 0 ? termIndex(hitHay, k) : termIndex(hitHay, syn.toLowerCase());
      // «a mid block, not a high press» — a negated mention is not a request for that topic.
      if (negatedAt(hitHay, at)) { negated.push(syn); continue; }
      let w = Math.pow(k.length, 1.2);
      if (/^md\s*[+\-]?\s*\d+$/i.test(k) || /^\d+v\d+$/i.test(k) || /^(scan|scanning)$/i.test(k)) w = Math.max(w, 12);
      if (focusedAt(hitHay, at, k.length)) w *= 1.6;
      score += w;
      hits.push(syn);
    }
  }
  return { score, hits, negated };
}

function boostMap(scores, id, amount, why) {
  if (!scores[id]) scores[id] = { score: 0, hits: [], why: [] };
  scores[id].score += amount;
  if (why) scores[id].why.push(why);
}

const SET_PIECE_PROMOTE = [
  { re: /קרן(?:ות)?|קורנר|corners?/i, attack: 'corners-attacking', defend: 'corners-defending' },
  { re: /בעיטה\s*חופשית|חופשיות|פרי\s*קיק|free[-\s]?kicks?/i, attack: 'free-kicks-attacking', defend: 'free-kicks-defending' },
  { re: /הוצא(?:ת|ות)\s*(?:ה)?חוץ|זרק(?:ות|ת|ה)?(?:\s*חוץ)?(?![\u0590-\u05FF])|throw[-\s]?ins?/i, attack: 'throw-ins', defend: 'throw-ins' },
  { re: /פנדל|11\s*מטר|(?<!protect the )\bpenalties\b|\bpenalty\s*kicks?\b|from the spot/i, attack: 'penalties', defend: 'penalties' },
  { re: /בעיטת\s*שער|הוצאה מ-?16|goal[-\s]?kicks?/i, attack: 'goal-kicks', defend: 'goal-kicks' },
];

// Press height in general: a press/block noun with a height word next to it, in either order
// («בלוק אמצע», «לחיצה מאוחרת», «הלחץ שלנו גבוה», "late press", "pressing high", "medium block").
const PRESS_NOUN_HE = '(?:ה|ו|ב|ל)?(?:בלוק|לחיצה|לחיצות|לחץ|פרס|פרסינג|הגנה)';
const PRESS_NOUN_EN = '(?:block|press|pressing|pressure)';
const heightRe = (he, en) => new RegExp(
  `${PRESS_NOUN_HE}(?:\\s+(?:שלנו|שלכם|של\\s+\\S+))?\\s+(?:ה|ב)?(?:${he})(?![\\u0590-\\u05FF])`
  + `|\\b(?:${en})[-\\s]+(?:\\w+\\s+)?${PRESS_NOUN_EN}\\b|\\b${PRESS_NOUN_EN}(?:ing)?\\s+(?:${en})\\b`, 'i');
const HEIGHT_GENERAL = {
  'high-press': heightRe('גבוה|גבוהה|גבוהים|קדמי|קדמית|עליון|עליונה', 'high|front[-\\s]?foot|aggressive high'),
  'mid-block': heightRe('אמצע|אמצעי|אמצעית|בינוני|בינונית|מאוחר|מאוחרת|באמצע', 'mid|middle|medium|late|midfield'),
  'low-block-defending': heightRe('נמוך|נמוכה|עמוק|עמוקה|אחורי|אחורית', 'low|deep'),
};
const HEIGHT_TERMS = {
  'high-press': /לחיצה גבוהה|ללחוץ גבוה|פרס גבוה|שליש שלהם|שליש ההתקפי|על הבנייה|high press|press high|press(?:ing)? them high|press(?:ing)? (?:the|their) build[-\s]?up|their half|high block/i,
  'mid-block': /בלוק אמצעי|מיד[-\s]?בלוק|לחיצה אמצעית|שליש האמצעי|אמצע המגרש|בלוק באמצע|mid[-\s]?block|midblock|medium block|press in midfield|mid press/i,
  'low-block-defending': /בלוק נמוך|לואו בלוק|הגנה נמוכה|להגן נמוך|בלוק עמוק|להגן עמוק|להגן על הרחבה|לשמור על הרחבה|low[-\s]?block|low press|sit deep|defend deep|deep defending|deep block|protect the (?:box|penalty area|area)|(?:prevent|deny|block|stop)(?:ing)? (?:the )?shots|למנוע בעיטות|לחסום בעיטות|מניעת בעיטות/i,
};

function stripRosterKeepers(s) {
  return String(s || '')
    .replace(/בלי\s+שוער(?:ים)?/g, ' ')
    .replace(/כולל\s+שוער(?:ים)?/g, ' ')
    .replace(/(?:^|[^A-Za-z0-9Uu])(?:ו[־\-]?)?(?:\d+|שניים|שני)\s*שוער(?:ים)?/g, ' ')
    .replace(/\b(?:and|with|plus|without|no)\s+\d+\s+(?:goal\s*)?keepers?\b/gi, ' ')
    .replace(/\b(?:and|with)?\s*two\s+(?:goal\s*)?keepers?\b/gi, ' ')
    .replace(/\b\d+\s+(?:goal\s*)?keepers?\b/gi, ' ')
    .replace(/\b\d+\s*gks?\b/gi, ' ')
    .replace(/\+\s*\d+\s*(?:goal\s*)?keepers?\b/gi, ' ')
    .replace(/\b(?:and|with|plus|\+)\s*(?:a|one|1|two|2)\s*(?:goal\s*keepers?|keepers?|goalies?|gks?)\b/gi, ' ')
    .replace(/(?:ו|עם\s+|פלוס\s+|\+\s*)שוער(?:ים)?(?:\s+אחד)?(?![\u0590-\u05FF])/g, ' ');
}

export function parseTaxonomyTopic(text) {
  const idx = getTaxonomyIndex();
  const raw0 = String(text || '').trim();
  if (!idx || !raw0) return null;
  const raw = stripRosterKeepers(raw0);
  const lower = raw.toLowerCase().replace(/pos{2,}e?s+i+o+n/g, 'possession');
  const folded = fold(raw).replace(/pos{2,}e?s+i+o+n/g, 'possession');
  const loose = looseFold(raw).replace(/pos{2,}e?s+i+o+n/g, 'possession');
  // Hebrew construct state («החזקת כדור», «שמירת כדור») matches the absolute form of a synonym («החזקה»).
  const construct = lower.replace(/([\u0590-\u05FF]{3,})ת(?![\u0590-\u05FF])/g, '$1ה');
  const hays = construct !== lower ? [lower, folded, loose, construct] : [lower, folded, loose];
  // «in possession» / «בהחזקה» name the game moment (the category), not the «possession & tempo» sub:
  // sub-topic scoring sees the text with the moment phrase masked.
  const MOMENT_PHRASE = /\b(?:in|out\s+of)\s+possession\b|(?<![\u0590-\u05FF])(?:ב|ל)החזק(?:ה|ת)(?:\s+(?:ה)?כדור)?(?![\u0590-\u05FF])/gi;
  const subHays = hays.map((h) => h.replace(MOMENT_PHRASE, ' '));

  const scores = {};
  const subs0 = new Set((idx.subCategories || []).map((x) => x.id));
  for (const rec of [...(idx.categories || []), ...(idx.subCategories || [])]) {
    const syns = rec.synonyms || {};
    // Also include labels
    const extra = {
      he: [...(syns.he || []), rec.label?.he, rec.label?.en].filter(Boolean),
      en: [...(syns.en || [])],
    };
    const { score, hits } = scoreSynonyms(rec.categoryId ? subHays : hays, extra, rec);
    if (score > 0) scores[rec.id] = { score, hits, why: hits.length ? ['syn'] : [], categoryId: rec.categoryId || rec.id, isSub: !!rec.categoryId };
  }

  // Transition concept scoring: event ∩ intent, not a single keyword.
  if (hasAny(lower, WIN_EVENT) && hasAny(lower, COUNTER_INTENT)) {
    boostMap(scores, 'counter-attack', 90, 'win+counter');
    boostMap(scores, 'play-forward-on-regain', 70, 'win+forward');
    boostMap(scores, 'transition-defence-to-attack', 80, 'win+counter');
  } else if (hasAny(lower, WIN_EVENT) && hasAny(lower, SECURE_INTENT)) {
    boostMap(scores, 'secure-possession-on-regain', 90, 'win+secure');
    boostMap(scores, 'transition-defence-to-attack', 70, 'win+secure');
  } else if (hasAny(lower, WIN_EVENT)) {
    boostMap(scores, 'transition-defence-to-attack', 40, 'win-event');
  }
  // Inflection-tolerant loss + press: «pressing after we lose it», «ללחוץ כשמאבדים».
  const lossLoose = hasAny(lower, LOSS_EVENT)
    || /\b(?:lose|loses|lost|losing)\s+(?:it|the\s+ball|possession|the\s+ball\s+back)\b|\bwe\s+lose\b|(?:כש|אחרי\s*ש|ש)?(?:מאבדים|איבדנו|נאבד)/i.test(raw);
  const pressLoose = hasAny(lower, PRESS_AGAIN_INTENT) || /\bpress(?:es|ing)?\b|ללחוץ|לחיצה|לחץ/i.test(raw);
  const lossPress = lossLoose && pressLoose && !hasAny(lower, RECOVER_INTENT) && !hasAny(lower, REST_DEF_INTENT);
  if ((hasAny(lower, LOSS_EVENT) && hasAny(lower, PRESS_AGAIN_INTENT)) || lossPress) {
    boostMap(scores, 'counter-press', 95, 'loss+press-again');
    boostMap(scores, 'transition-attack-to-defence', 80, 'loss+press-again');
  } else if (hasAny(lower, LOSS_EVENT) && hasAny(lower, RECOVER_INTENT)) {
    boostMap(scores, 'recover-or-delay', 95, 'loss+recover');
    boostMap(scores, 'transition-attack-to-defence', 80, 'loss+recover');
  } else if (hasAny(lower, REST_DEF_INTENT)) {
    boostMap(scores, 'rest-defence', 95, 'rest-defence');
    boostMap(scores, 'transition-attack-to-defence', 80, 'rest-defence');
  } else if (hasAny(lower, LOSS_EVENT)) {
    boostMap(scores, 'transition-attack-to-defence', 45, 'loss-event');
  }
  // «שלושה מגעים וקדימה» / «three passes and forward»: a touch/pass limit then forward is a regain cue.
  if (/(?:\d+|שלוש[הת]?|שני|שתי|שתיים|two|three|four|max(?:imum)?)\s*(?:מגעים|מגע|מסירות|touch(?:es)?|passes)[^.,;]{0,20}?(?:וקדימה|ו?לשחק\s+קדימה|ישר\s+קדימה|(?:and|then)\s+(?:go\s+|play\s+)?forward|forward)/i.test(raw)
      && !hasAny(lower, LOSS_EVENT)) {
    boostMap(scores, 'play-forward-on-regain', 85, 'touch-limit+forward');
    boostMap(scores, 'transition-defence-to-attack', 70, 'touch-limit+forward');
  }
  // Compound phrases that already name the concept
  if (hasAny(lower, ['counter-press', 'counterpress', 'gegenpress', 'לחץ מחדש', 'קאונטר-פרס', 'גגנפרס', 'לחץ נגדי'])) {
    boostMap(scores, 'counter-press', 80, 'compound');
    boostMap(scores, 'transition-attack-to-defence', 60, 'compound');
  }
  if (hasAny(lower, ['counter-attack', 'counterattack', 'התקפת נגד', 'קונטרה']) && !hasAny(lower, ['counter-press', 'counterpress'])) {
    boostMap(scores, 'counter-attack', 50, 'compound');
    boostMap(scores, 'transition-defence-to-attack', 40, 'compound');
  }

  // Press height: a specific height wins; bare "לחיצה" / "pressing" stays at the parent.
  let lockedHeight = null;
  const negatedHeights = [];
  for (const [id, re0] of Object.entries(HEIGHT_TERMS)) {
    const re = new RegExp(`${re0.source}|${HEIGHT_GENERAL[id].source}`, 'i');
    if (positiveMatch(re, raw) || positiveMatch(re, lower)) {
      lockedHeight = id;
      boostMap(scores, id, 100, 'height');
      boostMap(scores, 'out-of-possession', 40, 'height-parent');
    } else if (re.test(raw) || re.test(lower)) {
      negatedHeights.push(id);
    }
  }
  for (const id of negatedHeights) if (scores[id]) scores[id].score = 0;
  if (lockedHeight) {
    for (const other of CONTRASTIVE.pressHeight) {
      if (other !== lockedHeight && scores[other]) scores[other].score *= 0.15;
    }
  } else {
    // Generic press/לחיצה should not pick a height sub by a leftover synonym.
    for (const id of CONTRASTIVE.pressHeight) {
      if (scores[id]) scores[id].score *= 0.25;
    }
  }

  // Immediate pressure by the nearest player («השחקן הקרוב קופץ מיד», "closing down the ball carrier right away",
  // "the nearest player jumps in"): an immediacy OR nearest-player cue + a pressure verb = PRESS — after a loss
  // the counter-press, otherwise pressing — never compactness, a block or «pressure, cover and balance».
  // «תחת לחץ» / "under pressure" is a condition on the ball carrier, not a pressure verb.
  {
    const r1 = raw.toLowerCase().replace(/(?:תחת|בתוך|נגד|מול)\s+לחץ|\b(?:under|against|beat(?:ing)?|break(?:ing)?|resist(?:ing)?)\s+(?:the\s+)?(?:press(?:ure|ing)?)\b|press[-\s]?resist\w*|לשבור\s+לחץ|לברוח\s+מלחץ/g, ' ');
    const immediacy = /(?<![\u0590-\u05FF])(?:מיד|מייד|מיידי(?:ת)?|מיידית|ישר|ברגע ש|תוך שניות|בלי לחכות)(?![\u0590-\u05FF])|\b(?:immediate(?:ly)?|right away|straight away|straight after|at once|instant(?:ly)?|without delay|as soon as)\b/.test(r1);
    const nearest = /(?:ה)?(?:שחקן|מגן)?\s*(?:ה)?(?:הכי\s+)?קרוב(?:ה|ים)?(?![\u0590-\u05FF])|ראשון\s+לכדור|\b(?:nearest|closest|first)\s+(?:player|defender|man|one)\b|\bfirst defender\b/.test(r1);
    const pressVerb = /(?<![\u0590-\u05FF])(?:ו|ה|ל|ש)?(?:לחץ|ללחוץ|לוחץ|לוחצת|לוחצים|לחיצה|קופץ|קופצת|קופצים|קפיצה|לקפוץ|לסגור|סוגר|סוגרים|סגירה|לתקוף את המוביל)(?![\u0590-\u05FF])|\b(?:press(?:es|ing|ure)?|clos(?:e|es|ing) down|jump(?:s|ing)?(?: in| out| on)?|engag(?:e|es|ing)|hunt(?:s|ing)?)\b/.test(r1);
    if ((immediacy || nearest) && pressVerb && !lockedHeight) {
      const loss = lossLoose || hasAny(lower, LOSS_EVENT);
      const pressId = loss ? 'counter-press' : 'high-press';
      boostMap(scores, pressId, 160, 'immediate-pressure');
      boostMap(scores, loss ? 'transition-attack-to-defence' : 'out-of-possession', 90, 'immediate-pressure');
      for (const id of ['compactness-and-shape', 'pressure-cover-balance', 'mid-block', 'low-block-defending', 'defending-the-box', 'recover-or-delay']) if (scores[id]) scores[id].score *= 0.1;
      if (!loss) lockedHeight = 'high-press';
    }
  }

  // 1v1 attacking vs defending vs goalkeeper
  const has1v1 = /(?<![\d])1\s*(v|על|נגד)\s*1(?![\d])|(?<![\d])1v1(?![\d])|אחד על אחד|one\s*v(?:ersus)?\s*one/i.test(raw);
  const gk1 = /שוער|גולקיפר|goal\s*keep|\bkeepers?\b|\bgks?\b/i.test(raw);
  const def1 = /הגנה|להגן|defending|jockey|תיקול/i.test(raw);
  const att1 = /כדרור|דריבל|בהתקפה|לנצח|לקחת שחקן|dribbl|attacking\s+1|take (?:a )?players? on/i.test(raw);
  if (has1v1 && gk1 && !def1 && !att1) {
    boostMap(scores, 'one-v-one-and-sweeper', 120, '1v1-gk');
    boostMap(scores, 'goalkeeping', 80, '1v1-gk');
    if (scores['dribbling-and-1v1']) scores['dribbling-and-1v1'].score *= 0.2;
    if (scores['defending-1v1']) scores['defending-1v1'].score *= 0.2;
  } else if (has1v1 && def1 && !att1) {
    boostMap(scores, 'defending-1v1', 110, '1v1-def');
    boostMap(scores, 'out-of-possession', 40, '1v1-def');
    if (scores['dribbling-and-1v1']) scores['dribbling-and-1v1'].score *= 0.2;
  } else if (has1v1 && (att1 || !def1)) {
    boostMap(scores, 'dribbling-and-1v1', 90, '1v1-att');
    boostMap(scores, 'technique', 30, '1v1-att');
    if (scores['defending-1v1']) scores['defending-1v1'].score *= 0.2;
  }

  // Set-piece type promotion
  // Set-piece types: negated mentions drop out («corners, not throw-ins»); a focused one wins
  // («רק קרנות», «mainly corners and a few throw-ins»).
  const spText = fold(raw);
  let typesHit = [];
  for (const row of SET_PIECE_PROMOTE) {
    const re = new RegExp(row.re.source.replace(/[ךםןףץ]/g, (c) => HE_FINALS[c]), row.re.flags);
    const m = positiveMatch(re, spText);
    if (m) typesHit.push({ ...row, focused: focusedAt(spText, m.index, m[0].length) });
    else if (re.test(spText)) {
      for (const id of [row.attack, row.defend]) if (scores[id]) scores[id].score = 0;
    }
  }
  if (typesHit.length > 1 && typesHit.filter((r) => r.focused).length === 1) typesHit = typesHit.filter((r) => r.focused);
  // Polarity: attacking cues vs defending cues. A wall alone is neutral (attackers face one too).
  const defendCue = positiveMatch(/בהגנה|הגנת|הגנה על|להגן|סימון|נגדם|נגדנו|של היריב|של הקבוצה השנייה|defensive|defending|\bdefend\b|man[-\s]?marking|zonal marking|marking|their (?:corners?|free[-\s]?kicks?|set[-\s]?pieces)|against us|set the wall|build the wall|לבנות חומה|לסדר חומה|opponents?'?s? (?:corners?|free[-\s]?kicks?)/i, raw);
  const attackCue = positiveMatch(/בהתקפה|התקפית|התקפי|שלנו|לבעוט|לכבוש|attacking|offensive|\bour (?:corners?|free[-\s]?kicks?|set[-\s]?pieces)|we take|routines?|to score|shoot|over the wall|around the wall|beat the wall|past the wall|לעבור את החומה|מעל החומה|\bdirect\b|\bindirect\b|ישירות|ישירה|עקיפה|עקיפות|short corner|קרן קצרה/i, raw);
  const gapSet = new Set(coverageGaps());
  const sidePick = (row) => {
    if (row.attack === row.defend) return row.attack;
    if (defendCue && !attackCue) return row.defend;
    if (attackCue && defendCue) return gapSet.has(row.attack) && !gapSet.has(row.defend) ? row.defend : row.attack;
    return row.attack;
  };
  const defendCtx = !!defendCue && !attackCue;
  if (typesHit.length === 1) {
    const pick = sidePick(typesHit[0]);
    boostMap(scores, pick, 110, 'set-piece-type');
    boostMap(scores, 'set-pieces', 50, 'set-piece-type');
    for (const other of CONTRASTIVE.setPieceType) {
      if (other !== pick && scores[other]) scores[other].score *= 0.15;
    }
  } else if (typesHit.length > 1) {
    // Several types named together → stay at the parent category.
    boostMap(scores, 'set-pieces', 100, 'multi-set-piece');
    for (const id of CONTRASTIVE.setPieceType) {
      if (scores[id]) scores[id].score *= 0.4;
    }
  }

  if (/possession\s+box|\bbox\s+session\b|ריבוע\s+החזקה/i.test(lower)) {
    boostMap(scores, 'possession-rondo', 80, 'possession-box');
    boostMap(scores, 'rondos', 60, 'possession-box');
    if (scores['possession-and-tempo']) scores['possession-and-tempo'].score *= 0.4;
  }

  // "pressing triggers" + compact defending stays in out-of-possession, not a perception session.
  if (/(press(?:ing)?\s+triggers|טריגר(?:ים)?\s+ללחץ|לחיצה.{0,12}טריגר)/i.test(raw)
      && /(compact|קומפקט|defending|הגנה|לחיצה|press)/i.test(raw)) {
    boostMap(scores, 'compactness-and-shape', 80, 'press-triggers-compact');
    boostMap(scores, 'out-of-possession', 70, 'press-triggers-compact');
    if (scores['recognising-cues-and-triggers']) scores['recognising-cues-and-triggers'].score *= 0.3;
    if (scores['perception-decision-making']) scores['perception-decision-making'].score *= 0.3;
  }

  // "אימון מעברים" with no direction: leave both transition categories; pick later.
  if (/(?:אימון\s+)?מעברים(?!\s+מה)/i.test(raw) && !hasAny(lower, WIN_EVENT) && !hasAny(lower, LOSS_EVENT)
      && !/מהגנה|מהתקפה|defence to attack|attack to defen/i.test(raw)) {
    boostMap(scores, 'transition-defence-to-attack', 35, 'underspec-transitions');
  }

  // Match-day sign: «MD+1» / "MD plus 1" is the day AFTER, «MD-1» / "MD minus 1" the day BEFORE — the sign decides,
  // never a sign-blind fold («md 1»).
  {
    const md = raw.match(/\bmd\s*([+\-−–]|plus|minus|פלוס|מינוס)\s*(\d)\b/i) || raw.match(/(?<![\u0590-\u05FF])(?:יום\s+)?משחק\s*([+\-−–])\s*(\d)/);
    if (md) {
      const plus = /^(?:\+|plus|פלוס)$/i.test(md[1]);
      const n = Number(md[2]);
      const id = plus ? `md-plus-${n}` : `md-minus-${n}`;
      if ((idx.subCategories || []).some((x) => x.id === id)) {
        for (const k of Object.keys(scores)) if (/^md-(?:plus|minus)-\d$/.test(k) && k !== id) scores[k].score *= 0.1;
        boostMap(scores, id, 150, 'md-sign');
        boostMap(scores, 'match-day-minus', 60, 'md-sign');
      }
    }
  }

  let gkDominant = false;
  // Goalkeeper as the subject («goalkeeper: crosses and 1v1», «שוערים — יציאה להרמות»):
  // crosses / 1v1 / shot-stopping belong to goalkeeping, not to wide play or finishing.
  {
    const kw = /(?:שוער(?:ים|ות)?|goal\s*keep(?:er|ers|ing)?|keepers?|goalies?|\bgks?\b)/gi;
    let m;
    let gkSubject = false;
    const r0 = fold(raw);
    while ((m = kw.exec(r0))) {
      const before = r0.slice(Math.max(0, m.index - 14), m.index);
      if (/(?:against|vs\.?|versus|past|beat|beating|around|from|מול|נגד|את ה|לעבור את|על)\s*(?:a|the|our|my|ה)?\s*$/i.test(before)) continue;
      if (/(?:^|\s)מה?$/.test(before)) continue; // «בנייה מהשוער» = build-up from the keeper, not a GK session
      gkSubject = true;
      break;
    }
    // Phrases that only ever describe goalkeeping
    if (/יציאה מהשער|יציאות (?:של )?(?:ה)?שוער|coming off (?:the|his|her) line|sweeper[-\s]?keeper|claim(?:ing)? (?:the )?cross|command of the (?:box|area)/i.test(r0)) gkSubject = true;
    if (gkSubject) {
      const gkCross = positiveMatch(/cross(?:es|ing)?|high balls?|aerial|claim|punch|הרמ(?:ה|ות)|הגבה|הגבהות|הגבהה|קרוס|כדורי (?:גובה|רוחב|הגבהה)|כדורים גבוהים|רוחביות|שליטה ברחבה/i, r0);
      const gk1v1 = /(?<![\d])1\s*(?:v|על|נגד|on|:|-)\s*1(?![\d])|1v1s?|one\s*(?:v(?:ersus)?|on)\s*one|אחד על אחד|אחד מול אחד|יציאה מהשער|יציאות(?!\s+מסודר)|coming off|off the line|sweeper|narrow the angle/i.test(r0);
      const gkShot = positiveMatch(/shot[-\s]?stopping|saves?|saving|diving|handling|עצירות|הדיפות|לתפוס|קפיצות/i, r0);
      const gkDist = positiveMatch(/distribut\w*|play(?:ing)? out|build(?:ing)? (?:the )?(?:attack|play)|start(?:ing)? (?:the )?(?:attack|attacks|play)|with (?:his|her|the) feet|feet|kicking|throw(?:ing|s)? out|הוצא(?:ה|ת) (?:ה)?כדור|הוצאות|משחק רגליים|ברגליים|מסיר(?:ה|ות)|בני(?:ה|ית) (?:ה)?התקפה|פתיח(?:ה|ת) (?:ה)?התקפה|התחלת (?:ה)?התקפה|בנייה מאחור/i, r0);
      const gkTeam = positiveMatch(/team play|part of the team|in the team|with the team|team session|extra (?:outfield )?player|outfield player|as a (?:field|outfield) player|integrated|משחק (?:ה)?קבוצה|במשחק הקבוצתי|חלק מהקבוצה|כחלק מ|שחקן שדה|כשחקן נוסף|שילוב (?:ה)?שוער|משולב/i, r0);
      // Audience form («אימון שוערים», «אימון לשוער», "goalkeeper session", "for the keepers", «שוערים:») or a
      // goalkeeper-only cue: the goalkeeper is the subject and dominates every other family.
      const audienceForm = /(?:אימון|תרגול|עבודה|אימוני)\s*(?:ל|של\s+|עם\s+|ה)?(?:ה)?שוער|(?:goal\s*keep(?:er|ers|ing)?|keepers?|goalies?|\bgks?\b)\s*(?:session|training|work|drills?|only|[:—–-])|(?:for|with) (?:my |our |the )?(?:goal\s*keepers?|keepers?|goalies?|gks?)\b|(?:^|[\s,.;])(?:ה|ל)?שוער(?:ים|ות)?\s*[:—–-]|goalkeeping|שוערות/i.test(r0);
      const cues = [gkCross, gk1v1, gkShot && !gkCross && !gk1v1, gkDist, gkTeam].filter(Boolean).length;
      if (gkCross) {
        boostMap(scores, 'crosses-and-area-command', 140, 'gk-subject-crosses');
        boostMap(scores, 'goalkeeping', 90, 'gk-subject');
        for (const id of ['wide-play-and-crossing', 'crossing-and-finishing', 'in-possession', 'finishing']) if (scores[id]) scores[id].score *= 0.2;
      }
      if (gk1v1) {
        boostMap(scores, 'one-v-one-and-sweeper', gkCross ? 120 : 130, 'gk-subject-1v1');
        boostMap(scores, 'goalkeeping', 60, 'gk-subject');
        for (const id of ['dribbling-and-1v1', 'defending-1v1']) if (scores[id]) scores[id].score *= 0.2;
      }
      if (gkShot && !gkCross && !gk1v1) {
        boostMap(scores, 'shot-stopping', 120, 'gk-subject-shots');
        boostMap(scores, 'goalkeeping', 60, 'gk-subject');
      }
      if (gkDist) {
        boostMap(scores, 'distribution-and-build-up', gkCross || gk1v1 ? 125 : 135, 'gk-subject-distribution');
        boostMap(scores, 'goalkeeping', 60, 'gk-subject');
      }
      if (gkTeam) {
        boostMap(scores, 'goalkeeper-in-team-play', 150, 'gk-subject-team-play');
        boostMap(scores, 'goalkeeping', 60, 'gk-subject');
      }
      if (audienceForm || cues) {
        boostMap(scores, 'goalkeeping', 80, 'gk-subject-dominant');
        const gkSubs = new Set((idx.subCategories || []).filter((x) => x.categoryId === 'goalkeeping').map((x) => x.id));
        // Goal kicks are the goalkeeper's own restart: a named goal-kick topic keeps its weight.
        for (const [id, v] of Object.entries(scores)) if (id !== 'goalkeeping' && id !== 'goal-kicks' && id !== 'set-pieces' && !gkSubs.has(id)) v.score *= 0.2;
        gkDominant = true;
        // Every goalkeeper topic the coach named is a named topic (an alternate / co-named), in its own cue.
        for (const [id, on] of [['crosses-and-area-command', gkCross], ['one-v-one-and-sweeper', gk1v1], ['shot-stopping', gkShot], ['distribution-and-build-up', gkDist], ['goalkeeper-in-team-play', gkTeam]]) {
          if (on && scores[id]) scores[id].hits.push(`gk-cue:${id}`);
        }
      }
    }
  }

  // A position named as the audience («session for my strikers», «אימון למגנים», «wingers session»).
  {
    const POS = [
      ['by-position-centre-back', /centre[-\s]?backs?|center[-\s]?backs?|central defenders?|\bcbs?\b|בלמים|בלם(?![\u0590-\u05FF])|סנטר בק/i],
      ['by-position-full-back', /full[-\s]?backs?|wing[-\s]?backs?|right[-\s]?backs?|left[-\s]?backs?|מגנים|(?:^|\s)ל?מגנ(?:ים)?(?![\u0590-\u05FF])|ווינג בק|וינג בק/i],
      ['by-position-central-midfield', /central midfielders?|centre midfielders?|defensive midfielders?|\bcms\b|number (?:6|8|10)s?|קשרים מרכזיים|קשר מרכזי/i],
      ['by-position-winger', /wingers?|wide forwards?|wide attackers?|קיצוניים|קיצוני|ווינגרים|וינגרים|חלוצי צד|חלוץ צד/i],
      ['by-position-striker', /strikers?|centre[-\s]?forwards?|center[-\s]?forwards?|number 9s?|\bno\.? ?9s?\b|חלוצים מרכזיים|חלוץ מרכזי|חלוצים|חלוץ(?![\u0590-\u05FF])|סטרייקר/i],
    ];
    const audience = (re) => [raw.toLowerCase(), fold(raw)].some((r0) => {
      const m = positiveMatch(re, r0);
      if (!m) return false;
      const before = r0.slice(Math.max(0, m.index - 22), m.index);
      const after = r0.slice(m.index + m[0].length, m.index + m[0].length + 14);
      return /(?:for|with)\s+(?:my|our|the)?\s*$|(?:אימון|תרגול|עבודה)\s+(?:ל|של\s+|עם\s+)?$|(?:^|[\s,.:;—–-])ל$|^\s*$/i.test(before)
        || /^\s*(?:session|training|work|drills?|only)\b|^\s*[:—–-]/i.test(after)
        || /^(?:אימון|תרגול)\s/.test(r0.slice(Math.max(0, m.index - 7), m.index + 1));
    });
    const named = POS.filter(([, re]) => audience(re));
    if (named.length) {
      const [id] = named[0];
      boostMap(scores, id, 150, 'position-audience');
      boostMap(scores, 'positional-unit', 60, 'position-audience');
    }
  }

  // An NvN shape next to a real topic is the game size, not the topic («possession 5v5 boxes»).
  {
    const nonSsg = Object.entries(scores).some(([id, v]) => subs0.has(id) && !/^ssg-/.test(id) && v.score >= 5);
    if (nonSsg) {
      for (const id of Object.keys(scores)) if (/^ssg-/.test(id)) scores[id].score *= 0.15;
      if (scores['small-sided-games']) scores['small-sided-games'].score *= 0.3;
    }
  }

  const ranked = Object.entries(scores)
    .map(([id, v]) => ({ id, ...v }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!ranked.length) return null;

  const cats = new Map((idx.categories || []).map((c) => [c.id, c]));
  const subs = new Map((idx.subCategories || []).map((s) => [s.id, s]));

  const top = ranked[0];
  const topScore = top.score;
  // Prefer a clear sub when it outranks its parent and is not just a leftover generic hit.
  let categoryId = null;
  let subCategoryId = null;

  const topSub = ranked.find((r) => subs.has(r.id));
  const topCat = ranked.find((r) => cats.has(r.id));

  if (topSub && topSub.score >= 5) {
    const parentId = subs.get(topSub.id).categoryId;
    const rivalCat = ranked.find((r) => cats.has(r.id) && r.id !== parentId);
    const parentLeads = !topCat || topCat.id === parentId;
    const subHolds = parentLeads || topSub.score >= topScore * 0.62 || (rivalCat && topSub.score >= rivalCat.score * 0.62);
    if (!subHolds) {
      // a different main category clearly leads
    } else {
    subCategoryId = topSub.id;
    categoryId = parentId;
    // When two sibling subs are close, stay at the parent (except a locked contrastive choice).
    const siblings = ranked.filter((r) => subs.get(r.id)?.categoryId === categoryId && r.id !== subCategoryId);
    if (siblings[0] && siblings[0].score > topSub.score * 0.85 && !lockedHeight && typesHit.length !== 1) {
      const famA = contrastiveFamily(subCategoryId);
      const famB = contrastiveFamily(siblings[0].id);
      if (famA && famA === famB) {
        // contrastive tie → clarify
        return {
          categoryId,
          subCategoryId: null,
          gameMoment: CAT_TO_MOMENT[categoryId] || null,
          confidence: 0.6,
          needsClarification: true,
          clarificationChips: [subCategoryId, siblings[0].id].map((id) => chipFor(id)),
          scores: ranked.slice(0, 8),
          reason: 'contrastive-tie',
        };
      }
      // Non-contrastive close siblings: keep the top sub rather than dropping to the parent.
    }
    }
  } else if (topCat) {
    categoryId = topCat.id;
  } else if (topSub) {
    categoryId = subs.get(topSub.id).categoryId;
    subCategoryId = topSub.id;
  }

  if (!categoryId) return null;

  // Don't assign a height sub without a height lock.
  if (subCategoryId && CONTRASTIVE.pressHeight.includes(subCategoryId) && !lockedHeight) {
    subCategoryId = null;
    categoryId = 'out-of-possession';
  }

  // The chosen sub has no drills at all, but the coach ALSO named a sibling topic that has content
  // («possession to switch play»): build on the named topic and say the other has no drills.
  let emptyRequestedSub = null;
  if (subCategoryId && coverageGaps().includes(subCategoryId)) {
    const gaps = new Set(coverageGaps());
    // The sibling must be named in its OWN words — not inside the empty topic's phrase
    // («pressure, cover and balance» does not also name «balance/compactness»).
    const emptyHits = (scores[subCategoryId]?.hits || []).map((h) => String(h).toLowerCase()).sort((a, b) => b.length - a.length);
    // Mask the empty topic's phrase tolerantly: Hebrew one-letter prefixes (ו/ה/ב/ל) and punctuation between words
    // («לחץ, כיסוי ואיזון» is the same phrase as «לחץ כיסוי איזון»).
    const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const termRe = (term) => new RegExp(String(term).split(/[\s,،־-]+/).filter(Boolean)
      .map((w) => `(?:[והבל])?${esc(w)}`).join('(?:[\\s,،־-]+(?:and\\s+|&\\s*)?)'), 'gi');
    const maskEmpty = (h) => emptyHits.reduce((acc, term) => {
      const k = fold(term);
      return acc.replace(termRe(term), ' ').replace(termRe(k), ' ').split(term).join(' ').split(k).join(' ');
    }, h);
    const masked = subHays.map(maskEmpty);
    const alt = ranked.find((r) => {
      if (r.id === subCategoryId || subs.get(r.id)?.categoryId !== categoryId || gaps.has(r.id)) return false;
      if (!(r.hits || []).length || r.score < 4) return false;
      if (CONTRASTIVE.pressHeight.includes(r.id) && !lockedHeight) return false;
      const rec = subs.get(r.id);
      const syns = rec.synonyms || {};
      const own = scoreSynonyms(masked, { he: [...(syns.he || []), rec.label?.he, rec.label?.en].filter(Boolean), en: [...(syns.en || [])] }, rec);
      return own.score >= 4;
    });
    if (alt) {
      emptyRequestedSub = subCategoryId;
      subCategoryId = alt.id;
    }
  }

  const confidence = Math.max(0.5, Math.min(0.97, (topScore / 80) * 0.5 + 0.5));
  return {
    emptyRequestedSub,
    subjectCategory: gkDominant ? 'goalkeeping' : null,
    categoryId,
    subCategoryId,
    gameMoment: CAT_TO_MOMENT[categoryId] || null,
    confidence,
    needsClarification: false,
    scores: ranked.slice(0, 8),
    reason: 'taxonomy',
  };
}

function chipFor(id) {
  const cat = parentCategoryOf(id) || id;
  return {
    id,
    categoryId: cat,
    subCategoryId: id === cat ? null : id,
    label: { he: taxonomyLabel(id, 'he'), en: taxonomyLabel(id, 'en') },
  };
}

export function siblingChipsWithContent(categoryId, subCategoryId, { ageYears, players } = {}) {
  const idx = getTaxonomyIndex();
  const tags = getTaxonomyTags();
  if (!idx || !tags) return [];
  const subs = (idx.subCategories || []).filter((s) => s.categoryId === categoryId);
  const covered = new Set();
  for (const rec of Object.values(tags.drills || {})) {
    for (const s of rec.subCategoryIds || []) covered.add(s);
  }
  return subs
    .filter((s) => s.id !== subCategoryId && covered.has(s.id))
    .map((s) => chipFor(s.id));
}

export function drillHasTaxonomyContent(drill, categoryId, subCategoryId, { role, allowParent } = {}) {
  return drillMatchesTaxonomy(drill, { taxonomyCategory: categoryId, taxonomySubCategory: subCategoryId }, { role, loose: !!allowParent });
}

/**
 * Select drills only by taxonomy tags.
 * Parent category is allowed for warm-up (P1 / Activation) and final game (P4 / Final).
 * Train / practice / main require the exact sub when one was requested; otherwise any sub of the category.
 * Drills tagged with the parent only (no sub) are allowed for parent-role phases, and for
 * category-level train when no sub was requested.
 */
export function drillMatchesTaxonomy(drill, request = {}, { role = '', loose = false } = {}) {
  if (!drill) return false;
  const isCoolRole = /cool/.test(String(role || ''));
  const isCoolDrill = /cool-?down/i.test((drill.phaseTypes || []).concat(drill.phaseRoles || []).join(' '))
    || drill.drillCategory === 'cooldown';
  if (isCoolDrill && isCoolRole) return true;
  if (isCoolDrill && !isCoolRole) return false;
  const cat = request.taxonomyCategory;
  const sub = request.taxonomySubCategory;
  if (!cat && !sub) return null; // signal caller to use the legacy matcher
  const tags = tagsForDrill(drill);
  const parentOk = loose || !role || roleAllowsParentCategory(role, drill);
  const drillCats = new Set(tags.categoryIds || []);
  const drillSubs = new Set(tags.subCategoryIds || []);
  const parentOfSubs = [...drillSubs].map(parentCategoryOf);
  const hasCat = drillCats.has(cat) || parentOfSubs.includes(cat);
  const hasExactSub = sub && drillSubs.has(sub);

  if (sub && isTrainLikeRole(role) && !loose) {
    return !!hasExactSub;
  }
  if (sub) {
    if (hasExactSub) return true;
    if (parentOk && hasCat) return true;
    return false;
  }
  // Category-level request: any drill tagged with the category or one of its subs.
  return hasCat;
}

export function libraryHasTaggedDrill(library, request, { role, ageCat, ageYears, playersFit } = {}) {
  const drills = library?.drills || library || [];
  return drills.some((d) => {
    if (!drillMatchesTaxonomy(d, request, { role: role || 'train' })) return false;
    if (typeof playersFit === 'function' && !playersFit(d)) return false;
    return true;
  });
}

export function topicGapMessage(request, { siblings = [] } = {}) {
  const langHe = taxonomyLabel(request.taxonomySubCategory || request.taxonomyCategory, 'he')
    || 'הנושא המבוקש';
  const langEn = taxonomyLabel(request.taxonomySubCategory || request.taxonomyCategory, 'en')
    || 'the requested topic';
  const sibHe = siblings.map((c) => c.label?.he).filter(Boolean).slice(0, 4);
  const sibEn = siblings.map((c) => c.label?.en).filter(Boolean).slice(0, 4);
  const he = sibHe.length
    ? `אין בספרייה תרגיל מתאים ל«${langHe}» לגיל ולמספר השחקנים האלה. אפשר לבחור נושא קרוב שיש לו תוכן: ${sibHe.join(', ')}.`
    : `אין בספרייה תרגיל מתאים ל«${langHe}» לגיל ולמספר השחקנים האלה. צריך שהמומחה יוסיף תוכן לנושא הזה — לא בונה אימון בנושא אחר במקומו.`;
  const en = sibEn.length
    ? `The library has no suitable drill for “${langEn}” at this age and player count. You can pick a nearby topic that does have content: ${sibEn.join(', ')}.`
    : `The library has no suitable drill for “${langEn}” at this age and player count. The professor needs to add content for this topic — a session on a different topic will not be substituted.`;
  return { he, en };
}

export function parentContentNote(request, usedSubs) {
  const want = taxonomyLabel(request.taxonomySubCategory, 'he') || 'הנושא המשני';
  const have = (usedSubs || []).map((id) => taxonomyLabel(id, 'he')).filter(Boolean);
  const he = have.length
    ? `אין עדיין תרגיל ייעודי ל«${want}». האימון נבנה מתוך אותו נושא, על: ${have.join(', ')}.`
    : `אין עדיין תרגיל ייעודי ל«${want}». האימון נבנה ברמת הנושא הראשי.`;
  const enWant = taxonomyLabel(request.taxonomySubCategory, 'en') || 'the sub-topic';
  const haveEn = (usedSubs || []).map((id) => taxonomyLabel(id, 'en')).filter(Boolean);
  const en = haveEn.length
    ? `There is not yet a dedicated drill for “${enWant}”. The session stays on the same topic, using: ${haveEn.join(', ')}.`
    : `There is not yet a dedicated drill for “${enWant}”. The session is built at the parent-topic level.`;
  return { he, en };
}
