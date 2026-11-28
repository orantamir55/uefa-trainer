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

const cases = [
  ['תן לי אימון ביסודות הגנה', { gameMoment: 'outOfPossession' }],
  ['PTP U13 14 שחקנים 75 דקות', { formatId: 'ptp', durationMin: 75 }],
  ['U14 11v11 pressing 18 players 90 min', {}],
  ['defending basics session for U14', {}],
  ['נערים ג׳ לחץ נגדי', {}],
  ['U12 אימון 11 על 11', {}],
  ['U13 11v11 pressing', {}],
  ['with 30 players', { /* clamp */ }],
  ['60 minutes possession', { durationMin: 60 }],
  ['בלי שוער רבע מגרש', {}],
  ['2012 birth year build up', {}],
  ['counter-attack transition', {}],
  ['set pieces corner', {}],
  ['Play-Train-Play U15', {}],
  ['משחק–אימון–משחק', {}],
  ['7v7 U10', {}],
  ['18 outfield + 2 GKs', {}],
  ['אולם 40x20', {}],
  ['third man combinations', {}],
  ['קומפקטיות הגנתית', {}],
  ['give me a session', {}],
  ['45 דק׳ מסירות', { durationMin: 45 }],
  ['120 minutes seniors', { durationMin: 120 }],
  ['solo coach 13 players odd', {}],
  ['half pitch cones balls bibs', {}],
  ['U9 5v5', {}],
  ['U17-U19 pressing triggers', {}],
  ['מעבר להתקפה', {}],
  ['מעבר להגנה', {}],
  ['מצבים נייחים קרן', {}],
  ['attack build-up, 20 outfield players, full 11v11', { players: 20, formatId: 'eleven-v-eleven' }],
  ['attacking buildup 20 outfield players', { players: 20 }],
];

describe('parser phrases he/en (≥30)', () => {
  assert.ok(cases.length >= 30);
  for (const [text, expect] of cases) {
    it(text.slice(0, 40), () => {
      const r = parseFreeText(text, opts);
      assert.ok(r.partial);
      for (const [k, v] of Object.entries(expect)) {
        assert.equal(r.partial[k], v, `${k} for "${text}"`);
      }
      // Product: full 11v11 from U13 — U12 requests must not stay on eleven-v-eleven
      if (/\bU12\b/.test(text) && /11/.test(text)) {
        assert.notEqual(r.partial.formatId, 'eleven-v-eleven');
      }
      if (/\bU13\b/.test(text) && /11v11|11 נגד|11 על 11/i.test(text) && !/PTP/i.test(text)) {
        assert.equal(r.partial.formatId, 'eleven-v-eleven');
      }
    });
  }
});

describe('clamp warnings', () => {
  it('clamps players > 26', () => {
    const r = parseFreeText('40 שחקנים', opts);
    assert.ok(r.clamps.some((c) => c.field === 'players'));
    assert.equal(r.partial.players, 26);
  });
});

import { stripHebrewPrefixes, getParserRules } from '../js/parser.js';

describe('parserRules from vocabulary', () => {
  const rules = getParserRules(data.vocabulary);
  it('exposes stripOrder and minStemLength from file', () => {
    assert.ok(Array.isArray(rules.stripOrder) && rules.stripOrder.length >= 5);
    assert.equal(rules.minStemLength, 3);
    assert.ok((rules.exceptionsDoNotStrip || []).length >= 5);
  });
  it('does not strip exception stems (הגנה)', () => {
    const wordSet = new Set(['הגנה']);
    assert.equal(stripHebrewPrefixes('הגנה', wordSet, rules), 'הגנה');
  });
  it('strips bound prefix from בהתקפה → התקפה (exception rest)', () => {
    const wordSet = new Set(['התקפה', 'התקפה']);
    const out = stripHebrewPrefixes('בהתקפה', wordSet, rules);
    assert.equal(out, 'התקפה');
  });
});

describe('contextTerms → constraints', () => {
  it('אולם sets indoor constraint + pitch', () => {
    const r = parseFreeText('אימון PTP באולם ל-U13', opts);
    assert.equal(r.partial.constraints?.environment, 'indoor');
    assert.equal(r.partial.pitchType, 'indoor');
  });
  it('אני לבד sets soloCoach', () => {
    const r = parseFreeText('תן לי אימון ביסודות הגנה אני לבד', opts);
    assert.equal(r.partial.constraints?.staffing, 'soloCoach');
    assert.equal(r.partial.coaches, 1);
    assert.equal(r.partial.soloCoach, true);
  });
});

describe('AC-VOCAB-02 ambiguousTerms always clarify', () => {
  it('flags clarification for ambiguous 2v1 (never silent by weight)', () => {
    const amb = (data.vocabulary.ambiguousTerms || []).find((a) => a.normalized === '2v1' || a.term === '2v1');
    assert.ok(amb, 'vocabulary must include 2v1');
    assert.notEqual(amb.requiresClarification, false);
    const r = parseFreeText('session on 2v1 combinations U14', opts);
    assert.ok(r.ambiguous?.length, 'must emit clarifying chip entry');
    assert.equal(r.ambiguous[0].requiresClarification, true);
    assert.equal(r.ambiguous[0].code, 'AC-VOCAB-02');
    assert.equal(r.ambiguous[0].primary, amb.primary);
    assert.ok(r.warnings.some((w) => /AC-VOCAB-02/.test(w)));
  });
  it('defaults requiresClarification to true when field omitted', () => {
    const vocab = {
      ...data.vocabulary,
      ambiguousTerms: [{ term: 'xyzambig', normalized: 'xyzambig', primary: 'oop-keep-compact', secondary: [{ id: 'in-progress', weight: 0.99 }], reason: 'test' }],
    };
    const r = parseFreeText('xyzambig drill U13', { ...opts, vocabulary: vocab });
    assert.ok(r.ambiguous?.some((a) => a.term === 'xyzambig' && a.requiresClarification === true));
    // primary suggested, not secondary despite higher weight
    assert.equal(r.partial.principle, 'oop-keep-compact');
  });
});
