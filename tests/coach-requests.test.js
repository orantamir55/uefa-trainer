import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFreeText } from '../js/parser.js';
import { parseIfaAgePhrase, categoryFromBirthYear } from '../js/ages.js';
import { inferTheme, normalizeMoment, drillMatchesTopic } from '../js/topic.js';
import { generateSession, drillIsComplete } from '../js/generator.js';
import { mergeRequest } from '../js/request-merge.js';
import { visibleSessionText, scanInternalVisible } from '../js/coach-text.js';
import { collectPrincipleIds } from '../js/load.js';
import { validateSession } from '../js/validator.js';
import { loadCoachRequests, QA_PREFERRED_PATHS, FIXTURE_PATH } from './load-coach-requests.js';
import { data, lookupDrill } from './helpers.js';
const overlayById = Object.fromEntries(JSON.parse(readFileSync(new URL('../data/hidden-overlays.json', import.meta.url), 'utf8')).drills.map((d) => [d.id, d]));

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
const SEEDS = [null, 17, 42, 91];

function family(id) {
  const n = normalizeMoment(id) || String(id || '');
  if (/transitionDefenceToAttack|^tda-/i.test(n)) return 'transitionDefenceToAttack';
  if (/transitionAttackToDefence|^tad-/i.test(n)) return 'transitionAttackToDefence';
  if (/setPiece|^sp-/i.test(n)) return 'setPieces';
  if (/^outOfPossession|^oop-|defend|^pressing/i.test(n)) return 'outOfPossession';
  if (/^inPossession|^ip-|attacking/i.test(n)) return 'inPossession';
  if (/transition/i.test(n)) return 'transitions';
  return n || '';
}

function momentOk(session, expected) {
  if (!expected) return true;
  const req = session.request || {};
  const actuals = [req.gameMoment, req.principle, req.subPrinciple, inferTheme(req)];
  const want = family(expected);
  return actuals.some((c) => {
    const f = family(c);
    if (f === want) return true;
    if (want.startsWith('transition') && f.startsWith('transition')) return true;
    return false;
  });
}

function sessionDrills(session) {
  const out = [];
  for (const p of session.phases || []) {
    if (p.drill) out.push(p.drill);
    for (const b of p.trainBlocks || []) if (b.drill) out.push(b.drill);
  }
  return out;
}

