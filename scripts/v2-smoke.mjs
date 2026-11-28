#!/usr/bin/env node
/** Headless smoke of the v2 standalone: generate, screenshot, scan Hebrew text, count pages in print. */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const require = createRequire('/workspace/qa/package.json');
const puppeteer = require('puppeteer-core');
const OUT = '/workspace/soccer-trainer-v2/docs/screenshots/v2';
const APP = 'file:///workspace/soccer-trainer-v2/dist/standalone.html';
const reqs = process.argv.slice(2).length ? process.argv.slice(2) : [
  'אימון יתרון מספרי U12, 20 שחקנים ו-2 שוערים, 90 דקות',
  'לחיצה גבוהה U10 14 שחקנים שעה',
  'בנייה מאחור U15 13 שחקנים ושוער 90 דקות',
];
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
let i = 0;
for (const text of reqs) {
  await page.goto(APP, { waitUntil: 'load' });
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-testid="free-text-input"]');
  const lang = await page.$eval('html', (h) => h.lang);
  await page.$eval('[data-testid="free-text-input"]', (el, v) => { el.value = v; }, text);
  for (let k = 0; k < 3; k++) {
    await page.click('[data-testid="create-plan-btn"]');
    await new Promise((r) => setTimeout(r, 300));
    if (await page.$('[data-testid="session-output"]')) break;
  }
  const info = await page.evaluate(() => {
    const out = document.querySelector('[data-testid="session-output"]');
    const cards = [...document.querySelectorAll('article.v2-card')].map((c) => c.getAttribute('data-phase-id'));
    const s = window.__SOCCER_TRAINER__?.state?.session;
    return { model: out?.getAttribute('data-structure-model'), cards, total: document.querySelector('[data-testid="time-total"]')?.textContent, v2: !!s?.v2, basis: [...document.querySelectorAll('.basis-label')].map((b) => b.textContent).slice(0, 3), text: document.querySelector('#app')?.innerText || '' };
  });
  const latin = [...info.text.matchAll(/[A-Za-z][A-Za-z0-9]*/g)].filter((m) => !/^(m|m2|U\d{1,2})$/i.test(m[0])).map((m) => `${m[0]}@${info.text.slice(Math.max(0, m.index - 25), m.index + 10).replace(/\n/g, ' ')}`);
  await page.screenshot({ path: `${OUT}/smoke-${i}.png`, fullPage: true });
  const pages = {};
  for (const mode of ['field', 'full']) {
    await page.evaluate((m) => { document.body.classList.remove('print-field', 'print-full', 'print-sheet'); if (m === 'field') document.body.classList.add('print-field', 'print-sheet'); else document.body.classList.add('print-full'); }, mode);
    await page.emulateMediaType('print');
    const f = `/tmp/v2-smoke-${i}-${mode}.pdf`;
    writeFileSync(f, await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }));
    pages[mode] = Number((execFileSync('pdfinfo', [f]).toString().match(/Pages:\s+(\d+)/) || [])[1]);
  }
  await page.emulateMediaType('screen');
  console.log(JSON.stringify({ text, lang, model: info.model, cards: info.cards, total: info.total, basis: info.basis, latin: [...new Set(latin)].slice(0, 12), printPages: pages }));
  i++;
}
if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 5));
await browser.close();
