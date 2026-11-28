/** Age category helpers — Israeli category + UEFA label. */

export function ageFromBirthYear(birthYear, agesDoc, now = new Date()) {
  const seasonYear = agesDoc?.seasonStartYear || now.getFullYear();
  // UEFA calendar formula: U13 in 2026/27 = born 2014 → seasonYear - birthYear + 1
  return seasonYear - Number(birthYear) + 1;
}

export function categoryFromBirthYear(birthYear, ageCategories, now = new Date()) {
  const age = ageFromBirthYear(birthYear, ageCategories, now);
  const lookup = ageCategories.singleYearLookup2026_27 || {};
  const key = String(birthYear);
  const u = lookup[key];
  if (u) {
    const map = {
      U9: 'U9-U10', U10: 'U9-U10',
      U11: 'U11', U12: 'U12',
      U13: 'U13', U14: 'U14',
      U15: 'U15-U16', U16: 'U15-U16',
      U17: 'U17-U19', U18: 'U17-U19', U19: 'U17-U19',
    };
    const token = String(u).match(/^U\d+/i)?.[0];
    if (token === 'U8') return 'U9-U10'; // published with טרום ג' but the product starts at U9
    return map[token] || map[u] || (Number(birthYear) <= 2007 ? 'senior' : 'U9-U10');
  }
  if (Number(birthYear) <= 2007) return 'senior';
  const cats = ageCategories.categories || [];
  const hit = cats.find(
    (c) => age >= c.ageMin && age <= c.ageMax && c.selectableForFormat !== false && c.id !== 'U13-U14' && c.id !== 'U11-U12'
  );
  return hit ? hit.id : (cats[cats.length - 1]?.id || 'senior');
}

export function approxAgeFromCategory(categoryId, ageCategories) {
  const c = (ageCategories.categories || []).find((x) => x.id === categoryId);
  if (!c) {
    const m = String(categoryId || '').match(/(\d+)/);
    return m ? Number(m[1]) : 13;
  }
  // For multi-year bands prefer ageMax only when single-year ids exist separately
  if (c.ageMin === c.ageMax) return c.ageMin;
  return c.ageMin;
}

/** Selectable age chips for wizard (excludes grouping-only bands). */
export function selectableAgeCategories(ageCategories) {
  return (ageCategories.categories || []).filter((c) => c.selectableForFormat !== false && c.id !== 'U11-U12' && c.id !== 'U13-U14');
}

/** Ball size from category / exact age. Product: size 4 through U13, size 5 from U14. */
export function ballSizeForRequest(request, ageCategories) {
  const policy = ageCategories.ballSizeProductPolicy || {};
  const size4Through = policy.size4ThroughAge ?? 13;
  const size5From = policy.size5FromAge ?? 14;
  let age = request.ageYears;
  if (age == null && request.birthYear) age = ageFromBirthYear(request.birthYear, ageCategories);
  const id = request.ageCategory || request.ageGroup;
  const c = (ageCategories.categories || []).find((x) => x.id === id);
  if (age == null && c) age = c.ageMin === c.ageMax ? c.ageMin : c.ageMin;
  if (c?.ballSize?.size != null) return { size: c.ballSize.size, source: c.ballSize.sourceStatus || 'category' };
  if (c?.ballSize?.byExactAge && age != null && c.ballSize.byExactAge[String(age)] != null) {
    return { size: c.ballSize.byExactAge[String(age)], source: 'byExactAge' };
  }
  if (age != null) {
    if (age <= size4Through) return { size: 4, source: 'product-policy' };
    if (age >= size5From) return { size: 5, source: 'product-policy' };
  }
  return { size: 4, source: 'default' };
}

/**
 * Display: IFA league name + UEFA U-label.
 * Bug source previously: always using ifaLayers[0] on multi-year bands (U15–U16 / U17–U19 / U9–U10),
 * which pinned every year in the band to the youngest layer (e.g. 2011 → נערים ג' instead of נערים ב').
 * Now: pick the layer whose birthYear matches; if no birthYear, use the static israeli map (no shifted letter).
 */
