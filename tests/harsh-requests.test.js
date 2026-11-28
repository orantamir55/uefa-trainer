/** Harsh request bank (tests/harsh): full-output assertions on every generated request must pass. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.js';
import { generateHarshBank } from './harsh/generate-harsh.mjs';
import { runPipeline } from './harsh/pipeline.mjs';
import { checkSession } from './harsh/check.mjs';

describe('harsh request bank', () => {
  it('every request: right topic/polarity/age/count/shape, honest gaps, no empty plan', () => {
    const bank = generateHarshBank();
    assert.ok(bank.length >= 100, `bank ${bank.length}`);
    const fails = [];
    for (const item of bank) {
      const f = checkSession(item, runPipeline(item.text, { lang: item.lang }));
      if (f.length) fails.push(`${item.id} «${item.text}» → ${f.join('; ')}`);
    }
    assert.equal(fails.length, 0, `harsh failures ${fails.length}/${bank.length}:\n${fails.slice(0, 15).join('\n')}`);
  });
});

// Decision (1): a co-named topic plan carries a visible note and EVERY block belongs to the named topic.
import { resolveV2Topic, PTP_SLOTS, PART_SLOTS, wave2GateMode, oppositeTopics } from '../js/generator-v2.js';
import { data } from './helpers.js';
import { readFileSync as _rf } from 'node:fs';

describe('co-named topic (coach also named a topic with content)', () => {
  const lib = (data.drills.drills || data.drills).filter((d) => d && d.slotRole && d.taxonomy?.mainCategory);
  const byId = new Map(lib.map((d) => [d.id, d]));
  // [text, gate]: youth PTP engine cases run with the wave-2 gate in preview (engine semantics, after approval);
  // the coach-view (hard gate) cases are U13+ or the approved session-001 topic.
  // v2.4: professor batch 1 filled pressure-cover-balance (U9–U12) → the empty co-named topic is now «defending the box».
  const cases = [
    // v2.5: batch 2 (fc649db7+) filled «defending the box» → the empty co-named topic is now «switching play».
    ['U10 switching play in possession with numerical overload 2v1, 12 players', 'hard'],
    ['U14 switching play in possession with numerical overload, 16 players', undefined],
    ['U14 switching play with build-up from the back, 16 players', undefined],
    ['החלפת משחק וגם יציאה מאחור, U14, 16 שחקנים', undefined],
  ];
  for (const [text, wave2Gate] of cases) {
    it(`every block on the named topic: «${text}»${wave2Gate ? ` (gate ${wave2Gate})` : ''}`, () => {
      const { session: s, clarify } = runPipeline(text, { wave2Gate });
      assert.equal(clarify, null);
      assert.ok(s.v2, 'a v2 plan');
      const items = s.v2.blocks || s.v2.parts;
      assert.ok(items && items.length >= 4, 'full plan, never empty');
      const mode = s.v2Topic?.mode;
      if (mode === 'co-named') {
        assert.ok(s.request.taxonomyEmptySub || s.v2Topic?.missing, 'an empty sub-topic was named');
        const named = s.request.taxonomySubCategory;
        assert.equal(s.v2.taxonomy.subCategory, named);
        assert.deepEqual(items.map((x) => x.id), Number(s.v2.ageYears) <= 12 ? PTP_SLOTS : PART_SLOTS);
        for (const it of items) assert.equal(byId.get(it.drillId)?.taxonomy?.subCategory, named, `${it.id} ${it.drillId}`);
        assert.match(s.v2Topic.he, /אין עדיין תרגילים/);
      } else {
        assert.ok(['nearest', 'nearest-pool'].includes(mode), `co-named or nearest, got ${mode}`);
        assert.match(s.v2Topic.label?.he || s.v2Topic.he || '', /הנושא הקרוב ביותר|אין עדיין תרגילים/);
      }
    });
  }
  it('a named topic that cannot fill every block itself is never shown as co-named (→ nearest, labelled)', () => {
    // U16: compactness-and-shape exists only for U9–U12 in the professor's library
    const t = resolveV2Topic({ ageYears: 16, taxonomyCategory: 'out-of-possession' }, lib, { wanted: 'compactness-and-shape', coNamed: true, emptySub: 'pressure-cover-balance' });
    assert.ok(!t || t.mode !== 'co-named');
    if (t) assert.ok(['nearest', 'nearest-pool'].includes(t.mode));
  });
  it('the coach view has no old-format card code', () => {
    const app = _rf(new URL('../js/app.js', import.meta.url), 'utf8');
    assert.doesNotMatch(app, /planPhaseCards|function drillCard\(/);
  });
});

// Invariant: never an empty plan when the request names ANY topic that has fitting content.
import { getTaxonomyIndex, contrastiveFamily } from '../js/taxonomy.js';
import { generateHarshBank as _bank } from './harsh/generate-harsh.mjs';
describe('never an empty plan when any named topic has content', () => {
  const lib = (data.drills.drills || data.drills).filter((d) => d && d.slotRole && d.taxonomy?.mainCategory);
  const idx = getTaxonomyIndex();
  const parent = new Map((idx.subCategories || []).map((x) => [x.id, x.categoryId]));
  const ORAN = (data.templates.sessionTemplates || data.templates.templates || data.templates).find((t) => t.id === 'session-001-oran-example');
  const anyNamedHasContent = (r) => {
    const named = [r.taxonomySubCategory, r.taxonomyEmptySub, r.taxonomyCategory, ...(r.taxonomyAlternates || [])].filter(Boolean);
    // wave-2 hard gate: below U13 only the approved session-001 counts as content
    if (Number(r.ageYears) <= 12 && wave2GateMode() === 'hard') return r.taxonomyCategory === ORAN.taxonomy.mainCategory || named.includes(ORAN.taxonomy.subCategory);
    // content that does not invert the asked topic (mid block ↛ high press; defending ↛ attacking set piece)
    const asked = r.taxonomySubCategory || r.taxonomyEmptySub || null;
    const contrast = (a, b) => oppositeTopics(a, b);
    return named.some((id) => {
      if (parent.has(id)) {
        if (contrast(asked, id)) return false;
        const t = resolveV2Topic({ ...r, taxonomyCategory: parent.get(id), taxonomySubCategory: id }, lib, { wanted: id });
        return !!t && t.mode === 'topic';
      }
      const t = resolveV2Topic({ ...r, taxonomyCategory: id, taxonomySubCategory: asked && parent.get(asked) === id ? asked : null }, lib, { wanted: asked && parent.get(asked) === id ? asked : null });
      return !!t;
    });
  };
  it('mixed requests (an empty topic + a topic with content) get a plan with a note', () => {
    for (const [text, wave2Gate] of [
      ['U9 md-3 session with pressing, 12 players, 60 minutes', 'preview'],
      ['U15 goalkeeper crosses and the counter-attack after we win it, 16 players and 2 keepers, 90 minutes', undefined],
      ['U10, 12 ילדים, פנדלים וגם 1 נגד 1 בהגנה, 60 דקות', 'preview'],
      ['U10, 12 ילדים, פנדלים וגם יתרון מספרי 3 נגד 2, 60 דקות', undefined],
      ['U14 md-3 session with pressing high up, 16 players, 75 minutes', undefined],
    ]) {
      const { session: s } = runPipeline(text, { wave2Gate });
      assert.ok(s?.v2, `plan for «${text}»`);
      if (s.v2Topic) assert.ok(s.v2Topic.he && s.v2Topic.mode !== 'none', `note for «${text}»`);
    }
  });
  it('property over the harsh bank: no plan only when no named topic has content', () => {
    const bad = [];
    for (const item of _bank()) {
      const { session: s } = runPipeline(item.text, { lang: item.lang });
      if (!s || s.v2) continue;
      if (anyNamedHasContent({ ...s.request, ageYears: s.ageYears ?? s.request.ageYears })) bad.push(`${item.id} «${item.text}»`);
    }
    assert.deepEqual(bad, []);
  });
});
