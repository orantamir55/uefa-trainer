/**
 * Harsh sweep: independent bank (tests/harsh) with full-output assertions.
 *   node scripts/harsh-sweep.mjs            # node pipeline (mirrors the app flow)
 *   node scripts/harsh-sweep.mjs --browser  # real standalone in headless Chrome (DOM: banners, chips, raw ids)
 *   HARSH_APP=file:///tmp/x.html node scripts/harsh-sweep.mjs --browser
 */
import '../tests/helpers.js';
import { generateHarshBank } from '../tests/harsh/generate-harsh.mjs';
import { runPipeline } from '../tests/harsh/pipeline.mjs';
import { checkSession } from '../tests/harsh/check.mjs';
import { taxonomyLabel, getTaxonomyIndex } from '../js/taxonomy.js';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const args = process.argv.slice(2);
const BROWSER = args.includes('--browser');
const VERBOSE = args.includes('-v');
const fi = args.indexOf('--filter');
const FILTER = fi >= 0 ? args[fi + 1] : '';
const bank = generateHarshBank().filter((it) => !FILTER || it.id.includes(FILTER) || it.text.includes(FILTER));

const results = [];
if (!BROWSER) {
  for (const it of bank) {
    let fails;
    try { fails = checkSession(it, runPipeline(it.text, { lang: it.lang })); } catch (err) { fails = [`crash: ${err.message}`]; }
    results.push({ it, fails });
  }
} else {
  const { createRequire } = await import('node:module');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const require = createRequire('/workspace/qa/package.json');
  const puppeteer = require('puppeteer-core');
  const APP = process.env.HARSH_APP || pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'standalone.html')).href;
  const idx = getTaxonomyIndex();
  const rawIds = [...idx.categories, ...idx.subCategories].map((x) => x.id).filter((id) => id.includes('-'));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'harsh-'));
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, userDataDir: profile,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await browser.newPage();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const has = (id) => page.$(`[data-testid="${id}"]`).then(Boolean);
  for (const it of bank) {
    const fails = [];
    try {
      await page.goto(APP, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="create-plan-btn"]', { timeout: 15000 });
      if (it.lang === 'en') { await page.click('[data-testid="lang-switch"]'); await sleep(60); }
      await page.$eval('[data-testid="free-text-input"]', (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, it.text);
      await page.click('[data-testid="create-plan-btn"]'); await sleep(120);
      if (await has('ambiguous-clarify')) {
        if (it.expect.noClarify) fails.push('clarify-chip');
        const txt = await page.$eval('[data-testid="ambiguous-clarify"]', (el) => el.innerText);
        if (it.lang === 'he' && /\b[a-z]+-[a-z0-9-]+\b/.test(txt)) fails.push(`raw-id-in-clarify: ${txt.match(/\b[a-z]+-[a-z0-9-]+\b/)[0]}`);
        await page.click('[data-testid="create-plan-btn"]'); await sleep(120);
      }
      if (await has('nlu-need-objective') && !(await has('plan-title'))) {
        if (!it.expect.clarifyOk) fails.push('clarify:objective');
      } else {
        const dom = await page.evaluate(() => {
          const vis = (sel) => { const el = document.querySelector(sel); return !!(el && el.offsetParent !== null); };
          const s = window.__exportSession ? window.__exportSession() : null;
          return {
            text: document.querySelector('[data-testid="app-root"]')?.innerText || '',
            hardBanner: vis('[data-testid="validation-hard"]') || vis('[data-testid="generate-error"]'),
            gapBanner: vis('[data-testid="topic-gap"]'),
            gapText: document.querySelector('[data-testid="topic-gap"]')?.innerText || '',
            cards: document.querySelectorAll('article.phase-card').length,
            v2Cards: document.querySelectorAll('article.v2-card').length,
            oldCards: document.querySelectorAll('article.phase-card:not(.v2-card), [data-testid="session-output"]:not([data-structure-model]), [data-testid="session-timeline"], [data-testid="content-note"]').length,
            nearestLabel: document.querySelector('[data-testid="v2-nearest-label"]')?.innerText || '',
            nearestBanner: !!document.querySelector('[data-testid="v2-nearest-topic"]'),
            coNamedBanner: !!document.querySelector('[data-testid="v2-co-named-topic"]'),
            altBanner: !!document.querySelector('[data-testid="v2-alt-topic"] [data-testid="v2-alt-label"]'),
            summary: document.querySelector('[data-testid="plan-summary"]')?.innerText || '',
            s: s && JSON.parse(JSON.stringify({ request: s.request, phases: s.phases, topicGap: s.topicGap, contentNote: s.contentNote, gameSize: s.gameSize, v2: s.v2 || null, v2Topic: s.v2Topic || null, ageYears: s.ageYears, validation: { hard: [] } })),
          };
        });
        if (dom.hardBanner) fails.push('error-banner');
        if (!dom.s) fails.push('no-session');
        else {
          fails.push(...checkSession(it, { parsed: {}, clarify: null, session: dom.s }));
          if (dom.oldCards) fails.push(`old-format-dom:${dom.oldCards}`);
          if (dom.s.v2 && dom.v2Cards !== (dom.s.v2.blocks || dom.s.v2.parts || []).length) fails.push(`dom-v2-cards:${dom.v2Cards}`);
          if (!dom.s.v2 && dom.cards) fails.push('dom-cards-without-v2');
          if (!dom.s.v2 && !dom.gapBanner) fails.push('dom-no-plan-and-no-message');
          const nm = dom.s.v2Topic?.mode;
          if (dom.s.v2 && (nm === 'nearest' || nm === 'nearest-pool')) {
            const want = it.lang === 'he' ? 'הנושא הקרוב ביותר:' : 'Nearest topic:';
            if (!dom.nearestBanner || !dom.nearestLabel.startsWith(want)) fails.push('dom-nearest-label-missing');
          }
          if (dom.s.v2 && nm === 'co-named' && !dom.coNamedBanner) fails.push('dom-co-named-note-missing');
          if (dom.s.v2 && nm === 'alt-named' && !dom.altBanner) fails.push('dom-alt-topic-note-missing');
          if (it.expect.gap && !dom.gapBanner && !dom.nearestBanner && !dom.altBanner && !dom.coNamedBanner) fails.push('dom-no-gap-message');
        }
        // Hebrew view: any taxonomy id is a leak. English view: ids are English words, so only id-shaped tokens count.
        const leak = (it.lang === 'he' ? rawIds.find((id) => new RegExp(`(^|[^a-z-])${id}([^a-z-]|$)`).test(dom.text)) : null)
          || (dom.text.match(/\b(?:ifa-[a-z]+|age-U\d+|(?:ip|oop|tda|tad|sp)-[a-z0-9][a-z0-9-]*)/) || [])[0];
        if (leak) fails.push(`raw-id: ${leak}`);
        if (dom.s?.v2?.taxonomy?.mainCategory && dom.summary) {
          const lang = it.lang;
          const want = taxonomyLabel(dom.s.v2.taxonomy.mainCategory, lang);
          if (want && !dom.summary.includes(want)) fails.push('summary-missing-parent-label');
        }
      }
    } catch (err) { fails.push(`crash: ${err.message.split('\n')[0]}`); }
    results.push({ it, fails });
  }
  await browser.close();
}

const bad = results.filter((r) => r.fails.length);
const byCat = {};
for (const r of results) {
  const c = r.it.id.split('-').slice(0, 2).join('-').replace(/(topic|shape)-c\d+/, '$1');
  byCat[c] = byCat[c] || { n: 0, ok: 0 };
  byCat[c].n += 1; if (!r.fails.length) byCat[c].ok += 1;
}
for (const r of bad) console.log(`✖ ${r.it.id} «${r.it.text}» → ${r.fails.join(' ; ')}`);
console.log(Object.entries(byCat).map(([c, v]) => `${c} ${v.ok}/${v.n}`).join(' · '));
console.log(`HARSH ${BROWSER ? 'browser' : 'node'}: ${results.length - bad.length}/${results.length} (${((100 * (results.length - bad.length)) / results.length).toFixed(1)}%)`);
process.exitCode = bad.length ? 1 : 0;
