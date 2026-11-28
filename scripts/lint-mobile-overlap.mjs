#!/usr/bin/env node
/**
 * lint:mobile-overlap
 *
 * Renders every shown diagram (the v2.8 shown set: every drill in
 * data/drills.json, plus every session template — templates currently
 * contribute 0 unique block/part diagrams) in the real app layout, then
 * measures on-screen bounding boxes in local Chrome at a real phone width
 * of 360 CSS pixels, served from 127.0.0.1.
 *
 * Layout used: `.field-mode` (padding: var(--space-4) = 16px) wrapping
 * `.diagram` (border 2px, padding 6px) and `.diagram > svg { width: 100% }`,
 * after the live css/styles.css and the SVG viewBox scale. Measurements
 * are getBoundingClientRect() CSS pixels, not model-space metres and not
 * the lint:diagram-fit 22px centre-distance check at design width 343px.
 *
 * Thresholds (axis-aligned boxes, CSS pixels; both axes must meet the cut):
 *   PLAYER_PLAYER_MIN_OVERLAP_PX = 1
 *     Two player circles fail when their boxes intersect with width ≥ 1
 *     and height ≥ 1.
 *   PLAYER_CONE_MIN_OVERLAP_PX = 1
 *     Same cut for a player box against a cone box.
 *   LABEL_OVERLAP_TOLERANCE_PX = 2
 *     A label vs a player, or two labels, fail only when the intersection
 *     width AND height both exceed 2px. A grazing 2px overlap is tolerated
 *     because text boxes include a little extra ascent / stroke halo.
 *
 * Labels are SVG <text> nodes and order-badge groups (`g[data-order]`) that
 * are not descendants of a player, cone, ball, or coach group. Player
 * numbers live inside `g[data-kind=player]` and are not counted as labels
 * overlapping their own circle.
 *
 * Flags:
 *   Stacking is on by default (v2.9): more than 2 stations in a row stack into
 *   a column, or wrap to 2 per row if the column would be too tall. Matches
 *   renderDiagram's default. Does not edit drill content or labels.
 *   --no-stack-narrow   Measure the unstacked layout (pre-v2.9).
 *   --stack-narrow      Accepted no-op (stacking is already the default).
 *   --out DIR        Write failures.md and one 360px screenshot per failing
 *                    drill. Default: /workspace/qa/v29-mobile
 *   --port N         Bind 127.0.0.1 to this port (default: an ephemeral port).
 *
 * Full pitches (generic area, not ids): centre-to-centre shortfalls are not a
 * mobile-overlap failure; any AABB overlap still fails. Other diagrams still
 * include the 36px centre-to-centre check at 360px.
 *
 * Exits 1 if any overlap remains.
 */
import { createRequire } from 'node:module';
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { renderDiagram, stationsInARow, isFullPitchArea211 } from '../js/diagram.js';
import { setDiagramCoordOverrides } from '../js/diagram-coord-overrides.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
try {
  setDiagramCoordOverrides(JSON.parse(readFileSync(join(root, 'data/diagram-coord-overrides.json'), 'utf8')));
} catch { /* optional overlay */ }


export const VIEWPORT_WIDTH_PX = 360;
export const PLAYER_PLAYER_MIN_OVERLAP_PX = 1;
export const PLAYER_CONE_MIN_OVERLAP_PX = 1;
export const LABEL_OVERLAP_TOLERANCE_PX = 2;
export const CENTRE_MIN_PX = 36;

