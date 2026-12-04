import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSession, recalculateForFewerPlayers, countDiagramPlayers,
} from '../js/generator.js';
import { validateSession } from '../js/validator.js';
import { applyAgeBallSize, visibleSessionText, scanInternalVisible, organisationForSession, displayDrillName, humanGameSize } from '../js/coach-text.js';
import { data, baseRequest } from './helpers.js';

const ctx = () => ({
  drillsDoc: data.drills, formatsDoc: data.formats, agesDoc: data.ages,
  rules: data.rules, principlesDoc: data.principles, templatesDoc: data.templates,
});

const AGES = [
  { ageCategory: 'U10', ageGroup: 'U9-U10', birthYear: 2017, ageYears: 10, players: 12, goalkeepers: 1, formatId: 'ptp', ball: 4 },
  { ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, ageYears: 12, players: 14, goalkeepers: 1, formatId: 'ptp', ball: 4 },
  { ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, ageYears: 13, players: 14, goalkeepers: 1, formatId: 'ptp', ball: 4 },
  { ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, ageYears: 13, players: 20, goalkeepers: 2, formatId: 'eleven-v-eleven', prefer11v11: true, pitchType: 'full11', field: { lengthM: 105, widthM: 68 }, ball: 4 },
  { ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, ageYears: 16, players: 20, goalkeepers: 2, formatId: 'eleven-v-eleven', prefer11v11: true, pitchType: 'full11', field: { lengthM: 105, widthM: 68 }, ball: 5 },
  { ageCategory: 'senior', ageGroup: 'senior', ageYears: 25, players: 14, goalkeepers: 1, formatId: 'ptp', ball: 5 },
];
const SEEDS = [7, 42, 99, 123, 999, 2026, 1212076680, 1836109128, 2643489527];

function reqFor(age, extra = {}) {
  return baseRequest({ ...age, durationMin: age.durationMin || 75, gameMoment: extra.gameMoment || 'outOfPossession', ...extra });
}

describe('v5 / M5 — equipment after fewer-players is not a false warning', () => {
  it('U16 20→17, U13 14→11 and 20→12, adults 14→11: no AC-COACH-03 and no raw equipment keys', () => {
    const cases = [
      { age: AGES[4], to: 17, gk: 2 },
      { age: AGES[2], to: 11, gk: 1 },
      { age: AGES[3], to: 12, gk: 2 },
      { age: AGES[5], to: 11, gk: 1 },
    ];
    for (const c of cases) {
      const full = generateSession(reqFor(c.age, { gameMoment: 'inPossession' }), ctx(), { seed: 42 });
      const next = recalculateForFewerPlayers(full, c.to, data.rules, ctx(), { goalkeepers: c.gk });
      const v = validateSession(next, next.request, data.rules, { principlesIds: new Set() });
      const equip = (v.hard || []).filter((h) => h.code === 'AC-COACH-03');
      assert.equal(equip.length, 0, `${c.age.ageCategory} ${full.request.players}→${c.to}: ${JSON.stringify(equip)}`);
      const msg = (v.hard || []).map((h) => `${h.he || ''} ${h.message || ''} ${h.en || ''}`).join('\n');
      assert.ok(!/\(goals\)|\(bibs\)|\(miniGoals\)/.test(msg), msg);
    }
  });

  it('sweep seeds × ages: after a fewer-players shrink, equipment check stays clean and messages are localized', () => {
    for (const seed of SEEDS) {
      for (const age of AGES) {
        const full = generateSession(reqFor(age), ctx(), { seed });
        const to = Math.max(6, age.players - 3);
        if (to >= age.players) continue;
        const next = recalculateForFewerPlayers(full, to, data.rules, ctx(), { goalkeepers: age.goalkeepers });
        const v = validateSession(next, next.request, data.rules, { principlesIds: new Set() });
        const equip = (v.hard || []).filter((h) => h.code === 'AC-COACH-03');
        assert.equal(equip.length, 0, `${age.ageCategory} seed ${seed} ${age.players}→${to}: ${JSON.stringify(equip)}`);
        const msg = (v.hard || []).map((h) => `${h.he || h.message || ''} ${h.en || ''}`).join(' ');
        assert.ok(!/\(goals\)|\(bibs\)|\(miniGoals\)/.test(msg), msg);
      }
    }
  });
});

