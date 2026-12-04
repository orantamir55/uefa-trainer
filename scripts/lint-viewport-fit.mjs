#!/usr/bin/env node
/**
 * lint:viewport-fit (v2.16)
 * At 360px, no token, label, step number or arrow may go outside the diagram frame.
 * Blocking by default. --report writes the report and exits 0.
 */
import { createRequire } from 'node:module';
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { renderDiagram, isFullPitchArea211, fullscreenLayoutBox211, FULLSCREEN_WIDTH_PX, FULLSCREEN_HEIGHT_PX } from '../js/diagram.js';
import { setDiagramCoordOverrides } from '../js/diagram-coord-overrides.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
try {
  setDiagramCoordOverrides(JSON.parse(readFileSync(join(root, 'data/diagram-coord-overrides.json'), 'utf8')));
} catch { /* optional */ }

function argValue(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const BLOCK = !process.argv.includes('--report');
const DEFAULT_OUT = existsSync('/workspace/qa/v211') ? '/workspace/qa/v211' : '/tmp';
const OUT_DIR = argValue('--out', DEFAULT_OUT);

function loadPuppeteerCore() {
  const tries = [join(root, 'package.json'), join(root, 'node_modules/puppeteer-core/package.json')];
  const errs = [];
  for (const loc of tries) {
    try { return createRequire(loc)('puppeteer-core'); } catch (err) { errs.push(`${loc}: ${err.message}`); }
  }
  throw new Error(`puppeteer-core not found. Tried:\n${errs.join('\n')}`);
}
function titleHe(item) {
  const n = item?.name;
  if (n && typeof n === 'object') return n.he || n.en || item.id;
  return n || item.id;
}
function escAttr(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function buildPage(items) {
  const sections = items.map((item) => {
    const full = isFullPitchArea211(item.diagram);
    const box = full ? fullscreenLayoutBox211(item.diagram) : null;
    const html = renderDiagram(item.diagram, {
      lang: 'he', drillId: item.id, tier: 'mobile',
      widthPx: full ? FULLSCREEN_WIDTH_PX : 360,
      context: full ? { fullscreen: true, maxHPx: FULLSCREEN_HEIGHT_PX, minHPx: 0 } : {},
    });
    const cls = full ? (box?.rotate ? 'probe is-full-pitch is-tall' : 'probe is-full-pitch') : 'probe';
    return `<section class="${cls}" data-drill-id="${escAttr(item.id)}" data-title-he="${escAttr(titleHe(item))}">
  <div class="diagram" data-testid="field-diagram">${html}</div>
</section>`;
  }).join('\n');
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/css/styles.css">
<style>
  .field-mode { padding: 0; }
  .probe { margin: 0 0 24px; width: 360px; }
  .probe .diagram { width: 360px; margin: 0; border: 2px solid #141414; padding: 0; max-width: none; box-sizing: border-box; overflow: hidden; }
  .probe .diagram svg { width: 100%; max-width: 100%; min-height: 0; height: auto; display: block; }
  .probe.is-full-pitch { width: 740px; }
  .probe.is-full-pitch .diagram, .probe.is-full-pitch .diagram svg { width: 740px; max-height: 360px; }
  .probe.is-full-pitch.is-tall { width: 360px; }
  .probe.is-full-pitch.is-tall .diagram, .probe.is-full-pitch.is-tall .diagram svg { width: 360px; max-height: 740px; }
</style></head>
<body><div class="field-mode">${sections}</div></body></html>`;
}

function startServer(html) {
  const cssPath = join(root, 'css/styles.css');
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/' || url.pathname === '/index.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); return;
      }
      if (url.pathname === '/css/styles.css') {
        res.writeHead(200, { 'content-type': 'text/css; charset=utf-8' });
        createReadStream(cssPath).pipe(res); return;
      }
      res.writeHead(404); res.end('not found');
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port, url: `http://127.0.0.1:${port}/` });
    });
  });
}

