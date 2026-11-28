/**
 * Hebrew text sources for lint:hebrew.
 *   uiStrings()      — i18n/he.json values, Hebrew string literals in js/*.js and index.html (regex literals and
 *                      comments skipped), Hebrew display strings in the app's own data/*.json config files.
 *   libraryStrings() — the professor's library (data/session_framework.pinned.json): drill and template-block
 *                      name · essence · instructions (description/organisation/flow/howItWorks/procedure) · coaching points.
 * Parser vocabulary (ages.js, parse-numbers.js, parser.js, data/vocabulary.json, data/parser-lexicon.json) is input
 * matching, not display text: it is skipped (it has to keep the misspellings coaches type).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const HEB = /[\u0590-\u05FF]/;
export const PARSER_FILES = ['js/ages.js', 'js/parse-numbers.js', 'js/parser.js'];
export const UI_DATA_FILES = ['data/age-categories.json', 'data/game-principles.json', 'data/ifa-age-groups.json', 'data/rules-config.json', 'data/session-formats.json', 'data/defaults.json', 'data/config.json', 'data/hidden-drills.json'];

export function jsLiterals(file) {
  const src = readFileSync(`${ROOT}/${file}`, 'utf8');
  const out = [];
  let i = 0; let line = 1; let prevSig = '';
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const j = src.indexOf('*/', i + 2); for (let k = i; k < j; k++) if (src[k] === '\n') line++; i = j + 2; continue; }
    if (c === '<' && src.startsWith('<!--', i)) { const j = src.indexOf('-->', i); for (let k = i; k < j; k++) if (src[k] === '\n') line++; i = j + 3; continue; }
    if (c === '/' && /[=(,:;!&|?{}\[\n]|return$|^$/.test(prevSig)) {
      i++; let inCls = false;
      while (i < n) { const d = src[i]; if (d === '\\') { i += 2; continue; } if (d === '[') inCls = true; else if (d === ']') inCls = false; else if (d === '/' && !inCls) break; else if (d === '\n') break; i++; }
      i++; while (/[a-z]/.test(src[i])) i++; prevSig = 'x'; continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const q = c; let j = i + 1; let s = ''; const startLine = line;
      while (j < n && src[j] !== q) { if (src[j] === '\\') { s += src[j + 1]; j += 2; continue; } if (src[j] === '\n') line++; s += src[j]; j++; }
      if (HEB.test(s)) out.push({ where: `${file}:${startLine}`, text: s, template: q === '`' });
      i = j + 1; prevSig = 'x'; continue;
    }
    if (!/\s/.test(c)) prevSig = /[A-Za-z0-9_$)\]]/.test(c) ? (src.slice(Math.max(0, i - 6), i + 1).endsWith('return') ? 'return' : 'x') : c;
    i++;
  }
  return out;
}

function walkJson(v, path, out, file, skipKey) {
  if (typeof v === 'string') { if (HEB.test(v)) out.push({ where: `${file}:${path}`, text: v }); return; }
  if (Array.isArray(v)) { v.forEach((x, i) => walkJson(x, `${path}[${i}]`, out, file, skipKey)); return; }
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (skipKey(k)) continue; walkJson(x, path ? `${path}.${k}` : k, out, file, skipKey); }
}

export function uiStrings() {
  const out = [];
  const he = JSON.parse(readFileSync(`${ROOT}/i18n/he.json`, 'utf8'));
  for (const [k, v] of Object.entries(he)) if (typeof v === 'string' && HEB.test(v)) out.push({ where: `i18n/he.json:${k}`, text: v, kind: 'i18n' });
  const js = readdirSync(`${ROOT}/js`).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`).filter((f) => !PARSER_FILES.includes(f));
  for (const f of [...js, 'index.html']) for (const s of jsLiterals(f)) out.push({ ...s, kind: 'js' });
  // synonyms/aliases/patterns in data config are matching input, not display
  const skip = (k) => /^(_|aliases|synonyms|patterns|keywords|match|regex|tokens)|source|citation|verdict|note$/i.test(k);
  for (const f of UI_DATA_FILES) {
    let doc; try { doc = JSON.parse(readFileSync(`${ROOT}/${f}`, 'utf8')); } catch { continue; }
    const o = []; walkJson(doc, '', o, f, skip); for (const s of o) out.push({ ...s, kind: 'data' });
  }
  return out;
}

const LIB_FIELDS = ['name', 'essence', 'description', 'organisation', 'flow', 'howItWorks', 'procedure', 'coachingPoints'];
export function libraryStrings(file = `${ROOT}/data/session_framework.pinned.json`) {
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const out = [];
  const take = (owner, obj) => {
    for (const f of LIB_FIELDS) {
      const v = obj?.[f]; const he = v && typeof v === 'object' ? v.he : (typeof v === 'string' ? v : null);
      if (Array.isArray(he)) he.forEach((s, i) => typeof s === 'string' && out.push({ where: `${owner}.${f}[${i}]`, id: owner, field: f, text: s }));
      else if (typeof he === 'string' && he.trim()) out.push({ where: `${owner}.${f}`, id: owner, field: f, text: he });
    }
  };
  for (const d of doc.drills || []) take(d.id, d);
  for (const t of doc.sessionTemplates || []) for (const b of t.blocks || t.parts || []) take(`${t.id}/${b.id}`, b);
  return { doc, out };
}
