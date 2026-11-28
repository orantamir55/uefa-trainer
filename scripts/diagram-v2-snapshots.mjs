#!/usr/bin/env node
/**
 * Diagram v2 snapshots for human review: every fixture under tests/fixtures/diagram-v2/ rendered at a 375px phone
 * width (343px net), colour and black-and-white, to docs/diagram-v2/<id>-{color,bw}.png.
 * Uses the same local headless Chrome + puppeteer-core as scripts/print-rtl-check.mjs. No network.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderDiagram } from '../js/diagram.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(root, 'tests/fixtures/diagram-v2');
const OUT = process.env.DIAGRAM_OUT || join(root, 'docs/diagram-v2');
mkdirSync(OUT, { recursive: true });
const require = createRequire('/workspace/qa/package.json');
const puppeteer = require('puppeteer-core');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');

const fixtures = readdirSync(FIX).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(join(FIX, f), 'utf8')));
const cards = [];
for (const fx of fixtures) {
  for (const bw of [false, true]) {
    cards.push(`<article class="card" id="${fx.id}-${bw ? 'bw' : 'color'}">
      <h3>${esc(fx.name?.he)}</h3>
      <p class="essence"><strong>המהות:</strong> ${esc(fx.essence?.he)}</p>
      <div class="diagram">${renderDiagram(fx.diagram, { lang: 'he', printBw: bw })}</div>
    </article>`);
  }
}
const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=375">
<style>body{margin:0;font-family:Arial,Helvetica,sans-serif;background:#fff;color:#141414}
.card{width:343px;padding:8px 16px 12px;box-sizing:content-box;border-bottom:1px solid #ddd}
h3{margin:4px 0;font-size:16px}.essence{margin:0 0 6px;font-size:14px;line-height:1.4}</style></head>
<body>${cards.join('\n')}</body></html>`;
const tmp = mkdtempSync(join(tmpdir(), 'dgv2-'));
const file = join(tmp, 'gallery.html');
writeFileSync(file, html);
writeFileSync(join(OUT, 'gallery.html'), html);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, userDataDir: join(tmp, 'profile'),
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--allow-file-access-from-files'] });
const out = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 375, height: 800, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
  for (const fx of fixtures) {
    for (const mode of ['color', 'bw']) {
      const el = await page.$(`#${fx.id}-${mode}`);
      const p = join(OUT, `${fx.id}-${mode}.png`);
      await el.screenshot({ path: p });
      out.push(p);
    }
  }
} finally { await browser.close(); }
for (const p of out) console.log(p);
