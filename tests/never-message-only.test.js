// v2.4 BINDING RULE (Oran, 20.11.2026): every coach request returns a FULL session. A nearest-topic note is allowed;
// a message / clarifying question without a session is NEVER an output — any age, any player count, any topic.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runPipeline } from './harsh/pipeline.mjs';
import { visibleV2Text, makeV2Face } from '../js/render-v2.js';
import { PTP_SLOTS, PART_SLOTS, expectedSlots } from '../js/generator-v2.js';
import { RELEASE_CONFIG } from '../js/release-config.js';

const face = makeV2Face((x) => (typeof x === 'string' ? x : (x?.he || x?.en || '')), 'he');

/** One full-plan assertion shared by the whole sweep. Returns a list of failures (empty = ok). */
function planFailures(label, run) {
  const f = [];
  const s = run.session;
  if (!s) return [`${label}: no session object (clarify=${run.clarify})`];
  if (s.topicGap) f.push(`${label}: message shown (${(s.topicGap.message?.he || '').slice(0, 50)})`);
  const v2 = s.v2;
  if (!v2) return [...f, `${label}: MESSAGE WITHOUT A SESSION (v2 null)`];
  const youth = Number(s.ageYears ?? run.request?.ageYears) <= 12;
  const slots = expectedSlots(v2, youth);
  const items = v2.blocks || v2.parts || [];
  if (youth && v2.structureModel !== 'PTP-blocks') f.push(`${label}: youth not PTP (${v2.structureModel})`);
  if (!youth && v2.structureModel !== 'four-part-11v11') f.push(`${label}: not four-part (${v2.structureModel})`);
  if (items.map((x) => x.id).join() !== slots.join()) f.push(`${label}: blocks ${items.map((x) => x.id)}`);
  const total = Number(v2.numberOfPlayers);
  for (const it of items) {
    if (!(it.name?.he && it.organisation?.he && it.flow?.he)) f.push(`${label}: empty block ${it.id}`);
    const per = it.playerAllocation?.perArea || [];
    const sum = per.reduce((a, p) => a + (p.total ?? p.players ?? 0), 0);
    if (!per.length || sum !== total) f.push(`${label}: ${it.id} allocates ${sum} of ${total}`);
    if ((it.playerAllocation?.waiting || 0) > 0) f.push(`${label}: ${it.id} players waiting`);
    if (youth && per.some((p) => (p.breakdown?.attack || 0) >= 11 || (p.breakdown?.defense || 0) >= 11)) f.push(`${label}: ${it.id} 11-a-side below U13`);
  }
  let txt = '';
  try { txt = visibleV2Text(v2, { lang: 'he', face }); } catch (e) { f.push(`${label}: render error ${e.message}`); }
  if (txt.length < 400) f.push(`${label}: rendered plan too short (${txt.length})`);
  if (s.v2Topic && !s.v2Topic.he) f.push(`${label}: notice without text`);
  return f;
}

const AGES = ['U9', 'U10', 'U11', 'U12', 'U13', 'U14', 'U15', 'U16', 'U17', 'U19', 'בוגרים'];
const COUNTS = [6, 11, 17, 26];
const TOPICS = [
  'יסודות הגנה', 'לחץ גבוה', 'בנייה מאחור', 'סיומים', 'מצבים נייחים', 'תרגול לשוערים', 'מעבר מהגנה להתקפה',
  'רונדו', 'טכניקה', 'משחקונים', 'חטיפה ומעבר מהיר',
  // unknown / nonsense / empty topics
  'blorpzxq', 'אימון על ג׳ירפות', '12345', 'ממממ ללל', '',
];

