/**
 * Shared glossary helpers for apply-glossary and lint:glossary.
 * Source of terms: /workspace/team-handoff/hebrew-glossary.json (v1.2).
 *
 * titlesOnly forms are flagged/replaced only in name, title, and topic/principle labels
 * (not diagram labels, not synonyms).
 *
 * Matcher input is excluded by an explicit field-type allowlist (MATCHER_INPUT_KEYS):
 * aliases, synonyms, patterns, keywords, match, regex, tokens, terms, parserRules, reason.
 * Whole files in PARSER_JSON / PARSER_JS are also outside the lint corpus (parser-lexicon
 * and parser JS, including regex literals). Coaches may still type the old forms
 * («לחיצה» in parserRules, «הגנת מנוחה» in synonyms/terms) and get a match.
 *
 * keepEnglish: the preferred term is the English string in `he`, embedded as-is in Hebrew text
 * (a maqaf ־ after a Hebrew prefix). The UI isolates it with <bdi dir="ltr"> at render time.
 *
 * Deferred ids are skipped by apply and lint. Empty after captain approval 28.11 08:50
 * (rest defence and cut-back enabled). Re-defer by adding an id to DEFERRED_IDS.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const GLOSSARY_PATH = '/workspace/team-handoff/hebrew-glossary.json';
const HEB = /[\u0590-\u05FF]/;

/** One-line switch: add 'rest-defence' or 'cut-back' here to skip them again in apply and lint. */
export const DEFERRED_IDS = [];

export function deferredEntries(glossary) {
  const doc = glossary || loadGlossary();
  return (doc.terms || []).filter((term) => DEFERRED_IDS.includes(term.id)).map((term) => ({
    id: term.id,
    label: term.he || term.id,
    patterns: (term.banned || []).map((b) => new RegExp(b.pattern, 'g')).filter((rx) => rx.source),
  }));
}

/** @deprecated use DEFERRED_IDS; kept as a live view for lint output */
export const DEFERRED = deferredEntries();

export const PRODUCT_JSON = [
  { area: 'library-live', file: 'data/session_framework.pinned.json' },
  { area: 'library-shown', file: 'data/drills.json' },
  { area: 'library-templates', file: 'data/session-templates.json' },
  { area: 'overlays', file: 'data/hidden-overlays.json' },
  { area: 'ui-i18n', file: 'i18n/he.json' },
  { area: 'ui-taxonomy', file: 'data/taxonomy-index.json' },
  { area: 'ui-vocab', file: 'data/vocabulary.json' },
  { area: 'ui-principles', file: 'data/game-principles.json' },
  { area: 'ui-overrides', file: 'data/hebrew-ui-overrides.json' },
  { area: 'ui-formats', file: 'data/session-formats.json' },
];

export const BATCH_JSON = [
  { area: 'batch-he', file: '/workspace/team-handoff/batch-v27-he.json', abs: true },
  { area: 'batch-merged', file: '/workspace/team-handoff/batch-v27-merged.json', abs: true },
];

/** Matching input, not display — do not apply or lint. */
export const PARSER_JSON = ['data/parser-lexicon.json'];
export const PARSER_JS = ['js/ages.js', 'js/parse-numbers.js', 'js/parser.js'];

/**
 * Field-type allowlist for matcher input (not display). apply-glossary and lint:glossary
 * skip any string under one of these keys so old stems stay available for coaches who
 * still type them. lint:glossary reports how many banned-form hits this rule covers,
 * and does not fail on them.
 */
export const MATCHER_INPUT_KEYS = [
  'aliases', 'synonyms', 'patterns', 'keywords', 'match', 'regex',
  'tokens', 'terms', 'parserRules', 'reason',
];
const SKIP_KEY = new RegExp(`^(${MATCHER_INPUT_KEYS.join('|')})$`, 'i');

const FEM_ADJ = {
  קרובה: 'קרוב',
  עיוורת: 'עיוור',
  חדשה: 'חדש',
  קומפקטית: 'קומפקטי',
  מאורגנת: 'מאורגן',
  נשברת: 'נשבר',
  המיידית: 'המיידי',
  מיידית: 'מיידי',
  עליונה: 'עליון',
  אמצעית: 'אמצעי',
  מאוחרת: 'מאוחר',
  בינונית: 'בינוני',
};
const FEM_LOOKS = /(?:ית|ות|ה|ת)$/;

