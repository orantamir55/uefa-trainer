#!/usr/bin/env node
/**
 * lint:hebrew — Hebrew text checks with free local tools only (hunspell + hunspell-he, he_IL dictionary).
 *   (א) spelling: Hebrew words that are neither in he_IL nor in scripts/hebrew-allowlist.txt → warning (counted)
 *   (ב) truncated text: ends with a connector word (ו, של, את, עם, כדי, ש…), a comma or a hyphen; a cut word
 *       (last word ends in a non-final letter); an unintended «…»; unclosed brackets or quotes
 *   (ג) foreign characters: Latin letters glued to a Hebrew word; double spaces
 * UI strings (i18n/he.json, js/*.js, index.html, app data/*.json): (ב) and (ג) are ERRORS (exit 1), (א) warns.
 * Library (data/session_framework.pinned.json): report only (counts + docs/hebrew-lint-library.md); never fails.
 *   node scripts/lint-hebrew.mjs [--library-only] [--quiet]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { ROOT, uiStrings, libraryStrings } from './lib/hebrew-strings.mjs';

const ALLOW_FILE = `${ROOT}/scripts/hebrew-allowlist.txt`;
const allow = new Set(existsSync(ALLOW_FILE) ? readFileSync(ALLOW_FILE, 'utf8').split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean) : []);
const ellipsisOk = (where) => /(generating|loading|saving|thinking|searching)$/i.test(where) || allow.has(`ellipsis:${where}`);

const CONNECTORS = new Set(['ו', 'של', 'את', 'עם', 'כדי', 'ש', 'על', 'אל', 'או', 'גם', 'כי', 'אם', 'לפני', 'אחרי', 'בין', 'מול', 'אבל', 'וגם', 'ול', 'ב', 'ל', 'מ', 'ה', 'כמו', 'בלי', 'לכל', 'עד', 'אך', 'כש', 'כאשר', 'אשר', 'שבו', 'שבה', 'כך', 'ואז', 'ולכן', 'כלומר']);
// adverbial endings that close a sentence: «לא לפני», «אחר כך», «ככה וככה»
const isConnectorEnd = (words) => {
  const last = words[words.length - 1]; const prev = words[words.length - 2] || '';
  if (!CONNECTORS.has(last)) return false;
  if ((last === 'לפני' || last === 'אחרי') && /^ו?לא$/.test(prev)) return false;
  if (last === 'כך' && /^(אחר|ואחר|ל?אחר)$/.test(prev)) return false;
  return true;
};
const NON_FINAL = /[כמנפצ]$/;
const HEB_WORD = /[\u05D0-\u05EA][\u05D0-\u05EA'"׳״]*[\u05D0-\u05EA]|[\u05D0-\u05EA]/g;

/** `${…}` expressions → a neutral placeholder so code is not linted as text. */
function plain(t, isTemplate) {
  if (!isTemplate) return t;
  let out = ''; let i = 0;
  while (i < t.length) {
    if (t[i] === '$' && t[i + 1] === '{') { let depth = 0; let j = i + 1; for (; j < t.length; j++) { if (t[j] === '{') depth++; else if (t[j] === '}') { depth--; if (!depth) break; } } out += '9'; i = j + 1; continue; }
    out += t[i]; i++;
  }
  return out;
}

