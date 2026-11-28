#!/usr/bin/env node
/**
 * lint:token-spacing
 *
 * In local Chrome at 360px, measure the centre-to-centre distance between
 * player tokens (`g[data-kind=player]`) on every shown diagram, in the real
 * `.field-mode` + `.diagram` layout after css/styles.css and SVG scaling.
 *
 * Fail a pair when the centre-to-centre distance is below 36px at 360px
 * (designer spec §10ב). Does not edit drill content.
 *
 * Default: blocking (exit 1 when any pair is below the threshold).
 * --report  Write the report and exit 0 regardless (for investigation).
 * --out DIR  Write token-spacing.md (default /workspace/qa/v211 when present).
 */
import { createRequire } from 'node:module';
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { renderDiagram } from '../js/diagram.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_PATH = join(root, 'data/token-spacing.json');

export function loadTokenSpacingConfig(path = CONFIG_PATH) {
  const raw = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const viewportWidthPx = Number(raw.viewportWidthPx) || 360;
  const minCentreToCentrePx = raw.minCentreToCentrePx != null ? Number(raw.minCentreToCentrePx) : 36;
  const minCentreToCentreFactor = raw.minCentreToCentreFactor != null ? Number(raw.minCentreToCentreFactor) : null;
  return { ...raw, viewportWidthPx, minCentreToCentrePx, minCentreToCentreFactor };
}

export function pairFails(distancePx, diameterA, diameterB, threshold = 36) {
  const diameter = (Number(diameterA) + Number(diameterB)) / 2;
  // threshold ≥ 5 is an absolute px floor (v2.11). A smaller value is a legacy factor × diameter.
  const min = threshold != null && threshold < 5 ? threshold * diameter : Number(threshold ?? 36);
  return { fail: distancePx < min - 0.05, min, diameter, distancePx };
}

function argValue(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const BLOCK = !process.argv.includes('--report');
const DEFAULT_OUT = existsSync('/workspace/qa/v211') ? '/workspace/qa/v211' : '/tmp';
const OUT_DIR = argValue('--out', DEFAULT_OUT);
const PORT_OPT = argValue('--port', '');

function loadPuppeteerCore() {
  const tries = [
    join(root, 'package.json'),
    join(root, 'node_modules/puppeteer-core/package.json'),
  ];
  const errs = [];
  for (const loc of tries) {
    try { return createRequire(loc)('puppeteer-core'); } catch (err) { errs.push(`${loc}: ${err.message}`); }
  }
  throw new Error(`puppeteer-core not found. Tried:\n${errs.join('\n')}`);
}

function loadShownSet() {
  const drillsDoc = JSON.parse(readFileSync(join(root, 'data/drills.json'), 'utf8'));
  return { drills: drillsDoc.drills || [] };
}

function titleHe(item) {
  const n = item?.name;
  if (n && typeof n === 'object') return n.he || n.en || item.id;
  return n || item.id;
}

function escAttr(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function buildPage(items) {
  const sections = items.map((item) => {
    const html = renderDiagram(item.diagram, { lang: 'he' });
    return `<section class="probe" data-drill-id="${escAttr(item.id)}" data-title-he="${escAttr(titleHe(item))}">
  <div class="diagram" data-testid="field-diagram">${html}</div>
</section>`;
  }).join('\n');
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="/css/styles.css">
  <style>.probe { margin: 0 0 24px; }</style>
</head>
<body>
  <div class="field-mode" data-testid="field-root">
    ${sections}
  </div>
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
      res.writeHead(404);
      res.end('not found');
    });
    server.on('error', reject);
    const port = PORT_OPT ? Number(PORT_OPT) : 0;
    server.listen(port, '127.0.0.1', () => {
      const { port: p } = server.address();
      resolve({ server, port: p, url: `http://127.0.0.1:${p}/` });
    });
  });
}

const MEASURE_FN = ({ minPx }) => [...document.querySelectorAll('.probe')].map((probe) => {
  const svg = probe.querySelector('.diagram > svg, .diagram svg');
  const tokens = [...(svg?.querySelectorAll('g[data-kind="player"]') || [])]
    .map((el) => {
      // Centre of the token body (circle / GK square / hex), not the group box
      // which also contains the facing wedge and would shift the centre.
      const polys = [...el.querySelectorAll('polygon')];
      const body = el.querySelector('circle, rect')
        || polys.slice().sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0]
        || el;
      const r = body.getBoundingClientRect();
      return {
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
        diameter: (r.width + r.height) / 2,
        w: r.width,
        h: r.height,
      };
    })
    .filter((t) => t.w > 0 && t.h > 0);
  const pairs = [];
  for (let i = 0; i < tokens.length; i++) {
    for (let j = i + 1; j < tokens.length; j++) {
      const a = tokens[i];
      const b = tokens[j];
      const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
      const diameter = (a.diameter + b.diameter) / 2;
      const min = minPx;
      if (dist < min - 0.05) {
        pairs.push({
          a: i, b: j, dist: Math.round(dist * 10) / 10,
          min: Math.round(min * 10) / 10,
          diameter: Math.round(diameter * 10) / 10,
        });
      }
    }
  }
  const worst = pairs.slice().sort((p, q) => p.dist / p.min - q.dist / q.min)[0] || null;
  return {
    id: probe.getAttribute('data-drill-id'),
    titleHe: probe.getAttribute('data-title-he'),
    tokens: tokens.length,
    failingPairs: pairs.length,
    worst,
  };
});