describe('v5 — ball size follows age in every coach-facing string', () => {
  it('rewrites organisation lines that mention both size 4 and 5', () => {
    const raw = 'כדור 4 בגיל 13, כדור 5 מגיל 14. שערים 7.32×2.44, כדור 4.';
    assert.equal(applyAgeBallSize(raw, 5).includes('כדור 4'), false);
    assert.match(applyAgeBallSize(raw, 5), /כדור 5/);
    assert.equal(applyAgeBallSize(raw, 4).includes('כדור 5'), false);
    assert.match(organisationForSession('Goals 7.32×2.44, size 4 ball.', { ballSize: 5 }), /size 5 ball/);
  });

  it('sweep seeds × ages: no כדור 4/size 4 for U14+ and no size 5 for ≤U13, on plan and print text', () => {
    for (const seed of SEEDS) {
      for (const age of AGES) {
        const s = generateSession(reqFor(age, { gameMoment: 'inPossession' }), ctx(), { seed });
        s.validation = validateSession(s, s.request, data.rules, { principlesIds: new Set() });
        const text = visibleSessionText(s);
        if (age.ball === 5) {
          assert.ok(!/כדור\s*#?\s*4/.test(text) && !/\bsize\s*4\b/i.test(text), `${age.ageCategory} seed ${seed} leaked size 4: ${text.match(/.{0,30}(?:כדור\s*#?\s*4|size\s*4).{0,30}/i)}`);
        } else {
          assert.ok(!/כדור\s*#?\s*5/.test(text) && !/\bsize\s*5\b/i.test(text), `${age.ageCategory} seed ${seed} leaked size 5: ${text.match(/.{0,30}(?:כדור\s*#?\s*5|size\s*5).{0,30}/i)}`);
        }
        const fewerTo = Math.max(6, age.players - 3);
        if (fewerTo < age.players) {
          const next = recalculateForFewerPlayers(s, fewerTo, data.rules, ctx(), { goalkeepers: age.goalkeepers });
          next.validation = validateSession(next, next.request, data.rules, { principlesIds: new Set() });
          const after = visibleSessionText(next);
          if (age.ball === 5) assert.ok(!/כדור\s*#?\s*4/.test(after) && !/\bsize\s*4\b/i.test(after), `${age.ageCategory} seed ${seed} after fewer leaked size 4`);
          else assert.ok(!/כדור\s*#?\s*5/.test(after) && !/\bsize\s*5\b/i.test(after), `${age.ageCategory} seed ${seed} after fewer leaked size 5`);
        }
      }
    }
  });
});

describe('v5 — general moment matches any drill and never leaks raw topic ids', () => {
  it('U16 11v11 with gameMoment general has no TOPIC_MISMATCH and no raw “general”', () => {
    const s = generateSession(reqFor(AGES[4], { gameMoment: 'general', prefer11v11: true }), ctx(), { seed: 2027705773 });
    const v = validateSession(s, s.request, data.rules, { principlesIds: new Set() });
    assert.ok(!(v.hard || []).some((h) => h.code === 'TOPIC_MISMATCH'), JSON.stringify(v.hard));
    s.validation = v;
    const text = visibleSessionText(s);
    const hits = scanInternalVisible(text);
    assert.ok(!hits.includes('topic-id-general'), hits.join(','));
    assert.ok(!/\(general\)/.test(text), text);
  });

  it('sweep seeds × ages with a general moment: no topic mismatch, no raw topic ids', () => {
    for (const seed of SEEDS) {
      for (const age of AGES) {
        const s = generateSession(reqFor(age, { gameMoment: 'general' }), ctx(), { seed });
        const v = validateSession(s, s.request, data.rules, { principlesIds: new Set() });
        assert.ok(!(v.hard || []).some((h) => h.code === 'TOPIC_MISMATCH'), `${age.ageCategory} seed ${seed}: ${JSON.stringify(v.hard)}`);
        s.validation = v;
        const text = visibleSessionText(s);
        const bad = scanInternalVisible(text).filter((h) => String(h).startsWith('topic-id-') || String(h).startsWith('equip-key-'));
        assert.deepEqual(bad, [], `${age.ageCategory} seed ${seed}: ${bad} :: ${text.slice(0, 200)}`);
      }
    }
  });
});

describe('M5 — after fewer-players, drill names and formatId follow the real shape', () => {
  it('20+2→12 becomes 6v6 in title, names, diagram, export and formatId', () => {
    const full = generateSession(reqFor(AGES[3], { gameMoment: 'inPossession' }), ctx(), { seed: 42 });
    assert.equal(full.formatId, 'eleven-v-eleven');
    const next = recalculateForFewerPlayers(full, 12, data.rules, ctx(), { goalkeepers: 2 });
    assert.equal(next.formatId, '6v6');
    assert.equal(next.request.formatId, '6v6');
    assert.equal(next.gameSize, '6v6');
    assert.match(next.formatLabel.he, /6 נגד 6/);
    const wholes = next.phases.filter((p) => /whole/.test(String(p.phaseRole || p.phaseId)));
    assert.ok(wholes.length >= 1);
    for (const p of wholes) {
      assert.equal(countDiagramPlayers(p.drill.diagram), 14, p.phaseId);
      assert.match(p.drill.name.he, /6 נגד 6/);
      assert.ok(!/11 נגד 11/.test(p.drill.name.he), p.drill.name.he);
      assert.ok(!/11v11/i.test(p.drill.name.en || ''), p.drill.name.en);
      assert.match(displayDrillName(p.drill, 'he', 13), /6 נגד 6/);
    }
    const v = validateSession(next, next.request, data.rules, { principlesIds: new Set() });
    assert.equal((v.hard || []).filter((h) => h.code === 'AC-COACH-03').length, 0, JSON.stringify(v.hard));
    const banner = (v.hard || []).map((h) => h.he || h.message || '').join(' ');
    assert.ok(!/11 נגד 11/.test(banner), banner);
    assert.ok(!/\(goals\)/.test(banner), banner);
  });

  it('17+2 is named «משחק 9 נגד 8» on a full 105×68 pitch, formatId 9v8', () => {
    const full = generateSession(reqFor(AGES[4], { gameMoment: 'inPossession' }), ctx(), { seed: 42 });
    const next = recalculateForFewerPlayers(full, 17, data.rules, ctx(), { goalkeepers: 2 });
    assert.equal(next.formatId, '9v8');
    const whole = next.phases.find((p) => /whole-1/.test(String(p.phaseRole || p.phaseId)));
    assert.match(whole.drill.name.he, /9 נגד 8/);
    assert.equal(whole.drill.areaM.length, 105);
    assert.equal(whole.drill.areaM.width, 68);
    assert.ok(!/חצי מגרש/.test(whole.drill.name.he), whole.drill.name.he);
    assert.ok(!/11 נגד 11/.test(whole.drill.name.he));
  });
});

describe('M6 — coach terms instead of internal English; no Seed/JSON in normal copy', () => {
  it('organisation text uses שלב משחק / חלופה and a computed ball count, not phase-of-play, fallback or ceil(n/2)', () => {
    const he = organisationForSession(
      'יורדים ל־phase-of-play (ראה fallback). כדור לכל שניים: ceil(n/2) (ב־24 שחקנים = 12 כדורים).',
      { players: 20, goalkeepers: 2 },
    );
    assert.ok(!/phase-of-play/.test(he), he);
    assert.ok(!/fallback/i.test(he), he);
    assert.ok(!/ceil\(/.test(he), he);
    assert.match(he, /שלב משחק/);
    assert.match(he, /חלופה/);
    assert.match(he, /11 כדורים/);
    const en = organisationForSession(
      'If you do not have 20+2 — fall back to a phase-of-play (see fallback). One ball per pair: ceil(n/2) (at 24 players = 12 balls).',
      { players: 20, goalkeepers: 2 },
    );
    assert.ok(!/phase-of-play/.test(en), en);
    assert.ok(!/\bfallback\b/i.test(en), en);
    assert.ok(!/ceil\(/.test(en), en);
    assert.match(en, /phase of play/);
    assert.match(en, /alternative/);
    assert.match(en, /11 balls/);
    assert.equal(humanGameSize('phase-of-play', 'he'), 'שלב משחק');
    assert.equal(humanGameSize('phase-of-play', 'en'), 'Phase of play');
  });

  it('visible-text scan over seeds × ages has no phase-of-play, fallback, ceil(, Seed or JSON', () => {
    for (const seed of SEEDS) {
      for (const age of AGES) {
        const s = generateSession(reqFor(age, { gameMoment: 'inPossession' }), ctx(), { seed });
        s.validation = validateSession(s, s.request, data.rules, { principlesIds: new Set() });
        const text = visibleSessionText(s);
        const hits = scanInternalVisible(text).filter((h) => ['phase-of-play', 'fallback', 'ceil', 'seed-label', 'json-export'].includes(h));
        assert.deepEqual(hits, [], `${age.ageCategory} seed ${seed}: ${hits} :: ${text.slice(0, 280)}`);
        assert.ok(!/phase-of-play/.test(text), text);
        assert.ok(!/\bfallback\b/i.test(text), text);
        assert.ok(!/ceil\s*\(/.test(text), text);
        assert.ok(!/\bSeed\b/.test(text), text);
        assert.ok(!/\bJSON\b/.test(text), text);
        const to = Math.max(6, age.players - 3);
        if (to < age.players) {
          const next = recalculateForFewerPlayers(s, to, data.rules, ctx(), { goalkeepers: age.goalkeepers });
          next.validation = validateSession(next, next.request, data.rules, { principlesIds: new Set() });
          const after = visibleSessionText(next);
          const afterHits = scanInternalVisible(after).filter((h) => ['phase-of-play', 'fallback', 'ceil', 'seed-label', 'json-export'].includes(h));
          assert.deepEqual(afterHits, [], `${age.ageCategory} seed ${seed} after fewer: ${afterHits}`);
        }
      }
    }
  });
});
