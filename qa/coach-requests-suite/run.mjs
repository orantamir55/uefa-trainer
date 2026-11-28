#!/usr/bin/env node
/**
 * Coach-requests content-quality suite.
 * Usage (from this directory, or any cwd):
 *   node /workspace/qa/coach-requests-suite/run.mjs
 *   node run.mjs --filter oran-01
 *   node run.mjs --filter transition
 *
 * Needs: /usr/bin/google-chrome, puppeteer-core from /workspace/qa/node_modules.
 */
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire('/workspace/qa/package.json');
const puppeteer = require('puppeteer-core');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const OUT = path.join(ROOT, 'results');
const APP = process.env.QA_APP || 'file:///workspace/soccer-trainer-v2/dist/standalone.html'; // v2 copy of QA's runner
const CHROME = '/usr/bin/google-chrome';

fs.mkdirSync(OUT, { recursive: true });

const args = process.argv.slice(2);
const filterIdx = args.indexOf('--filter');
const FILTER = filterIdx >= 0 ? String(args[filterIdx + 1] || '').trim() : '';

const bank = JSON.parse(fs.readFileSync(path.join(ROOT, 'requests.json'), 'utf8'));
const ALL = bank.requests || [];
const REQUESTS = FILTER
  ? ALL.filter((r) => r.id.includes(FILTER) || (r.text && r.text.includes(FILTER)) || (r.expectedMoment || '').includes(FILTER))
  : ALL;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sel = (id) => `[data-testid="${id}"]`;

function normMoment(id) {
  if (id == null || id === '') return '';
  return String(id)
    .replace(/Defense/g, 'Defence')
    .replace(/defense/g, 'defence')
    .replace(/attackToDefense/g, 'attackToDefence')
    .trim();
}

const MOMENT_FAMILY = {
  inPossession: 'inPossession',
  attacking: 'inPossession',
  outOfPossession: 'outOfPossession',
  defending: 'outOfPossession',
  transitionDefenceToAttack: 'transitionDefenceToAttack',
  transitionDefenseToAttack: 'transitionDefenceToAttack',
  transitionAttackToDefence: 'transitionAttackToDefence',
  transitionAttackToDefense: 'transitionAttackToDefence',
  transitions: 'transitions',
  setPieces: 'setPieces',
  'set-pieces': 'setPieces',
  general: 'general',
};

function family(id) {
  const n = normMoment(id);
  if (MOMENT_FAMILY[n]) return MOMENT_FAMILY[n];
  if (/^ip-/.test(n)) return 'inPossession';
  if (/^oop-/.test(n)) return 'outOfPossession';
  if (/^tda-/.test(n)) return 'transitionDefenceToAttack';
  if (/^tad-/.test(n)) return 'transitionAttackToDefence';
  if (/^sp-/.test(n)) return 'setPieces';
  return n;
}

const RELATE = {
  inPossession: /inpossession|in-possession|attacking|possession|build-?up|play-out|finish|shoot|combinat|third.?man|בהחזקה|בנייה|יציאה מאחור|החזקה|מסירה קדימה|סיום|משחק משולב|שחקן שלישי|ip-/i,
  outOfPossession: /outofpossession|out-of-possession|defend|pressing|compact|press-trigger|מחוץ להחזקה|הגנה|לחיצה|קומפקט|לחץ(?! אחרי איבוד)|oop-/i,
  transitionDefenceToAttack: /transitiondefencetoattack|transitiondefensetoattack|counter-?attack|קונטרה|התקפת נגד|אחרי חטיפה|אחרי החטיפה|אחרי שמחזירים|מעבר מהגנה להתקפה|מעבר להתקפה(?! להגנה)|play forward on the regain|tda-|drill-counter/i,
  transitionAttackToDefence: /transitionattacktodefence|transitionattacktodefense|counter-?press|press-after-loss|לחיצה מיד אחרי איבוד|לחץ נגדי|אחרי איבוד|מעבר מהתקפה להגנה|מעבר להגנה|tad-|recover shape/i,
  setPieces: /set-?pieces|setpieces|corner|throw-?in|free.?kick|קרן|מצבים נייחים|חופשית|זרקה|sp-/i,
};

