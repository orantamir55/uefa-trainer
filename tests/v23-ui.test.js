// v2.3: allocation contract + every block shows the whole squad + no sign-up/trial/licence text + plain-Hebrew UI.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { runPipeline } from './harsh/pipeline.mjs';
import { allocate } from '../scripts/allocate.mjs';
import { validateScaling } from '../scripts/validate-scaling.mjs';
import { renderV2Plan } from '../js/render-v2.js';

const unitDrill = (over = {}) => ({ id: 'syn-unit', minPlayers: 6, maxPlayers: 26, areaM: { length: 30, width: 20 }, scaling: {
  unit: { attack: { base: 4, min: 2, max: 7 }, defense: { base: 3, min: 1, max: 6 }, neutrals: { base: 1, min: 0, max: 2 }, gk: { base: 1, min: 0, max: 1 } },
  ratio: { attackMinusDefense: 1 }, unitSize: { min: 4, max: 13 }, units: { min: 1, max: 4 },
  surplus: ['addNeutral', 'addTargetPlayer', 'addToAttack', 'addUnit'], shortage: ['removeNeutral', 'removeFromAttack', 'useSmallerVariant', 'removeUnit'],
  areaPerPlayerM2: { min: 40, max: 90 }, gkPolicy: 'optional', noGkReplacement: 'smallGoals', equipmentFormula: { perUnit: { cones: 8, bibs: 8, goals: 2, miniGoals: 2 } }, ...over } });

it('allocate(): deterministic, exact sum, zero waiting, ratio kept, area per player in range, equipment per unit', () => {
  for (let N = 6; N <= 26; N++) for (let gk = 0; gk <= 2; gk++) {
    const a = allocate(unitDrill(), N, gk);
    assert.ok(a, `N=${N} gk=${gk} impossible`);
    assert.deepEqual(a, allocate(unitDrill(), N, gk));
    const sum = a.units.reduce((s, u) => s + u.attack + u.defense + u.neutrals + u.gk + (u.targets || 0), 0);
    assert.equal(sum, N); assert.equal(a.waiting, 0);
    for (const u of a.units) {
      assert.equal(u.attack - u.defense, 1, `N=${N}: ${JSON.stringify(u)}`);
      const p = u.attack + u.defense + u.neutrals + u.gk + (u.targets || 0);
      const per = (u.areaM.length * u.areaM.width) / p;
      assert.ok(per >= 34 && per <= 100, `N=${N} area/player ${per}`);
    }
    assert.equal(a.equipment.cones, 8 * a.units.length);
    assert.equal(a.equipment.miniGoals, 2 * a.units.length);
    assert.equal(a.equipment.goals, 2 * a.units.length);
    assert.match(a.formatLabel.he, /\d+ נגד \d+/);
  }
  const st = { id: 'syn-st', minPlayers: 6, maxPlayers: 24, scaling: { stations: { count: { min: 2, max: 6 }, perStation: { min: 3, max: 6 } } } };
  for (let N = 6; N <= 24; N++) { const a = allocate(st, N, 0); assert.ok(a); assert.equal(a.units.reduce((s, u) => s + u.attack, 0), N); }
  assert.equal(allocate(unitDrill({ units: { min: 1, max: 1 }, surplus: [], unitSize: { min: 8, max: 9 } }), 20, 0), null, 'impossible → null');
  assert.equal(validateScaling([unitDrill(), st]).errors.length, 0);
  assert.ok(validateScaling([unitDrill({ units: { min: 1, max: 1 }, surplus: [], unitSize: { min: 8, max: 9 } })]).flags.length > 0);
});

it('every block shows the whole squad (header + per-block total), summing exactly, in screen AND print', () => {
  const topics = ['לחיצה גבוהה', 'בנייה מאחור', 'התקפה מתפרצת', 'קרנות בהתקפה'];
  for (const p of [8, 13, 16, 19, 22]) for (const gk of [0, 1, 2]) for (const age of ['U11', 'U14', 'U17']) for (const tp of topics) {
    const t = `${age} ${p} שחקנים ו-${gk} שוערים 75 דקות ${tp}`;
    const r = runPipeline(t); const v = r.session?.v2; if (!v) continue;
    const squad = Number(v.outfieldPlayers ?? (v.players - (v.goalkeepers || 0))) + Number(v.goalkeepers || 0);
    const html = renderV2Plan(v, { lang: 'he', face: (x) => (typeof x === 'string' ? x : (x?.he || '')), renderDiagram: () => '' });
    assert.match(html, new RegExp(`data-testid="plan-squad" data-squad="${squad}"`), t);
    const uls = [...html.matchAll(/<ul class="([^"]*)" data-testid="allocation-[^"]+" data-alloc-total="(\d+)" data-squad="(\d+)"/g)];
    assert.equal(uls.length, (v.blocks || v.parts).length, `${t}: a block without allocation`);
    for (const [, cls, tot, sq] of uls) {
      assert.equal(Number(tot), squad, `${t}: block allocates ${tot}/${squad}`);
      assert.equal(Number(sq), squad);
      assert.ok(!/print-full-only|no-print/.test(cls), 'allocation hidden in the full print');
    }
    const inl = [...html.matchAll(/data-testid="alloc-inline-[^"]+" data-alloc-total="(\d+)"/g)];
    assert.equal(inl.length, uls.length, `${t}: field print lacks a block allocation`);
    for (const [, tot] of inl) assert.equal(Number(tot), squad);
    assert.ok(!/בגל הבא|in the next wave/.test(html.replace(/<[^>]+>/g, ' ')) || /session-001/.test(v.templateId || ''), `${t}: someone waits`);
  }
});

it('built standalone has no sign-up / trial / user-licence text (library content and data field names excluded)', () => {
  const f = new URL('../dist/standalone.html', import.meta.url);
  if (!existsSync(f)) execFileSync(process.execPath, [new URL('../scripts/build-standalone.mjs', import.meta.url).pathname]);
  const h = readFileSync(f, 'utf8');
  const m = h.match(/window\.__INLINE_DATA__ = (.*);\n/);
  const data = JSON.parse(m[1]);
  delete data.drills; delete data.templates; // the professor's library text is his (e.g. «ניסיון» = an attempt)
  const strip = (o) => JSON.stringify(o, (k, v) => (k.startsWith('_') || ['licenceLevels', 'minRegistered', 'sources', 'convention'].includes(k) ? undefined : v));
  const rest = (h.replace(m[0], '') + strip(data)).replace(/targetLicenceLevel/g, '').replace(/serviceWorker\.register/g, '');
  const BANNED = /הרשמה|להירשם|הירשם|נרשמים|נרשמת|תקופת (?:ה)?ניסיון|ימי ניסיון|ניסיון חינם|30 (?:יום|ימים)|רישיון|רשיון|\btrial|licen[cs]e|sign[\s-]?up|sign[\s-]?in|regist(?:er|ration)|subscri(?:be|ption)|(?<![\u0590-\u05FF])מנוי/gi;
  const hits = [...rest.matchAll(BANNED)].map((x) => rest.slice(Math.max(0, x.index - 30), x.index + 30));
  assert.deepEqual(hits, []);
});

it('Hebrew UI strings are plain Hebrew (no English leaks)', () => {
  const he = JSON.parse(readFileSync(new URL('../i18n/he.json', import.meta.url), 'utf8'));
  const leaks = Object.entries(he).filter(([, v]) => /[A-Za-z]{2,}/.test(String(v).replace(/\bU\d+\b|PDF|A4|JSON|UEFA/g, '')));
  assert.deepEqual(leaks, []);
});
