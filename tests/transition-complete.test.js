import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseFreeText } from '../js/parser.js';
import { inferTheme, normalizeMoment, drillMatchesTopic, topicLabel } from '../js/topic.js';
import { generateSession, drillIsComplete, ensureCompleteDrill, ensureSessionDrillsComplete } from '../js/generator.js';
import { mergeRequest } from '../js/request-merge.js';
import { validateSession } from '../js/validator.js';
import { collectPrincipleIds } from '../js/load.js';
import { data } from './helpers.js';

const DOCS = {
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
};
const PARSE_OPTS = { lexicon: data.lexicon, vocabulary: data.vocabulary, agesDoc: data.ages, rules: data.rules };
const PRINCIPLE_IDS = collectPrincipleIds(data.principles);
const AGES = ['U9-U10', 'U11', 'U12', 'U13', 'U14', 'U15-U16', 'U17-U19', 'senior'];
const MOMENTS = [
  'inPossession',
  'outOfPossession',
  'setPieces',
  'transitionDefenceToAttack',
  'transitionAttackToDefence',
  'transitionDefenseToAttack',
  'transitionAttackToDefense',
  'general',
];
const SEEDS = [1, 7, 13, 29, 42, 99, 123, 256, 512, 777];
const PHRASES = [
  { text: 'אימון במעבר מהגנה להתקפה', moment: 'transitionDefenceToAttack' },
  { text: 'מעבר להתקפה', moment: 'transitionDefenceToAttack' },
  { text: 'מעבר התקפה-הגנה', moment: 'transitionAttackToDefence' },
];

const library = data.drills.drills || data.drills;

function sessionDrills(session) {
  const out = [];
  for (const p of session.phases || []) {
    if (p.drill) out.push(p.drill);
    for (const b of p.trainBlocks || []) if (b.drill) out.push(b.drill);
  }
  return out;
}

function requestFor(age, moment, over = {}) {
  const req = mergeRequest({
    defaults: data.defaults,
    parsed: { gameMoment: moment, ageCategory: age, ageGroup: age },
    request: { ageCategory: age, ageGroup: age, gameMoment: moment },
    chipSources: { ageCategory: 'selected', gameMoment: 'selected' },
  });
  delete req.principle;
  delete req.subPrinciple;
  req.ageCategory = age;
  req.ageGroup = age;
  req.gameMoment = moment;
  return { ...req, ...over };
}

function assertComplete(d, label) {
  assert.ok(d, `${label}: missing drill`);
  assert.ok(drillIsComplete(d), `${label}: incomplete ${d.id} org/points/diagram`);
  const org = d.organisation;
  const orgText = org && typeof org === 'object' ? String(org.he || org.en || '') : String(org || '');
  assert.ok(orgText.trim(), `${label}: empty organisation`);
  const pts = d.coachingPoints;
  const bag = Array.isArray(pts) ? pts : (pts?.he || pts?.en || []);
  assert.ok(Array.isArray(bag) && bag.length > 0, `${label}: empty coaching points`);
  assert.ok(d.diagram && Array.isArray(d.diagram.elements) && d.diagram.elements.length > 0, `${label}: empty diagram`);
  assert.notEqual(d.diagram.kind, 'empty', `${label}: diagram kind empty`);
}

describe('normalizeMoment and inferTheme (British/American spelling)', () => {
  it('maps American UI ids to British canonical ids', () => {
    assert.equal(normalizeMoment('transitionDefenseToAttack'), 'transitionDefenceToAttack');
    assert.equal(normalizeMoment('transitionAttackToDefense'), 'transitionAttackToDefence');
    assert.equal(normalizeMoment('transitionDefenceToAttack'), 'transitionDefenceToAttack');
    assert.equal(normalizeMoment('transitionAttackToDefence'), 'transitionAttackToDefence');
  });

  it('classifies both spellings of transition moments as transitions, never attacking', () => {
    for (const id of ['transitionDefenceToAttack', 'transitionDefenseToAttack', 'transitionAttackToDefence', 'transitionAttackToDefense']) {
      assert.equal(inferTheme({ gameMoment: id }), 'transitions', id);
    }
  });

  it('labels the British id in Hebrew without leaking the raw id', () => {
    assert.equal(topicLabel('transitionDefenceToAttack', 'he'), 'מעבר מהגנה להתקפה');
    assert.doesNotMatch(topicLabel('transitionDefenceToAttack', 'he'), /transition/i);
  });
});