describe('coach-requests gate: load the QA bank', () => {
  const loaded = loadCoachRequests();
  if (loaded.warning) console.warn(loaded.warning);
  else console.log(`Loaded ${loaded.requests.length} coach requests from ${loaded.path}`);

  it('uses the QA file when present, and warns instead of silently falling back', () => {
    assert.ok(loaded.requests.length >= 1, 'request bank is empty');
    if (loaded.source === 'fixture') {
      assert.ok(loaded.warning, 'missing QA file must print a warning');
      assert.match(loaded.warning, /WARNING: QA coach-requests/);
      assert.ok(QA_PREFERRED_PATHS.length >= 1);
      assert.ok(FIXTURE_PATH);
    } else {
      assert.equal(loaded.source, 'qa');
      assert.ok(loaded.path.includes('/workspace/qa/'));
      assert.ok(loaded.requests.length >= 10);
    }
  });

  it('IFA names, geresh variants, נוער א/ב, and «ילידי 2014» map to the confirmed 2026/27 groups', () => {
    const cases = [
      ['טרום א׳', 'U11'],
      ["ילדים טרום א'", 'U11'],
      ["ילדים א'", 'U14'],
      ['ילדים ב', 'U13'],
      // v2.4 (Oran, 20.11.2026): IFA table — ילדים ג׳ = born 2015 = U12 (ages 11–12)
      ['ילדים ג׳', 'U12'],
      ["ילדים ג'", 'U12'],
      ['ילדים ג', 'U12'],
      ['ילדים גימל', 'U12'],
      ['לילדים ג׳', 'U12'],
      ['ילדי ג׳', 'U12'],
      ['ילדים-ג', 'U12'],
      ['טרום ילדים ג', 'U9-U10'],
      ['טרומים', 'U9-U10'],
      ['טרום', 'U9-U10'],
      ['בכיתה ג׳', 'U9-U10'],
      ['כיתה ד', 'U9-U10'],
      ['נערים', 'U15-U16'],
      ['נערים גימל', 'U15-U16'],
      ['נערים א׳', 'U17-U19'],
      ['נערים ב', 'U15-U16'],
      ['נערים ג', 'U15-U16'],
      ['נוער', 'U17-U19'],
      ["נוער א'", 'U17-U19'],
      ['נוער ב׳', 'U17-U19'],
      ['בוגרים', 'senior'],
      ['ילידי 2014', 'U13'],
    ];
    for (const [text, cat] of cases) {
      const hit = parseIfaAgePhrase(text, data.ages);
      assert.ok(hit, `no parse for ${text}`);
      assert.equal(hit.ageCategory, cat, `${text} → ${hit.ageCategory}, expected ${cat}`);
    }
    assert.equal(categoryFromBirthYear(2014, data.ages), 'U13');
    assert.equal(categoryFromBirthYear(2018, data.ages), 'U9-U10');
    const ifa = JSON.parse(readFileSync(new URL('../data/ifa-age-groups.json', import.meta.url), 'utf8'));
    assert.equal(ifa.status, 'confirmed');
    assert.match(ifa.reviewNote, /1 Sept 2027/);
    assert.equal(ifa.noNoarAlefBetSplit, true);
  });

  it('parses 2 gk / 2 goalkeepers / 2 שוערים as two goalkeepers', () => {
    const texts = [
      'U16 11v11 in possession, 20 outfield and 2 goalkeepers, 90 min',
      'U19 11v11 high press, 20 outfield + 2 gk, 90 minutes',
      'senior team pressing session, 22 players, 2 gk, 90 min, 11v11',
      'U13 11v11 לחץ, 20 שחקני שדה ו-2 שוערים, 75 דקות',
    ];
    for (const text of texts) {
      const p = parseFreeText(text, PARSE_OPTS);
      const d = p.detected || p.partial || {};
      assert.equal(d.goalkeepers, 2, `${text} → gk=${d.goalkeepers}`);
    }
  });

  it('קונטרה / counter-attack parse as defence-to-attack, not in possession', () => {
    for (const text of ['אימון קונטרה', 'counter-attack session after winning the ball', 'counterattack U13']) {
      const p = parseFreeText(text, PARSE_OPTS);
      const d = p.detected || p.partial || {};
      assert.equal(normalizeMoment(d.gameMoment) || family(d.principle || d.subPrinciple), 'transitionDefenceToAttack', `${text} → ${d.gameMoment}/${d.principle}`);
    }
  });

  it('counter-press after losing the ball is attack-to-defence, not a counter-attack', () => {
    for (const text of [
      'counter-press after losing the ball, U15, 16 players, 75 min',
      'counter press after losing the ball',
      'קאונטר-פרס אחרי איבוד',
    ]) {
      const p = parseFreeText(text, PARSE_OPTS);
      const d = p.detected || p.partial || {};
      const fam = family(d.gameMoment || d.principle || d.subPrinciple);
      assert.equal(fam, 'transitionAttackToDefence', `${text} → ${d.gameMoment}/${d.principle}/${d.subPrinciple}`);
    }
  });

  it('pressing drills match out-of-possession; generic 9v9 and 2v2 do not', () => {
    const req = { gameMoment: 'outOfPossession', subPrinciple: 'oop-pressure' };
    assert.equal(drillMatchesTopic(lookupDrill('drill-ssg-9v9-conditioned') || overlayById['drill-ssg-9v9-conditioned'], req), false);
    assert.equal(drillMatchesTopic(lookupDrill('drill-2v2-cone-goals') || overlayById['drill-2v2-cone-goals'], req), false);
    assert.equal(drillMatchesTopic(lookupDrill('drill-ssg-9v9-press') || overlayById['drill-ssg-9v9-press'], req), true);
    const press = lookupDrill('pop-unit-press-01') || lookupDrill('drill-u14-oop-11v11-high-press');
    assert.equal(drillMatchesTopic(press, req), true);
  });

  const bank = loaded.requests;
  it(`generate sweep: ${bank.length} requests × ${SEEDS.length} seeds are complete, on-topic, and timed`, () => {
    let n = 0;
    for (const req of bank) {
      if (req.expect.clarify) {
        const p = parseFreeText(req.text, PARSE_OPTS);
        const d = p.detected || p.partial || {};
        const hasObj = !!(d.gameMoment || d.principle || d.subPrinciple);
        assert.equal(hasObj, false, `${req.id} should need clarification, got ${JSON.stringify(d)}`);
        n += 1;
        continue;
      }
      const parsed = parseFreeText(req.text, PARSE_OPTS);
      const det = parsed.detected || parsed.partial || {};
      for (const seed of SEEDS) {
        const merged = mergeRequest({
          defaults: data.defaults,
          parsed: det,
          request: {
            ...det,
            ...(req.age ? { ageCategory: req.age, ageGroup: req.age } : {}),
            ...(req.players != null ? { players: req.players } : {}),
            ...(req.goalkeepers != null ? { goalkeepers: req.goalkeepers } : {}),
            ...(req.duration != null ? { durationMin: req.duration } : {}),
          },
          chipSources: {},
        });
        const session = generateSession(merged, DOCS, seed == null ? {} : { seed });
        const drills = sessionDrills(session);
        assert.ok(drills.length >= 1, `${req.id} seed=${seed}: no drills`);
        for (const d of drills) {
          assert.ok(drillIsComplete(d), `${req.id} seed=${seed}: incomplete ${d.id}`);
        }
        if (req.expect.minDrills) {
          assert.ok(drills.length >= req.expect.minDrills, `${req.id} minDrills`);
        }
        const time = session.time || {};
        assert.equal(time.totalCheck, time.durationMin || merged.durationMin, `${req.id} seed=${seed}: time ${time.totalCheck} vs ${time.durationMin}`);
        if (req.expect.moment) {
          assert.ok(momentOk(session, req.expect.moment), `${req.id} seed=${seed}: expected ${req.expect.moment}, got ${session.request?.gameMoment}/${session.request?.principle}`);
          const coolIds = new Set((session.phases || []).filter((p) => /cool/i.test(String(p.phaseRole || p.phaseId || ''))).flatMap((p) => [p.drill, ...(p.trainBlocks || []).map((b) => b.drill)].filter(Boolean).map((d) => d.id)));
          const topicDrills = drills.filter((d) => !coolIds.has(d.id) && !/cool/i.test((d.phaseRoles || []).concat(d.phaseTypes || []).join(' ')) && !/cooldown/i.test(d.id || ''));
          // a play phase filled with the nearest drill carries its own visible coach note (validator skips it too)
          const nearestIds = new Set((session.phases || []).filter((p) => p.nearestFallback).flatMap((p) => [p.drill, ...(p.trainBlocks || []).map((b) => b.drill)].filter(Boolean).map((d) => d.id)));
          const off = topicDrills.filter((d) => !nearestIds.has(d.id) && !drillMatchesTopic(d, session.request));
          assert.equal(off.length, 0, `${req.id} seed=${seed}: off-topic ${off.map((d) => d.id).join(',')}`);
        }
        const visHe = visibleSessionText(session, 'he');
        const visEn = visibleSessionText(session, 'en');
        const hits = scanInternalVisible(visHe + '\n' + visEn).filter((h) => h !== 'camelCase-key');
        assert.deepEqual(hits, [], `${req.id} seed=${seed}: visible-scan ${hits.join(',')}`);
        assert.doesNotMatch(visHe, /\bthrower\b|FA\s+Future\s+Fit|פריסט|set-pieces|\bSenior\b|\bGK\b/i, `${req.id} seed=${seed}: Hebrew language mix`);
        const v = validateSession(session, session.request || merged, data.rules, { principlesIds: PRINCIPLE_IDS.all });
        const blob = JSON.stringify(v);
        assert.equal(/תואם לנושא המבוקש \(התקפה\)/.test(blob), false, `${req.id} false attacking mismatch`);
        n += 1;
      }
    }
    assert.ok(n >= bank.length);
  });
});

describe('redirect note is not an empty drill card', () => {
  it('downgrade from 11v11 still has complete drill cards (note is not a phase-*)', () => {
    const req = mergeRequest({
      defaults: data.defaults,
      parsed: { gameMoment: 'outOfPossession', ageCategory: 'U13', ageGroup: 'U13', players: 19, goalkeepers: 2, durationMin: 75, formatId: 'eleven-v-eleven', prefer11v11: true },
      request: { gameMoment: 'outOfPossession', ageCategory: 'U13', players: 19, goalkeepers: 2, durationMin: 75, formatId: 'eleven-v-eleven', prefer11v11: true },
      chipSources: {},
    });
    const s = generateSession(req, DOCS, { seed: 7 });
    const drills = sessionDrills(s);
    assert.ok(drills.length >= 1);
    for (const d of drills) assert.ok(drillIsComplete(d), d.id);
    // The renderer must not expose the downgrade note as data-testid="phase-*"
    const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
    assert.doesNotMatch(app, /testid: 'phase-of-play-redirect'/);
    assert.match(app, /pop-downgrade-note/);
  });
});
