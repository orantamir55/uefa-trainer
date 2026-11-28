import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateSession, leftoverForDrill, recalculateForFewerPlayers } from '../js/generator.js';
import { validateSession } from '../js/validator.js';
import { drillMatchesTopic, inferTheme } from '../js/topic.js';
import { collectPrincipleIds } from '../js/ids.js';
import { data, baseRequest } from './helpers.js';

const ctx = () => ({
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
});
const ids = collectPrincipleIds(data.principles);

describe('topic matching', () => {
  it('inferTheme maps defending principles', () => {
    assert.equal(inferTheme({ principle: 'oop-keep-compact' }), 'defending');
    assert.equal(inferTheme({ gameMoment: 'outOfPossession' }), 'defending');
  });

  it('U10 defending train phase does not pick a passing drill', () => {
    const req = baseRequest({
      ageCategory: 'U10',
      ageGroup: 'U9-U10',
      birthYear: 2017,
      formatId: 'ptp',
      gameMoment: 'outOfPossession',
      principle: 'oop-keep-compact',
      players: 12,
      goalkeepers: 1,
    });
    const s = generateSession(req, ctx(), { seed: 4 });
    const train = s.phases.find((p) => p.phaseRole === 'train' || p.phaseId === 'train');
    assert.ok(train);
    assert.notEqual(train.drill.id, 'drill-passing-gates');
    const onTopic = drillMatchesTopic(train.drill, req);
    if (onTopic) {
      const v = validateSession(s, req, data.rules, { principlesIds: ids.all });
      assert.ok(!v.hard.some((h) => h.code === 'TOPIC_MISMATCH'), JSON.stringify(v.hard));
    } else {
      assert.ok(train.nearestFallback || s.nearestTopicNote || s.contentNote, `train ${train.drill.id} off-topic must carry a nearest-topic note`);
    }
  });
});

describe('leftovers, maxPlayers, full pitch, 13+ sizes', () => {
  it('leftover players get a rotation/joker note from organisationNumbers', () => {
    const drill = {
      id: 'example-5v6',
      organisationNumbers: { attack: 6, defense: 5, gk: 1, totalOnPitch: 12 },
    };
    const note = leftoverForDrill(14, 1, drill);
    assert.equal(note.kind, 'rotation-joker');
    assert.equal(note.extras, 3);
    assert.match(note.he, /ג׳וקר|מחליפ|ניטרלי/);
  });

  it('never picks a drill above maxPlayers', () => {
    const req = baseRequest({
      ageCategory: 'U16',
      ageGroup: 'U16',
      birthYear: 2011,
      formatId: 'ptp',
      players: 14,
      goalkeepers: 1,
      gameMoment: 'outOfPossession',
      principle: 'oop-keep-compact',
    });
    const s = generateSession(req, ctx(), { seed: 9 });
    for (const p of s.phases) {
      if (p.drill.isFallback) continue;
      assert.ok((p.drill.maxPlayers ?? 99) >= 14, `${p.phaseId} picked ${p.drill.id} max=${p.drill.maxPlayers}`);
    }
  });

  it('U16 20+2 eleven-v-eleven uses full pitch 105×68 and gameSize 11v11', () => {
    const req = baseRequest({
      ageCategory: 'U16',
      ageGroup: 'U16',
      birthYear: 2011,
      formatId: 'eleven-v-eleven',
      prefer11v11: true,
      players: 20,
      goalkeepers: 2,
      durationMin: 75,
      gameMoment: 'outOfPossession',
      principle: 'oop-keep-compact',
    });
    const s = generateSession(req, ctx(), { seed: 1 });
    assert.equal(s.formatId, 'eleven-v-eleven');
    assert.equal(s.gameSize, '11v11');
    assert.equal(s.request.pitchType, 'full11');
    assert.equal(s.request.field.lengthM, 105);
    assert.equal(s.request.field.widthM, 68);
    const v = validateSession(s, { ...req, ...s.request }, data.rules, { principlesIds: ids.all });
    assert.ok(!v.hard.some((h) => h.code === 'GAME_SIZE_NOT_ALLOWED'));
    assert.ok(!v.hard.some((h) => h.code === 'AC-COACH-01'), JSON.stringify(v.hard));
    assert.ok(s.timeline?.items?.length);
    assert.equal(s.timeline.items[0].clock, '17:00');
  });

  it('does not reject phase-of-play / 6v5 at U16', () => {
    const req = baseRequest({
      ageCategory: 'U16',
      ageGroup: 'U16',
      birthYear: 2011,
      formatId: 'ptp',
      gameSize: 'phase-of-play',
      players: 14,
      goalkeepers: 1,
    });
    const s = generateSession(req, ctx(), { seed: 2 });
    const v = validateSession(s, { ...req, gameSize: s.gameSize }, data.rules, { principlesIds: ids.all });
    assert.ok(!v.hard.some((h) => h.code === 'GAME_SIZE_NOT_ALLOWED'), JSON.stringify(v.hard));
    assert.notEqual(s.gameSize, '11v11');
  });
});