export function loadGlossary(path = GLOSSARY_PATH) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function loadBanned(glossary = loadGlossary()) {
  const items = [];
  const seen = new Set();
  for (const t of glossary.terms || []) {
    for (const b of t.banned || []) {
      const form = b.form || '';
      const pattern = b.pattern;
      if (!form || !pattern || seen.has(form)) continue;
      seen.add(form);
      items.push({
        form,
        pattern,
        titlesOnly: !!b.titlesOnly,
        he: t.he,
        id: t.id,
        allowed: t.allowed || [],
        plural: t.plural,
        keepEnglish: !!t.keepEnglish,
        deferred: DEFERRED_IDS.includes(t.id),
      });
    }
  }
  return items;
}

export function isTitleField(path) {
  const p = String(path).toLowerCase();
  if (/(synonym|terms\.he|definition|teamlabel|rolelabel)/.test(p)) return false;
  if (p.includes('diagram') && p.includes('.label')) return false;
  if (/(^|[.\]])(name|title)(\.he)?$/.test(p) || /\.(name|title)\.he$/.test(p)) return true;
  if (/\.label\.he$/.test(p)) return true;
  return false;
}

export function isSkipKey(key) {
  return SKIP_KEY.test(key);
}

/** True when a JSON path sits under a MATCHER_INPUT_KEYS field. */
export function pathIsMatcherInput(p) {
  return String(p).split(/[.\[\]]+/).some((seg) => seg && isSkipKey(seg));
}

export function isDeferredFormHit(form, _text, bannedItem) {
  if (bannedItem?.deferred || (bannedItem?.id && DEFERRED_IDS.includes(bannedItem.id))) return true;
  return DEFERRED_IDS.length > 0 && deferredEntries().some((d) => {
    if (d.id && bannedItem?.id === d.id) return true;
    return d.patterns.some((rx) => { rx.lastIndex = 0; return rx.test(form || ''); });
  });
}

export function deferredPatterns() {
  return DEFERRED.flatMap((d) => d.patterns.map((p) => ({ id: d.id, label: d.label, pattern: p })));
}

export function walkStrings(obj, path, acc, { skipKeys = true } = {}) {
  if (typeof obj === 'string') {
    if (HEB.test(obj)) acc.push({ path, text: obj });
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => walkStrings(v, `${path}[${i}]`, acc, { skipKeys }));
    return;
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (skipKeys && isSkipKey(k)) continue;
      walkStrings(v, path ? `${path}.${k}` : k, acc, { skipKeys });
    }
  }
}

function applyInObject(obj, path, ctx) {
  if (typeof obj === 'string') {
    if (!HEB.test(obj)) return obj;
    const { text, replacements, manual } = applyToString(obj, { path, isTitle: isTitleField(path), ...ctx });
    ctx.replacements.push(...replacements.map((r) => ({ ...r, path, file: ctx.file, area: ctx.area })));
    ctx.manual.push(...manual.map((m) => ({ ...m, path, file: ctx.file, area: ctx.area })));
    return text;
  }
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) obj[i] = applyInObject(obj[i], `${path}[${i}]`, ctx);
    return obj;
  }
  if (obj && typeof obj === 'object') {
    for (const k of Object.keys(obj)) {
      if (isSkipKey(k)) continue;
      obj[k] = applyInObject(obj[k], path ? `${path}.${k}` : k, ctx);
    }
  }
  return obj;
}


/** Prefix + English term: «ו־rest defence», never «וrest» (that would fail lint:hebrew). */
export function embedKeepEnglish(english, prefix = '') {
  return prefix ? `${prefix}־${english}` : english;
}

let _keepEnglishTerms;
export function keepEnglishTerms() {
  if (!_keepEnglishTerms) {
    _keepEnglishTerms = (loadGlossary().terms || []).filter((term) => term.keepEnglish && !DEFERRED_IDS.includes(term.id));
  }
  return _keepEnglishTerms;
}

const PRESS_PREFIX = '(?:ו|ה|ב|כ|ל|מ|ש|כש|וה|וב|ול|ומ|וש|שה|שב|מה|לה|בה|כה|ומה|ושה|וכש|כשה)';

