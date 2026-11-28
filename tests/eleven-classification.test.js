// 11v11 family is classified by the drill's own fields (isFull11v11 / requiresFull11v11 / drillCategory / shape),
// never by the id string. drill-senior-mdp1-11v11-recovery is a 6v5+GK SSG despite its id.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { data, lookupDrill } from './helpers.js';
import { isElevenGameDrill } from '../js/drill-ids.js';
import { recalculateForFewerPlayers } from '../js/generator.js';
import { buildSessionV2 } from '../js/generator-v2.js';

const drills = data.drills.drills || data.drills;
const REC = drills.find((d) => d.id === 'drill-senior-mdp1-11v11-recovery') || lookupDrill('drill-senior-mdp1-11v11-recovery');

describe('11v11 classification never reads the drill id', () => {
  it('the senior MD+1 recovery drill is not an 11v11 game drill', () => {
    assert.ok(REC, 'drill present (id kept as is)');
    assert.equal(REC.isFull11v11, false);
    assert.equal(isElevenGameDrill(REC), false);
  });
  it('renaming any drill id does not change its class', () => {
    for (const d of drills) {
      const a = isElevenGameDrill(d);
      assert.equal(isElevenGameDrill({ ...d, id: 'x-11v11-game-11v11-directional-game', setupId: '11v11' }), a, d.id);
      assert.equal(isElevenGameDrill({ ...d, id: 'plain-drill' }), a, d.id);
    }
  });
  it('v1 fewer-players: the recovery drill is never turned into an inclusive 11v11 game', () => {
    for (const n of [12, 14, 16, 18]) {
      const session = {
        ageYears: 19, formatId: 'eleven-v-eleven', gameSize: '11v11',
        request: { ageYears: 19, players: 20, goalkeepers: 2, durationMin: 90 },
        phases: [{ id: 'play-2', phaseRole: 'play-2', phaseId: 'play-2', durationMin: 20, drill: { ...REC } }],
      };
      const out = recalculateForFewerPlayers(session, n, data.rules, { drillsDoc: data.drills }, { goalkeepers: 1 });
      const d = out.phases[0].drill;
      assert.equal(d.id, REC.id, `${n}: same drill`);
      const on = d.organisationNumbers || {};
      const own = [REC.organisationNumbers, REC.smallerVariant?.organisationNumbers].filter(Boolean);
      assert.ok(own.some((o) => o.attack === on.attack && o.defense === on.defense), `${n}: keeps its own (or the professor's smaller) shape, got ${on.attack}v${on.defense}`);
      assert.ok((on.totalOnPitch || 0) <= 12, `${n}: not one inclusive big game (${on.totalOnPitch})`);
    }
  });
  it('v2: when the recovery drill is the final game it keeps its own shape (never one inclusive game)', () => {
    const ctx = { drillsDoc: data.drills, templatesDoc: data.templates };
    let seen = 0;
    for (const [p, g] of [[22, 2], [20, 2], [18, 2], [16, 1], [14, 1]]) for (const seed of [1, 2, 3, 4]) {
      const s = buildSessionV2({ ageYears: 19, durationMin: 90, players: p, goalkeepers: g, taxonomyCategory: 'match-day-minus', taxonomySubCategory: 'md-plus-1' }, ctx, { seed });
      const f = s?.parts?.find((x) => x.id === 'finalGame');
      if (f?.drillId !== REC.id) continue;
      seen++;
      for (const a of f.playerAllocation.perArea) assert.ok(a.breakdown.attack <= 8 && a.breakdown.defense <= 7, `${p}+${g}: area ${a.shape}`);
      assert.notEqual(s.fallback.applied, true, `${p}+${g}: no 11v11 fallback on an SSG final game`);
    }
    const shown = drills.some((d) => d.id === 'drill-senior-mdp1-11v11-recovery');
    if (shown) assert.ok(seen > 0, 'recovery drill used at least once');
    else assert.ok(REC && isElevenGameDrill(REC) === false, 'hidden recovery drill still classified from the live library, not by its id');
  });
});
