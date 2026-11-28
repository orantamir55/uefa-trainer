#!/usr/bin/env node
/**
 * Print RTL check: Hebrew plans printed to A4 PDF (field sheet + full) with headless Chrome, then
 *  1) pdftotext of the PDF must carry every mixed numeric run of the DOM («11–12», «20+2», «40×30», «10′») in LOGICAL
 *     order (a bidi reversal shows up as «12–11» / «2+20»);
 *  2) Hebrew words of the DOM appear in the PDF text (not reversed letter order);
 *  3) the page is rendered to PNG (pdftoppm) for a visual check; path printed.
 * Usage: node scripts/print-rtl-check.mjs [--app file:///…/standalone.html]   (default: dist/standalone.html)
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ai = process.argv.indexOf('--app');
const APP = ai > 0 ? process.argv[ai + 1] : (process.env.RTL_APP || pathToFileURL(join(root, 'dist', 'standalone.html')).href);
const OUT = process.env.RTL_OUT || join(root, 'docs/print-check/rtl');
mkdirSync(OUT, { recursive: true });
function loadPuppeteerCore() {
  const tries = [
    join(root, 'package.json'),
    join(root, 'node_modules/puppeteer-core/package.json'),
    '/workspace/soccer-trainer/package.json',
    '/workspace/qa/package.json',
  ];
  const errs = [];
  for (const loc of tries) {
    try { return createRequire(loc)('puppeteer-core'); } catch (err) { errs.push(`${loc}: ${err.message}`); }
  }
  throw new Error(`puppeteer-core not found. Tried:\n${errs.join('\n')}`);
}
let OCR = 'skipped (no free local OCR tool installed)';
try { execFileSync('tesseract', ['--version'], { stdio: 'ignore' }); OCR = 'available-not-used'; } catch {}
const puppeteer = loadPuppeteerCore();

const CASES = [
  // v2.1: U9–U12 shows only the approved session-001 topic (wave-2 hard gate); U13+ = four-part 11v11 (wave 1)
  { key: 'u12-overload', text: 'בני 11-12, 16 שחקנים ושוער, יתרון מספרי 3 נגד 2, 75 דקות' },
  { key: 'u15-build', text: 'בני 15, 20 שחקנים ו-2 שוערים, בניית משחק מאחור, 90 דקות' },
  { key: 'u17-setpiece', text: 'נערים א׳, 18 שחקנים ו-2 שוערים, בעיטות חופשיות בהתקפה מול חומה, 75 דקות' },
]
const strip = (s) => String(s).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[ \t]+/g, ' ');
const RUN = /#?\d+(?:[.,]\d+)?(?:\s*[×x–—\-/:+]\s*\d+(?:[.,]\d+)?)+/g;

const profile = mkdtempSync(join(tmpdir(), 'rtl-'));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, userDataDir: profile,
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--allow-file-access-from-files'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0; let checked = 0; const images = []; let pairsTotal = 0; let lcsMin = 1; let linesTotal = 0; let linesOkTotal = 0;
for (const c of CASES) {
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="create-plan-btn"]', { timeout: 15000 });
  await page.$eval('[data-testid="free-text-input"]', (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, c.text);
  await page.click('[data-testid="create-plan-btn"]'); await sleep(200);
  if (await page.$('[data-testid="ambiguous-clarify"]')) { await page.click('[data-testid="create-plan-btn"]'); await sleep(200); }
  const hasPlan = await page.evaluate(() => !!document.querySelector('[data-testid="session-output"][data-structure-model]'));
  if (!hasPlan) { failures++; console.log(`FAIL ${c.key}: no v2 plan rendered`); continue; }
  const dirOk = await page.evaluate(() => document.documentElement.dir === 'rtl' && getComputedStyle(document.body).direction === 'rtl');
  if (!dirOk) { failures++; console.log(`FAIL ${c.key}: root is not dir=rtl`); }
  for (const mode of ['field', 'full']) {
    await page.evaluate((m) => { document.body.classList.remove('print-field', 'print-full', 'print-sheet'); if (m === 'field') document.body.classList.add('print-field', 'print-sheet'); else document.body.classList.add('print-full'); }, mode);
    await page.emulateMediaType('print');
    // DOM text of the printed flow; diagram SVG labels are positioned graphics (checked separately below)
    const domText = strip(await page.evaluate(() => {
      const st = document.createElement('style'); st.textContent = 'svg,.basis-label{display:none!important}'; document.head.appendChild(st);
      const t = document.querySelector('[data-testid="app-root"]')?.innerText || document.body.innerText;
      st.remove(); return t;
    }));
    const pdf = join(OUT, `${c.key}-${mode}.pdf`);
    writeFileSync(pdf, await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }));
    await page.emulateMediaType('screen');
    const pdfText = strip(execFileSync('pdftotext', ['-enc', 'UTF-8', pdf, '-']).toString());
    writeFileSync(join(OUT, `${c.key}-${mode}.dom.txt`), domText);
    writeFileSync(join(OUT, `${c.key}-${mode}.pdf.txt`), pdfText);
    const runs = [...new Set(domText.match(RUN) || [])].filter((r) => { const n = r.split(/[^\d.,]+/).filter(Boolean); return n.length >= 2 && n[0] !== n[n.length - 1]; });
    const bad = [];
    for (const r of runs) {
      checked++;
      const norm = r.replace(/\s+/g, '');
      const flat = pdfText.replace(/\s+/g, '');
      if (!flat.includes(norm)) {
        const parts = r.split(/(\s*[×x–—\-/:+]\s*)/);
        const reversed = [...parts].reverse().join('').replace(/\s+/g, '');
        bad.push(flat.includes(reversed) ? `reversed «${r}» → «${[...parts].reverse().join('')}»` : `missing «${r}»`);
      }
    }
    // Hebrew order: (a) every Hebrew word of the DOM appears in the PDF text in logical letter order (a reversed
    // word «םיקחשמ» fails); (b) word ORDER: each DOM line's consecutive Hebrew word pairs appear as consecutive
    // pairs in the PDF text (a visually reordered line fails), and the whole-document Hebrew word sequence matches
    // (LCS ratio).
    const heWords = (txt) => (txt.match(/[\u05D0-\u05EA][\u05D0-\u05EA\u05F3\u05F4"'׳״]*/g) || []).map((w) => w.replace(/["'׳״\u05F3\u05F4]/g, '')).filter((w) => w.length >= 2);
    const domHe = heWords(domText);
    const pdfHe = heWords(pdfText);
    const pdfSet = new Set(pdfHe);
    const words = [...new Set(domHe.filter((w) => w.length >= 3))];
    const missingWords = words.filter((w) => !pdfSet.has(w));
    const reversedWords = missingWords.filter((w) => pdfSet.has([...w].reverse().join('')));
    if (reversedWords.length) bad.push(`hebrew words reversed: ${reversedWords.slice(0, 5).join(', ')}`);
    if (missingWords.length > Math.max(3, words.length * 0.03)) bad.push(`hebrew words missing: ${missingWords.length}/${words.length} e.g. ${missingWords.slice(0, 5).join(', ')}`);
    const pdfPairs = new Set(pdfHe.slice(1).map((w, i) => `${pdfHe[i]} ${w}`));
    let pairs = 0; let pairOk = 0; const badPairs = [];
    for (const line of domText.split('\n')) {
      const lw = heWords(line);
      for (let i = 1; i < lw.length; i++) { pairs++; const p = `${lw[i - 1]} ${lw[i]}`; if (pdfPairs.has(p)) pairOk++; else if (pdfPairs.has(`${lw[i]} ${lw[i - 1]}`)) badPairs.push(p); }
    }
    if (badPairs.length > Math.max(2, pairs * 0.02)) bad.push(`hebrew word order reversed in ${badPairs.length} pairs, e.g. «${badPairs[0]}»`);
    if (pairs && pairOk / pairs < 0.9) bad.push(`hebrew word order: only ${pairOk}/${pairs} DOM word pairs in the PDF in order`);
    const lcs = (a, b) => { let prev = new Array(b.length + 1).fill(0); for (const x of a) { const cur = [0]; for (let j = 1; j <= b.length; j++) cur[j] = x === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); prev = cur; } return prev[b.length]; };
    // (c) each DOM line's Hebrew word sequence appears in the same order in the PDF text (window LCS ≥ 85%);
    //     the field sheet is a 2-column grid, so whole-document order is checked on the 1-column full print only.
    let lines = 0; let linesOk = 0; const badLines = [];
    for (const line of domText.split('\n')) {
      const lw = heWords(line);
      if (lw.length < 2) continue;
      lines++;
      let best = 0;
      for (let i = 0; i < pdfHe.length; i++) {
        if (pdfHe[i] !== lw[0]) continue;
        best = Math.max(best, lcs(lw, pdfHe.slice(i, i + lw.length * 2 + 2)) / lw.length);
        if (best >= 0.999) break;
      }
      if (best >= 0.85) linesOk++; else badLines.push(line.trim().slice(0, 60));
    }
    if (lines && linesOk / lines < 0.95) bad.push(`hebrew line order: ${linesOk}/${lines} lines in order, e.g. «${badLines[0]}»`);
    let ratio = 1;
    if (mode === 'full') {
      const A = domHe.slice(0, 1500); const B = pdfHe.slice(0, 2000);
      ratio = A.length ? lcs(A, B) / A.length : 1;
      if (ratio < 0.9) bad.push(`hebrew sequence LCS ${(100 * ratio).toFixed(1)}% < 90%`);
    }
    linesTotal += lines; linesOkTotal += linesOk;
    // SVG labels: Hebrew text nodes must resolve to an RTL (or plaintext) base so «שוער 1» is not mirrored
    const svgBad = await page.evaluate(() => [...document.querySelectorAll('svg text')].filter((t) => /[\u05D0-\u05EA]/.test(t.textContent || ''))
      .filter((t) => { const cs = getComputedStyle(t); return !(cs.unicodeBidi === 'plaintext' || cs.direction === 'rtl'); }).length);
    if (svgBad) bad.push(`svg hebrew labels without rtl/plaintext base: ${svgBad}`);
    pairsTotal += pairs; lcsMin = Math.min(lcsMin, ratio);
    if (mode === 'field') {
      const png = join(OUT, `${c.key}-${mode}`);
      execFileSync('pdftoppm', ['-r', '110', '-f', '1', '-l', '1', '-png', pdf, png]);
      images.push(`${png}-1.png`);
    }
    if (bad.length) { failures++; console.log(`FAIL ${c.key}/${mode}: ${bad.slice(0, 6).join('; ')}`); }
    else console.log(`ok   ${c.key}/${mode}: ${runs.length} mixed runs, ${words.length} Hebrew words, ${pairs} word pairs, ${linesOk}/${lines} lines in order${mode === 'full' ? `, LCS ${(100 * ratio).toFixed(1)}%` : ''}`);
  }
}
await browser.close();
// the plan must actually be on the page (a gate message alone would make the check vacuous)
console.log(`print-rtl: ${failures ? 'FAIL' : 'OK'} · ${checked} numeric runs · ${pairsTotal} Hebrew word pairs · ${linesOkTotal}/${linesTotal} lines in order · min full-print LCS ${(100 * lcsMin).toFixed(1)}% · OCR: ${OCR} · images: ${images.join(' ')}`);
process.exit(failures ? 1 : 0);