export function applyToString(input, { path = '', isTitle = false } = {}) {
  let s = input;
  const replacements = [];
  const manual = [];
  const record = (form, from, to) => {
    if (from === to) return;
    replacements.push({ form, from, to });
  };

  const swap = (rx, to, form) => {
    s = s.replace(rx, (m) => {
      const next = typeof to === 'function' ? to(m) : to;
      if (next !== m) record(form, m, next);
      return next;
    });
  };

  // Phrase-level (longest first). Safe fixed pairs, including adjective gender.
  swap(/קאונטר[-\s]?פרס\s*\/\s*לחיצה מיידית אחרי איבוד/g, 'לחץ מיידי אחרי איבוד', 'קאונטר-פרס');
  swap(/לחיצה מיידית אחרי איבוד\s*\(\s*קאונטר[-\s]?פרס\s*\)/g, 'לחץ מיידי אחרי איבוד', 'לחיצה מיידית');
  swap(/לחיצה מיידית\s*\(\s*קאונטר[-\s]?פרס\s*\)/g, 'לחץ מיידי', 'לחיצה מיידית');
  if (isTitle) swap(/הרמה\s*\/\s*הגבהה/g, 'הגבהה', 'הרמה');
  swap(/לחיצה מיד אחרי איבוד/g, 'לחץ מיידי אחרי איבוד', 'לחיצה מיד אחרי איבוד');
  swap(/לחיצה מיד /g, 'לחץ מיידי ', 'לחיצה מיד אחרי איבוד');
  swap(/לחיצה מיידית/g, 'לחץ מיידי', 'לחיצה מיידית');
  swap(/לחיצה גבוהה/g, 'לחץ גבוה', 'לחיצה גבוהה');
  swap(/רונדו מעברי(?!ם)/g, 'רונדו מעברים', 'רונדו מעברי');
  swap(/בנייה מהר/g, 'בניית משחק מאחור', 'בנייה מהר');
  swap(/חיפוי/g, 'כיסוי', 'חיפוי');

  if (isTitle) {
    swap(/קאונטר[-\s]?פרס/g, 'לחץ מיידי אחרי איבוד', 'קאונטר-פרס');
    swap(/הגשות/g, 'הגבהות', 'הגשה');
    swap(/הגשה/g, 'הגבהה', 'הגשה');
    swap(/הרמות/g, 'הגבהות', 'הרמה');
    swap(/הרמה/g, 'הגבהה', 'הרמה');
    swap(/זרקות/g, 'זריקות חוץ', 'זרקה');
    swap(/זרקה/g, 'זריקת חוץ', 'זרקה');
  }

  // keepEnglish: replace banned Hebrew with the exact English `he` (v1.2).
  // A attached prefix (ו/כ/…) is joined with a maqaf so Latin is not glued to a Hebrew letter.
  for (const term of keepEnglishTerms()) {
    const en = term.he;
    for (const b of term.banned || []) {
      if (b.titlesOnly && !isTitle) continue;
      if (!b.pattern) continue;
      const rx = new RegExp(`([ובכלמשה])?(?:${b.pattern})`, 'g');
      s = s.replace(rx, (m, prefix) => {
        const to = embedKeepEnglish(en, prefix || '');
        record(b.form, m, to);
        return to;
      });
    }
  }

  // מעברי / מעברית other than רונדו מעברי (already replaced): not a safe one-word swap.
  for (const m of s.matchAll(/מעברי(?:ת)?(?!ם)/g)) {
    if (m[0]) {
      manual.push({
        form: 'מעברי / מעברית',
        banned: m[0],
        sentence: s,
        suggested: 'מעברים',
        reason: 'אין החלפה מכנית בטוחה לתואר «מעברי/מעברית» מחוץ לצירוף «רונדו מעברי».',
      });
    }
  }

  // מגנים → מגינים (spelling; same number and gender). Safe in display text.
  swap(/(?<![י])מגנים/g, 'מגינים', 'מגנים');

  // מאזן / מאזנים: player-role uses need a human rewrite. Do not guess.
  for (const m of s.matchAll(/מאזן(?:ים)?/g)) {
    manual.push({
      form: 'מאזן',
      banned: m[0],
      sentence: s,
      suggested: m[0].includes('ים') ? 'שחקני האיזון' : 'שחקן האיזון',
      reason: '«מאזן» על שחקן אינו מונח המילון (העיקרון הוא «איזון»). אין החלפה מכנית בטוחה ששומרת על התפקיד במשפט.',
    });
  }

  // לחיצה → לחץ, with agreement. If the sentence also has אפשרית agreeing with לחיצה, skip.
  const pressWord = new RegExp(`(${PRESS_PREFIX})?לחיצה`, 'g');
  const femAlt = Object.keys(FEM_ADJ).sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const pressAdj = new RegExp(`((?:${PRESS_PREFIX})?לחיצה)(\\s+)(${femAlt})`, 'g');
  const SAFE_NEXT = new Set(['של','על','או','אחרי','רק','אם','עם','ביחד','ומניעת','בשליש','באמצע','בגובה','בחצי','מחדש','מלפנים','באגף','כגוש','שווה','בטריגר','לכל','לצד','קדימה','מאחור','מכל','בכל','ואז','ועם','ואחרי']);
  if (/לחיצה/.test(s) && /אפשרית/.test(s)) {
    for (const m of s.matchAll(pressWord)) {
      manual.push({
        form: 'לחיצה',
        banned: m[0],
        sentence: s,
        suggested: 'לחץ / שהלחץ המיידי לא אפשרי',
        reason: 'יש התאמת מין נוספת במשפט («אפשרית») שאינה החלפה מכנית מקומית בטוחה.',
      });
    }
  } else {
    s = s.replace(pressAdj, (m, noun, sp, adj) => {
      const pref = noun.slice(0, noun.length - 'לחיצה'.length);
      const to = `${pref}לחץ${sp}${FEM_ADJ[adj]}`;
      record('לחיצה', m, to);
      return to;
    });
    s = s.replace(pressWord, (m, _prefix, offset, whole) => {
      if (!m.endsWith('לחיצה')) return m;
      const after = whole.slice(offset + m.length);
      const wm = after.match(/^\\s*([\u0590-\u05FF]+)/);
      const next = wm ? wm[1] : '';
      const pref = m.slice(0, m.length - 'לחיצה'.length);
      const nounTo = `${pref}לחץ`;
      if (next && FEM_ADJ[next]) {
        // already handled by pressAdj; if still here, leave it (shouldn't happen)
        return m;
      }
      if (!next || SAFE_NEXT.has(next) || !FEM_LOOKS.test(next)) {
        record('לחיצה', m, nounTo);
        return nounTo;
      }
      manual.push({
        form: 'לחיצה',
        banned: m,
        sentence: whole,
        suggested: `${nounTo} + התאמת מין ל«${next}»`,
        reason: `אין מיפוי מכני סגור לתואר/פועל «${next}» אחרי «לחיצה».`,
      });
      return m;
    });
  }

  // Collapse only known exact duplicates created by title swaps. A generic
  // "X / X" regex wrongly ate «מגן / מגן התקפי», «האטה / השהיה», «אחורה/החוצה».
  for (const phrase of ['לחץ מיידי אחרי איבוד', 'לחץ מיידי', 'לחץ', 'הגבהה', 'זריקת חוץ', 'זריקות חוץ', 'בניית משחק מאחור']) {
    const q = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const slash = new RegExp(q + '\\s*/\\s*' + q, 'g');
    s = s.replace(slash, (m) => { record('collapse', m, phrase); return phrase; });
    const paren = new RegExp(q + '\\s*\\(\\s*' + q + '\\s*\\)', 'g');
    s = s.replace(paren, (m) => { record('collapse', m, phrase); return phrase; });
  }

  return { text: s, replacements, manual };
}