export function formatAgeLabel(categoryId, ageCategories, lang = 'he', birthYear = null) {
  const c = (ageCategories.categories || []).find((x) => x.id === categoryId);
  if (!c) return String(categoryId || '');
  const uefa = c.uefaLabel || c.label?.en || categoryId;
  const layers = c.ifaLayers || [];
  let ifaName = null;
  if (birthYear != null && layers.length) {
    const hit = layers.find((L) => Number(L.birthYear) === Number(birthYear));
    if (hit) ifaName = hit.ifaName;
  } else if (layers.length === 1 && layers[0].birthYear != null) {
    // Single-year category (U11/U12/U13/U14): safe to use the only layer
    ifaName = layers[0].ifaName;
  }
  const israeli = {
    'U9-U10': { he: 'ילדים · U9–U10', en: 'Kids · U9–U10' },
    'U11': { he: "טרום א' · U11", en: 'U11' },
    'U12': { he: "ילדים ג' · U12", en: 'U12' },
    'U11-U12': { he: 'ילדים · U11–U12', en: 'Kids · U11–U12' },
    'U13': { he: "ילדים ב' · U13", en: 'U13' },
    'U14': { he: "ילדים א' · U14", en: 'U14' },
    'U15-U16': { he: 'נערים · U15–U16', en: 'Youth · U15–U16' },
    'U17-U19': { he: 'נוער · U17–U19', en: 'Youth · U17–U19' },
    'senior': { he: 'בוגרים', en: 'Seniors' },
  };
  const ifaEn = {
    "ילדים טרום ג'": 'Trom Gimel', "ילדים טרום ב'": 'Trom Bet', "ילדים טרום א'": 'Trom Alef',
    "ילדים ג'": 'Yeladim Gimel', "ילדים ב'": 'Yeladim Bet', "ילדים א'": 'Yeladim Alef',
    "נערים ג'": 'Nearim Gimel', "נערים ב'": 'Nearim Bet', "נערים א'": 'Nearim Alef',
    'נוער': 'Noar', 'בוגרים': 'Seniors',
  };
  // One source of truth for IFA name → U (data/ifa-age-groups.json): a name the parser maps to ANOTHER product
  // category (e.g. a captain override) is never shown as the label of this category.
  const groups = ageCategories.ifaAgeGroups?.groups || [];
  const nameElsewhere = (name) => {
    const g = groups.find((x) => foldAgeMarks(x.ifaName) === foldAgeMarks(name));
    return !!(g && g.productCategory && g.productCategory !== categoryId);
  };
  if (ifaName && nameElsewhere(ifaName)) ifaName = null;
  if (!ifaName && israeli[categoryId] && lang === 'he') {
    const m = israeli[categoryId].he.match(/^(.+?) · /);
    if (m && nameElsewhere(m[1])) return categoryId;
  }
  if (ifaName) {
    if (lang === 'he') {
      // Never append an English label (e.g. "Senior") to a Hebrew IFA name.
      const uTag = categoryId && categoryId !== 'senior' ? ` · ${categoryId}` : '';
      return `${ifaName}${uTag}`;
    }
    const enIfa = ifaEn[ifaName] || ifaEn[ifaName.replace(/[׳’]/g, "'")] || '';
    return enIfa ? `${enIfa} · ${c.label?.en || categoryId}` : (c.label?.en || categoryId);
  }
  if (israeli[categoryId]) return israeli[categoryId][lang] || (lang === 'he' ? israeli[categoryId].he : israeli[categoryId].en);
  const base = c.label?.[lang] || (lang === 'he' ? c.label?.he : c.label?.en) || categoryId;
  return `${base} · ${uefa}`;
}

