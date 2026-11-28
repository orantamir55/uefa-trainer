import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateSession, recalculateForFewerPlayers, totalSessionMinutes } from '../js/generator.js';
import { data, baseRequest } from './helpers.js';

describe('fewer players arrived', () => {
  it('keeps timings, updates organisation', () => {
    const ctx = { drillsDoc: data.drills, formatsDoc: data.formats, agesDoc: data.ages, rules: data.rules };
    const session = generateSession(baseRequest({ players: 16 }), ctx, { seed: 4 });
    const before = totalSessionMinutes(session);
    const next = recalculateForFewerPlayers(session, 11);
    assert.equal(totalSessionMinutes(next), before);
    assert.equal(next.fewerPlayersApplied, 11);
    assert.ok(next.phases[0].organisationLive.actualPlayers === 11);
  });
});
