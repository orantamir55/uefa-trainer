// Ages written in years map to the U-group whose players turn N during season 2026/27 («בני N» → U-N, born 2027−N).
// HARD invariant: below U13 there is never an 11v11 game, whatever the player count (also 20+2 / 22+2).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runPipeline } from './harsh/pipeline.mjs';
import { data } from './helpers.js';
import { isElevenGameDrill } from '../js/drill-ids.js';

const WORDINGS = [
  (n) => `בני ${n}`, (n) => `גיל ${n}`, (n) => `בגיל ${n}`, (n) => `${n} שנים`, (n) => `ילדים בני ${n}`, (n) => `גילאי ${n}`,
  (n) => `age ${n}`, (n) => `aged ${n}`, (n) => `${n}-year-olds`, (n) => `${n} years old`, (n) => `U${n}`, (n) => `under ${n}`,
];
const COUNTS = [[8, 0], [12, 1], [16, 1], [18, 2], [20, 1], [20, 2], [22, 2]];
const TOPICS = ['לחיצה גבוהה', 'pressing', 'בניית משחק מאחור'];
const drills = new Map((data.drills.drills || []).map((d) => [d.id, d]));

describe('age wordings × player counts', () => {
  it('«בני N» etc. resolve to U-N (clamped to U9; 20+ = senior)', () => {
    const bad = [];
    for (const w of WORDINGS) for (const n of [9, 10, 11, 12, 13, 14, 15, 17]) {
      const text = `${w(n)}, 14 שחקנים ושוער, ${TOPICS[n % 3]}, 75 דקות`;
      const r = runPipeline(text);
      const age = r.request?.ageYears;
      const want = n;
      if (age !== want) bad.push(`${text} → ${age} (want ${want})`);
    }
    assert.deepEqual(bad, []);
  });
  it('below U13: never 11v11 (v1 game size, v2 structure, any 11v11 drill), even with 20+2', () => {
    const bad = [];
    for (const w of WORDINGS) for (const n of [9, 10, 11, 12]) for (const [p, g] of COUNTS) {
      const text = `${w(n)}, ${p} שחקנים ו-${g} שוערים, ${TOPICS[(n + p) % 3]}, 90 דקות`;
      const r = runPipeline(text);
      const s = r.session;
      if (!s) continue;
      const age = r.request.ageYears;
      if (age >= 13) { bad.push(`${text} → age ${age}`); continue; }
      if (s.gameSize === '11v11' || s.formatId === 'eleven-v-eleven') bad.push(`${text} → v1 ${s.gameSize}/${s.formatId}`);
      const v2 = s.v2;
      if (v2) {
        if (v2.structureModel !== 'PTP-blocks') bad.push(`${text} → v2 ${v2.structureModel}`);
        for (const b of v2.blocks || v2.parts || []) {
          if (isElevenGameDrill(drills.get(b.drillId))) bad.push(`${text} → ${b.id} 11v11 drill ${b.drillId}`);
          for (const a of b.playerAllocation?.perArea || []) if (a.breakdown.attack + (a.breakdown.gk ? 1 : 0) >= 11) bad.push(`${text} → ${b.id} ${a.shape}`);
        }
      }
    }
    assert.deepEqual(bad.slice(0, 10), [], `${bad.length} violations`);
  });
});
