import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseFreeText } from '../js/parser.js';
import { data } from './helpers.js';

const opts = {
  lexicon: data.lexicon,
  vocabulary: data.vocabulary,
  defaults: data.defaults,
  rules: data.rules,
  ageCategories: data.ages,
};

describe('AC-FT-GATE / AC-NLU-05 vague-text gate', () => {
  it('gates «תן לי משהו מגניב» — no generate-ready objective', () => {
    const r = parseFreeText('תן לי משהו מגניב', opts);
    assert.equal(r.needsClarification, true);
    assert.equal(r.clarificationCode, 'AC-FT-GATE');
    assert.equal(r.nluCode, 'AC-NLU-05');
    assert.ok(!r.detected?.gameMoment);
    assert.ok(!r.detected?.principle);
    assert.ok(!r.detected?.subPrinciple);
  });

  it('«יסודות הגנה» still has an objective and must not gate', () => {
    const r = parseFreeText('תן לי אימון ביסודות הגנה', opts);
    assert.ok(r.detected?.gameMoment || r.detected?.principle);
    assert.notEqual(r.needsClarification, true);
    assert.equal(r.detected.gameMoment, 'outOfPossession');
  });

  it('structured PTP/age/duration without a moment also gates', () => {
    const r = parseFreeText('PTP U13 14 שחקנים 75 דקות', opts);
    assert.equal(r.partial.formatId, 'ptp');
    assert.equal(r.partial.durationMin, 75);
    assert.ok(!r.detected?.gameMoment && !r.detected?.principle && !r.detected?.subPrinciple);
    assert.equal(r.needsClarification, true);
    assert.equal(r.clarificationCode, 'AC-FT-GATE');
  });

  it('empty text also reports the gate so UI can ask for a moment', () => {
    const r = parseFreeText('', opts);
    assert.equal(r.needsClarification, true);
    assert.deepEqual(r.detected, {});
  });
});
