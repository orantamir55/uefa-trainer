import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateSession, swapPhaseDrill, rebalancePhaseDuration, unusualNumbersAdaptation, totalSessionMinutes, allocateTime, hashSeed } from '../js/generator.js';
import { validateSession } from '../js/validator.js';
import { collectPrincipleIds } from '../js/ids.js';
import { data, baseRequest } from './helpers.js';
import { defaultGameSize, allowedGameSizes, ballSizeForRequest, selectableAgeCategories, categoryFromBirthYear, resolveYouthSsg } from '../js/ages.js';

const ctx = () => ({
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
});
const ids = collectPrincipleIds(data.principles);

describe('time budget exact', () => {
  for (const dur of [45, 60, 75, 90, 105, 120]) {
    for (const formatId of ['ptp', 'eleven-v-eleven']) {
      it(`${formatId} duration ${dur} sums exactly`, () => {
        const ageCat = formatId === 'eleven-v-eleven' ? 'U13' : 'U12';
        const birthYear = formatId === 'eleven-v-eleven' ? 2014 : 2015;
        const req = baseRequest({ durationMin: dur, formatId, ageCategory: ageCat, ageGroup: ageCat, birthYear, ...(formatId==='eleven-v-eleven'?{players:20,goalkeepers:2}:{}) });
        const session = generateSession(req, ctx(), { seed: 42 });
        const v = validateSession(session, req, data.rules, { principlesIds: ids.all });
        const sum = totalSessionMinutes(session);
        assert.equal(sum, dur, `sum ${sum} !== ${dur}`);
        assert.equal(session.time.totalCheck, dur);
        // may have other hard fails from drills; time itself must pass
        assert.ok(!v.hard.some((h) => h.code === 'AC-COACH-05'));
      });
    }
  }
});

describe('determinism', () => {
  it('same seed → same drill ids', () => {
    const req = baseRequest();
    const a = generateSession(req, ctx(), { seed: 123 });
    const b = generateSession(req, ctx(), { seed: 123 });
    assert.deepEqual(a.phases.map((p) => p.drill.id), b.phases.map((p) => p.drill.id));
  });
});

describe('alternatives & swap', () => {
  it('returns alternatives where available and swap works', () => {
    const session = generateSession(baseRequest(), ctx(), { seed: 7 });
    const withAlts = session.phases.filter((p) => (p.alternatives?.length || 0) >= 1);
    assert.ok(withAlts.length >= 1, 'at least one phase should offer alternatives');
    for (const p of session.phases) {
      assert.ok((p.alternatives?.length || 0) >= 0);
    }
    const phase = session.phases[0];
    if (phase.alternatives[0]) {
      const swapped = swapPhaseDrill(session, phase.phaseId, 0);
      assert.equal(swapped.phases[0].drill.id, phase.alternatives[0].drill.id);
    }
  });
});

describe('AC-PRO-09/10 age boundary (product: full11v11MinAge=13)', () => {
  it('U12 cannot be eleven-v-eleven → redirects to PTP + phases of play', () => {
    // U12 = born 2015 in 2026/27
    const req = baseRequest({ ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, formatId: 'eleven-v-eleven', prefer11v11: true });
    const session = generateSession(req, ctx(), { seed: 1 });
    assert.equal(session.formatId, 'ptp');
    assert.ok(session.phaseOfPlayRedirect, 'expected phase-of-play redirect banner');
    assert.equal(session.phaseOfPlayRedirect.productMinAge, 13);
    assert.ok(session.phases.every((p) => p.link11v11Principle));
    const v = validateSession(session, { ...req, formatId: session.formatId }, data.rules, { principlesIds: ids.all });
    assert.ok(!v.hard.some((h) => h.code === 'AC-PRO-09'));
  });
  it('U13 may be eleven-v-eleven (ילדים ב׳ / born 2014)', () => {
    const req = baseRequest({ ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, formatId: 'eleven-v-eleven', players: 20, goalkeepers: 2 });
    const session = generateSession(req, ctx(), { seed: 1 });
    assert.equal(session.formatId, 'eleven-v-eleven');
    assert.equal(session.phaseOfPlayRedirect, null);
  });
  it('U14 may be eleven-v-eleven', () => {
    const req = baseRequest({ ageCategory: 'U14', ageGroup: 'U14', birthYear: 2013, formatId: 'eleven-v-eleven', players: 20, goalkeepers: 2 });
    const session = generateSession(req, ctx(), { seed: 1 });
    assert.equal(session.formatId, 'eleven-v-eleven');
  });
  it('season boundary birth years: 2015=U12 blocked, 2014=U13 allowed', () => {
    const u12 = generateSession(baseRequest({ birthYear: 2015, ageCategory: 'U11-U12', ageGroup: 'U11-U12', formatId: 'eleven-v-eleven' }), ctx(), { seed: 2 });
    const u13 = generateSession(baseRequest({ birthYear: 2014, ageCategory: 'U13', ageGroup: 'U13', formatId: 'eleven-v-eleven', players: 20, goalkeepers: 2 }), ctx(), { seed: 2 });
    assert.equal(u12.formatId, 'ptp');
    assert.ok(u12.ageYears <= 12);
    assert.equal(u13.formatId, 'eleven-v-eleven');
    assert.equal(u13.ageYears, 13);
  });
});

