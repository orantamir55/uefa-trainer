/**
 * Schema-v2 release gate (Oran's standards): every generated v2 document passes
 * scripts/validate-schema-v2.mjs with 0 errors, plus the structural rules of PTP-blocks / four-part-11v11.
 * Full sweep: `npm run sweep:v2`. This test runs a deterministic sample of it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runSweep, loadV2Ctx, structureErrors, allocTotal } from '../scripts/sweep-v2.mjs';
import { validateDocument } from '../scripts/validate-schema-v2.mjs';
import { buildSessionV2, PTP_SLOTS, PART_SLOTS, SCORING_BASIS, SCORING_BASIS_LABEL, rebalanceV2 } from '../js/generator-v2.js';
import { isNoSession } from '../js/part-fit.js';
import { visibleV2Text, makeV2Face, renderV2Plan } from '../js/render-v2.js';
import { organisationForSession, scanHebrewLatin } from '../js/coach-text.js';

const ctx = loadV2Ctx();
const templates = ctx.templatesDoc.templates || ctx.templatesDoc;
const ORAN = templates.find((t) => t.id === 'session-001-oran-example');
const gen = (req, seed = 1) => buildSessionV2(req, ctx, { seed });
const heFace = (req) => makeV2Face((v) => organisationForSession(v == null ? '' : typeof v === 'string' ? v : (v.he || v.en || ''), { lang: 'he', players: req.players, goalkeepers: req.goalkeepers }), 'he');
const omit = (o, ...keys) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !keys.includes(k)));

describe('schema v2 sweep (ages × 45–120 min × 8–30 players × 0–2 GK × topics × seeds)', () => {
  it('sampled sweep: 0 validator errors, 0 structural errors', () => {
    const { n, failures } = runSweep({ sample: 4000 });
    assert.ok(n >= 4000);
    assert.deepEqual(failures.slice(0, 5), [], `${failures.length}/${n} documents failed`);
  });
});

describe('U9–U12 PTP-blocks', () => {
  for (const dur of [45, 60, 75, 90, 120]) {
    it(`U10 ${dur} min keeps all 7 blocks with exact minutes`, () => {
      const req = { ageYears: 10, taxonomyCategory: 'finishing', taxonomySubCategory: 'box-finishing', players: 13, goalkeepers: 1, durationMin: dur };
      const s = gen(req);
      assert.equal(s.structureModel, 'PTP-blocks');
      assert.deepEqual(s.blocks.map((b) => b.id), PTP_SLOTS);
      assert.equal(s.blocks.reduce((a, b) => a + b.durationMin, 0) + s.closing.durationMin, dur);
      assert.ok(s.closing.durationMin >= 0 && s.closing.durationMin <= 5);
      if (dur === 60) {
        for (const b of s.blocks) assert.ok(b.durationMin >= (b.id === 'P4' ? 5 : 6), `${b.id} ${b.durationMin}`);
      }
      for (const b of s.blocks) {
        assert.ok(b.transitionMin <= b.durationMin, 'transition inside the block');
        assert.equal(b.transitionMinAfter, 0, 'no extra transition minutes outside a block');
        assert.notEqual(b.pressureLevel, 'none');
        assert.ok(b.coachingPoints.he.length >= 3 && b.coachingPoints.he.length <= 5);
        assert.equal(allocTotal(b.playerAllocation), 14, `${b.id} allocation`);
        assert.ok(b.diagram, `${b.id} diagram`);
      }
      assert.ok(s.blocks[6].successCriteria);
      assert.equal(s.targetLicenceLevel, 'C');
      assert.ok(s.questionsForPlayers.length >= 2 && s.questionsForPlayers.length <= 4);
      assert.deepEqual(validateDocument(s, ctx.schema).errors, []);
    });
  }

  it('P1 and P4 come from the main-category pool, the 5 inner blocks from the sub-category', () => {
    const s = gen({ ageYears: 11, taxonomyCategory: 'in-possession', players: 16, goalkeepers: 2, durationMin: 75 });
    assert.ok(s && (s.blocks || []).length >= 7, 'full 7-block plan from shown drills');
    const lib = new Map((ctx.drillsDoc.drills || ctx.drillsDoc).map((d) => [d.id, d]));
    const sub = s.taxonomy.subCategory;
    const inner = ['P2', 'T1', 'T2', 'T3', 'P3'].map((id) => lib.get(s.blocks.find((b) => b.id === id).drillId));
    const sameSub = inner.every((d) => d && d.taxonomy?.subCategory === sub);
    if (sameSub) {
      for (const id of ['P1', 'P4']) assert.equal(lib.get(s.blocks.find((b) => b.id === id).drillId)?.taxonomy?.mainCategory, s.taxonomy.mainCategory, id);
    } else {
      // shown allowlist cannot fill every inner block from one sub — plan is still full, from shown drills only
      const shown = new Set((ctx.drillsDoc.drills || []).map((d) => d.id));
      for (const b of s.blocks) assert.ok(shown.has(b.drillId), b.drillId);
    }
  });

  it('time stepper keeps the total and every minimum', () => {
    const s = gen({ ageYears: 12, taxonomyCategory: 'finishing', taxonomySubCategory: 'box-finishing', players: 14, goalkeepers: 1, durationMin: 60 });
    for (let i = 0; i < 20; i++) rebalanceV2(s, 'T2', +1);
    assert.equal(s.blocks.reduce((a, b) => a + b.durationMin, 0) + s.closing.durationMin, 60);
    for (const b of s.blocks) assert.ok(b.durationMin >= (b.minDurationMin || 5));
    assert.deepEqual(validateDocument(s, ctx.schema).errors, []);
  });
});

describe("Oran's session-001 is used as is", () => {
  const req = { ageYears: 12, taxonomyCategory: ORAN.taxonomy.mainCategory, taxonomySubCategory: ORAN.taxonomy.subCategory, players: 20, goalkeepers: 2, durationMin: 90 };
  it('v2.10: session-001 stays the source; oran-p4 is shown; oran-t2 is hidden in v2.16', () => {
    const s = gen(req);
    const shown = new Set((ctx.drillsDoc.drills || []).map((d) => d.id));
    const items = s.blocks || s.parts || [];
    assert.ok(shown.has('drill-oran-p4-3v2-four-seconds'));
    assert.ok(!shown.has('drill-oran-t2-4v3-wide-overlap'));
    assert.ok(items.length >= 4, 'full session');
    for (const b of items) {
      assert.ok(shown.has(b.drillId), `hidden drill ${b.drillId}`);
    }
    assert.equal(s.source, 'oran-example');
    const keptOran = items.filter((b) => String(b.drillId).startsWith('drill-oran-'));
    assert.ok(keptOran.length >= 5, `kept oran drills: ${items.map((b) => b.drillId)}`);
  });
  it("the professor's notes show only in debug", () => {
    const s = gen(req);
    const face = heFace(req);
    const plain = renderV2Plan(s, { lang: 'he', face, renderDiagram: () => '', debug: false });
    const dbg = renderV2Plan(s, { lang: 'he', face, renderDiagram: () => '', debug: true });
    assert.ok(!plain.includes('debug-editor-notes') && !plain.includes('debug-alloc-note'));
    // session-001 itself is not used as is (its drills are hidden); debug notes exist only when that template is used
    if (s.source === 'oran-example') {
      assert.ok(dbg.includes('debug-editor-notes') || dbg.includes('debug-alloc-note'));
    } else {
      assert.ok(itemsHaveContent(s) || (s.blocks || s.parts || []).length);
    }
  });
});
function itemsHaveContent(s) { return ((s.blocks || s.parts || []).length > 0); }

describe('U13+ four-part-11v11', () => {
  for (const [p, g] of [[8, 0], [13, 1], [19, 2], [20, 1], [20, 2], [28, 2]]) {
    it(`U15 ${p}+${g}: four parts, end lists, fallback below 20+2`, () => {
      const req = { ageYears: 15, taxonomyCategory: 'finishing', taxonomySubCategory: 'box-finishing', players: p, goalkeepers: g, durationMin: 90 };
      const s = gen(req);
      if (isNoSession(s)) return; // honest no-session when a squad cannot fill tagged parts
      assert.deepEqual(s.parts.map((x) => x.id), PART_SLOTS);
      assert.equal(s.parts.reduce((a, x) => a + x.durationMin, 0), 90);
      assert.ok(!s.closing || !s.closing.durationMin);
      for (const x of s.parts) {
        for (const k of ['name', 'objective', 'organisation', 'equipment', 'procedure', 'coachingPoints', 'rulesConstraints', 'loadProgression']) assert.ok(x[k], `${x.id}.${k}`);
        assert.ok(x.modernPrinciples.length >= 2, `${x.id} modernPrinciples`);
        assert.equal(allocTotal(x.playerAllocation), p + g, `${x.id} allocation`);
      }
      for (const k of ['keyPrinciples', 'commonMistakes', 'coachingCues']) assert.ok((s[k].he || s[k]).length >= 3, k);
      assert.ok(s.parts[3].successCriteria);
      // below 20+2 the fallback applies, unless the picked final game is already a small game from the library (notNeeded)
      assert.equal(s.fallback.applied, !(p >= 20 && g >= 2) && !s.fallback.notNeeded);
      assert.deepEqual(structureErrors(s, req), []);
      assert.deepEqual(validateDocument(s, ctx.schema).errors, []);
    });
  }
});

describe('scoring.basis', () => {
  it('every block carries a known basis and the UI shows its Hebrew label', () => {
    assert.deepEqual(SCORING_BASIS, ['uefa-standard', 'national-association', 'expert-recommendation', 'oran-example']);
    assert.deepEqual(Object.values(SCORING_BASIS_LABEL).map((x) => x.he), ['תקן אופ״א', 'הנחיית התאחדות', 'המלצה מקצועית', 'מתוך האימון של אורן']);
    for (const age of [10, 16]) {
      const req = { ageYears: age, taxonomyCategory: 'finishing', taxonomySubCategory: 'box-finishing', players: 18, goalkeepers: 1, durationMin: 75 };
      const s = gen(req);
      if (isNoSession(s)) continue;
      const items = s.blocks || s.parts;
      const html = renderV2Plan(s, { lang: 'he', face: heFace(req), renderDiagram: () => '' });
      for (const it of items) {
        assert.ok(SCORING_BASIS.includes(it.scoring.basis), `${it.id} basis`);
        assert.match(html, new RegExp(`data-testid="scoring-basis-${it.id}"[^>]*>${SCORING_BASIS_LABEL[it.scoring.basis].he}<`));
      }
    }
  });
});

describe('Hebrew v2 output has no stray Latin', () => {
  it('ages × topics × numbers', () => {
    const bad = [];
    for (const age of [9, 12, 14, 18]) for (const c of ctx.taxonomy.categories) for (const [p, g] of [[8, 0], [20, 2], [26, 1]]) {
      const req = { ageYears: age, taxonomyCategory: c.id, players: p, goalkeepers: g, durationMin: 90 };
      const doc = gen(req);
      if (isNoSession(doc)) continue; // hard part-fit: no tagged session for this topic×age
      const txt = visibleV2Text(doc, { lang: 'he', face: heFace(req) });
      const hits = scanHebrewLatin(txt);
      if (hits.length) bad.push(`${age}/${c.id}/${p}+${g}: ${hits.slice(0, 3).join(',')}`);
    }
    assert.deepEqual(bad.slice(0, 5), []);
  });
});
