import { scrubInternalText } from './coach-text.js';
let strings = { he: {}, en: {} };
let lang = 'he';

export async function initI18n() {
  if (globalThis.__I18N__?.he && globalThis.__I18N__?.en) {
    strings = { he: globalThis.__I18N__.he, en: globalThis.__I18N__.en };
  } else {
    const [he, en] = await Promise.all([
      fetch('./i18n/he.json').then((r) => r.json()),
      fetch('./i18n/en.json').then((r) => r.json()),
    ]);
    strings = { he, en };
  }
  try {
    const saved = localStorage.getItem('soccer-trainer-lang');
    if (saved === 'he' || saved === 'en') lang = saved;
  } catch {}
  applyDir();
  return lang;
}

export function t(key, vars = {}) {
  let s = strings[lang]?.[key] ?? strings.en?.[key];
  if (s == null) {
    // never leak raw i18n keys into the UI
    const fallback = {
      'common.langToEn': lang === 'he' ? 'English' : 'English',
      'common.langToHe': lang === 'he' ? 'עברית' : 'עברית',
      'common.lang': lang === 'he' ? 'שפה' : 'Language',
    };
    s = fallback[key] ?? '';
  }
  for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
  return s;
}

export function getLang() { return lang; }

export function setLang(next) {
  lang = next === 'en' ? 'en' : 'he';
  try { localStorage.setItem('soccer-trainer-lang', lang); } catch {}
  applyDir();
  return lang;
}

function applyDir() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
}

const HEBREW_RE = /[\u0590-\u05FF]/;

export function bilingual(obj) {
  if (!obj) return '';
  let out = '';
  if (typeof obj === 'string') {
    if (lang === 'en' && HEBREW_RE.test(obj)) return '';
    out = obj;
  } else if (lang === 'en') out = obj.en || '';
  else out = obj.he || '';
  return scrubInternalText(out);
}