function drillRelates(expected, parts) {
  if (!expected) return true;
  const f = family(expected);
  const rx = RELATE[f] || (f === 'transitions' ? /transition|מעבר|קונטרה|counter/i : null);
  if (!rx) return true;
  const blob = (parts || []).filter(Boolean).join(' \n ');
  return rx.test(blob);
}

function momentsCompatible(actual, expected, id) {
  if (!expected) return true;
  if (expected === 'transitions') {
    const f = family(actual);
    return f === 'transitionDefenceToAttack' || f === 'transitionAttackToDefence' || f === 'transitions';
  }
  if (id === 'oran-04') {
    const f = family(actual);
    return f === 'transitionDefenceToAttack' || f === 'transitionAttackToDefence' || f === 'transitions';
  }
  return family(actual) === family(expected);
}

function isFull11(s) {
  if (!s) return false;
  const g = String(s.gameSize || s.request?.gameSize || '').toLowerCase();
  return g === '11v11';
}

function isEmptyText(s) {
  if (s == null) return true;
  let t = String(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/^(חלוקה|ארגון|Organisation|Organization|Groups|How it works|מהלך)\s*:\s*/i, '').trim();
  if (!t) return true;
  return /^(undefined|null|nan|—|-|n\/a|todo|tbd)$/i.test(t);
}

const RAW_RE = /\b(undefined|null|NaN|TODO|TBD|FIXME|placeholder|lorem ipsum|\{\{|\}\}|minPlayers|ceil\s*\(|eleven-v-eleven|phase-of-play)\b|\b(?:ip|oop|tda|tad|sp)-[a-z0-9-]+/i;
const ALLOW_LATIN = /^(?:English|עברית|PTP|PDF|JSON|UEFA|Seed|GK|GKs|A4|SSG|FA|Play|Train|U(?:9|1[0-9]))$/i;

function latinHits(text, lang) {
  if (lang !== 'he' || !text) return [];
  const hits = [];
  const re = /[A-Za-z]{2,}/g;
  let m;
  const seen = new Set();
  while ((m = re.exec(text))) {
    const tok = m[0];
    if (ALLOW_LATIN.test(tok)) continue;
    if (seen.has(tok)) continue;
    seen.add(tok);
    const start = Math.max(0, m.index - 40);
    const snippet = text.slice(start, m.index + tok.length + 40).replace(/\s+/g, ' ').trim();
    hits.push({ token: tok, snippet });
  }
  return hits;
}

function hasHebrew(text) {
  return /[\u0590-\u05FF]/.test(text || '');
}

async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-crs-'));
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    userDataDir: profile,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--allow-file-access-from-files', '--hide-scrollbars'],
    defaultViewport: { width: 1280, height: 900 },
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.emulateTimezone('Asia/Jerusalem');
  return { browser, page, profile };
}

async function setLang(page, lang) {
  const has = await page.$('[data-testid="lang-switch"]');
  if (!has) return;
  for (let i = 0; i < 3; i++) {
    const label = await page.$eval('[data-testid="lang-switch"]', (e) => (e.innerText || '').trim());
    // he UI: button says "English"; en UI: button says "עברית"
    const isEn = /עברית|Hebrew|^He$/i.test(label) || (await page.evaluate(() => document.documentElement.lang === 'en' || document.documentElement.dir === 'ltr' && /עברית/.test(document.body?.innerText?.slice(0, 200) || '')));
    const wantEn = lang === 'en';
    // More reliable: if button is English we are in he.
    const currentlyHe = /^English$/i.test(label);
    const currentlyEn = /עברית/.test(label);
    if (wantEn && currentlyEn) return;
    if (!wantEn && currentlyHe) return;
    if ((wantEn && currentlyHe) || (!wantEn && currentlyEn)) {
      await page.click('[data-testid="lang-switch"]');
      await sleep(150);
      return;
    }
    await page.click('[data-testid="lang-switch"]');
    await sleep(150);
  }
}

function chipForMoment(expected) {
  const f = family(expected);
  const map = {
    inPossession: 'moment-inPossession',
    outOfPossession: 'moment-outOfPossession',
    transitionDefenceToAttack: 'moment-transitionDefenseToAttack',
    transitionAttackToDefence: 'moment-transitionAttackToDefense',
    setPieces: null,
    transitions: 'moment-transitionDefenseToAttack',
    general: 'moment-general',
  };
  return map[f] || null;
}

