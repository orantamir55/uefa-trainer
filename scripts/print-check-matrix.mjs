#!/usr/bin/env node
/** In-app field-sheet print check: many seeds × ages × durations × player counts, always 1 A4 page. */
import { spawn, execSync } from 'node:child_process';
import { ensureServer } from './ensure-server.mjs';
import { mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const PORT = Number(process.env.PRINT_CDP_PORT || 9437);
const HTTP = process.env.PRINT_HTTP || 'http://127.0.0.1:8180/index.html?seed=42';
const OUT = join(root, 'docs/print-check/matrix');
const FAST = process.argv.includes('--fast') || process.env.PRINT_FAST === '1';

const AGES = FAST
  ? [
      { ageCategory: 'U10', ageGroup: 'U9-U10', birthYear: 2017, players: 12, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, players: 14, goalkeepers: 1, formatId: 'ptp', templateId: 'u11-u12-intermediate-ptp-blocks-def-compactness' },
      { ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, players: 14, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, players: 20, goalkeepers: 2, formatId: 'eleven-v-eleven', prefer11v11: true, pitchType: 'full11', field: { lengthM: 105, widthM: 68 } },
    ]
  : [
      { ageCategory: 'U9', ageGroup: 'U9-U10', birthYear: 2018, players: 10, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U10', ageGroup: 'U9-U10', birthYear: 2017, players: 12, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, players: 14, goalkeepers: 1, formatId: 'ptp', templateId: 'u11-u12-intermediate-ptp-blocks-def-compactness' },
      { ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, players: 14, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, players: 16, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, players: 20, goalkeepers: 2, formatId: 'eleven-v-eleven', prefer11v11: true, pitchType: 'full11', field: { lengthM: 105, widthM: 68 } },
    ];

// v2.1 wave-2 hard gate: below U13 the only approved plan is Oran's session-001 topic (in possession / overload).
const YOUTH_TOPIC = { taxonomyCategory: 'in-possession', taxonomySubCategory: 'overload-numerical-advantage', gameMoment: 'inPossession', templateId: undefined };
const youthTopic = (c) => (Number(c.birthYear) >= 2015 ? { ...c, ...YOUTH_TOPIC } : c);
for (let i = 0; i < AGES.length; i++) AGES[i] = youthTopic(AGES[i]);

const DURATIONS = FAST ? [45, 75, 120] : [45, 75, 90, 120];
const SEEDS = FAST ? [42, 7, 99] : [42, 7, 99, 202, 808, 1234, 2026, 4042, 8088, 14161, 27182, 31415];
const EXTRA_COUNTS = FAST ? [] : [
  { players: 9, goalkeepers: 1 },
  { players: 17, goalkeepers: 1 },
];

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error(d.exception?.description || d.text || JSON.stringify(d));
    }
    return r.result?.value;
  }
  async wait(expression, timeout = 25000) {
    const start = Date.now();
    let last;
    while (Date.now() - start < timeout) {
      last = await this.eval(expression);
      if (last) return last;
      await sleep(150);
    }
    throw new Error(`timeout waiting for ${expression} (last=${last})`);
  }
}

async function waitJson(url, tries = 50) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return res.json();
    } catch {}
    await sleep(150);
  }
  throw new Error(`CDP not ready: ${url}`);
}

function pdfPages(path) {
  const out = execSync(`pdfinfo ${JSON.stringify(path)}`, { encoding: 'utf8' });
  const m = out.match(/Pages:\s+(\d+)/);
  const size = out.match(/Page size:\s+([\d.]+)\s+x\s+([\d.]+)/);
  return {
    pages: m ? Number(m[1]) : null,
    width: size ? Number(size[1]) : null,
    height: size ? Number(size[2]) : null,
    raw: out,
  };
}

const FILE = 'file:///workspace/soccer-trainer-v2/dist/standalone.html';

const COACH_BRIEFS = [
  { key: 's2-u13', ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, players: 14, goalkeepers: 1, durationMin: 75, formatId: 'ptp', gameMoment: 'outOfPossession', seed: 1212076680, fewerTo: 11 },
  { key: 's3-u16', ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, players: 20, goalkeepers: 2, durationMin: 75, formatId: 'eleven-v-eleven', prefer11v11: true, gameMoment: 'outOfPossession', pitchType: 'full11', field: { lengthM: 105, widthM: 68 }, seed: 1836109128, fewerTo: 17 },
  { key: 's1-u10', ageCategory: 'U9-U10', ageGroup: 'U9-U10', birthYear: 2017, players: 12, goalkeepers: 1, durationMin: 75, formatId: 'ptp', gameMoment: 'outOfPossession', seed: 1416162742, fewerTo: 9 },
  { key: 's4-senior', ageCategory: 'senior', ageGroup: 'senior', players: 14, goalkeepers: 1, durationMin: 60, formatId: 'ptp', gameMoment: 'outOfPossession', seed: 2643489527, fewerTo: 11 },
];