describe('parser: transition free-text phrases', () => {
  for (const { text, moment } of PHRASES) {
    it(`«${text}» → ${moment}`, () => {
      const p = parseFreeText(text, PARSE_OPTS);
      const det = p.detected || p.partial || {};
      assert.equal(det.gameMoment, moment);
      assert.equal(inferTheme(det), 'transitions');
    });
  }
});

describe('completeness guard', () => {
  it('library drills are complete', () => {
    const incomplete = library.filter((d) => !drillIsComplete(d));
    assert.equal(incomplete.length, 0, incomplete.map((d) => d.id).join(','));
  });

  it('ensureCompleteDrill swaps an empty-diagram placeholder for a complete library drill', () => {
    const placeholder = {
      id: 'fallback-train-0',
      name: { he: 'תרגיל חלופי', en: 'Alternative drill' },
      coachingPoints: { he: [], en: [] },
      organisation: { he: '', en: '' },
      diagram: { kind: 'empty', elements: [] },
    };
    assert.equal(drillIsComplete(placeholder), false);
    const swapped = ensureCompleteDrill(placeholder, library, { request: { gameMoment: 'transitionDefenceToAttack' } });
    assertComplete(swapped, 'swapped placeholder');
    assert.notEqual(swapped.id, placeholder.id);
    assert.ok(drillMatchesTopic(swapped, { gameMoment: 'transitionDefenceToAttack' }));
  });

  it('ensureSessionDrillsComplete repairs a session with an empty train drill', () => {
    const broken = {
      request: { gameMoment: 'transitionDefenceToAttack' },
      phases: [{
        phaseId: 'train',
        drill: { id: 'fallback-train-0', organisation: {}, coachingPoints: { he: [] }, diagram: { kind: 'empty', elements: [] } },
        trainBlocks: [],
        alternatives: [],
      }],
    };
    const fixed = ensureSessionDrillsComplete(broken, library);
    assertComplete(fixed.phases[0].drill, 'repaired session');
  });
});

describe('generator sweep: every moment × age × seed yields complete drills', () => {
  it(`covers ${MOMENTS.length} moments × ${AGES.length} ages × ${SEEDS.length} seeds`, () => {
    let n = 0;
    let drillsChecked = 0;
    for (const moment of MOMENTS) {
      for (const age of AGES) {
        for (const seed of SEEDS) {
          const req = requestFor(age, moment);
          const session = generateSession(req, DOCS, { seed });
          const drills = sessionDrills(session);
          assert.ok(drills.length >= 1, `${moment}/${age}/seed=${seed}: no drills`);
          for (const d of drills) {
            assertComplete(d, `${moment}/${age}/seed=${seed}/${d.id}`);
            drillsChecked += 1;
          }
          const canon = normalizeMoment(moment) || moment;
          assert.equal(normalizeMoment(session.request.gameMoment) || session.request.gameMoment, canon === 'general' ? 'general' : canon);
          n += 1;
        }
      }
    }
    assert.equal(n, MOMENTS.length * AGES.length * SEEDS.length);
    assert.ok(drillsChecked >= n, `checked ${drillsChecked} drills`);
  });
});

describe('exact phrase and variants generate complete, on-topic sessions', () => {
  for (const { text, moment } of PHRASES) {
    for (const age of AGES) {
      it(`«${text}» / ${age} (no seed + seeds ${SEEDS.slice(0, 3).join(',')})`, () => {
        const parsed = parseFreeText(text, PARSE_OPTS);
        const det = parsed.detected || parsed.partial || {};
        assert.equal(det.gameMoment, moment);
        const runs = [undefined, ...SEEDS.slice(0, 3)];
        for (const seed of runs) {
          const req = requestFor(age, det.gameMoment);
          const session = generateSession(req, DOCS, seed == null ? {} : { seed });
          const drills = sessionDrills(session);
          assert.ok(drills.length >= 1, `${age} seed=${seed}: empty session`);
          for (const d of drills) assertComplete(d, `${text}/${age}/seed=${seed}/${d.id}`);
          const v = validateSession(session, req, data.rules, { principlesIds: PRINCIPLE_IDS.all });
          const blob = JSON.stringify(v);
          assert.equal(/תואם לנושא המבוקש \(התקפה\)/.test(blob), false, `${age} false attacking mismatch: ${blob.slice(0, 400)}`);
          if (moment.startsWith('transition')) {
            assert.equal(inferTheme(session.request), 'transitions');
          }
        }
      });
    }
  }
});
