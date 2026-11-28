// v2.2 fixes — small generated variants per item (general mechanisms, not tailored phrases).
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { runPipeline } from './harsh/pipeline.mjs';
import { uToProductCategory } from '../js/ages.js';
import { taxonomyLabel } from '../js/taxonomy.js';

const NOTED = new Set(['nearest', 'nearest-pool', 'co-named', 'alt-named']);
const cross = (...lists) => lists.reduce((acc, l) => acc.flatMap((a) => l.map((b) => [...a, b])), [[]]);

it('1 · immediacy / nearest-player cue + pressure verb → press or counter-press, never compactness/block/PCB', () => {
  const he = cross(['השחקן הקרוב', 'הכי קרוב', 'מיד', 'ישר'], ['לוחץ על', 'קופץ על', 'סוגר את'], ['הכדור', 'המוביל']).map(([a, b, c]) => `U15 16 שחקנים 75 דקות: ${a} ${b} ${c}`);
  const en = cross(['the nearest player', 'the closest player', 'immediately', 'right away'], ['presses', 'closes down', 'jumps on'], ['the ball', 'the ball carrier']).map(([a, b, c]) => `U15 16 players 75 min: ${a} ${b} ${c}`);
  for (const t of [...he, ...en]) {
    const sub = runPipeline(t).request?.taxonomySubCategory;
    assert.ok(['high-press', 'counter-press'].includes(sub), `${t} → ${sub}`);
  }
  for (const t of ['U15 16 שחקנים 75 דקות: כשמאבדים את הכדור השחקן הקרוב לוחץ מיד', 'U15 16 players 75 min: when we lose the ball the nearest player presses immediately']) {
    assert.equal(runPipeline(t).request?.taxonomySubCategory, 'counter-press', t);
  }
});

it('2 · a goalkeeper-subject request never leaves the goalkeeper family silently', () => {
  const heads = ['אימון שוערים:', 'אימון לשוער:', 'שוערים -', 'goalkeeper session:', 'training for the goalkeepers -', 'keeper:'];
  const cues = [['כדורי הגבהה', 'crosses'], ['אחד על אחד מול חלוץ', '1v1 against a striker'], ['הוצאת כדור ובניית התקפה', 'distribution and building the attack'], ['שוער כשחקן שדה במשחק הקבוצה', 'the goalkeeper in team play']];
  for (const h of heads) for (let i = 0; i < cues.length; i++) for (let j = i; j < cues.length; j++) for (const age of ['U11', 'U15', 'בוגרים']) {
    const he = /[\u0590-\u05FF]/.test(h);
    const k = he ? 0 : 1;
    const t = `${age} 16 ${he ? 'שחקנים 75 דקות' : 'players 75 min'} ${h} ${cues[i][k]}${i !== j ? `, ${cues[j][k]}` : ''}`;
    const { session: s, request: r } = runPipeline(t);
    assert.equal(r?.taxonomyCategory, 'goalkeeping', `${t} → req ${r?.taxonomyCategory}`);
    if (s?.v2) {
      assert.equal(s.v2.taxonomy.mainCategory, 'goalkeeping', `${t} → plan ${s.v2.taxonomy.mainCategory}`);
      if (s.v2.taxonomy.subCategory !== r.taxonomySubCategory) assert.ok(NOTED.has(s.v2Topic?.mode), `${t}: silent ${s.v2.taxonomy.subCategory}`);
    } else assert.ok(s?.topicGap?.message?.he, `${t}: no plan and no message`);
  }
});

it('3 · a plan on another topic than the requested one always carries the nearest-topic note', () => {
  const asks = ['שמירה על הכדור', 'possession retention', 'keep possession under pressure', 'the goalkeeper as part of team play', 'שוער כשחקן שדה נוסף במשחק הקבוצה', 'full-back', 'מגנים אגפיים', 'MD+1', 'MD-1', 'לחץ, כיסוי ואיזון'];
  for (const a of asks) for (const age of ['U13', 'U15', 'U17', 'senior']) {
    const t = `${age} 16 players 75 min: ${a}`;
    const { session: s, request: r } = runPipeline(t);
    const want = r?.taxonomySubCategory;
    if (!s?.v2) { assert.ok(s == null || s.topicGap?.message?.he, `${t}: no plan, no message`); continue; }
    if (want && s.v2.taxonomy.subCategory !== want) {
      assert.ok(NOTED.has(s.v2Topic?.mode), `${t}: ${want} → ${s.v2.taxonomy.subCategory} silently`);
      assert.match(s.v2Topic.label?.he || s.v2Topic.he, /הנושא הקרוב ביותר|ביקשת/);
    }
  }
  assert.equal(runPipeline('U15 16 players 75 min: MD+1').request.taxonomySubCategory, 'md-plus-1');
  assert.equal(runPipeline('U15 16 players 75 min: MD-1').request.taxonomySubCategory, 'md-minus-1');
});

it('4 · under-N / U-N forms in any spelling map to the U-N group (N = 8..21)', () => {
  const forms = [(n) => `under ${n}`, (n) => `under ${n}s`, (n) => `under-${n}s`, (n) => `U-${n}`, (n) => `U ${n}`, (n) => `U${n}`, (n) => `u${n}s`, (n) => `עד גיל ${n}`, (n) => `מתחת ל-${n}`, (n) => `קטנים מ-${n}`];
  for (let n = 8; n <= 21; n++) for (const f of forms) {
    const t = `${f(n)}, 16 players, 75 min, high press`;
    const want = n >= 20 ? 'senior' : uToProductCategory(Math.max(9, n));
    assert.equal(runPipeline(t).request?.ageCategory, want, t);
  }
});

it('5 · the gate message names the requested topic(s)', () => {
  const asks = ['high press', 'יציאה מהשער', 'goalkeeper session: crosses and distribution', 'אימון שוערים: כדורי הגבהה, 1 על 1 והוצאת כדור', 'corners', 'possession retention', 'counter-attack'];
  for (const a of asks) for (const age of ['U10', 'U11', 'U12']) {
    const t = `${age} 14 players 60 min ${a}`;
    const { session: s, request: r } = runPipeline(t);
    if (!s || s.v2) continue;
    const msg = s.topicGap?.message?.he || '';
    const named = [r.taxonomySubCategory, r.taxonomyEmptySub].filter(Boolean);
    for (const id of named) assert.ok(msg.includes(taxonomyLabel(id, 'he')), `${t}: gate «${msg.slice(0, 90)}» lacks ${id}`);
  }
});