describe('v2.4 — a coach request NEVER ends in a message without a session', () => {
  it('release flag: youth PTP sessions are open', () => assert.notEqual(RELEASE_CONFIG.wave2Gate, 'hard'));

  it('sweep: ages U9–adult × 6…26 players × topics (incl. unknown / nonsense / empty)', () => {
    const fails = []; let n = 0;
    for (const age of AGES) for (const c of COUNTS) for (const topic of TOPICS) {
      n++;
      const text = `${topic} ${age} ${c} שחקנים`.trim();
      fails.push(...planFailures(text, runPipeline(text)));
    }
    assert.ok(n >= 700, `sweep size ${n}`);
    assert.deepEqual(fails.slice(0, 12), [], `${fails.length} failures of ${n}`);
  });

  it('sweep: Israeli FA age-group names × player counts × topics', () => {
    const IFA = ['ילדים ג׳', "ילדים ג'", 'ילדים ג', 'ילדים גימל', 'ילדי ג׳', 'לילדים ג׳', 'טרומים', 'טרום ג׳', 'ילדים טרום ב׳', 'ילדים ב׳', 'ילדים א׳', 'נערים ג׳', 'נערים ב', 'נערים א׳', 'נוער', 'נוער ב׳', 'בכיתה ג׳', 'בוגרים'];
    const T = ['יסודות הגנה', 'לחץ גבוה', 'בנייה מאחור', 'סיומים', 'blorpzxq'];
    const fails = [];
    for (const g of IFA) for (const c of [6, 16]) for (const t of T) {
      const text = `${t} ל${g} ${c} שחקנים`;
      fails.push(...planFailures(text, runPipeline(text)));
    }
    assert.deepEqual(fails.slice(0, 12), [], `${fails.length} failures`);
  });

  it('sweep: goalkeepers 0 / 1 / 2 and every gate mode (off / preview / hard)', () => {
    const fails = [];
    for (const gate of [undefined, 'preview', 'hard']) for (const gk of ['בלי שוער', 'ושוער', 'ו-2 שוערים']) for (const age of ['U9', 'U12', 'U13', 'U16']) for (const c of [7, 15, 24]) for (const t of ['יסודות הגנה', 'לחץ גבוה', 'blorpzxq']) {
      const text = `${t} ${age} ${c} שחקנים ${gk}`;
      fails.push(...planFailures(`${text} [${gate || 'default'}]`, runPipeline(text, { wave2Gate: gate })));
    }
    assert.deepEqual(fails.slice(0, 12), [], `${fails.length} failures`);
  });

  it('«יסודות הגנה לילדים ג׳» (Oran): ילדים ג׳ = U12 (IFA, ages 11–12) → a full 7-block U11–U12 PTP session, no message', () => {
    for (const text of ['יסודות הגנה לילדים ג׳', "יסודות הגנה לילדים ג'", 'יסודות הגנה לילדים ג׳ 14 שחקנים ושוער', 'יסודות הגנה לילדים ג׳ 6 שחקנים']) {
      const run = runPipeline(text);
      assert.deepEqual(planFailures(text, run), []);
      assert.ok(run.request.ageYears >= 11 && run.request.ageYears <= 12, `${text}: age ${run.request.ageYears}`);
      assert.equal(run.request.ageCategory, 'U12');
      assert.equal(run.session.v2.structureModel, 'PTP-blocks');
      assert.equal(run.session.v2.ageBand, 'U11-U12');
      // 7 blocks, or 6 when P3's drill is hidden with no approved replacement (v2.5, data/hidden-drills.json)
      assert.equal(run.session.v2.blocks.length, run.session.v2.droppedSlots ? 6 : 7);
      assert.equal(run.session.topicGap, null);
    }
  });

  it('a topic with no content gives the nearest drills + the «הנושא הקרוב ביותר» note, still a full plan', () => {
    const run = runPipeline('blorpzxq U11 14 שחקנים');
    assert.deepEqual(planFailures('nonsense', run), []);
    assert.match(visibleV2Text(run.session.v2, { lang: 'he', face }), /לא זיהינו נושא/);
  });
});