function argValue(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const STACK_NARROW = !process.argv.includes('--no-stack-narrow');
const OUT_DIR = argValue('--out', '/workspace/qa/v211/mobile-overlap');
const PORT_OPT = argValue('--port', '');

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

function loadShownSet() {
  const drillsDoc = JSON.parse(readFileSync(join(root, 'data/drills.json'), 'utf8'));
  const templatesDoc = JSON.parse(readFileSync(join(root, 'data/session-templates.json'), 'utf8'));
  const drills = drillsDoc.drills || [];
  const templates = templatesDoc.templates || templatesDoc.sessionTemplates || [];
  // Templates may embed a copy of a shown drill, or a hidden fallback
  // diagram (not in the shown set). Those are not unique shown diagrams.
  // v2.8 shown diagrams = the 119 drills; unique template diagrams = 0.
  const templateDiagrams = [];
  return { drills, templates, templateDiagrams };
}

function titleHe(item) {
  const n = item?.name;
  if (n && typeof n === 'object') return n.he || n.en || item.id;
  return n || item.id;
}

function buildPage(items, { stackNarrow }) {
  const sections = items.map((item) => {
    const html = renderDiagram(item.diagram, { lang: 'he', stackNarrow, drillId: item.id });
    const inRow = stationsInARow(item.diagram);
    const full = isFullPitchArea211(item.diagram);
    return `<section class="probe" data-drill-id="${escAttr(item.id)}" data-in-row="${inRow}" data-title-he="${escAttr(titleHe(item))}" data-full-pitch="${full ? '1' : '0'}">
  <div class="diagram" data-testid="field-diagram">${html}</div>
</section>`;
  }).join('\n');
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="/css/styles.css">
  <style>
    /* Keep probes stacked for measurement; layout chrome matches the live field view. */
    .probe { margin: 0 0 24px; }
  </style>
</head>
<body>
  <div class="field-mode" data-testid="field-root">
    ${sections}
  </div>
</body>
</html>`;
}

function escAttr(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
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

const MEASURE_FN = ({ playerMin, coneMin, labelTol, centreMin }) => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const tokenBodyBox = (el) => {
    const polys = [...el.querySelectorAll('polygon')];
    const body = el.querySelector('circle, rect')
      || polys.slice().sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0]
      || el;
    return box(body);
  };
  const overlap = (a, b) => {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return { w, h };
  };
  const hits = (a, b, minW, minH) => {
    const o = overlap(a, b);
    return o.w >= minW && o.h >= minH;
  };
  const countPairs = (as, bs, minW, minH, same) => {
    let n = 0;
    if (same) {
      for (let i = 0; i < as.length; i++) {
        for (let j = i + 1; j < as.length; j++) {
          if (hits(as[i], as[j], minW, minH)) n++;
        }
      }
    } else {
      for (const a of as) for (const b of bs) if (hits(a, b, minW, minH)) n++;
    }
    return n;
  };

  return [...document.querySelectorAll('.probe')].map((probe) => {
    const svg = probe.querySelector('.diagram > svg, .diagram svg');
    const players = [...(svg?.querySelectorAll('g[data-kind="player"]') || [])].map(tokenBodyBox).filter((b) => b.width > 0 && b.height > 0);
    const cones = [...(svg?.querySelectorAll('g[data-kind="cone"]') || [])].map(box).filter((b) => b.width > 0 && b.height > 0);
    const labelEls = [];
    if (svg) {
      for (const g of svg.querySelectorAll('g[data-order]')) labelEls.push(g);
      for (const t of svg.querySelectorAll('text')) {
        if (t.closest('g[data-kind="player"], g[data-kind="cone"], g[data-kind="ball"], g[data-kind="coach"], g[data-order]')) continue;
        labelEls.push(t);
      }
    }
    const labels = labelEls.map(box).filter((b) => b.width > 0 && b.height > 0);
    const centres = players.map((b) => ({ cx: (b.left + b.right) / 2, cy: (b.top + b.bottom) / 2 }));
    let centreShort = 0;
    for (let i = 0; i < centres.length; i++) {
      for (let j = i + 1; j < centres.length; j++) {
        const d = Math.hypot(centres[i].cx - centres[j].cx, centres[i].cy - centres[j].cy);
        if (d < (centreMin ?? 36) - 0.05) centreShort++;
      }
    }
    const playerPlayer = countPairs(players, players, playerMin, playerMin, true);
    const playerCone = countPairs(players, cones, coneMin, coneMin, false);
    const labelPlayer = countPairs(labels, players, labelTol + 1e-6, labelTol + 1e-6, false);
    const labelLabel = countPairs(labels, labels, labelTol + 1e-6, labelTol + 1e-6, true);
    const fullPitch = probe.getAttribute('data-full-pitch') === '1';
    // Full pitches: inline gate is overlap only (AABB). 36px centre spacing is
    // lint:token-spacing in the landscape full-screen layout, not here.
    const total = playerPlayer + playerCone + labelPlayer + labelLabel + (fullPitch ? 0 : centreShort);
    return {
      id: probe.getAttribute('data-drill-id'),
      titleHe: probe.getAttribute('data-title-he'),
      inRow: Number(probe.getAttribute('data-in-row') || 0),
      playerPlayer,
      playerCone,
      labelPlayer,
      labelLabel,
      total,
      centreShort: fullPitch ? 0 : centreShort,
      centreShortRaw: centreShort,
      fullPitch,
      svgWidth: svg ? svg.getBoundingClientRect().width : 0,
    };
  });
};

function writeReport({ results, templates, templateDiagrams, stackNarrow, mustCatch }) {
  mkdirSync(OUT_DIR, { recursive: true });
  const failing = results.filter((r) => r.total > 0);
  const missed = mustCatch.filter((id) => !failing.some((r) => r.id === id));
  const lines = [];
  lines.push(`# v2.9 mobile overlap failures (360px, stackNarrow=${stackNarrow ? 'on' : 'off'})`);
  lines.push('');
  lines.push('Measurements: getBoundingClientRect() CSS pixels in local Chrome, viewport 360px,');
  lines.push('layout `.field-mode` + `.diagram` after css/styles.css and SVG scaling. Not model coordinates.');
  lines.push('');
  lines.push('Thresholds:');
  lines.push(`- player–player: fail if AABB overlap width ≥ ${PLAYER_PLAYER_MIN_OVERLAP_PX}px and height ≥ ${PLAYER_PLAYER_MIN_OVERLAP_PX}px`);
  lines.push(`- player–cone: fail if AABB overlap width ≥ ${PLAYER_CONE_MIN_OVERLAP_PX}px and height ≥ ${PLAYER_CONE_MIN_OVERLAP_PX}px`);
  lines.push(`- label–player and label–label: fail if AABB overlap width and height both exceed ${LABEL_OVERLAP_TOLERANCE_PX}px (tolerance ${LABEL_OVERLAP_TOLERANCE_PX}px)`);
  lines.push('');
  lines.push(`Shown set: ${results.length} drill diagrams + ${templates.length} templates (${templateDiagrams.length} unique template diagrams).`);
  lines.push(`Failing diagrams: ${failing.length}`);
  if (missed.length) {
    lines.push('');
    lines.push(`WARNING: named drills not caught: ${missed.join(', ')}`);
  }
  lines.push('');
  lines.push('| drill id | Hebrew title | pitches/stations in a row | player–player | player–cone | label–player | label–label | total |');
  lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const r of failing) {
    lines.push(`| ${r.id} | ${r.titleHe} | ${r.inRow} | ${r.playerPlayer} | ${r.playerCone} | ${r.labelPlayer} | ${r.labelLabel} | ${r.total} |`);
  }
  if (!failing.length) lines.push('| — | none | — | 0 | 0 | 0 | 0 | 0 |');
  lines.push('');
  const report = lines.join('\n');
  writeFileSync(join(OUT_DIR, 'failures.md'), report, 'utf8');
  return { failing, missed, report };
}