/** Allowed SSG / game sizes for an age (years). Default is first in list (7v7 for U9–U10, 9v9 for U11–U12). */
export function allowedGameSizes(ageYears, rules) {
  const ssg = rules?.ssgByAge || {};
  const age = Number(ageYears);
  if (age <= 10) return ssg['9-10'] || ['7v7', '5v5'];
  if (age <= 12) return ssg['11-12'] || ['9v9', '7v7'];
  if (age === 13) return ssg['13'] || ssg['13+'] || ['9v9', '11v11', 'phase-of-play'];
  return ssg['13+'] || ssg['14+'] || ssg['13'] || ['11v11', '9v9', 'phase-of-play'];
}

export function defaultGameSize(ageYears, rules) {
  // First entry in ssgByAge list from config is the default (file order wins).
  const allowed = allowedGameSizes(ageYears, rules);
  if (allowed?.length) return allowed[0];
  const d = rules?.ssgDefaultByAge || {};
  const age = Number(ageYears);
  if (age <= 10) return d['9-10'] || '7v7';
  if (age <= 12) return d['11-12'] || '9v9';
  return d['13+'] || d['13'] || '11v11';
}

const HIGH_TOUCH_RE = /1v1|1-v-1|\b1\s*v(?:s)?\s*1\b|dribbl|ball[\s-]?master|more touches|high[\s-]?touch|כדרור|שליטה(?:\s*ב)?(?:ה)?כדור|1\s*נגד\s*1|מאסטרי/;

function blobFrom(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return [value.he, value.en, value.id, value.label].filter(Boolean).map(blobFrom).join(' ');
  return String(value);
}

/** 1v1 / dribbling / ball mastery objectives call for a smaller, high-touch shape. */
export function prefersHighTouchSsg(request = {}) {
  const blob = [
    request.theme,
    request.principle,
    request.subPrinciple,
    request.objective,
    request.topic,
    request.freeText,
    request.text,
  ].map(blobFrom).join(' ').toLowerCase();
  return HIGH_TOUCH_RE.test(blob);
}

export const SSG_SHAPE_NOTES = {
  numbers: {
    reason: 'numbers',
    he: 'נבחר 5 נגד 5 כי אין מספיק שחקני שדה ל־7 נגד 7.',
    en: '5v5 was chosen because there are not enough outfield players for 7v7.',
  },
  touches: {
    reason: 'touches',
    he: 'נבחר 5 נגד 5 כדי שיהיו יותר נגיעות בכדור — מתאים ל־1 נגד 1, כדרור ושליטה בכדור.',
    en: '5v5 was chosen so players get more touches — it fits 1v1, dribbling and ball mastery.',
  },
};

/**
 * U9–U10 default 7v7 (FA league logic). Auto-select 5v5 when there are not
 * enough outfield players for 7v7, or the objective needs more touches.
 * An explicit coach chip (gameSizeExplicit) for 7v7 is honoured unless numbers are too low.
 */
export function resolveYouthSsg(request = {}, ageYears, rules) {
  const age = Number(ageYears);
  const allowed = allowedGameSizes(age, rules);
  const def = defaultGameSize(age, rules);
  const requested = request.gameSize || request.ssgFormat;
  if (age > 10) {
    return { gameSize: requested && allowed.includes(requested) ? requested : def, note: null };
  }
  const n = Number(request.players || 0);
  const min7 = Number(rules?.ssgSizeRequirements?.['7v7']?.minOutfieldPlayers ?? 12);
  const notEnough = n > 0 && n < min7;
  const highTouch = prefersHighTouchSsg(request);
  const explicit = request.gameSizeExplicit === true;

  if (notEnough && allowed.includes('5v5')) {
    return { gameSize: '5v5', note: SSG_SHAPE_NOTES.numbers };
  }
  if (highTouch && allowed.includes('5v5') && !(explicit && requested === '7v7')) {
    return { gameSize: '5v5', note: SSG_SHAPE_NOTES.touches };
  }
  if (requested && allowed.includes(requested)) {
    return { gameSize: requested, note: null };
  }
  return { gameSize: def || '7v7', note: null };
}