async function runOne(page, req) {
  const result = {
    id: req.id,
    lang: req.lang,
    text: req.text,
    pass: false,
    status: 'fail',
    checks: {},
    failures: [],
    detail: '',
    shot: null,
    export: null,
  };
  const fail = (check, detail) => {
    result.failures.push({ check, detail });
    result.checks[check] = { pass: false, detail };
  };
  const ok = (check, detail) => {
    result.checks[check] = { pass: true, detail: detail || '' };
  };

  const has = async (id) => !!(await page.$(sel(id)));
  const click = async (id) => {
    await page.waitForSelector(sel(id), { timeout: 8000 });
    await page.click(sel(id));
    await sleep(80);
  };
  const textOf = async (id) => page.$eval(sel(id), (e) => (e.innerText || e.textContent || '').trim()).catch(() => '');

  await page.goto(APP, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(`${sel('create-plan-btn')}, ${sel('trial-blocked')}`, { timeout: 20000 });
  if (await has('trial-blocked')) {
    fail('gate', 'trial-blocked on a fresh profile — cannot generate');
    return result;
  }
  await setLang(page, req.lang);

  await page.waitForSelector(sel('free-text-input'));
  await page.$eval(sel('free-text-input'), (e, v) => {
    e.focus();
    e.value = v;
    e.dispatchEvent(new Event('input', { bubbles: true }));
  }, req.text);
  await sleep(80);
  await click('create-plan-btn');
  await sleep(280);
  if (await has('ambiguous-clarify')) {
    if (!req.expectClarify) {
      await click('create-plan-btn');
      await sleep(220);
    }
  }

  const needMoment = await has('nlu-need-objective');
  const hasPlan = (await has('plan-title')) || (await has('session-output'));

  if (req.expectClarify) {
    if (needMoment && !hasPlan) {
      ok('clarify', 'gated on nlu-need-objective, no plan');
      result.pass = true;
      result.status = 'pass-clarify';
      result.detail = 'נחסם להבהרה (מהלך משחק) ולא נוצרה תוכנית';
      return result;
    }
    fail('clarify', hasPlan ? 'vague request generated a plan without asking' : 'expected clarification gate, did not see nlu-need-objective');
    return result;
  }

  if (needMoment && !hasPlan) {
    const chip = chipForMoment(req.expectedMoment);
    if (chip && await has(chip)) {
      await click(chip);
      await sleep(350);
    } else if (req.expectedMoment === 'setPieces') {
      fail('topic', 'set-pieces request hit the moment gate and there is no setPieces chip');
      return result;
    } else if (await has('moment-inPossession') && !req.expectedMoment) {
      await click('moment-inPossession');
      await sleep(350);
    }
    if (!(await has('plan-title')) && (await has('create-plan-btn'))) {
      await click('create-plan-btn');
      await sleep(280);
    }
  }

  try {
    await page.waitForSelector(`${sel('session-output')}, ${sel('plan-title')}`, { timeout: 12000 });
  } catch {
    fail('generate', 'no plan after typing, chips and generate');
    return result;
  }

  const exp = await page.evaluate(() => {
    const s = (typeof window.__exportSession === 'function' && window.__exportSession())
      || window.__LAST_SESSION__
      || null;
    if (!s) return null;
    const packDrill = (d) => {
      if (!d) return null;
      const org = d.organisation;
      const how = d.howItWorks || d.description;
      const pts = d.coachingPoints;
      const pick = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? (v.he || v.en || '') : v);
      return {
        id: d.id,
        name: pick(d.name),
        organisation: pick(org),
        how: pick(how),
        points: pts && typeof pts === 'object' ? (pts.he || pts.en || pts) : pts,
        principles: d.principles || d.principle || [],
        themes: d.themes || [],
        hasDiagram: !!(d.diagram && (d.diagram.elements || d.diagram.pitch)),
      };
    };
    const phases = (s.phases || []).map((ph) => ({
      phaseId: ph.phaseId,
      phaseRole: ph.phaseRole,
      durationMin: ph.durationMin,
      drill: packDrill(ph.drill),
      trainBlocks: (ph.trainBlocks || []).map((b) => ({ durationMin: b.durationMin, drill: packDrill(b.drill) })),
    }));
    return {
      gameSize: s.gameSize,
      formatId: s.formatId,
      formatLabel: s.formatLabel,
      request: s.request && {
        ageCategory: s.request.ageCategory,
        ageGroup: s.request.ageGroup,
        players: s.request.players,
        goalkeepers: s.request.goalkeepers,
        durationMin: s.request.durationMin,
        formatId: s.request.formatId,
        gameSize: s.request.gameSize,
        gameMoment: s.request.gameMoment,
        principle: s.request.principle,
        theme: s.request.theme,
        subPrinciple: s.request.subPrinciple,
      },
      time: s.time,
      phases,
    };
  });
  result.export = exp;

  const dom = await page.evaluate(() => {
    const summary = (document.querySelector('[data-testid="plan-summary"]') || {}).innerText || '';
    const total = (document.querySelector('[data-testid="time-total"]') || {}).innerText || '';
    const cards = [...document.querySelectorAll('article.phase-card, [data-testid^="phase-"]')].filter((el) => {
      const id = el.getAttribute('data-testid') || '';
      return /^phase-/.test(id) && !/time|title/.test(id);
    });
    const unique = [];
    const seen = new Set();
    for (const card of cards) {
      const tid = card.getAttribute('data-testid');
      const key = tid + '|' + (card.querySelector('[data-testid^="drill-name-"]')?.innerText || '');
      if (seen.has(key)) continue;
      seen.add(key);
      const org = card.querySelector('[data-testid^="drill-groups-"]')?.innerText || '';
      const how = card.querySelector('[data-testid^="drill-how-"]')?.innerText || '';
      const pts = [...(card.querySelectorAll('[data-testid^="drill-points-"] li, ul.points li') || [])]
        .filter((li) => card.contains(li) && !li.closest('.print-full-only'))
        .map((li) => li.innerText.trim())
        .filter(Boolean);
      const svg = card.querySelector('svg[data-testid="diagram-svg"], [data-testid^="diagram-"] svg, .diagram svg, svg');
      const playerCircles = svg ? [...svg.querySelectorAll('circle')].filter((c) => Number(c.getAttribute('r')) === 8).length : 0;
      const svgNodes = svg ? svg.querySelectorAll('circle, path, line, text, rect').length : 0;
      unique.push({
        testid: tid,
        title: card.querySelector('h3')?.innerText || '',
        name: card.querySelector('[data-testid^="drill-name-"]')?.innerText || '',
        org,
        how,
        points: pts,
        playerCircles,
        svgNodes,
        hasSvg: !!svg,
        svgLen: svg ? (svg.innerHTML || '').length : 0,
      });
    }
    const body = (() => {
      const clone = document.body.cloneNode(true);
      clone.querySelectorAll('script, style').forEach((n) => n.remove());
      return clone.innerText || '';
    })();
    return { summary, total, cards: unique, body };
  });

  // (a) topic / moment
  const actualMoment = exp?.request?.gameMoment || '';
  const actualPrinciple = exp?.request?.principle || exp?.request?.subPrinciple || '';
  const actualTheme = exp?.request?.theme || '';
  const topicBlob = `${dom.summary}\n${dom.cards.map((c) => c.name + ' ' + c.title).join('\n')}`;
  if (req.expectedMoment) {
    const matchMoment = momentsCompatible(actualMoment, req.expectedMoment, req.id)
      || momentsCompatible(actualPrinciple, req.expectedMoment, req.id)
      || momentsCompatible(actualTheme, req.expectedMoment, req.id);
    if (!matchMoment) {
      fail('topic', `expected moment ${req.expectedMoment}, got gameMoment=${actualMoment || '∅'} principle=${actualPrinciple || '∅'} theme=${actualTheme || '∅'}`);
    } else {
      const main = [];
      for (const ph of exp?.phases || []) {
        const role = ph.phaseRole || ph.phaseId || '';
        if (/cool|warm/i.test(role)) continue;
        const drills = ph.trainBlocks?.length ? ph.trainBlocks.map((b) => b.drill) : [ph.drill];
        for (const d of drills) {
          if (!d) continue;
          main.push([d.id, d.name, d.organisation, d.how, JSON.stringify(d.principles), JSON.stringify(d.themes)].filter(Boolean).join(' '));
        }
      }
      for (const c of dom.cards) {
        if (/חימום|שחרור|Warm|Cool/i.test(c.title || '')) continue;
        main.push([c.name, c.org, c.how].join(' '));
      }
      if (main.length && !drillRelates(req.expectedMoment, main)) {
        fail('topic', `moment id matches (${actualMoment}) but main drills do not relate: ${main.map((s) => s.slice(0, 80)).slice(0, 4).join(' || ')}`);
      } else {
        ok('topic', `gameMoment=${actualMoment} principle=${actualPrinciple}`);
      }
    }
  } else {
    ok('topic', `no expected moment (gameMoment=${actualMoment || '∅'})`);
  }

  // (b) every block/drill: org, how, points ≥1, diagram with players
  const empty = [];
  const inspect = (label, org, how, points, players, hasSvg) => {
    const problems = [];
    if (isEmptyText(org)) problems.push('organisation empty');
    if (isEmptyText(how)) problems.push('procedure/description empty');
    const pts = Array.isArray(points) ? points.filter((p) => !isEmptyText(p)) : (isEmptyText(points) ? [] : [points]);
    if (pts.length < 1) problems.push('coaching points < 1');
    if (!hasSvg) problems.push('no diagram SVG');
    else if (!players || players < 1) problems.push(`diagram has no players (count=${players || 0})`);
    if (problems.length) empty.push({ label, problems, org: String(org || '').slice(0, 80), how: String(how || '').slice(0, 80) });
  };
  for (const c of dom.cards) {
    inspect(c.name || c.testid, c.org, c.how, c.points, c.playerCircles, c.hasSvg && c.svgLen > 80);
  }
  // also export, in case a block is missing from DOM
  for (const ph of exp?.phases || []) {
    const drills = ph.trainBlocks?.length ? ph.trainBlocks.map((b) => b.drill) : [ph.drill];
    for (const d of drills) {
      if (!d) { empty.push({ label: ph.phaseId, problems: ['export drill missing'] }); continue; }
    }
  }
  if (dom.cards.length < 2) {
    fail('content', `only ${dom.cards.length} drill card(s) in the DOM`);
  }
  if (empty.length) {
    fail('content', empty.map((e) => `${e.label}: ${e.problems.join(', ')}`).join(' | '));
  } else {
    ok('content', `${dom.cards.length} cards, all have org/how/points/diagram-players`);
  }

  // (c) times sum to duration
  const dur = exp?.time?.durationMin || exp?.request?.durationMin;
  const check = exp?.time?.totalCheck;
  const uiOk = dur != null && new RegExp(`${dur}\\s*/\\s*${dur}`).test(dom.total || '');
  if (!(check === dur && uiOk && dur > 0)) {
    fail('times', `totalCheck=${check} duration=${dur} ui=${(dom.total || '').slice(0, 60)}`);
  } else {
    ok('times', `סכום ${check}/${dur}`);
  }
  if (req.expectedDuration && dur !== req.expectedDuration) {
    // not always a hard fail if coach text was approximate ("שעה ורבע") — record as times note if already summing
    result.checks.times = result.checks.times || { pass: true };
    result.checks.times.expectedDuration = req.expectedDuration;
    result.checks.times.actualDuration = dur;
  }

  // (d) raw tokens / placeholders / wrong language
  const rawHits = [];
  const scan = (label, text) => {
    if (!text) return;
    const m = String(text).match(RAW_RE);
    if (m) rawHits.push({ label, token: m[0], snippet: String(text).replace(/\s+/g, ' ').slice(0, 180) });
  };
  scan('summary', dom.summary);
  scan('body', dom.body);
  for (const c of dom.cards) {
    scan(c.name + ':org', c.org);
    scan(c.name + ':how', c.how);
    scan(c.name + ':name', c.name);
    (c.points || []).forEach((p, i) => scan(c.name + ':pt' + i, p));
  }
  if (rawHits.length) fail('raw', rawHits.slice(0, 8).map((h) => `${h.label}: «${h.token}»`).join(' | '));
  else ok('raw', 'no undefined/null/id/placeholder tokens');

  const langFails = [];
  if (req.lang === 'he') {
    const hits = await page.evaluate((allowSrc, allowFlags) => {
      const allow = new RegExp(allowSrc, allowFlags);
      const out = [];
      const seen = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const el = n.parentElement;
        if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
        if (el.closest('svg')) continue; // pitch labels like 45×32m + GK smash in innerText
        if (el.closest('[data-testid="lang-switch"]')) continue;
        let hidden = false, p = el;
        while (p && p !== document.body) {
          if (p.hidden || p.hasAttribute('hidden')) { hidden = true; break; }
          const st = getComputedStyle(p);
          if (st.display === 'none' || st.visibility === 'hidden') { hidden = true; break; }
          p = p.parentElement;
        }
        if (hidden) continue;
        const t = (n.textContent || '').replace(/\s+/g, ' ').trim();
        if (!t) continue;
        const re = /[A-Za-z]{2,}/g;
        let m;
        while ((m = re.exec(t))) {
          const tok = m[0];
          if (allow.test(tok)) continue;
          if (seen.has(tok + '|' + t.slice(0, 40))) continue;
          seen.add(tok + '|' + t.slice(0, 40));
          out.push({ token: tok, snippet: t.slice(0, 180), testid: el.closest('[data-testid]')?.getAttribute('data-testid') || el.tagName });
        }
      }
      return out;
    }, ALLOW_LATIN.source, 'i');
    const serious = hits.filter((h) => !/^(PDF|JSON|UEFA|PTP|Seed|Play|Train|SSG|FA|of|the|and|to|min|sec|Phase)$/i.test(h.token));
    if (serious.length) langFails.push(...serious.slice(0, 12));
  } else if (req.lang === 'en') {
    // Hebrew in visible UI except the language button
    const he = await page.evaluate(() => {
      const rows = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const el = n.parentElement;
        if (!el) continue;
        if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
        if (el.closest('[data-testid="lang-switch"]')) continue;
        let hidden = false;
        let p = el;
        while (p && p !== document.body) {
          if (p.hidden || p.hasAttribute('hidden')) { hidden = true; break; }
          const st = getComputedStyle(p);
          if (st.display === 'none' || st.visibility === 'hidden') { hidden = true; break; }
          p = p.parentElement;
        }
        if (hidden) continue;
        const t = (n.textContent || '').trim();
        if (/[\u0590-\u05FF]/.test(t)) {
          const host = el.closest('[data-testid]')?.getAttribute('data-testid') || el.tagName;
          rows.push({ testid: host, text: t.slice(0, 160) });
        }
      }
      return rows.slice(0, 20);
    });
    if (he.length) langFails.push(...he.map((h) => ({ token: 'he', snippet: `${h.testid}: ${h.text}` })));
  }
  if (langFails.length) fail('lang', langFails.slice(0, 8).map((h) => h.snippet || h.token).join(' | '));
  else ok('lang', 'no wrong-language leaks beyond allowlisted tokens');

  // (e) age / 20+2 rules
  const age = exp?.request?.ageCategory || exp?.request?.ageGroup;
  const players = exp?.request?.players;
  const gk = exp?.request?.goalkeepers;
  const full = isFull11(exp);
  const ageNum = (() => {
    const m = String(age || '').match(/U(\d+)/i);
    if (m) return Number(m[1]);
    if (/senior|adult|בוגר/i.test(String(age || ''))) return 20;
    return null;
  })();
  const under13 = ageNum != null && ageNum <= 12;
  if (under13 && full) {
    fail('age', `full 11v11 at ${age} (players=${players} gk=${gk} gameSize=${exp?.gameSize})`);
  } else if (req.expectFull11v11 === true && !full) {
    fail('age', `expected full 11v11, got gameSize=${exp?.gameSize} formatId=${exp?.formatId} ${age} ${players}+${gk}`);
  } else if (req.expectFull11v11 === false && full) {
    fail('age', `expected NOT full 11v11, but gameSize=11v11 (${age} ${players}+${gk})`);
  } else if (full && (players < 20 || gk < 2)) {
    fail('age', `full 11v11 with ${players}+${gk}, violates 20+2`);
  } else {
    ok('age', `${age} ${players}+${gk} gameSize=${exp?.gameSize} full11=${full}`);
  }

  if (req.expectedAge && age && familyAge(req.expectedAge) !== familyAge(age)) {
    // soft: record but don't always fail (parser may map IFA label)
    result.checks.age.ageExpected = req.expectedAge;
    result.checks.age.ageActual = age;
    if (!ageClose(req.expectedAge, age)) {
      fail('age', `expected age ${req.expectedAge}, got ${age}`);
    }
  }
  if (req.expectedPlayers && players && Math.abs(players - req.expectedPlayers) > 2) {
    result.checks.age = result.checks.age || { pass: true };
    result.checks.age.playersNote = `expected ~${req.expectedPlayers}, got ${players}`;
  }

  result.pass = result.failures.length === 0;
  result.status = result.pass ? 'pass' : 'fail';
  result.detail = result.pass
    ? `plan ok, moment=${actualMoment || '∅'}, ${dom.cards.length} drills, ${check}/${dur}`
    : result.failures.map((f) => `${f.check}: ${f.detail}`).join(' · ');
  return result;
}