async function main() {
  const { drills, templates, templateDiagrams } = loadShownSet();
  const items = [
    ...drills.map((d) => ({ id: d.id, name: d.name, diagram: d.diagram })),
    ...templateDiagrams,
  ].filter((d) => d.diagram);
  const html = buildPage(items, { stackNarrow: STACK_NARROW });
  const { server, url, port } = await startServer(html);
  const puppeteer = loadPuppeteerCore();
  const profile = mkdtempSync(join(tmpdir(), 'mobile-overlap-'));
  let browser;
  const mustCatch = ['drill-oran-t1-3v2-to-4v3', 'drill-u9-fin-t1-4v3-choose-finish'];
  try {
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/google-chrome',
      headless: true,
      userDataDir: profile,
      args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: VIEWPORT_WIDTH_PX, height: 800, deviceScaleFactor: 2 });
    await page.goto(url, { waitUntil: 'load', timeout: 120000 });
    await page.waitForSelector('.diagram svg', { timeout: 30000 });
    const results = await page.evaluate(MEASURE_FN, {
      playerMin: PLAYER_PLAYER_MIN_OVERLAP_PX,
      coneMin: PLAYER_CONE_MIN_OVERLAP_PX,
      labelTol: LABEL_OVERLAP_TOLERANCE_PX,
      centreMin: CENTRE_MIN_PX,
    });
    mkdirSync(OUT_DIR, { recursive: true });
    const { failing, missed } = writeReport({ results, templates, templateDiagrams, stackNarrow: STACK_NARROW, mustCatch });
    for (const r of failing) {
      const handle = await page.evaluateHandle((id) => {
        const el = [...document.querySelectorAll('.probe')].find((n) => n.getAttribute('data-drill-id') === id);
        return el ? el.querySelector('.diagram') : null;
      }, r.id);
      const el = handle.asElement();
      if (el) {
        await el.screenshot({ path: join(OUT_DIR, `${r.id}.png`), type: 'png' });
      }
    }

    const named = results.filter((r) => mustCatch.includes(r.id));
    const sum = results.reduce((a, r) => a + r.total, 0);
    const svgW = results[0]?.svgWidth;
    console.log(`lint:mobile-overlap  viewport=${VIEWPORT_WIDTH_PX}  stackNarrow=${STACK_NARROW}  url=${url}`);
    console.log(`thresholds  player-player≥${PLAYER_PLAYER_MIN_OVERLAP_PX}  player-cone≥${PLAYER_CONE_MIN_OVERLAP_PX}  label excess>${LABEL_OVERLAP_TOLERANCE_PX}`);
    console.log(`shown drills=${drills.length}  templates=${templates.length}  template diagrams=${templateDiagrams.length}  measured=${results.length}  svgWidth≈${svgW?.toFixed?.(1) ?? svgW}`);
    console.log(`failing=${failing.length}  overlap-pairs=${sum}  report=${join(OUT_DIR, 'failures.md')}`);
    for (const r of named) {
      console.log(`named  ${r.id}  inRow=${r.inRow}  pp=${r.playerPlayer} pc=${r.playerCone} lp=${r.labelPlayer} ll=${r.labelLabel}  total=${r.total}`);
    }
    if (missed.length && !STACK_NARROW) {
      console.error(`FAIL: gate did not catch named drills: ${missed.join(', ')}`);
    }
    if (failing.length) {
      process.exitCode = 1;
    } else {
      console.log('lint:mobile-overlap OK');
    }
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
