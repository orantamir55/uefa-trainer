import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateSession } from '../js/generator.js';
import { data, baseRequest } from './helpers.js';
import { defaultGameSize } from '../js/ages.js';

const ctx = () => ({
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
});

function want11(over) {
  return baseRequest({
    formatId: 'eleven-v-eleven',
    prefer11v11: true,
    ageCategory: 'U13',
    ageGroup: 'U13',
    birthYear: 2014,
    players: 20,
    goalkeepers: 2,
    ...over,
  });
}

describe('11PLAY — 11v11 tests by numbers (design-spec)', () => {
  it('11PLAY-01: U13, 14 outfield, 1 GK → not full 11v11; auto phase-of-play 6v5 half + explain', () => {
    const req = want11({ players: 14, goalkeepers: 1 });
    const s = generateSession(req, ctx(), { seed: 1 });
    assert.notEqual(s.formatId, 'eleven-v-eleven');
    assert.ok(s.phaseOfPlayRedirect, 'must explain auto switch');
    assert.ok(s.phaseOfPlayRedirect.autoPhase || s.phaseOfPlayRedirect.reason === 'numbers');
    assert.ok(['phase-of-play', '6v5'].includes(s.request.gameSize) || s.gameSize === 'phase-of-play' || s.request.preferPhaseOfPlay);
    assert.notEqual(s.request.pitchType, 'full11');
  });

  it('11PLAY-02: U13, 20 outfield, 2 GK → full 11v11 on full pitch allowed', () => {
    const req = want11({ players: 20, goalkeepers: 2 });
    const s = generateSession(req, ctx(), { seed: 1 });
    assert.equal(s.formatId, 'eleven-v-eleven');
    assert.equal(s.hardError, null);
    assert.ok(!s.phaseOfPlayRedirect || s.phaseOfPlayRedirect.reason === 'age');
  });

  it('11PLAY-03: U13+, 2 GK; 19 vs 20 outfield', () => {
    const a = generateSession(want11({ players: 19, goalkeepers: 2 }), ctx(), { seed: 1 });
    assert.notEqual(a.formatId, 'eleven-v-eleven');
    assert.ok(a.phaseOfPlayRedirect);
    const b = generateSession(want11({ players: 20, goalkeepers: 2 }), ctx(), { seed: 1 });
    assert.equal(b.formatId, 'eleven-v-eleven');
  });

  it('11PLAY-04: U13+, 20 outfield; 1 vs 2 GK', () => {
    const a = generateSession(want11({ players: 20, goalkeepers: 1 }), ctx(), { seed: 1 });
    assert.notEqual(a.formatId, 'eleven-v-eleven');
    assert.ok(a.phaseOfPlayRedirect);
    const b = generateSession(want11({ players: 20, goalkeepers: 2 }), ctx(), { seed: 1 });
    assert.equal(b.formatId, 'eleven-v-eleven');
  });

  it('11PLAY-05: 20+2; U12 vs U13', () => {
    const u12 = generateSession(want11({
      ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, players: 20, goalkeepers: 2,
    }), ctx(), { seed: 1 });
    assert.notEqual(u12.formatId, 'eleven-v-eleven');
    assert.ok(u12.phaseOfPlayRedirect);
    // default SSG for U12 = first of ssgByAge 11-12
    const def = defaultGameSize(12, data.rules);
    assert.equal(def, data.rules.ssgByAge['11-12'][0]);
    assert.equal(def, '9v9');
    const u13 = generateSession(want11({
      ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, players: 20, goalkeepers: 2,
    }), ctx(), { seed: 1 });
    assert.equal(u13.formatId, 'eleven-v-eleven');
  });
});
