import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  generateSession, recalculateForFewerPlayers, leftoverForDrill,
  workRestForDuration, workRestTotalSec, inclusiveGameShape, areaForInclusiveShape,
  countDiagramPlayers,
} from '../js/generator.js';
import { isElevenGameDrill } from '../js/drill-ids.js';
import { validateSession } from '../js/validator.js';
import { detectedHasObjective } from '../js/request-merge.js';
import { organisationForSession } from '../js/coach-text.js';
import { parseFreeText } from '../js/parser.js';
import { data, baseRequest } from './helpers.js';
const overlayById = Object.fromEntries(JSON.parse(readFileSync(new URL('../data/hidden-overlays.json', import.meta.url), 'utf8')).drills.map((d) => [d.id, d]));

const ctx = () => ({
  drillsDoc: data.drills, formatsDoc: data.formats, agesDoc: data.ages,
  rules: data.rules, principlesDoc: data.principles, templatesDoc: data.templates,
});

function u16Full() {
  return baseRequest({
    ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, ageYears: 16,
    players: 20, goalkeepers: 2, durationMin: 75,
    formatId: 'eleven-v-eleven', prefer11v11: true, gameMoment: 'inPossession',
    field: { lengthM: 105, widthM: 68 }, pitchType: 'full11',
  });
}

