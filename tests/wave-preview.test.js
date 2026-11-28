// v2.4 release gate (js/release-config.js): youth PTP sessions (U9–U12, "wave 2") are OPEN by default ('off').
// 'preview' shows the same plan with a small label; 'hard' (v2.1 behaviour) shows only Oran's approved session-001.
// In EVERY mode a request returns a full session — never a message alone (see never-message-only.test.js).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runPipeline } from './harsh/pipeline.mjs';
import { renderV2Header, makeV2Face } from '../js/render-v2.js';
import { RELEASE_CONFIG } from '../js/release-config.js';

const face = makeV2Face((x) => (typeof x === 'string' ? x : (x?.he || '')), 'he');
const header = (s) => renderV2Header(s.v2, { lang: 'he', face });

describe('wave-2 gate (release-config flag)', () => {
  it('v2.4 default flag is off (youth PTP open)', () => assert.equal(RELEASE_CONFIG.wave2Gate, 'off'));
  it('default: a youth topic outside session-001 → a full 7-block plan, no message, no preview label', () => {
    const { session: s } = runPipeline('U10 12 שחקנים ושוער יסודות הגנה 75 דקות');
    assert.equal(s.v2.blocks.length, 7);
    assert.equal(s.topicGap, null);
    assert.doesNotMatch(header(s), /preview-label/);
  });
  it('the approved youth session (Oran session-001 topic) is shown as wave 1, without a preview label', () => {
    const { session: s } = runPipeline('יתרון מספרי U12 16 שחקנים ושוער 90 דקות');
    assert.ok(s.v2?.blocks?.length === 7);
    assert.equal(s.v2.review?.wave, 1);
    assert.doesNotMatch(header(s), /preview-label/);
  });
  it('hard mode: a topic outside session-001 gets session-001 as the nearest plan, never a message', () => {
    const { session: s } = runPipeline('U10 12 שחקנים ושוער יסודות הגנה 75 דקות', { wave2Gate: 'hard' });
    assert.ok(s.v2, 'plan');
    assert.equal(s.topicGap, null);
    assert.equal(s.v2.review?.wave, 1);
    assert.ok(s.v2Topic?.label?.he?.startsWith('הנושא הקרוב ביותר:'));
  });
  it('hard mode: same parent as the approved session → «הנושא הקרוב ביותר» built in full v2', () => {
    const { session: s } = runPipeline('בני 12, 16 שחקנים ושוער, משחק באגפים והרמות, 75 דקות', { wave2Gate: 'hard' });
    assert.ok(s.v2, 'plan');
    assert.equal(s.v2Topic?.mode, 'nearest');
    assert.ok(s.v2Topic.label.he.startsWith('הנושא הקרוב ביותר:'));
    assert.equal(s.v2.structureModel, 'PTP-blocks');
    assert.equal(s.v2.taxonomy.subCategory, 'overload-numerical-advantage');
  });
  it('below U13 never 11v11, also with 20+2', () => {
    for (const t of ['בני 12, 20+2 בנייה מאחור 90 דקות', 'U12 20 players 2 keepers 11v11 overload', 'ילדים ג׳ 22+2 יתרון מספרי']) {
      const { session: s } = runPipeline(t);
      assert.ok(s?.v2, t);
      assert.equal(s.v2.structureModel, 'PTP-blocks', t);
    }
  });
  it('wave 1 (four-part 11v11) is unaffected', () => {
    const { session: s } = runPipeline('בנייה מאחור U15 20 שחקנים ו-2 שוערים 90 דקות');
    assert.ok(s.v2?.parts);
    assert.equal(s.v2.review?.wave, 1);
  });
  it('preview mode shows the PTP plan with the label', () => {
    const { session: s } = runPipeline('U10 12 שחקנים ושוער יסודות הגנה 75 דקות', { wave2Gate: 'preview' });
    assert.ok(s.v2, 'plan present');
    assert.equal(s.v2.review?.wave, 2);
    assert.match(header(s), /data-testid="preview-label"[^>]*>תצוגה מקדימה, עדיין לא אושרה</);
  });
});