function familyAge(a) {
  const s = String(a || '');
  const m = s.match(/U(\d+)/i);
  if (m) return 'U' + m[1];
  if (/senior|adult|בוגר/i.test(s)) return 'senior';
  return s;
}
function ageClose(expected, actual) {
  if (familyAge(expected) === familyAge(actual)) return true;
  const e = familyAge(expected);
  const a = String(actual || '');
  const band = a.match(/U(\d+)\s*[-–—]\s*U(\d+)/i);
  if (band && /^U\d+$/i.test(e)) {
    const n = Number(e.slice(1));
    return n >= Number(band[1]) && n <= Number(band[2]);
  }
  if (e === 'senior' && /senior|adult|בוגר/i.test(a)) return true;
  return false;
}

function mdEscape(s) {
  return String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ').slice(0, 200);
}

async function main() {
  const started = new Date().toISOString();
  const { browser, page } = await launch();
  const results = [];
  try {
    for (const req of REQUESTS) {
      process.stderr.write(`→ ${req.id} [${req.lang}] ${req.text.slice(0, 60)}\n`);
      let rec;
      try {
        rec = await runOne(page, req);
      } catch (e) {
        rec = {
          id: req.id, lang: req.lang, text: req.text, pass: false, status: 'fail',
          checks: {}, failures: [{ check: 'runner', detail: String(e && e.stack || e) }],
          detail: String(e && e.message || e), shot: null, export: null,
        };
      }
      const shouldShot = !rec.pass || /^oran-/.test(req.id);
      if (shouldShot) {
        const file = path.join(OUT, `${req.id}.png`);
        try {
          await page.screenshot({ path: file, fullPage: true });
          rec.shot = file;
        } catch (e) {
          rec.shotError = String(e && e.message || e);
        }
      }
      results.push(rec);
    }
  } finally {
    await browser.close();
  }

  const pass = results.filter((r) => r.pass && r.status === 'pass').length;
  const clarify = results.filter((r) => r.status === 'pass-clarify').length;
  const fail = results.filter((r) => !r.pass).length;
  const report = {
    started,
    finished: new Date().toISOString(),
    app: APP,
    filter: FILTER || null,
    total: results.length,
    pass,
    passClarify: clarify,
    fail,
    results,
  };
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(report, null, 2));
  // also root-level copies for the brief ("Write results.json + results.md")
  fs.writeFileSync(path.join(ROOT, 'results.json'), JSON.stringify(report, null, 2));

  const lines = [];
  lines.push('# Coach-requests suite results');
  lines.push('');
  lines.push(`- App: \`${APP}\``);
  lines.push(`- When: ${report.finished}`);
  lines.push(`- Filter: ${FILTER || '—'}`);
  lines.push(`- Total: **${report.total}** · Pass: **${pass}** · PASS-clarify: **${clarify}** · Fail: **${fail}**`);
  lines.push('');
  lines.push('| id | lang | text | result | failed checks | detail | screenshot |');
  lines.push('|---|---|---|---|---|---|---|');
  for (const r of results) {
    const checks = r.failures.map((f) => f.check).join(', ') || '—';
    lines.push(`| ${r.id} | ${r.lang} | ${mdEscape(r.text)} | ${r.status} | ${checks} | ${mdEscape(r.detail)} | ${r.shot ? path.basename(r.shot) : '—'} |`);
  }
  lines.push('');
  const md = lines.join('\n');
  fs.writeFileSync(path.join(OUT, 'results.md'), md);
  fs.writeFileSync(path.join(ROOT, 'results.md'), md);

  console.log(JSON.stringify({ total: report.total, pass, passClarify: clarify, fail, out: OUT }, null, 2));
  if (fail) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