describe('v4 — inclusive shrink of 11v11 whole games', () => {
  for (const gk of [2, 1]) {
    for (const n of [19, 18, 17, 16, 14]) {
      it(`${n}+${gk} becomes ${Math.ceil(n / 2)}v${Math.floor(n / 2)} with everyone on the pitch`, () => {
        const shape = inclusiveGameShape(n, gk);
        assert.equal(shape.attack, Math.ceil(n / 2));
        assert.equal(shape.defense, Math.floor(n / 2));
        assert.equal(shape.totalOnPitch, n + gk);
        const area = areaForInclusiveShape(shape);
        if (n >= 14 && n <= 18) {
          assert.equal(area.length, 52);
          assert.equal(area.width, 68);
        }
        const full = generateSession(u16Full(), ctx(), { seed: 42 });
        const next = recalculateForFewerPlayers(full, n, data.rules, ctx(), { goalkeepers: gk });
        full.phases.forEach((p, i) => {
          if (isElevenGameDrill(p.drill) || /whole/.test(String(p.phaseRole || p.phaseId))) {
            assert.equal(next.phases[i].drill.id, p.drill.id, `whole/11v11 id changed: ${p.drill.id} → ${next.phases[i].drill.id}`);
          }
        });
        assert.equal(next.formatId, shape.gameSize);
        assert.equal(next.gameSize, shape.gameSize);
        assert.equal(next.request.formatId, shape.gameSize);
        assert.equal(next.request.players, n);
        assert.equal(next.request.goalkeepers, gk);
        assert.match(next.formatLabel.he, new RegExp(`${shape.attack} נגד ${shape.defense}`));
        assert.ok(!/11 נגד 11 \(שלם/.test(next.formatLabel.he));
        const whole = next.phases.find((p) => /whole-1/.test(String(p.phaseRole || p.phaseId)));
        assert.equal(countDiagramPlayers(whole.drill.diagram), n + gk);
        assert.match(whole.drill.name.he, new RegExp(`${shape.attack} נגד ${shape.defense}`));
        assert.ok(!/11 נגד 11/.test(whole.drill.name.he), whole.drill.name.he);
        // v2.17: the 11v11 whole stays on a full 105×68 pitch; only the numbers shrink.
        assert.equal(whole.drill.areaM.length, 105);
        assert.equal(whole.drill.areaM.width, 68);
        assert.ok(!/חצי מגרש/.test(whole.drill.name.he), whole.drill.name.he);
        const v = validateSession(next, next.request, data.rules, { principlesIds: new Set() });
        const blocking = (v.hard || []).filter((h) => !/AC-COACH-07/.test(h.code));
        assert.equal(blocking.length, 0, JSON.stringify(v.hard));
        assert.ok(!v.hard.some((h) => /חסר שלב|AC-PRO-03|AC-PRO-11/.test(h.code + (h.message || ''))));
      });
    }
  }

  it('after 20+2→12, title, diagram, request and gameSize all tell the same 6v6 story', () => {
    const full = generateSession(u16Full(), ctx(), { seed: 42 });
    const next = recalculateForFewerPlayers(full, 12, data.rules, ctx(), { goalkeepers: 2 });
    assert.equal(next.request.players, 12);
    assert.equal(next.request.goalkeepers, 2);
    assert.equal(next.gameSize, '6v6');
    assert.match(next.formatLabel.he, /6 נגד 6/);
    const wholes = next.phases.filter((p) => /whole/.test(String(p.phaseRole || p.phaseId)));
    for (const p of wholes) {
      assert.equal(countDiagramPlayers(p.drill.diagram), 14, p.phaseId);
      assert.equal(p.drill.organisationNumbers.shape, '6v6');
    }
    assert.equal(next.gameSize, next.request.gameSize);
  });
});

describe('v4 — leftover by stations, ball size 5, 11v11 needs no moment', () => {
  it('U16 warm-up / 4v4 with 20 players is 2×4v4 + 4 jokers, not 12 leftovers', () => {
    const d = (data.drills.drills || data.drills).find((x) => x.id === 'drill-opening-play-games') || overlayById['drill-opening-play-games'];
    const note = leftoverForDrill(20, 2, d);
    assert.equal(note.kind, 'station-rotation');
    assert.equal(note.stations, 2);
    assert.equal(note.extras, 4);
    assert.ok(!/12\s*עודפים/.test(note.he), note.he);
    assert.match(note.he, /2×4v4|2×4 נגד 4|4 ג'וקר/);
  });

  it('organisation for U16 shows ball 5, not כדור 4', () => {
    const raw = 'שערים 7.32×2.44, כדור 4. חילופים מתגלגלים';
    const out = organisationForSession(raw, { ballSize: 5, players: 20, goalkeepers: 2 });
    assert.match(out, /כדור 5/);
    assert.ok(!/כדור 4/.test(out));
  });

  it('explicit U16 11v11 has an objective without picking a moment; U10 still does not', () => {
    assert.equal(detectedHasObjective({ prefer11v11: true, ageCategory: 'U15-U16', ageYears: 16 }), true);
    assert.equal(detectedHasObjective({ prefer11v11: true, ageCategory: 'U10', ageYears: 10 }), false);
    const p = parseFreeText('U16 אימון 11 על 11', { lexicon: data.lexicon, vocabulary: data.vocabulary, agesDoc: data.ages });
    const det = p.detected || p;
    assert.ok(det.prefer11v11);
    assert.equal(detectedHasObjective({ ...det, ageYears: 16, ageCategory: det.ageCategory || 'U15-U16' }), true);
  });
});

describe('v4 / M4 B11 — work/rest sets fit the phase minutes', () => {
  it('2×480s/90s in a 15-minute phase is scaled down and does not exceed 15', () => {
    const wr = workRestForDuration({ reps: 2, workSec: 480, restSec: 90 }, 15);
    const sec = workRestTotalSec(wr);
    assert.ok(sec <= 15 * 60, `exceeds: ${sec}s`);
    assert.ok(15 * 60 - sec <= 60, `too short: ${sec}s vs 900`);
  });

  it('sweep: generated work/rest totals are ≤ phase minutes and within ~1 min, across seeds × ages', () => {
    const ages = [
      { ageCategory: 'U10', ageGroup: 'U9-U10', birthYear: 2017, ageYears: 10, players: 12, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, ageYears: 12, players: 14, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, ageYears: 13, players: 14, goalkeepers: 1, formatId: 'ptp' },
      { ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, ageYears: 16, players: 20, goalkeepers: 2, formatId: 'eleven-v-eleven', prefer11v11: true, field: { lengthM: 105, widthM: 68 }, pitchType: 'full11' },
    ];
    const seeds = [7, 42, 1, 123, 999, 2026, 1416162742];
    for (const seed of seeds) {
      for (const age of ages) {
        const s = generateSession(baseRequest({ ...age, durationMin: 75, gameMoment: 'outOfPossession' }), ctx(), { seed });
        for (const p of s.phases) {
          const blocks = (p.trainBlocks && p.trainBlocks.length) ? p.trainBlocks : [{ drill: p.drill, durationMin: p.durationMin }];
          for (const b of blocks) {
            const wr = b.drill?.workRest;
            if (!wr?.reps) continue;
            const dur = b.durationMin ?? p.durationMin;
            const sec = workRestTotalSec(wr);
            const budget = dur * 60;
            assert.ok(sec <= budget, `${age.ageCategory} seed ${seed} ${p.phaseId} ${wr.reps}×${wr.workSec}/${wr.restSec}=${sec}s > ${budget}`);
            assert.ok(budget - sec <= 60, `${age.ageCategory} seed ${seed} ${p.phaseId} only ${sec}s of ${budget}`);
          }
        }
      }
    }
  });
});
