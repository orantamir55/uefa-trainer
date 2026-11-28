#!/usr/bin/env node
/**
 * Blocking gate: the English view contains no Hebrew characters (U+0590–U+05FF)
 * in any shown drill or template — titles, body text, diagram labels, teamLabels,
 * and legends. Scans both the library data (English-facing strings, including
 * what pickLocalized / pickLabel would show in lang=en) and a real en-locale
 * DOM in local Chrome after renderDiagram({ lang: 'en' }) plus card text.
 *
 *   node scripts/lint-en-no-hebrew.mjs
 * Exits 1 if any hit remains. Reports the hit count (must be 0).
 */
import { createRequire } from 'node:module';
import http from 'node:http';
import { createReadStream, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickLocalized, displayDrillName } from '../js/coach-text.js';
import { renderDiagram, pickLabel } from '../js/diagram.js';

const HEB = /[\u0590-\u05FF]/;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadPuppeteerCore() {
  const tries = [
    join(root, 'package.json'),
    join(root, 'node_modules/puppeteer-core/package.json'),
    '/workspace/soccer-trainer/package.json',
  ];
  const errs = [];
  for (const loc of tries) {
    try { return createRequire(loc)('puppeteer-core'); } catch (err) { errs.push(`${loc}: ${err.message}`); }
  }
  throw new Error(`puppeteer-core not found. Tried:\n${errs.join('\n')}`);
}

function addHit(hits, where, text, excerpt) {
  const s = String(text ?? '');
  if (!HEB.test(s)) return;
  const m = s.match(HEB);
  const i = m ? s.indexOf(m[0]) : 0;
  hits.push({ where, excerpt: excerpt || s.slice(Math.max(0, i - 24), i + 40).replace(/\s+/g, ' ') });
}

function walkEnData(value, path, hits, { inEnKey = false } = {}) {
  if (value == null) return;
  if (typeof value === 'string') {
    // Bare strings: only count if they would show in English (scriptFits via pickLocalized)
    // or they live under an `.en` key (an English field must never contain Hebrew).
    if (inEnKey) addHit(hits, path, value);
    else {
      const shown = pickLocalized(value, 'en');
      if (shown) addHit(hits, path, shown);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => walkEnData(v, `${path}[${i}]`, hits, { inEnKey }));
    return;
  }
  if (typeof value !== 'object') return;
  // Localized object: check .en and what pickLocalized('en') would show
  if (('en' in value || 'he' in value) && (typeof value.en === 'string' || typeof value.he === 'string' || value.en == null || value.he == null)) {
    if (typeof value.en === 'string') addHit(hits, `${path}.en`, value.en);
    // What the English UI actually shows (pickLocalized never falls back to Hebrew).
    const shown = pickLocalized(value, 'en');
    if (shown) addHit(hits, `${path}[en]`, shown);
    // still walk other keys
    for (const [k, v] of Object.entries(value)) {
      if (k === 'en' || k === 'he') continue;
      walkEnData(v, `${path}.${k}`, hits, { inEnKey: k === 'en' });
    }
    return;
  }
  for (const [k, v] of Object.entries(value)) {
    if (k.startsWith('_')) continue;
    walkEnData(v, path ? `${path}.${k}` : k, hits, { inEnKey: k === 'en' || inEnKey });
  }
}

function shownDrills() {
  const doc = JSON.parse(readFileSync(join(root, 'data/drills.json'), 'utf8'));
  return doc.drills || [];
}
function shownTemplates() {
  const doc = JSON.parse(readFileSync(join(root, 'data/session-templates.json'), 'utf8'));
  return doc.templates || doc.sessionTemplates || [];
}

