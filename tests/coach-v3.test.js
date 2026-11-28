import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateSession, recalculateForFewerPlayers, elevenV11FallbackNote, leftoverForDrill, workRestForDuration, isCooldownDrill, countDiagramPlayers } from '../js/generator.js';
import { isElevenGameDrill, isFullPitchElevenStyle, playersFitDrill, drillPlayerBounds } from '../js/drill-ids.js';
import { parseFreeText } from '../js/parser.js';
import { validateSession } from '../js/validator.js';
import { displayDrillName, scanInternalVisible, organisationForNumbers, scrubInternalText, visibleSessionText } from '../js/coach-text.js';
import { data, baseRequest } from './helpers.js';

if (!globalThis.localStorage) {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

const ctx = () => ({
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
});

function u16Full(over = {}) {
  return baseRequest({
    ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, ageYears: 16,
    players: 20, goalkeepers: 2, durationMin: 75,
    formatId: 'eleven-v-eleven', prefer11v11: true,
    gameMoment: 'inPossession',
    field: { lengthM: 105, widthM: 68 }, pitchType: 'full11',
    ...over,
  });
}

function coachText(s) {
  return scrubInternalText(visibleSessionText(s));
}

describe('coach v3 item 1 — U16 20+2 Whole 2 is 11v11, real cool-down, no false area error', () => {
  it('Whole 1 and Whole 2 share the 11v11 game; cool-down is a real drill; no לגיל 13; no AC-COACH-02; 20+2 fits', () => {
    const req = u16Full({ seed: undefined });
    const s = generateSession(req, ctx(), { seed: 4042722066 });
    const wholes = s.phases.filter((p) => /whole|play-1|play-2/.test(String(p.phaseRole || p.phaseId)));
    const games = wholes.filter((p) => isElevenGameDrill(p.drill));
    assert.ok(games.length >= 2, `expected two 11v11 wholes, got ${wholes.map((p) => p.drill.id).join(',')}`);
    const cool = s.phases.find((p) => /cool/.test(String(p.phaseRole || p.phaseId)));
    assert.ok(cool && isCooldownDrill(cool.drill) && !cool.drill.isFallback && !/^fallback-/.test(cool.drill.id), `cool-down was ${cool?.drill?.id}`);
    const age = 16;
    for (const p of s.phases) {
      const name = displayDrillName(p.drill, 'he', age);
      assert.ok(!/לגיל\s*13/.test(name), name);
    }
    const ids = (data.drills.drills || data.drills).map((d) => d).find((d) => d.id === 'drill-u13-11v11-directional-game');
    assert.equal(playersFitDrill(ids, { players: 20, goalkeepers: 2 }), true);
    const bounds = drillPlayerBounds(ids);
    assert.ok(bounds, 'bounds');
    const v = validateSession(s, s.request || req, data.rules, { principlesIds: new Set() });
    assert.ok(!v.hard.some((h) => h.code === 'AC-COACH-02'), `false area errors: ${JSON.stringify(v.hard)}`);
  });
});

describe('coach v3 item 3 — no 11v11 corner/7.32 tools through U12', () => {
  it('filters corners and 7.32-goal drills out of U10–U12 across seeds', () => {
    const seeds = [1416162742, 42, 7, 99, 202, 808, 12345, 99991];
    for (const seed of seeds) {
      for (const age of [
        { ageCategory: 'U10', ageGroup: 'U9-U10', birthYear: 2017, ageYears: 10, players: 12, goalkeepers: 1 },
        { ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, ageYears: 12, players: 14, goalkeepers: 1 },
      ]) {
        const s = generateSession(baseRequest({
          ...age, formatId: 'ptp', durationMin: 75, gameMoment: 'inPossession',
        }), ctx(), { seed });
        for (const p of s.phases) {
          assert.ok(!isFullPitchElevenStyle(p.drill), `${age.ageCategory} seed ${seed} picked ${p.drill.id} (${p.phaseId})`);
          const gw = Number(p.drill.diagram?.pitch?.goalWidthM || 0);
          assert.ok(gw < 7 || !gw, `${p.drill.id} goal ${gw}`);
          assert.ok(!/corner|קרן/.test(`${p.drill.id} ${p.drill.name?.he || ''}`), p.drill.id);
        }
      }
    }
  });
});

describe('coach v3 item 4 — fewer players keeps ids except the invalid drill', () => {
  it('U16 20→17 keeps non-11v11 ids; U10 12→9 keeps ids', () => {
    const full = generateSession(u16Full(), ctx(), { seed: 42 });
    const next = recalculateForFewerPlayers(full, 17, data.rules, ctx(), { goalkeepers: 2 });
    const before = full.phases.map((p) => p.drill.id);
    const after = next.phases.map((p) => p.drill.id);
    assert.deepEqual(after, before, 'U16 20→17 must keep every drill id');
    assert.equal(next.formatId, '9v8');
    assert.equal(next.gameSize, '9v8');
    const whole = next.phases.find((p) => /whole-1/.test(String(p.phaseRole || p.phaseId)));
    assert.equal(countDiagramPlayers(whole.drill.diagram), 19);
    assert.match(whole.drill.name.he, /9 נגד 8/);
    assert.ok(!/11 נגד 11/.test(whole.drill.name.he), whole.drill.name.he);
    assert.ok(!/pop-6v5/.test(after.join(',')));
    const u10 = generateSession(baseRequest({
      ageCategory: 'U10', ageGroup: 'U9-U10', birthYear: 2017, ageYears: 10,
      players: 12, goalkeepers: 1, formatId: 'ptp', gameMoment: 'outOfPossession',
    }), ctx(), { seed: 11 });
    const fewer = recalculateForFewerPlayers(u10, 9, data.rules, ctx(), { goalkeepers: 1 });
    assert.deepEqual(fewer.phases.map((p) => p.drill.id), u10.phases.map((p) => p.drill.id));
  });
});

describe('coach v3 item 5 — station rotation, no minPlayers, work/rest fills time', () => {
  it('1v1 leftover is a rotation plan, not עודפים', () => {
    const d = (data.drills.drills || data.drills).find((x) => /1v1/.test(x.id)) || {
      id: 'drill-1v1-channel', organisationNumbers: { attack: 1, defense: 1, shape: '1v1' }, diagram: { stationCount: 4 },
    };
    const note = leftoverForDrill(12, 0, { ...d, organisationNumbers: { ...(d.organisationNumbers || {}), shape: '1v1', attack: 1, defense: 1 }, diagram: { ...(d.diagram || {}), stationCount: d.diagram?.stationCount || 4 } });
    assert.equal(note.kind, 'station-rotation');
    assert.ok(/תחנ|זוגות|סיבוב|סבב/.test(note.he));
    assert.ok(!/\d+\s*עודפים/.test(note.he));
    assert.ok(!/leftover/i.test(note.en) || /no leftovers/i.test(note.en));
  });

  it('workRestForDuration fills the phase minutes', () => {
    const wr = workRestForDuration({ reps: 10, workSec: 25, restSec: 20 }, 19);
    const cycle = wr.workSec + wr.restSec;
    assert.ok(Math.abs(wr.reps * cycle / 60 - 19) < 1, `reps ${wr.reps} → ${wr.reps * cycle / 60} min`);
  });

  it('organisation text has no minPlayers and 19+1 / 20+1 show actual GK counts', () => {
    const n19 = elevenV11FallbackNote('numbers', { players: 19, goalkeepers: 1, ageYears: 16, minOutfield: 20, minGK: 2 });
    assert.match(n19.he, /19/);
    assert.match(n19.he, /שוער אחד|1 שוער/);
    assert.ok(!/\+\s*2\s*שוערים/.test(n19.he) || /חסר/.test(n19.he));
    assert.match(n19.en, /19 outfield/);
    assert.match(n19.en, /1 goalkeeper/);
    const n20 = elevenV11FallbackNote('numbers', { players: 20, goalkeepers: 1, ageYears: 16 });
    assert.match(n20.he, /20/);
    assert.match(n20.he, /שוער אחד|1 שוער/);
    const org = organisationForNumbers('20 שחקני שדה + 2 שוערים', { players: 20, goalkeepers: 1 });
    assert.match(org, /\+ 1 שוער/);
  });
});

describe('M3 High (a) — train template emits a block per train drill', () => {
  it('U12 PTP pressing has two trainBlocks', () => {
    const s = generateSession(baseRequest({
      ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, ageYears: 12,
      players: 14, goalkeepers: 1, formatId: 'ptp',
      gameMoment: 'outOfPossession', principle: 'oop-pressing',
      templateId: 'u11-u12-intermediate-ptp-pressing',
    }), ctx(), { seed: 8 });
    const train = s.phases.find((p) => /train|practice/.test(String(p.phaseRole || p.phaseId)));
    assert.ok(train, 'missing train phase');
    assert.ok((train.trainBlocks || []).length >= 2, `trainBlocks=${(train.trainBlocks || []).map((b) => b.drill.id)}`);
  });
});

describe('M3 High (c) — U10 אימון 11 על 11 is a format request, not 1v1, and 14 players is 7v7', () => {
  it('parser does not treat 11 על 11 as 1v1 and has no objective', () => {
    const p = parseFreeText('U10 אימון 11 על 11', { lexicon: data.lexicon, vocabulary: data.vocabulary, agesDoc: data.ages });
    const det = p.detected || p;
    assert.ok(det.prefer11v11 || det.formatId === 'eleven-v-eleven' || /11/.test(String(det.formatId || det.gameSize || '')), JSON.stringify(det));
    assert.notEqual(det.subPrinciple, 'ip-1v1-attack');
    const hay = JSON.stringify(det);
    assert.ok(!det.hasObjective && !det.gameMoment, hay);
  });

  it('14 U10 players asking for 11v11 resolve to 7v7 with an explanation', () => {
    const parsed = parseFreeText('U10 אימון 11 על 11', { lexicon: data.lexicon, vocabulary: data.vocabulary, agesDoc: data.ages });
    const det = parsed.detected || parsed.request || parsed;
    const req = baseRequest({
      ageCategory: 'U10', ageGroup: 'U9-U10', birthYear: 2017, ageYears: 10,
      players: 14, goalkeepers: 1, durationMin: 75,
      prefer11v11: true, formatId: 'eleven-v-eleven',
      gameMoment: 'inPossession',
      ...det,
      players: 14, goalkeepers: 1, ageCategory: 'U10', ageGroup: 'U9-U10', ageYears: 10,
      gameMoment: 'inPossession',
    });
    const s = generateSession(req, ctx(), { seed: 3 });
    assert.notEqual(s.formatId, 'eleven-v-eleven');
    assert.equal(s.gameSize, '7v7');
    const note = `${s.gameSizeNote?.he || ''} ${s.gameSizeNote?.en || ''} ${s.phaseOfPlayRedirect?.he || ''}`;
    assert.ok(/11|U13|גיל/.test(note), note);
  });
});

describe('random seeds — generate + validate + visible-text scan', () => {
  it('~200 sessions stay free of internal keys, U12 11-style drills, empty cool-downs, and false area errors', () => {
    const ages = [
      { ageCategory: 'U10', ageGroup: 'U9-U10', birthYear: 2017, ageYears: 10, players: 12, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, ageYears: 12, players: 14, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, ageYears: 13, players: 14, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, ageYears: 16, players: 20, goalkeepers: 2, formatId: 'eleven-v-eleven', prefer11v11: true, field: { lengthM: 105, widthM: 68 }, pitchType: 'full11' },
      { ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, ageYears: 16, players: 16, goalkeepers: 1, formatId: 'ptp' },
    ];
    const seeds = Array.from({ length: 40 }, (_, i) => (i + 1) * 17 + 3);
    let n = 0;
    const leaks = [];
    for (const seed of seeds) {
      for (const age of ages) {
        const req = baseRequest({ ...age, durationMin: 75, gameMoment: 'outOfPossession' });
        const s = generateSession(req, ctx(), { seed });
        n += 1;
        const cool = s.phases.find((p) => /cool/.test(String(p.phaseRole || p.phaseId)));
        if (cool) {
          assert.ok(!cool.drill.isFallback && !/^fallback-/.test(cool.drill.id), `empty cool-down seed=${seed} ${age.ageCategory} ${cool.drill.id}`);
        }
        if (age.ageYears <= 12) {
          for (const p of s.phases) {
            assert.ok(!isFullPitchElevenStyle(p.drill), `${age.ageCategory} seed ${seed} ${p.drill.id}`);
          }
        }
        const v = validateSession(s, s.request || req, data.rules, { principlesIds: new Set() });
        assert.ok(!v.hard.some((h) => h.code === 'AC-COACH-02'), `AC-COACH-02 seed=${seed} ${age.ageCategory}: ${JSON.stringify(v.hard)}`);
        const text = coachText(s);
        const hits = scanInternalVisible(text).filter((h) => h !== 'camelCase-key' || /minPlayers|maxPlayers|half7|workRest|formatId/.test(text));
        const bad = hits.filter((h) => h !== 'camelCase-key');
        if (/\bminPlayers\b|half7|לסכמת המחולל|U\.S\.\s*Soccer\s*PPP/.test(text)) {
          leaks.push(`${age.ageCategory}/${seed}: ${text.slice(0, 180)}`);
        }
        assert.deepEqual(bad, [], `internal keys in ${age.ageCategory} seed ${seed}: ${bad} :: ${text.slice(0, 240)}`);
      }
    }
    assert.equal(leaks.length, 0, leaks.slice(0, 3).join('\n'));
    assert.ok(n >= 200, `expected >=200 sessions, got ${n}`);
  });
});