export function applyToDocument(doc, { file, area } = {}) {
  const ctx = { file, area, replacements: [], manual: [] };
  applyInObject(doc, file.split('/').pop(), ctx);
  return ctx;
}

export function collectHits(text, path, banned) {
  const hits = [];
  if (!text || !HEB.test(text)) return hits;
  const isTitle = isTitleField(path);
  for (const b of banned) {
    if (b.titlesOnly && !isTitle) continue;
    if (isDeferredFormHit(b.form, text, b)) continue;
    const rx = new RegExp(b.pattern, 'g');
    let m;
    while ((m = rx.exec(text))) {
      const after = text[m.index + m[0].length];
      // «רונדו מעברי» must not flag the approved «רונדו מעברים».
      if (after && /[\u0590-\u05FF]/.test(after)) continue;
      hits.push({
        form: b.form,
        titlesOnly: b.titlesOnly,
        isTitle,
        path,
        span: m[0],
        excerpt: text.length < 220 ? text : `${text.slice(0, 200)}…`,
        sentence: text,
        suggested: b.he,
      });
    }
  }
  return hits;
}

export function absOf(entry) {
  return entry.abs ? entry.file : resolve(ROOT, entry.file);
}

export function gatherProductAndBatches() {
  return [
    ...PRODUCT_JSON.map((e) => ({ ...e, path: absOf(e) })),
    ...BATCH_JSON.map((e) => ({ ...e, path: absOf(e) })),
  ];
}

export function writeJson(file, doc) {
  writeFileSync(file, `${JSON.stringify(doc, null, 2)}\n`);
}