export function structural(text, where, { fragmentAware = false } = {}) {
  const f = [];
  const t = text;
  if (/\(\?:|\\s|\[\\/.test(t)) return f; // a RegExp source kept as a string: matching input, not text
  const fragment = fragmentAware && (/^\s|\s$/.test(t) || /^[,.;:)\]–—-]/.test(t));
  const trimmed = t.trim();
  if (!fragment && trimmed) {
    const words = trimmed.replace(/[.!?:;)\]»"]+$/, '').split(/\s+/);
    const last = (words[words.length - 1] || '').replace(/^[(«"]+/, '');
    if (/[,،]$/.test(trimmed)) f.push(['ב', 'ends-comma', 'מסתיים בפסיק']);
    else if (/[-–—־]$/.test(trimmed)) f.push(['ב', 'ends-hyphen', 'מסתיים במקף']);
    else if (!/[.!?:;)»"״]$/.test(trimmed) && words.length > 1 && isConnectorEnd([...words.slice(0, -1), last])) f.push(['ב', 'ends-connector', `מסתיים במילת קישור «${last}»`]);
    else if (/[.!?:;)»"״]$/.test(trimmed) === false && /[\u05D0-\u05EA]$/.test(trimmed) && NON_FINAL.test(last) && last.length > 1) f.push(['ב', 'cut-word', `מילה חתוכה בסוף: «${last}»`]);
    else if (/[.]$/.test(trimmed) && words.length > 1 && isConnectorEnd([...words.slice(0, -1), last])) f.push(['ב', 'ends-connector', `מסתיים במילת קישור «${last}»`]);
  }
  if (/…|\.\.\./.test(t) && !ellipsisOk(where)) f.push(['ב', 'ellipsis', 'שלוש נקודות «…» בטקסט']);
  const cnt = (re) => (t.match(re) || []).length;
  if (!fragment) {
    const nb = t.replace(/(^|[.:;]\s*|\s{2,})(\d{1,2}|[א-י]׳?)\)/g, '$1'); // «1) …  2) …» list numbering
    if ((nb.match(/\(/g) || []).length !== (nb.match(/\)/g) || []).length) f.push(['ב', 'bracket', 'סוגריים לא סגורים']);
    if (cnt(/\[/g) !== cnt(/\]/g)) f.push(['ב', 'bracket', 'סוגריים מרובעים לא סגורים']);
    if (cnt(/«/g) !== cnt(/»/g)) f.push(['ב', 'quote', 'מירכאות «» לא סגורות']);
    const dq = t.replace(/[\u05D0-\u05EA]"[\u05D0-\u05EA](?![\u05D0-\u05EA])/g, ''); // acronyms סה"כ, צה"ל
    if (cnt.call(null, /"/g) && (dq.match(/"/g) || []).length % 2) f.push(['ב', 'quote', 'מירכאות " לא סגורות']);
  }
  if (/[\u05D0-\u05EA][A-Za-z]|[A-Za-z][\u05D0-\u05EA]/.test(t)) f.push(['ג', 'latin-in-word', 'אות לטינית צמודה למילה עברית']);
  if (/\S {2,}\S/.test(t)) f.push(['ג', 'double-space', 'רווח כפול']);
  if (/[\u0600-\u06FF]/.test(t)) f.push(['ג', 'arabic', 'תו ערבי']);
  return f;
}

const PREFIX = /^(?:ו|ה|ב|כ|ל|מ|ש|כש|וה|וב|ול|ומ|וש|שה|שב|של|מה|לה|בה|כה|ומה|ושה|וכש|כשה|שמה|ושב|ושל)$/;
function allowed(w) {
  if (allow.has(w)) return true;
  for (let k = 1; k <= 4 && k < w.length - 1; k++) { const p = w.slice(0, k); if (PREFIX.test(p) && allow.has(w.slice(k))) return true; }
  return false;
}
function spellUnknown(words) {
  const uniq = [...new Set(words)].filter((w) => !allowed(w));
  if (!uniq.length) return new Set();
  const r = spawnSync('hunspell', ['-d', 'he_IL', '-l'], { input: uniq.join('\n'), encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.error || r.status !== 0) { console.error('lint:hebrew: hunspell he_IL missing — sudo apt-get install hunspell hunspell-he'); process.exit(2); }
  return new Set(r.stdout.split('\n').map((s) => s.trim()).filter(Boolean));
}

export function lint(items, { fragmentAware }) {
  const findings = [];
  const words = [];
  const perItemWords = items.map((it) => {
    const t = plain(it.text, it.template);
    if (/\(\?:|\\s|\[\\/.test(t)) return []; // RegExp source: matching input
    const ws = (t.match(HEB_WORD) || []).filter((w) => !/['"׳״]/.test(w) && w.length > 1);
    words.push(...ws);
    for (const [cat, code, msg] of structural(t, it.where, { fragmentAware })) findings.push({ ...it, cat, code, msg });
    return ws;
  });
  const unknown = spellUnknown(words);
  items.forEach((it, i) => { for (const w of new Set(perItemWords[i])) if (unknown.has(w)) findings.push({ ...it, cat: 'א', code: 'spelling', msg: `לא במילון: «${w}»`, word: w }); });
  return findings;
}

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
const count = (fs, cat) => fs.filter((f) => f.cat === cat).length;
if (isMain) {
const args = process.argv.slice(2);
const quiet = args.includes('--quiet');
let exit = 0;

if (!args.includes('--library-only')) {
  const ui = uiStrings();
  const f = lint(ui, { fragmentAware: true });
  const errors = f.filter((x) => x.cat === 'ב' || x.cat === 'ג');
  const warn = f.filter((x) => x.cat === 'א');
  console.log(`lint:hebrew UI: ${ui.length} strings · errors ${errors.length} (truncated ${count(f, 'ב')}, characters ${count(f, 'ג')}) · spelling warnings ${warn.length} (${new Set(warn.map((w) => w.word)).size} distinct words)`);
  for (const e of errors) console.log(`   ✖ (${e.cat}) ${e.where}: ${e.msg} — «${e.text.slice(0, 90)}»`);
  if (!quiet) for (const w of warn) console.log(`   ⚠ (א) ${w.where}: ${w.msg}`);
  if (errors.length) exit = 1;
}

{
  const file = `${ROOT}/data/session_framework.pinned.json`;
  const md5 = createHash('md5').update(readFileSync(file)).digest('hex');
  const { out } = libraryStrings(file);
  const f = lint(out, { fragmentAware: false });
  const ids = new Set(f.map((x) => x.id));
  console.log(`lint:hebrew library ${md5.slice(0, 8)}: ${out.length} texts · findings ${f.length} in ${ids.size} drills/blocks — (א) spelling ${count(f, 'א')}, (ב) truncated ${count(f, 'ב')}, (ג) characters ${count(f, 'ג')} · report only`);
  const byCode = {}; for (const x of f) byCode[`${x.cat} ${x.code}`] = (byCode[`${x.cat} ${x.code}`] || 0) + 1;
  const rows = f.filter((x) => x.cat !== 'א').sort((a, b) => a.where.localeCompare(b.where));
  const wc = {}; for (const x of f.filter((y) => y.cat === 'א')) wc[x.word] = (wc[x.word] || 0) + 1;
  const words = Object.entries(wc).sort((a, b) => b[1] - a[1]);
  const esc = (s) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = [
    `# lint:hebrew: ממצאים בספריית התרגילים`,
    '',
    `ספרייה: \`data/session_framework.pinned.json\` · md5 \`${md5}\` · ${out.length} טקסטים (שם, מהות, הוראות, נקודות אימון) של תרגילים ובלוקים בתבניות.`,
    `נוצר ב-${new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })} (שעון ישראל). דוח בלבד: הספרייה לא נחסמת. התיקונים עוברים לפרופסור.`,
    '',
    `| סוג | ממצאים |`, `|---|---|`,
    ...Object.entries(byCode).sort().map(([k, v]) => `| ${k} | ${v} |`),
    `| **סה״כ** | **${f.length}** (ב-${ids.size} תרגילים/בלוקים) |`,
    '',
    `## (ב) טקסט קטוע ו-(ג) תווים זרים (${rows.length})`, '',
    `| מיקום | ממצא | טקסט |`, `|---|---|---|`,
    ...rows.map((x) => `| \`${x.where}\` | (${x.cat}) ${x.msg} | ${esc(x.text.length > 160 ? `${x.text.slice(0, 80)} … ${x.text.slice(-70)}` : x.text)} |`),
    '',
    `## (א) מילים שאינן במילון he_IL ואינן ברשימת ההיתרים (${words.length} מילים שונות, ${count(f, 'א')} מופעים)`, '',
    'אזהרה בלבד. רוב המילים הן מונחי כדורגל או צורות נטייה שחסרות במילון. מילה תקינה מוסיפים ל-`scripts/hebrew-allowlist.txt`.', '',
    `| מילה | מופעים |`, `|---|---|`,
    ...words.map(([w, n]) => `| ${w} | ${n} |`), '',
  ].join('\n');
  writeFileSync(`${ROOT}/docs/hebrew-lint-library.md`, md);
  console.log(`   report → docs/hebrew-lint-library.md`);
}
process.exitCode = exit;
}
