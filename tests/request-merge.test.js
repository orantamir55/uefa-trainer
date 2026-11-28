import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mergeRequest, stripDefaultBirthYear, detectedHasObjective, explicitFromChipSources } from '../js/request-merge.js';

describe('request merge: defaults < parsed < explicit chips', () => {
  const defaults = {
    birthYear: 2014,
    ageCategory: 'U13',
    ageGroup: 'U13',
    players: 14,
    goalkeepers: 1,
    durationMin: 75,
    formatId: 'ptp',
    principle: 'oop-keep-compact',
  };

  it('does not re-inject default birthYear when age chip changes', () => {
    const parsed = { ageCategory: 'U16', ageGroup: 'U16', players: 16, durationMin: 60 };
    const request = { ...defaults, ageCategory: 'U16', ageGroup: 'U16' };
    const chipSources = { ageCategory: 'selected', ageGroup: 'selected' };
    const m = mergeRequest({ defaults, parsed, request, chipSources });
    assert.equal(m.ageCategory, 'U16');
    assert.equal(m.players, 16);
    assert.equal(m.durationMin, 60);
    assert.equal(m.birthYear, undefined);
  });

  it('parsed free-text overrides defaults; explicit chips override parsed', () => {
    const parsed = { durationMin: 60, players: 12 };
    const request = { ...defaults, durationMin: 90 };
    const chipSources = { durationMin: 'selected' };
    const m = mergeRequest({ defaults, parsed, request, chipSources });
    assert.equal(m.durationMin, 90);
    assert.equal(m.players, 12);
    assert.equal(m.goalkeepers, 1);
  });

  it('stripDefaultBirthYear removes birthYear', () => {
    assert.equal(stripDefaultBirthYear(defaults).birthYear, undefined);
  });

  it('only selected chip sources count as explicit', () => {
    const request = { durationMin: 45, players: 18 };
    const ex = explicitFromChipSources(request, { durationMin: 'selected', players: 'default' });
    assert.equal(ex.durationMin, 45);
    assert.equal(ex.players, undefined);
  });

  it('detectedHasObjective requires moment or principle', () => {
    assert.equal(detectedHasObjective({}), false);
    assert.equal(detectedHasObjective({ players: 14, durationMin: 75 }), false);
    assert.equal(detectedHasObjective({ gameMoment: 'outOfPossession' }), true);
    assert.equal(detectedHasObjective({ principle: 'oop-keep-compact' }), true);
  });

  it('does not inject default principle/theme unless parsed or selected', () => {
    const parsed = { players: 12, durationMin: 75 };
    const request = { ...defaults, ageCategory: 'U10', ageGroup: 'U10' };
    const chipSources = { ageCategory: 'selected', ageGroup: 'selected' };
    const m = mergeRequest({ defaults, parsed, request, chipSources });
    assert.equal(m.principle, undefined);
    assert.equal(m.ageCategory, 'U10');
    assert.equal(m.players, 12);
    assert.equal(m.durationMin, 75);
  });

  it('keeps parsed defending topic while explicit age wins over preset text age', () => {
    const parsed = { gameMoment: 'outOfPossession', ageCategory: 'U13', ageGroup: 'U13' };
    const request = { ...defaults, ageCategory: 'U10', ageGroup: 'U10' };
    const chipSources = { ageCategory: 'selected', ageGroup: 'selected' };
    const m = mergeRequest({ defaults, parsed, request, chipSources });
    assert.equal(m.ageCategory, 'U10');
    assert.equal(m.gameMoment, 'outOfPossession');
    assert.equal(m.principle, undefined);
  });
});