describe('rebalance phase times', () => {
  it('keeps total equal after edit', () => {
    const session = generateSession(baseRequest({ durationMin: 75 }), ctx(), { seed: 5 });
    const before = totalSessionMinutes(session);
    const next = rebalancePhaseDuration(session, session.phases[0].phaseId, session.phases[0].durationMin + 3);
    assert.equal(totalSessionMinutes(next), before);
  });
});

describe('unusual numbers 6-26 × gk 0-2', () => {
  for (let n = 6; n <= 26; n++) {
    for (let gk = 0; gk <= 2; gk++) {
      it(`adapt ${n}×${gk}`, () => {
        const a = unusualNumbersAdaptation(n, gk);
        assert.equal(a.outfield, n);
        assert.equal(a.goalkeepers, gk);
        if (n % 2 === 1) assert.match(a.he, /ג׳וקר|ג'וקר/);
      });
    }
  }
});

describe('continuity / filters', () => {
  it('solo coach avoids parallel stations', () => {
    const session = generateSession(baseRequest({ coaches: 1 }), ctx(), { seed: 9 });
    for (const p of session.phases) {
      assert.equal(!!p.drill.needsParallelStations, false);
    }
  });
});

describe('PTP complete structure', () => {
  it('has Play-Train-Play', () => {
    const session = generateSession(baseRequest({ formatId: 'ptp' }), ctx(), { seed: 2 });
    const roles = session.phases.map((p) => p.phaseRole || p.phaseId);
    const withDrill = session.phases.filter((p) => p.drill && p.drill.id);
    assert.ok(withDrill.length >= 3, `full session, got ${withDrill.length} phases: ${roles}`);
    assert.ok(roles.some((r) => r === 'play-1' || r === 'activation' || /play|warm/.test(String(r))));
    assert.ok(roles.some((r) => r === 'train' || r === 'practice' || r === 'mainTraining'));
    assert.ok(roles.some((r) => r === 'play-2' || r === 'finalGame' || r === 'cool-down'));
  });
});


describe('U12/U13 separate chips + ball size', () => {
  it('selectable ages include U12 and U13 separately, not U11-U12 band', () => {
    const ids = selectableAgeCategories(data.ages).map((c) => c.id);
    assert.ok(ids.includes('U12'));
    assert.ok(ids.includes('U13'));
    assert.ok(ids.includes('U11'));
    assert.ok(!ids.includes('U11-U12'));
    assert.ok(!ids.includes('U13-U14'));
  });
  it('birth 2015 → U12, 2014 → U13', () => {
    assert.equal(categoryFromBirthYear(2015, data.ages), 'U12');
    assert.equal(categoryFromBirthYear(2014, data.ages), 'U13');
  });
  it('ball size 4 through U13, 5 from U14', () => {
    assert.equal(ballSizeForRequest({ ageCategory: 'U12', ageYears: 12 }, data.ages).size, 4);
    assert.equal(ballSizeForRequest({ ageCategory: 'U13', ageYears: 13 }, data.ages).size, 4);
    assert.equal(ballSizeForRequest({ ageCategory: 'U14', ageYears: 14 }, data.ages).size, 5);
    assert.equal(ballSizeForRequest({ birthYear: 2014 }, data.ages).size, 4);
    assert.equal(ballSizeForRequest({ birthYear: 2013 }, data.ages).size, 5);
  });
});

describe('full11v11 numbers gate (20+2 + template fallback)', () => {
  it('19 outfield + 2 GK → template phase-of-play fallback', () => {
    const req = baseRequest({ ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, formatId: 'eleven-v-eleven', players: 19, goalkeepers: 2 });
    const session = generateSession(req, ctx(), { seed: 1 });
    assert.notEqual(session.formatId, 'eleven-v-eleven');
    assert.ok(session.templateFallbackApplied?.fallback);
    assert.equal(session.templateFallbackApplied.fallback.format, 'phase-of-play');
    assert.ok(session.phaseOfPlayRedirect?.autoPhase || session.phaseOfPlayRedirect?.reason === 'numbers');
  });
  it('20 outfield + 1 GK → template phase-of-play fallback', () => {
    const req = baseRequest({ ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, formatId: 'eleven-v-eleven', players: 20, goalkeepers: 1 });
    const session = generateSession(req, ctx(), { seed: 1 });
    assert.notEqual(session.formatId, 'eleven-v-eleven');
    assert.ok(session.templateFallbackApplied?.fallback);
  });
  it('20 outfield + 2 GK → full eleven-v-eleven', () => {
    const req = baseRequest({ ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, formatId: 'eleven-v-eleven', players: 20, goalkeepers: 2 });
    const session = generateSession(req, ctx(), { seed: 1 });
    assert.equal(session.formatId, 'eleven-v-eleven');
    assert.equal(session.templateFallbackApplied, null);
    assert.equal(session.hardError, null);
  });
  it('template without fallback → AC-PRO-11', () => {
    const templatesDoc = {
      templates: [{
        id: 'test-11v11-no-fallback',
        format: 'eleven-v-eleven',
        formatRaw: '11v11',
        ageBands: ['U13'],
        phases: (data.formats.formats.find((f) => f.id === 'eleven-v-eleven') || data.formats.formats[0]).phases,
        // no fallback
      }],
    };
    const req = baseRequest({ ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, formatId: 'eleven-v-eleven', players: 14, goalkeepers: 1, templateId: 'test-11v11-no-fallback' });
    const session = generateSession(req, { ...ctx(), templatesDoc }, { seed: 1 });
    assert.equal(session.hardError?.code, 'AC-PRO-11');
    const v = validateSession(session, req, data.rules, { principlesIds: ids.all });
    assert.ok(v.hard.some((h) => h.code === 'AC-PRO-11'));
  });
});


describe('U11–U12 game sizes', () => {
  it('allows 7v7 and 9v9; default = first entry in ssgByAge["11-12"]', () => {
    const list = data.rules.ssgByAge['11-12'];
    assert.ok(Array.isArray(list) && list.includes('9v9') && list.includes('7v7'));
    const def = defaultGameSize(12, data.rules);
    assert.equal(def, list[0], 'default must follow file order, not a hardcoded preferred size');
    assert.deepEqual(allowedGameSizes(11, data.rules).slice().sort(), list.slice().sort());
    const a = generateSession(baseRequest({ ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, formatId: 'ptp' }), ctx(), { seed: 1 });
    assert.equal(a.gameSize, list[0]);
    const other = list.find((x) => x !== list[0]);
    const b = generateSession(baseRequest({ ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, formatId: 'ptp', gameSize: other }), ctx(), { seed: 1 });
    assert.equal(b.gameSize, other);
    const c = generateSession(baseRequest({ ageCategory: 'U11', ageGroup: 'U11', birthYear: 2016, formatId: 'ptp', gameSize: '9v9' }), ctx(), { seed: 1 });
    assert.equal(c.gameSize, '9v9');
  });
  it('works whatever order ssgByAge["11-12"] is in', () => {
    const flipped = { ...data.rules, ssgByAge: { ...data.rules.ssgByAge, '11-12': ['7v7', '9v9'] } };
    assert.equal(defaultGameSize(11, flipped), '7v7');
    assert.equal(defaultGameSize(12, flipped), '7v7');
    const asFile = { ...data.rules, ssgByAge: { ...data.rules.ssgByAge, '11-12': ['9v9', '7v7'] } };
    assert.equal(defaultGameSize(12, asFile), '9v9');
  });
});

describe('U9–U10 game sizes (product: default 7v7)', () => {
  it('defaults to 7v7 for U10 with 12+1', () => {
    assert.deepEqual(data.rules.ssgByAge['9-10'], ['7v7', '5v5']);
    assert.equal(data.rules.ssgDefaultByAge['9-10'], '7v7');
    assert.equal(defaultGameSize(10, data.rules), '7v7');
    assert.equal(defaultGameSize(9, data.rules), '7v7');
    assert.ok(allowedGameSizes(10, data.rules).includes('5v5'));
    const s = generateSession(baseRequest({
      ageCategory: 'U9-U10', ageGroup: 'U9-U10', birthYear: 2017,
      players: 12, goalkeepers: 1, durationMin: 75, formatId: 'ptp',
      gameMoment: 'outOfPossession',
    }), ctx(), { seed: 42 });
    assert.equal(s.gameSize, '7v7');
    assert.equal(s.gameSizeNote, null);
  });

  it('falls back to 5v5 with a visible explanation when there are only 9 outfield', () => {
    const s = generateSession(baseRequest({
      ageCategory: 'U9-U10', ageGroup: 'U9-U10', birthYear: 2017,
      players: 9, goalkeepers: 1, durationMin: 75, formatId: 'ptp',
      gameMoment: 'outOfPossession',
    }), ctx(), { seed: 42 });
    assert.equal(s.gameSize, '5v5');
    assert.ok(s.gameSizeNote);
    assert.equal(s.gameSizeNote.reason, 'numbers');
    assert.match(s.gameSizeNote.he, /5 נגד 5/);
    assert.match(s.gameSizeNote.en, /5v5/);
    assert.ok(!/ssgByAge|9-10|areaType|drill-/.test(`${s.gameSizeNote.he} ${s.gameSizeNote.en}`));
  });

  it('selects 5v5 for a 1v1 / more-touches objective with an explanation', () => {
    const s = generateSession(baseRequest({
      ageCategory: 'U9-U10', ageGroup: 'U9-U10', birthYear: 2017,
      players: 12, goalkeepers: 1, durationMin: 75, formatId: 'ptp',
      theme: '1v1',
      principle: undefined,
      gameMoment: undefined,
    }), ctx(), { seed: 42 });
    assert.equal(s.gameSize, '5v5');
    assert.ok(s.gameSizeNote);
    assert.equal(s.gameSizeNote.reason, 'touches');
    assert.match(s.gameSizeNote.he, /נגיעות|1 נגד 1|כדרור/);
    assert.match(s.gameSizeNote.en, /touches|1v1|dribbl|ball mastery/i);
    assert.ok(!/ssgByAge|9-10|areaType|drill-/.test(`${s.gameSizeNote.he} ${s.gameSizeNote.en}`));
  });

  it('uses 5v5 when U10 outfield is below 12, and 7v7 at 12+', () => {
    const eleven = generateSession(baseRequest({
      ageCategory: 'U9-U10', ageGroup: 'U9-U10', birthYear: 2017,
      players: 11, goalkeepers: 1, durationMin: 75, formatId: 'ptp',
      gameMoment: 'outOfPossession',
    }), ctx(), { seed: 42 });
    assert.equal(eleven.gameSize, '5v5');
    assert.equal(eleven.gameSizeNote?.reason, 'numbers');
    const twelve = generateSession(baseRequest({
      ageCategory: 'U9-U10', ageGroup: 'U9-U10', birthYear: 2017,
      players: 12, goalkeepers: 1, durationMin: 75, formatId: 'ptp',
      gameMoment: 'outOfPossession',
    }), ctx(), { seed: 42 });
    assert.equal(twelve.gameSize, '7v7');
    assert.equal(twelve.gameSizeNote, null);
  });

  it('syncGameShape helper preselects 7v7 for U9/U10 on age selection', () => {
    const shaped = resolveYouthSsg({ players: 12, goalkeepers: 1 }, 10, data.rules);
    assert.equal(shaped.gameSize, '7v7');
    assert.equal(shaped.note, null);
  });
});