function cardHtml(item, kind) {
  const id = item.id;
  const title = kind === 'drill' ? displayDrillName(item, 'en') : (pickLocalized(item.title || item.name, 'en') || item.id);
  const bits = [];
  const fields = ['description', 'objectives', 'organisation', 'flow', 'howItWorks', 'scoring', 'onLossOfPossession', 'coachingPoints', 'essence', 'professionalSummary', 'sessionSummary', 'centralFocus', 'questionsForPlayers', 'subObjectives', 'formatLabel'];
  bits.push(`<h2>${esc(title)}</h2>`);
  for (const f of fields) {
    const shown = pickLocalized(item[f], 'en');
    if (shown) bits.push(`<p data-field="${esc(f)}">${esc(shown)}</p>`);
    if (Array.isArray(item[f])) {
      for (const row of item[f]) {
        const t = pickLocalized(row, 'en') || pickLocalized(row?.text || row?.he && row, 'en');
        if (t) bits.push(`<p data-field="${esc(f)}">${esc(t)}</p>`);
      }
    }
  }
  if (item.teamLabels) bits.push(`<p data-field="teamLabels">${esc(JSON.stringify(Object.fromEntries(Object.entries(item.teamLabels).map(([k, v]) => [k, pickLocalized(v, 'en') || pickLabel(v, 'en')]))))}</p>`);
  if (item.diagram) bits.push(`<div class="diagram">${renderDiagram(item.diagram, { lang: 'en' })}</div>`);
  // block / part titles on templates
  for (const b of item.blocks || item.parts || item.phases || []) {
    const n = pickLocalized(b.name || b.title || b.label, 'en');
    if (n) bits.push(`<h3>${esc(n)}</h3>`);
    if (b.diagram) bits.push(`<div class="diagram">${renderDiagram(b.diagram, { lang: 'en' })}</div>`);
  }
  return `<section class="probe" data-kind="${kind}" data-id="${esc(id)}">${bits.join('\n')}</section>`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function buildPage(drills, templates) {
  const sections = [
    ...drills.map((d) => cardHtml(d, 'drill')),
    ...templates.map((t) => cardHtml(t, 'template')),
  ].join('\n');
  return `<!doctype html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="/css/styles.css">
</head>
<body>
  <div class="app" lang="en" data-lang="en">${sections}</div>
</body>
</html>`;
}

function startServer(html) {
  const cssPath = join(root, 'css/styles.css');
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/' || url.pathname === '/index.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }
      if (url.pathname === '/css/styles.css') {
        res.writeHead(200, { 'content-type': 'text/css; charset=utf-8' });
        createReadStream(cssPath).pipe(res);
        return;
      }
      res.writeHead(404); res.end('not found');
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

async function main() {
  const drills = shownDrills();
  const templates = shownTemplates();
  const dataHits = [];
  for (const d of drills) walkEnData(d, `drill:${d.id}`, dataHits);
  for (const t of templates) walkEnData(t, `template:${t.id}`, dataHits);
  // also scan rendered SVG/legend HTML as data (lang=en)
  const renderHits = [];
  for (const d of drills) {
    const html = renderDiagram(d.diagram, { lang: 'en' });
    addHit(renderHits, `drill:${d.id}:renderDiagram`, html);
  }
  for (const t of templates) {
    const html = renderDiagram(t.diagram || {}, { lang: 'en' });
    if (t.diagram) addHit(renderHits, `template:${t.id}:renderDiagram`, html);
  }

  const page = buildPage(drills, templates);
  const { server, url } = await startServer(page);
  const puppeteer = loadPuppeteerCore();
  const profile = mkdtempSync(join(tmpdir(), 'en-no-he-'));
  let browser;
  let domHits = [];
  try {
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/google-chrome',
      headless: true,
      userDataDir: profile,
      args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    });
    const pageH = await browser.newPage();
    await pageH.setViewport({ width: 360, height: 800, deviceScaleFactor: 1 });
    await pageH.goto(url, { waitUntil: 'load', timeout: 120000 });
    await pageH.waitForSelector('.app', { timeout: 30000 });
    domHits = await pageH.evaluate((reSrc) => {
      const re = new RegExp(reSrc);
      const hits = [];
      const walk = (node, where) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const t = node.textContent || '';
          if (re.test(t)) hits.push({ where, excerpt: t.trim().slice(0, 80) });
          return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const id = node.getAttribute?.('data-id') || node.getAttribute?.('data-kind') || '';
        const loc = id ? `${where}:${id}` : where;
        if (node instanceof SVGElement && node.tagName === 'text') {
          const t = node.textContent || '';
          if (re.test(t)) hits.push({ where: `${loc}:svg-text`, excerpt: t.trim().slice(0, 80) });
        }
        for (const attr of ['aria-label', 'title', 'alt']) {
          const v = node.getAttribute?.(attr);
          if (v && re.test(v)) hits.push({ where: `${loc}@${attr}`, excerpt: v.slice(0, 80) });
        }
        for (const c of node.childNodes) walk(c, loc);
      };
      walk(document.body, 'dom');
      const all = document.body.innerText || '';
      if (re.test(all) && !hits.length) hits.push({ where: 'dom:innerText', excerpt: 'hebrew present in innerText' });
      return hits;
    }, '[\\u0590-\\u05FF]');
  } finally {
    if (browser) await browser.close();
    server.close();
  }

  const all = [
    ...dataHits.map((h) => ({ ...h, source: 'data' })),
    ...renderHits.map((h) => ({ ...h, source: 'render' })),
    ...domHits.map((h) => ({ ...h, source: 'dom' })),
  ];
  console.log(`lint:en-no-hebrew  shown drills=${drills.length}  templates=${templates.length}`);
  console.log(`hits: data=${dataHits.length}  render=${renderHits.length}  dom=${domHits.length}  total=${all.length}`);
  for (const h of all.slice(0, 30)) {
    console.log(`  [${h.source}] ${h.where}: ${h.excerpt}`);
  }
  if (all.length > 30) console.log(`  ... +${all.length - 30} more`);
  if (all.length) {
    console.error(`FAIL: English view has ${all.length} Hebrew hit(s); must be 0.`);
    process.exitCode = 1;
  } else {
    console.log('lint:en-no-hebrew OK  0 hits');
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((err) => { console.error(err); process.exit(2); });
}