const MEASURE_FN = () => [...document.querySelectorAll('.probe')].map((probe) => {
  const frame = probe.querySelector('.diagram');
  const fr = frame.getBoundingClientRect();
  const slop = 0.6;
  const kinds = [
    ['token', 'g[data-kind="player"]'],
    ['label', 'g[data-zone-label], text[data-dim], text[data-zone-label]:not(g[data-zone-label] text)'],
    ['number', 'g[data-order]'],
    ['arrow', 'g[data-kind="arrow"], path[data-kind="arrow"], [data-kind="arrow"]'],
  ];
  const overflows = [];
  for (const svg of frame.querySelectorAll('svg[data-diagram-id]')) {
    const sr = svg.getBoundingClientRect();
    const box = {
      left: Math.max(fr.left, sr.left),
      right: Math.min(fr.right, sr.right),
      top: Math.max(fr.top, sr.top),
      bottom: Math.min(fr.bottom, sr.bottom),
    };
    for (const [kind, sel] of kinds) {
      for (const el of svg.querySelectorAll(sel)) {
        if (kind === 'label' && (el.closest('g[data-kind="player"]') || el.closest('g[data-order]'))) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const dx = Math.max(0, box.left - r.left, r.right - box.right);
        const dy = Math.max(0, box.top - r.top, r.bottom - box.bottom);
        if (dx > slop || dy > slop) {
          overflows.push({ kind, dx: Math.round(dx * 10) / 10, dy: Math.round(dy * 10) / 10 });
        }
      }
    }
  }
  return {
    id: probe.getAttribute('data-drill-id'),
    titleHe: probe.getAttribute('data-title-he'),
    overflows: overflows.length,
    byKind: overflows.reduce((a, o) => { a[o.kind] = (a[o.kind] || 0) + 1; return a; }, {}),
    worst: overflows.slice().sort((a, b) => (b.dx + b.dy) - (a.dx + a.dy))[0] || null,
  };
});

function writeReport(results, url) {
  mkdirSync(OUT_DIR, { recursive: true });
  const failing = results.filter((r) => r.overflows > 0);
  const lines = [
    '# lint:viewport-fit (360px)',
    '',
    `url=${url}`,
    `measured=${results.length}  failing=${failing.length}  overflow-items=${failing.reduce((s, r) => s + r.overflows, 0)}`,
    '',
  ];
  for (const r of failing) {
    const w = r.worst ? ` worst ${r.worst.kind} dx=${r.worst.dx} dy=${r.worst.dy}` : '';
    lines.push(`- ${r.id}  overflows=${r.overflows}  ${JSON.stringify(r.byKind)}${w}`);
  }
  const reportPath = join(OUT_DIR, 'viewport-fit.md');
  writeFileSync(reportPath, lines.join('\n') + '\n');
  return { failing, reportPath };
}

async function main() {
  const drills = (JSON.parse(readFileSync(join(root, 'data/drills.json'), 'utf8')).drills || []).filter((d) => d.diagram);
  const items = drills.map((d) => ({ id: d.id, name: d.name, diagram: d.diagram }));
  const html = buildPage(items);
  const { server, url } = await startServer(html);
  const puppeteer = loadPuppeteerCore();
  const profile = mkdtempSync(join(tmpdir(), 'viewport-fit-'));
  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/google-chrome', headless: true, userDataDir: profile,
      args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: Math.max(360, FULLSCREEN_WIDTH_PX + 40), height: 900, deviceScaleFactor: 2 });
    await page.goto(url, { waitUntil: 'load', timeout: 120000 });
    await page.waitForSelector('.diagram svg', { timeout: 30000 });
    const results = await page.evaluate(MEASURE_FN);
    const { failing, reportPath } = writeReport(results, url);
    console.log(`lint:viewport-fit  viewport=360  url=${url}`);
    console.log(`shown=${items.length}  measured=${results.length}  failing=${failing.length}  overflows=${failing.reduce((s, r) => s + r.overflows, 0)}  mode=${BLOCK ? 'block' : 'report'}`);
    console.log(`report=${reportPath}`);
    for (const r of failing.slice(0, 20)) {
      const w = r.worst ? ` worst ${r.worst.kind} ${r.worst.dx}/${r.worst.dy}` : '';
      console.log(`  ${r.id}  overflows=${r.overflows}${w}`);
    }
    if (failing.length > 20) console.log(`  … ${failing.length - 20} more`);
    if (!failing.length) console.log('lint:viewport-fit OK (0 outside the frame)');
    if (BLOCK && failing.length) process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((err) => { console.error(err); process.exit(2); });
}
export { MEASURE_FN };