for (let i = 0; i < COACH_BRIEFS.length; i++) COACH_BRIEFS[i] = youthTopic(COACH_BRIEFS[i]);

async function loadApp(cdp, url) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
  });
  await cdp.send('Page.navigate', { url });
  await cdp.wait(`!!(window.__SOCCER_TRAINER__ && window.__SOCCER_TRAINER__.generateSession && window.__SOCCER_TRAINER__.state && window.__SOCCER_TRAINER__.state.data)`, 25000);
}


async function main() {
  mkdirSync(OUT, { recursive: true });
  if (!existsSync(CHROME)) throw new Error(`chrome not found at ${CHROME}`);
  await ensureServer();

  const userData = `/tmp/soccer-print-check-${process.pid}`;
  try { rmSync(userData, { recursive: true, force: true }); } catch {}
  const chromeProc = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--allow-file-access-from-files', '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${userData}`,
    '--window-size=390,844', 'about:blank',
  ], { stdio: 'ignore' });
  await waitJson(`http://127.0.0.1:${PORT}/json/version`);
  let pages = [];
  try { pages = await waitJson(`http://127.0.0.1:${PORT}/json/list`); } catch {}
  let page = (pages || []).find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  if (!page) page = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`)).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  const jobs = [];
  const routes = [
    { id: 'coach-http', url: 'http://127.0.0.1:8180/index.html', preferCSS: true, defaultMargins: false },
    { id: 'coach-file', url: FILE, preferCSS: true, defaultMargins: false },
  ];
  if (!existsSync(join(root, 'dist/standalone.html'))) {
    routes.splice(1, 1);
  }

  function pushJob(base, route, extra) {
    jobs.push({ ...base, ...route, ...extra });
  }

  // Exact coach briefs, planned + fewer, CSS page size + default Chrome margins, http + file
  for (const brief of COACH_BRIEFS) {
    for (const route of routes) {
      pushJob(brief, route, { phase: 'planned' });
      pushJob(brief, route, { phase: 'fewer', fewerTo: brief.fewerTo, players: brief.players });
      pushJob(brief, { ...route, id: route.id + '-default-margins', preferCSS: false, defaultMargins: true }, { phase: 'planned' });
      pushJob(brief, { ...route, id: route.id + '-default-margins', preferCSS: false, defaultMargins: true }, { phase: 'fewer', fewerTo: brief.fewerTo });
    }
  }

  // Broad matrix on coach print path (390 / class-only / preferCSS), planned + random fewer
  for (const seed of SEEDS) {
    for (const age of AGES) {
      for (const durationMin of DURATIONS) {
        const base = { ...age, durationMin, seed, gameMoment: 'outOfPossession' };
        pushJob(base, routes[0], { phase: 'planned' });
        const fewerTo = Math.max(6, base.players - (3 + (seed % 5)));
        if (fewerTo < base.players) pushJob(base, routes[0], { phase: 'fewer', fewerTo });
      }
    }
  }

  const results = [];
  let pass = 0;
  let fail = 0;
  let currentUrl = '';
  async function printJob(c) {
    if (currentUrl !== c.url) {
      await loadApp(cdp, c.url);
      currentUrl = c.url;
    }
    const req = {
      ageCategory: c.ageCategory, ageGroup: c.ageGroup, birthYear: c.birthYear,
      players: c.players, goalkeepers: c.goalkeepers, durationMin: c.durationMin,
      formatId: c.formatId, prefer11v11: c.prefer11v11, gameMoment: c.gameMoment || 'outOfPossession',
      pitchType: c.pitchType, field: c.field, templateId: c.templateId, seed: c.seed,
      taxonomyCategory: c.taxonomyCategory, taxonomySubCategory: c.taxonomySubCategory,
    };
    const fewerLit = c.fewerTo != null ? String(c.fewerTo) : 'null';
    await cdp.eval(`(() => {
      const api = window.__SOCCER_TRAINER__;
      const data = api.state.data;
      const req = Object.assign({}, data.defaults, ${JSON.stringify(req)});
      const ctx = {
        drillsDoc: data.drills, formatsDoc: data.formats, agesDoc: data.ages,
        rules: data.rules, principlesDoc: data.principles, templatesDoc: data.templates,
      };
      let s = api.generateSession(req, ctx, { seed: ${Number(c.seed) || 42} });
      const fewerTo = ${fewerLit};
      if (typeof fewerTo === 'number') {
        s = api.recalculateForFewerPlayers(s, fewerTo, data.rules, ctx, { goalkeepers: req.goalkeepers });
      }
      api.state.request = s.request || req;
      api.attachV2(s); // schema v2: the document the UI renders and prints
      api.state.session = s;
      api.state.view = 'plan';
      api.state.readOnly = false;
      api.render();
      return true;
    })()`);
    await cdp.wait(`!!document.querySelector('[data-testid="plan-title"]')`, 10000);
    const v2Model = await cdp.eval(`document.querySelector('[data-testid="session-output"]')?.getAttribute('data-structure-model') || ''`);
    if (!v2Model) {
      // Library coverage: with the professor's scaled drills some counts have honestly no plan (an honest message, nothing to print).
      const noPlan = await cdp.eval(`!!document.querySelector('[data-testid="topic-gap"]') && !document.querySelector('[data-testid="session-output"]')`);
      if (noPlan) { const e = new Error('no plan for this count (honest message)'); e.noPlan = true; throw e; }
      throw new Error('v2 plan not rendered');
    }
    // Coach path: classes only, no JS scale, print media via printToPDF
    await cdp.eval(`(() => {
      document.body.classList.add('print-field', 'print-sheet');
      document.body.classList.remove('print-full');
      document.body.style.removeProperty('--print-scale');
    })()`);
    const pdfOpts = c.defaultMargins
      ? { paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.4, marginBottom: 0.4, marginLeft: 0.4, marginRight: 0.4, printBackground: true, preferCSSPageSize: false }
      : { paperWidth: 8.27, paperHeight: 11.69, printBackground: true, preferCSSPageSize: true };
    const pdf = await cdp.send('Page.printToPDF', pdfOpts);
    await cdp.eval(`document.body.classList.remove('print-field', 'print-sheet'); document.body.style.removeProperty('--print-scale');`);
    return pdf;
  }

  const skipped = [];
  for (let i = 0; i < jobs.length; i++) {
    const c = jobs[i];
    const name = `${c.id}-${c.key || c.ageCategory}-${c.durationMin}-${c.players}p${c.goalkeepers}g-s${c.seed}-${c.phase}${c.fewerTo != null ? c.fewerTo : ''}`.replace(/[^A-Za-z0-9._-]/g, '_');
    const pdfPath = join(OUT, `${name}.pdf`);
    let rec = { name, route: c.id, phase: c.phase, fewerTo: c.fewerTo, ageCategory: c.ageCategory, durationMin: c.durationMin, players: c.players, seed: c.seed, ok: false };
    try {
      const pdf = await printJob(c);
      writeFileSync(pdfPath, Buffer.from(pdf.data, 'base64'));
      const info = pdfPages(pdfPath);
      rec.pages = info.pages;
      rec.width = info.width;
      rec.height = info.height;
      rec.ok = info.pages === 1;
      const a4w = 595, a4h = 842;
      if (info.width && Math.abs(info.width - a4w) > 30 && Math.abs(info.width - a4h) > 30) {
        rec.ok = false;
        rec.sizeWarning = `${info.width}x${info.height}`;
      }
    } catch (err) {
      rec.ok = false;
      rec.error = String(err.message || err);
      if (err.noPlan) { skipped.push(name); continue; }
    }
    if (rec.ok) pass += 1;
    else fail += 1;
    results.push(rec);
    if (!rec.ok) console.error('FAIL', rec.name, rec.pages, rec.error || '');
    if ((i + 1) % 20 === 0) console.log(`... ${i + 1}/${jobs.length} pass=${pass} fail=${fail}`);
  }

  const report = {
    when: new Date().toISOString(),
    fast: FAST,
    total: results.length,
    pass,
    fail,
    passRate: results.length ? pass / results.length : 0,
    byRoute: Object.fromEntries([...new Set(results.map((r) => r.route))].map((id) => {
      const rows = results.filter((r) => r.route === id);
      return [id, { total: rows.length, pass: rows.filter((r) => r.ok).length }];
    })),
    skippedNoPlan: skipped,
    failures: results.filter((r) => !r.ok),
  };
  writeFileSync(join(root, 'docs/print-check/matrix-report.json'), JSON.stringify(report, null, 2));
  console.log(`print-check ${FAST ? 'FAST' : 'FULL'}: ${pass}/${results.length} one-page (${(report.passRate * 100).toFixed(1)}%)${skipped.length ? ` · ${skipped.length} skipped: honest no-plan message` : ''}`);
  if (report.byRoute) console.log('by route', JSON.stringify(report.byRoute));
  try { cdp.ws.close(); } catch {}
  try { chromeProc.kill('SIGKILL'); } catch {}
  if (fail) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