// v2.4 additions (professor library batch 1, 20.11.2026)
import { parseAgeYearsPhrase } from '../js/ages.js';
import { data as _data } from './helpers.js';
describe('v2.4 — age ranges in years, defending-basics topics, whole templates, opened youth sessions', () => {
  it('age ranges in years: לבני/בני/גילאי X-Y, בין X ל-Y → the younger end and its U-band (never the U13 default)', () => {
    const cases = [['לבני 9-10', 'U9-U10', 9], ['בני 9–10', 'U9-U10', 9], ['לגילאי 9 עד 10', 'U9-U10', 9], ['בין 9 ל-10', 'U9-U10', 9],
      ['בין גיל 11 לגיל 12', 'U11', 11], ['גילאי 11-12', 'U11', 11], ['לבני 15', 'U15-U16', 15], ['מגיל 10', 'U9-U10', 10]];
    for (const [t, cat, y] of cases) {
      const r = parseAgeYearsPhrase(t, _data.ages);
      assert.equal(r?.ageCategory, cat, t);
      assert.equal(r?.ageYears, y, t);
    }
    assert.equal(parseAgeYearsPhrase('בין 12 ל-14 שחקנים', _data.ages), null);
    const run = runPipeline('כיסוי לבני 9-10, 12 שחקנים');
    assert.equal(run.request.ageYears, 9);
    assert.equal(run.session.v2.ageBand, 'U9-U10');
  });
  it('כיסוי / לחץ ראשון / יסודות הגנה → pressure-cover-balance; עמידת גוף → defending-1v1 (existing ids only)', () => {
    const shown = new Set((_data.drills.drills || []).map((d) => d.id));
    for (const [t, sub] of [['כיסוי U10', 'pressure-cover-balance'], ['לחץ ראשון U10', 'pressure-cover-balance'], ['יסודות הגנה U10', 'pressure-cover-balance'], ['עמידת גוף U11', 'defending-1v1']]) {
      const run = runPipeline(t);
      assert.equal(run.request.taxonomySubCategory, sub, t);
      assert.ok(run.session.v2 && run.session.v2.blocks.length >= 6, t);
      const planSub = run.session.v2.taxonomy?.subCategory;
      if (planSub !== sub) {
        const note = `${run.session.v2Topic?.he || ''} ${run.session.v2Topic?.label?.he || ''} ${run.session.contentNote?.he || ''}`;
        assert.match(note, /הנושא הקרוב ביותר/, t);
      }
      for (const b of run.session.v2.blocks) assert.ok(shown.has(b.drillId), `${t}: ${b.drillId}`);
    }
  });
  it('a U9–U10 request still gets a full PTP plan from shown drills when the matching template cannot be used whole', () => {
    const shown = new Set((_data.drills.drills || []).map((d) => d.id));
    const run = runPipeline('כיסוי לבני 9-10, 14 שחקנים');
    const v2 = run.session.v2;
    assert.ok(v2 && v2.blocks.length >= 6, 'missing plan');
    assert.equal(v2.ageBand, 'U9-U10');
    for (const b of v2.blocks) assert.ok(shown.has(b.drillId), b.drillId);
    assert.equal(run.session.topicGap, null);
    const note = `${run.session.v2Topic?.he || ''} ${run.session.v2Topic?.label?.he || ''} ${run.session.contentNote?.he || ''}`;
    assert.match(note, /הנושא הקרוב ביותר/);
    const lp = runPipeline('לחץ ראשון U10 14 שחקנים').session.v2;
    assert.ok(lp && lp.blocks.length >= 6);
    for (const b of lp.blocks) assert.ok(shown.has(b.drillId), b.drillId);
  });
  it('gate off: every youth PTP template (incl. newly imported ones) yields an approved plan without a preview label', () => {
    const youthTpls = (_data.templates.templates || _data.templates).filter((t) => t.structureModel === 'PTP-blocks');
    assert.ok(youthTpls.length >= 7);
    for (const t of ['כיסוי U10', 'עמידת גוף U12', 'יסודות הגנה U9', 'סיומים U11']) {
      const v2 = runPipeline(t).session.v2;
      assert.equal(v2.review?.approved, true, t);
      assert.equal(v2.review?.label, undefined, t);
    }
  });
});