function writeReport({ results, cfg, url }) {
  mkdirSync(OUT_DIR, { recursive: true });
  const failing = results.filter((r) => r.failingPairs > 0)
    .slice()
    .sort((a, b) => b.failingPairs - a.failingPairs || (a.worst?.dist / a.worst?.min || 0) - (b.worst?.dist / b.worst?.min || 0));
  const lines = [];
  lines.push('# lint:token-spacing (360px, report)');
  lines.push('');
  lines.push(`Viewport: ${cfg.viewportWidthPx}px. Threshold: ${cfg.minCentreToCentrePx}px centre-to-centre (config ${CONFIG_PATH}, ${cfg.setBy || 'default'}).`);
  lines.push('Measurements: getBoundingClientRect() centres in local Chrome, layout `.field-mode` + `.diagram`.');
  lines.push(`Mode: ${BLOCK ? 'blocking' : 'report only (exit 0 until freeze)'}.`);
  lines.push('');
  lines.push(`Shown diagrams measured: ${results.length}`);
  lines.push(`Failing diagrams: ${failing.length}`);
  lines.push(`Failing pairs: ${failing.reduce((s, r) => s + r.failingPairs, 0)}`);
  lines.push('');
  lines.push('| drill id | Hebrew title | tokens | failing pairs | worst pair (px / min) |');
  lines.push('| --- | --- | ---: | ---: | --- |');
  for (const r of failing) {
    const w = r.worst ? `${r.worst.dist} / ${r.worst.min}` : '—';
    lines.push(`| ${r.id} | ${r.titleHe} | ${r.tokens} | ${r.failingPairs} | ${w} |`);
  }
  if (!failing.length) lines.push('| — | none | — | 0 | — |');
  lines.push('');
  const report = lines.join('\n');
  const reportPath = join(OUT_DIR, 'token-spacing.md');
  writeFileSync(reportPath, report, 'utf8');
  return { failing, report, reportPath, url };
}

async function main() {
  const cfg = loadTokenSpacingConfig();
  const { drills } = loadShownSet();
  const items = drills.filter((d) => d.diagram).map((d) => ({ id: d.id, name: d.name, diagram: d.diagram }));
  const html = buildPage(items);
  const { server, url } = await startServer(html);
  const puppeteer = loadPuppeteerCore();
  const profile = mkdtempSync(join(tmpdir(), 'token-spacing-'));
  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/google-chrome',
      headless: true,
      userDataDir: profile,
      args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: cfg.viewportWidthPx, height: 800, deviceScaleFactor: 2 });
    await page.goto(url, { waitUntil: 'load', timeout: 120000 });
    await page.waitForSelector('.diagram svg', { timeout: 30000 });
    const results = await page.evaluate(MEASURE_FN, { minPx: cfg.minCentreToCentrePx });
    const { failing, reportPath } = writeReport({ results, cfg, url });
    const pairs = failing.reduce((s, r) => s + r.failingPairs, 0);
    console.log(`lint:token-spacing  viewport=${cfg.viewportWidthPx}  min=${cfg.minCentreToCentrePx}px  url=${url}`);
    console.log(`shown=${items.length}  measured=${results.length}  failing-diagrams=${failing.length}  failing-pairs=${pairs}  mode=${BLOCK ? 'block' : 'report'}`);
    console.log(`report=${reportPath}`);
    for (const r of failing.slice(0, 15)) {
      const w = r.worst ? ` worst ${r.worst.dist}px < ${r.worst.min}px` : '';
      console.log(`  ${r.id}  pairs=${r.failingPairs}${w}`);
    }
    if (failing.length > 15) console.log(`  … ${failing.length - 15} more`);
    if (!failing.length) console.log('lint:token-spacing OK (0 below threshold)');
    if (BLOCK && failing.length) process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(2);
  });
}

export { pairFails as _pairFails };