/** IFA Hebrew name + U-label for a birth year in season 2026/27 (product mapping). */
export function ifaLabelForBirthYear(birthYear, ageCategories, lang = 'he') {
  const y = Number(birthYear);
  const lookup = ageCategories?.singleYearLookup2026_27 || {};
  const u = lookup[String(y)] || (y <= 2007 ? 'senior' : null);
  // Expected IFA names for 2026/27 (פרסום 630) — assert against data layers
  const expectedHe = {
    2018: "ילדים טרום ג'",
    2017: "ילדים טרום ב'",
    2016: "ילדים טרום א'",
    2015: "ילדים ג'",
    2014: "ילדים ב'",
    2013: "ילדים א'",
    2012: "נערים ג'",
    2011: "נערים ב'",
    2010: "נערים א'",
    2009: 'נוער',
    2008: 'נוער',
  };
  const catId = categoryFromBirthYear(y, ageCategories);
  const label = formatAgeLabel(catId, ageCategories, lang, y);
  return {
    birthYear: y,
    uLabel: typeof u === 'string' ? u.split(' ')[0] : u,
    categoryId: catId,
    label,
    expectedIfaHe: y <= 2007 ? 'בוגרים' : expectedHe[y] || null,
  };
}

/** Fold geresh / quotes so «טרום א'», «טרום א׳» and «טרום א» match. */
export function foldAgeMarks(s) {
  return String(s || '')
    .replace(/[׳’'"`״]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Parse an IFA league name (טרום/ילדים/נערים/נוער/בוגרים, with or without geresh)
 * or a birth-year phrase («ילידי 2014»). Aliases live in data/ifa-age-groups.json;
 * birth years and product categories follow age-categories.json (do not fork).
 */
/** Hebrew letter numerals used for IFA letters and school grades (א=1 … יב=12). */
const HE_LETTER_NUM = { 'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'יא': 11, 'יב': 12 };
const SPELLED_LETTER = { 'אלף': 'א', 'בית': 'ב', 'גימל': 'ג', 'גימל׳': 'ג' };

/**
 * General spelling rules for IFA names (no phrase list): construct forms (ילדי/נערי → ילדים/נערים), plural טרומים → טרום,
 * «טרום ילדים ג» ≡ «ילדים טרום ג», spelled-out letters (אלף/בית/גימל → א/ב/ג) after an IFA word, a hyphen or
 * «קבוצת גיל» between the word and the letter. Input is already folded (foldAgeMarks).
 */
export function normalizeIfaText(folded) {
  let t = String(folded || '');
  t = t.replace(/(^|[^\u0590-\u05FF])(ילדי|נערי)(?=\s)/g, (m, p, w) => `${p}${w}ם`);
  t = t.replace(/טרומים/g, 'טרום');
  t = t.replace(/טרום\s+ילדים(?=\s)/g, 'ילדים טרום');
  t = t.replace(/(ילדים|נערים|טרום)\s*[-–־]?\s*(?:קבוצת\s+גיל\s+|קבוצת\s+|כיתה\s+)?(אלף|בית|גימל)(?![\u0590-\u05FF])/g, (m, w, l) => `${w} ${SPELLED_LETTER[l]}`);
  t = t.replace(/(ילדים|נערים|טרום)\s*[-–־]\s*(?=[אבג](?![\u0590-\u05FF]))/g, '$1 ');
  t = t.replace(/(ילדים|נערים|טרום)\s+(?:קבוצת\s+גיל|קבוצת)\s+(?=[אבג](?![\u0590-\u05FF]))/g, '$1 ');
  return t;
}

/** School grade → age: «כיתה ג׳» (grade 3) = born 2018 in 2026/27 = U9; a range («כיתות ג-ד») uses its younger end. */
export function parseSchoolGradePhrase(text, ageCategories = {}) {
  const folded = foldAgeMarks(text);
  const m = folded.match(/(?:^|[^\u0590-\u05FF])(?:כיתה|כיתות|בכיתה|מכיתה)\s*(יא|יב|[א-י]|\d{1,2})(?![\u0590-\u05FF])/);
  if (!m) return null;
  const g = /^\d+$/.test(m[1]) ? Number(m[1]) : HE_LETTER_NUM[m[1]];
  if (!g || g < 1 || g > 12) return null;
  const age = Math.min(PRODUCT_U_MAX, Math.max(PRODUCT_U_MIN, g + 6));
  const seasonYear = ageCategories?.seasonStartYear || 2026;
  const ageCategory = uToProductCategory(age);
  return { ageCategory, ageGroup: ageCategory, u: age, ageYears: age, birthYear: seasonYear - age + 1, fromSchoolGrade: true };
}

export function parseIfaAgePhrase(text, ageCategories = {}) {
  const raw = String(text || '');
  if (!raw) return null;
  const folded = normalizeIfaText(foldAgeMarks(raw));
  const groups = ageCategories.ifaAgeGroups?.groups || ageCategories.ifaAgeGroups || [];

  const scored = [];
  for (const g of groups) {
    const names = [g.ifaName, ...(g.aliases || [])].filter(Boolean);
    for (const name of names) {
      const n = foldAgeMarks(name);
      if (!n) continue;
      // Word-bounded: «ילדים ב» must not match inside «9 ילדים בטרום א׳»; one bound prefix (ל/ב/ה/ו/ש/מ/כ) allowed.
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = /[\u0590-\u05FF]/.test(n)
        ? new RegExp(`(?:^|[^\u0590-\u05FF]|(?:^|[^\u0590-\u05FF])[לבהושמכ])${esc}(?![\u0590-\u05FF])`)
        : new RegExp(`(?<![a-z])${esc}(?![a-z])`, 'i');
      if (re.test(folded)) scored.push({ g, n, len: n.length });
    }
  }
  scored.sort((a, b) => b.len - a.len);
  if (scored.length) {
    const g = scored[0].g;
    const out = {
      ageCategory: g.productCategory || g.u,
      ageGroup: g.productCategory || g.u,
      u: g.u,
      ifaName: g.ifaName,
    };
    if (g.birthYear) out.birthYear = g.birthYear;
    return out;
  }

  const grade = parseSchoolGradePhrase(raw, ageCategories);
  if (grade) return grade;

  const by = raw.match(/(?:יליד(?:י|ים)?|נולד(?:ו)?(?:\s+ב)?|born(?:\s+(?:in|year))?|שנתון)\s*(20\d{2})/i)
    || raw.match(/\b(20\d{2})\b/);
  if (by) {
    const year = Number(by[1]);
    const seasonYear = ageCategories.seasonStartYear || 2026;
    if (year >= 1990 && year < seasonYear) {
      const ageCategory = categoryFromBirthYear(year, ageCategories);
      return { ageCategory, ageGroup: ageCategory, birthYear: year, fromBirthYear: true };
    }
  }
  return null;
}


const PRODUCT_U_MIN = 9;
const PRODUCT_U_MAX = 19;

export function uToProductCategory(u) {
  const n = Number(u);
  if (n <= 8) return 'U9-U10';
  if (n <= 10) return 'U9-U10';
  if (n === 11) return 'U11';
  if (n === 12) return 'U12';
  if (n === 13) return 'U13';
  if (n === 14) return 'U14';
  if (n <= 16) return 'U15-U16';
  if (n <= 19) return 'U17-U19';
  return 'senior';
}

/**
 * A range like U8/U9 or U10-U11 resolves to the youngest age inside the product range (U9–U19).
 * U8 (alone or as the young end of a range) clamps to U9, with an explanation.
 */
export function parseAgeRangePhrase(text, ageCategories = {}) {
  const raw = String(text || '');
  if (!raw) return null;
  const rangeRe = /\bu\s*-?\s*(\d{1,2})\s*(?:[/–—-]|to|or|או)\s*u?\s*-?\s*(\d{1,2})\b/gi;
  const nums = [];
  let m;
  let rangeFound = false;
  while ((m = rangeRe.exec(raw))) {
    nums.push(Number(m[1]), Number(m[2]));
    rangeFound = true;
  }
  // Also catch a lone U8 so we can explain the clamp.
  const singles = [];
  const singleRe = /\bu\s*-?\s*(\d{1,2})\b/gi;
  while ((m = singleRe.exec(raw))) singles.push(Number(m[1]));

  if (!rangeFound && !(singles.length === 1 && singles[0] < PRODUCT_U_MIN)) return null;
  const all = rangeFound ? nums : singles;
  const unique = [...new Set(all)].sort((a, b) => a - b);
  const inProduct = unique.filter((u) => u >= PRODUCT_U_MIN && u <= PRODUCT_U_MAX);
  const anyBelow = unique.some((u) => u < PRODUCT_U_MIN);
  const target = inProduct.length ? inProduct[0] : PRODUCT_U_MIN;
  const cat = uToProductCategory(target);
  const seasonYear = ageCategories?.seasonStartYear || 2026;
  const out = {
    ageCategory: cat,
    ageGroup: cat,
    u: target,
    ageYears: target,
    birthYear: seasonYear - target + 1,
  };
  if (anyBelow || (!inProduct.length && unique.length)) {
    const from = `U${Math.min(...unique)}`;
    out.clampedFrom = from;
    out.clampNote = {
      he: `${from} מחוץ לטווח המוצר (U9 ומעלה), לכן האימון מכוון ל־U9.`,
      en: `${from} is outside the product range (U9 and up), so the session is set to U9.`,
    };
  }
  return out;
}

/**
 * Ages written in years («בני 12», «בגיל 15», «גילאי 10-11», «12 שנים», «ילדים בני 17», «בן 9», "age 12", "aged 12",
 * "12-year-olds", "12 years old").
 * RULE (season 2026/27, IFA birth-year system): «בני N» = the players who turn N during the season = born in
 * (seasonStartYear + 1 − N) = the U-N group (IFA: U-N = born on or after 1.1.(seasonStartYear − N + 1)).
 * So «בני 12» → U12 (born 2015), «בני 15» → U15 (born 2012), «בני 17» → U17 (born 2010). A range → the youngest year.
 * Below U9 clamps to U9 with a note; 20 and over → בוגרים. Returns null when no age-in-years phrase is present.
 */
/**
 * "Under N" in any form → the U-N group (same rule as «בני N»): "under 12", "under 12s", "under-12s", "U12", "U-12",
 * "U 12", "u12s", «U12», «עד גיל 12», «עד בני 12», «מתחת ל-12», «מתחת לגיל 12», «קטנים מ-12», «צעירים מגיל 12».
 * Below U9 clamps to U9 with a note; 20 and over → בוגרים. Returns null when absent.
 */
export function parseUnderAgePhrase(text, ageCategories = {}) {
  const raw = String(text || '');
  if (!raw) return null;
  const NOT_AGE = '(?!\\d|\\s*(?:דק|דקות|שחקנ|ילד|נגד|על|min|minutes?|mins|players?|kids|v\\b|vs\\b|x\\b|×))';
  const res = [
    new RegExp(`(?<![a-z0-9])(?:under|u)\\s*[-–—_]?\\s*(\\d{1,2})(?:['’]?s)?${NOT_AGE}`, 'i'),
    new RegExp(`(?<![\\u0590-\\u05FF])(?:עד\\s+(?:גיל|בני|בנות)|מתחת\\s+ל(?:גיל)?|קטנים\\s+מ(?:גיל)?|צעירים\\s+מ(?:גיל)?|פחות\\s+מ(?:גיל)?)\\s*[-־]?\\s*(\\d{1,2})${NOT_AGE}`, 'u'),
  ];
  let m = null;
  for (const re of res) { m = raw.match(re); if (m) break; }
  if (!m) return null;
  const n = Number(m[1]);
  if (!(n >= 5 && n <= 45)) return null;
  return ageFromU(n, ageCategories, 'under-N');
}

function ageFromU(years, ageCategories, rule) {
  const seasonYear = ageCategories?.seasonStartYear || 2026;
  const target = Math.max(PRODUCT_U_MIN, years);
  const cat = uToProductCategory(target);
  const out = { ageCategory: cat, ageGroup: cat, u: target, ageYears: Math.min(target, 20), birthYear: seasonYear - Math.min(target, 20) + 1, ageYearsRule: rule };
  if (years < PRODUCT_U_MIN) {
    out.clampedFrom = `U${years}`;
    out.clampNote = {
      he: `U${years} מחוץ לטווח המוצר (U9 ומעלה), לכן האימון מכוון ל־U9.`,
      en: `U${years} is outside the product range (U9 and up), so the session is set to U9.`,
    };
  }
  return out;
}

export function parseAgeYearsPhrase(text, ageCategories = {}) {
  const raw = String(text || '');
  if (!raw) return null;
  const NUM = '(\\d{1,2})(?:\\s*(?:[-–—]|עד|to|or|או|/)\\s*(\\d{1,2}))?';
  const res = [
    // «בין 9 ל-10», «בין גיל 9 לגיל 10» (not «בין 12 ל-14 שחקנים / דקות»)
    new RegExp(`(?<![\\u0590-\\u05FF])(?:ו)?בין\\s*(?:(?:ה)?(?:גיל|גילאי|בני)\\s*)?(\\d{1,2})\\s*(?:ל|עד)[-־]?\\s*(?:(?:גיל|בני)\\s*)?(\\d{1,2})(?!\\d|\\s*(?:דק|דקות|שחקנ|ילד|נגד|על|שוער))`, 'u'),
    // one bound prefix allowed: «לבני 9-10», «הבני», «מגיל»
    new RegExp(`(?<![\\u0590-\\u05FF])(?:ו|ש)?(?:ל|ה|מ|כ)?(?:בני|בנות|בן|בת|בגיל|לגיל|גיל|גילאי|בגילאי|לגילאי|גילאים)\\s*(?:ה[-־]?)?${NUM}(?!\\d|\\s*(?:דק|דקות|שחקנ|ילד|נגד|על))`, 'u'),
    new RegExp(`(?<![\\d+])${NUM}\\s*שנים(?![\\u0590-\\u05FF])`, 'u'),
    new RegExp(`\\bage[sd]?\\s*(?:of\\s*)?${NUM}\\b`, 'i'),
    new RegExp(`\\b${NUM}\\s*[-\\s]?(?:year|yr)s?[-\\s]?olds?\\b`, 'i'),
    new RegExp(`\\b${NUM}\\s*(?:years?|yrs?)\\s+old\\b`, 'i'),
  ];
  let m = null;
  for (const re of res) { m = raw.match(re); if (m) break; }
  if (!m) return null;
  const a = Number(m[1]); const b = m[2] != null ? Number(m[2]) : a;
  if (!(a >= 5 && a <= 45) || !(b >= 5 && b <= 45)) return null;
  const years = Math.min(a, b);
  const seasonYear = ageCategories?.seasonStartYear || 2026;
  const target = Math.max(PRODUCT_U_MIN, years);
  const cat = uToProductCategory(target);
  const out = { ageCategory: cat, ageGroup: cat, u: target, ageYears: Math.min(target, 20), birthYear: seasonYear - target + 1, ageYearsRule: 'turns-N-in-season' };
  if (years < PRODUCT_U_MIN) {
    out.clampedFrom = `U${years}`;
    out.clampNote = {
      he: `בני ${years} מחוץ לטווח המוצר (U9 ומעלה), לכן האימון מכוון ל־U9.`,
      en: `${years}-year-olds are outside the product range (U9 and up), so the session is set to U9.`,
    };
  }
  return out;
}

export { PRODUCT_U_MIN, PRODUCT_U_MAX };
