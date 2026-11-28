import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateSession, areaPerPlayer, ruleValue } from '../js/validator.js';
import { generateSession } from '../js/generator.js';
import { collectPrincipleIds } from '../js/ids.js';
import { data, baseRequest } from './helpers.js';

const ids = collectPrincipleIds(data.principles);
const ctx = {
  drillsDoc: data.drills, formatsDoc: data.formats, agesDoc: data.ages, rules: data.rules, principlesDoc: data.principles,
};

describe('⛔ rules', () => {
  it('rejects ball-less fitness for young ages', () => {
    const req = baseRequest({ ageCategory: 'U11', ageGroup: 'U11', birthYear: 2016 });
    const session = generateSession(req, ctx, { seed: 1 });
    // inject illegal drill
    session.phases[0].drill = data.drills.drills.find((d) => d.ballLessFitness) || session.phases[0].drill;
    if (session.phases[0].drill.ballLessFitness) {
      const v = validateSession(session, req, data.rules, { principlesIds: ids.all });
      assert.ok(v.hard.some((h) => h.code === 'AC-COACH-06'));
    }
  });

  it('rejects missing diagram', () => {
    const req = baseRequest();
    const session = generateSession(req, ctx, { seed: 1 });
    session.phases[0].drill = { ...session.phases[0].drill, diagram: null };
    const v = validateSession(session, req, data.rules, { principlesIds: ids.all });
    assert.ok(v.hard.some((h) => h.code === 'AC-COACH-09'));
  });

  it('AC-PRO-09 on U12 with 11v11 format (below min age 13)', () => {
    const req = baseRequest({ ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015 });
    const session = generateSession(req, ctx, { seed: 1 });
    session.formatId = 'eleven-v-eleven';
    session.ageYears = 12;
    const v = validateSession(session, req, data.rules, { principlesIds: ids.all });
    assert.ok(v.hard.some((h) => h.code === 'AC-PRO-09'));
  });
  it('U13 with 11v11 format is allowed (no AC-PRO-09)', () => {
    const req = baseRequest({ ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, formatId: 'eleven-v-eleven', players: 20, goalkeepers: 2 });
    const session = generateSession(req, ctx, { seed: 1 });
    session.formatId = 'eleven-v-eleven';
    session.ageYears = 13;
    const v = validateSession(session, req, data.rules, { principlesIds: ids.all });
    assert.ok(!v.hard.some((h) => h.code === 'AC-PRO-09'));
  });
});

describe('area per player boundaries', () => {
  const ranges = data.rules.areaPerPlayerByType;
  for (const [type, range] of Object.entries(ranges)) {
    if (type.startsWith('_')) continue;
    it(`${type} min/max`, () => {
      const drill = {
        areaType: type,
        areaM: { length: Math.sqrt(range.min * 10), width: Math.sqrt(range.min * 10) },
      };
      // construct exact boundary
      const players = 10;
      const minArea = range.min * players;
      const side = Math.sqrt(minArea);
      const dMin = { areaType: type, areaM: { length: side, width: side } };
      assert.ok(Math.abs(areaPerPlayer(dMin, players) - range.min) < 0.01);
      const dMax = { areaType: type, areaM: { length: Math.sqrt(range.max * players), width: Math.sqrt(range.max * players) } };
      assert.ok(Math.abs(areaPerPlayer(dMax, players) - range.max) < 0.01);
      assert.equal(range.source, 'rule-of-thumb');
    });
  }
});

describe('40% play phases only', () => {
  it('counts only play-1 + play-2', () => {
    const req = baseRequest({ durationMin: 60, ageCategory: 'U11', ageGroup: 'U11', birthYear: 2016, formatId: 'ptp' });
    const session = generateSession(req, ctx, { seed: 3 });
    session.ageYears = 11;
    const play = session.phases.filter((p) => p.phaseRole === 'play-1' || p.phaseRole === 'play-2').reduce((a, p) => a + p.durationMin, 0);
    const v = validateSession(session, req, data.rules, { principlesIds: ids.all });
    const ratio = play / 60;
    if (ratio < ruleValue(data.rules.minGameRatioAges9to12, 0.4)) {
      assert.ok(v.warnings.some((w) => w.code === 'GAME_RATIO_RULE_OF_THUMB'));
    }
  });
});

describe('unknown principle id', () => {
  it('fails schema-ish check', () => {
    const req = baseRequest();
    const session = generateSession(req, ctx, { seed: 1 });
    session.phases[0].drill = { ...session.phases[0].drill, principles: ['not-a-real-id'] };
    const v = validateSession(session, req, data.rules, { principlesIds: ids.all });
    assert.ok(v.hard.some((h) => h.code === 'UNKNOWN_PRINCIPLE_ID'));
  });
});
