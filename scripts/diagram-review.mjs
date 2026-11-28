#!/usr/bin/env node
/**
 * Review sample of library diagram v2: node scripts/diagram-review.mjs <ids.txt> <outDir>
 * Writes <outDir>/index.html (name · essence · diagram only, card order) and <outDir>/<id>.png at 375px (colour).
 * Reads the pinned library (data/session_framework.pinned.json). Local headless Chrome only.
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderDiagram } from '../js/diagram.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [idsFile, outDir] = process.argv.slice(2).map((p) => resolve(p));
mkdirSync(outDir, { recursive: true });
const libRaw = readFileSync(join(root, 'data/session_framework.pinned.json'));
const lib = JSON.parse(libRaw.toString('utf8'));
const md5 = createHash('md5').update(libRaw).digest('hex');
const when = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'medium' }).format(new Date());
const byId = new Map(lib.drills.map((d) => [d.id, d]));
const ids = readFileSync(idsFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cards = ids.map((id) => {
  const d = byId.get(id);
  if (!d) return `<article class="card" id="${id}"><h3>${esc(id)}: חסר בספרייה</h3></article>`;
  return `<article class="card" id="${id}"><h3>${esc(d.name?.he || id)}</h3>
    <p class="essence"><strong>המהות:</strong> ${esc(d.essence?.he || '')}</p>
    <div class="diagram">${renderDiagram(d.diagram, { lang: 'he' })}</div>
    <p class="id">${esc(id)}</p></article>`;
});
const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=375">
<style>body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#141414;background:#fff}
.card{width:343px;padding:8px 16px 12px;box-sizing:content-box;border-bottom:1px solid #ddd}
h3{margin:4px 0;font-size:16px}.essence{margin:0 0 6px;font-size:14px;line-height:1.4}.meta{font-size:11px;color:#555;margin:8px 16px;direction:rtl}.id{font-size:10px;color:#888;direction:ltr;text-align:left;margin:4px 0 0}</style></head>
<body><p class="meta" data-library-md5="${md5}">ספרייה: data/session_framework.pinned.json · md5 <code>${md5}</code> · נוצר ${when} (שעון ישראל, Asia/Jerusalem)</p>${cards.join('\n')}</body></html>`;
writeFileSync(join(outDir, 'index.html'), html);
const require = createRequire('/workspace/qa/package.json');
const puppeteer = require('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 375, height: 800, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(join(outDir, 'index.html')).href, { waitUntil: 'load' });
  for (const id of ids) { const el = await page.$(`[id="${id}"]`); if (el) await el.screenshot({ path: join(outDir, `${id}.png`) }); }
} finally { await browser.close(); }
console.log(`${ids.length} drills → ${outDir}`);
