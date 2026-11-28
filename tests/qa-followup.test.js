import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateSession, recalculateForFewerPlayers, elevenV11FallbackNote } from '../js/generator.js';
import { isElevenGameDrill } from '../js/drill-ids.js';
import { inclusiveGameShape, countDiagramPlayers } from '../js/generator.js';
import { buildSessionTimeline, timelineDuration, dedupeWaterItems } from '../js/timeline.js';
import { stationCanvasSize, stationOriginsFor, renderDiagram, resolveDiagramCanvas } from '../js/diagram.js';
import { defaultGameSize, resolveYouthSsg } from '../js/ages.js';
import { mergeRequest, detectedHasObjective } from '../js/request-merge.js';
import { data, baseRequest } from './helpers.js';
const overlayById = Object.fromEntries(JSON.parse(readFileSync(new URL('../data/hidden-overlays.json', import.meta.url), 'utf8')).drills.map((d) => [d.id, d]));

const ctx = () => ({
  drillsDoc: data.drills,
  formatsDoc: data.formats,
  agesDoc: data.ages,
  rules: data.rules,
  principlesDoc: data.principles,
  templatesDoc: data.templates,
});

function noteBlob(s) {
  const n = s.gameSizeNote || s.phaseOfPlayRedirect || {};
  return `${n.he || ''} ${n.en || ''}`;
}

describe('A — fewer players 12+2 from a full 11v11 session', () => {
  it('falls back from 11v11 with a visible explanation and updates diagram + equipment', () => {
    const req = baseRequest({
      ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011,
      players: 20, goalkeepers: 2, durationMin: 75,
      formatId: 'eleven-v-eleven', prefer11v11: true,
      gameMoment: 'inPossession',
      field: { lengthM: 105, widthM: 68 }, pitchType: 'full11',
    });
    const full = generateSession(req, ctx(), { seed: 42 });
    assert.equal(full.formatId, 'eleven-v-eleven');
    assert.equal(full.gameSize, '11v11');
    const beforeIds = full.phases.map((p) => p.drill.id);
    const beforeEquip = JSON.stringify(full.phases.map((p) => p.drill.equipmentCounts));
    const beforePitch = JSON.stringify(full.phases.map((p) => p.drill.diagram?.pitch));

    const next = recalculateForFewerPlayers(full, 12, data.rules, ctx(), { goalkeepers: 2 });
    assert.equal(next.fewerPlayersApplied, 12);
    assert.equal(next.request.players, 12);
    assert.equal(next.request.goalkeepers, 2);
    assert.equal(next.formatId, '6v6');
    assert.equal(next.gameSize, '6v6');
    assert.equal(next.request.formatId, '6v6');
    assert.deepEqual(next.phases.map((p) => p.drill.id), beforeIds, 'drill ids must stay the same');
    const note = next.gameSizeNote;
    assert.match(note.en, /12 outfield|6v6|adjusted/i);
    assert.match(note.he, /12|6 נגד 6/);
    assert.ok(!/חסר שלב|pop-6v5|AC-/.test(`${note.he} ${note.en}`));
    assert.ok(!/11 נגד 11 \(שלם/.test(next.formatLabel?.he || ''));
    const whole = next.phases.find((p) => /whole/.test(p.phaseRole || p.phaseId));
    assert.equal(countDiagramPlayers(whole.drill.diagram), 14); // 12 outfield + 2 GK
    assert.match(whole.drill.name.he, /6 נגד 6/);
    assert.ok(!/11 נגד 11/.test(whole.drill.name.he), whole.drill.name.he);

    const afterEquip = JSON.stringify(next.phases.map((p) => p.drill.equipmentCounts));
    const afterPitch = JSON.stringify(next.phases.map((p) => p.drill.diagram?.pitch));
    assert.ok(afterPitch !== beforePitch || next.phases.map((p) => p.drill.id).join(',') !== beforeIds, 'diagram should refresh');
    assert.ok(afterEquip !== beforeEquip || next.phases.map((p) => p.drill.id).join(',') !== beforeIds, 'equipment should refresh');
  });
});

describe('B — U9–U10 5v5 below 12 outfield, 7v7 at 12+', () => {
  it('defaults and thresholds', () => {
    assert.equal(defaultGameSize(10, data.rules), '7v7');
    assert.equal(data.rules.ssgSizeRequirements['7v7'].minOutfieldPlayers, 12);
    assert.equal(resolveYouthSsg({ players: 11, gameMoment: 'outOfPossession' }, 10, data.rules).gameSize, '5v5');
    assert.equal(resolveYouthSsg({ players: 12, gameMoment: 'outOfPossession' }, 10, data.rules).gameSize, '7v7');
  });
});

describe('C — multi-station diagrams follow expert layout', () => {
  it('along-length and along-width formulas, opening-play 54×20', () => {
    assert.deepEqual(stationCanvasSize(2, 25, 20, 4, 'along-length'), { lengthM: 54, widthM: 20 });
    assert.deepEqual(stationOriginsFor(2, 25, 20, 4, 'along-length'), [
      { station: 1, x: 0, y: 0 }, { station: 2, x: 29, y: 0 },
    ]);
    assert.deepEqual(stationCanvasSize(2, 12, 8, 3, 'along-width'), { lengthM: 12, widthM: 19 });
    assert.deepEqual(stationOriginsFor(2, 12, 8, 3, 'along-width'), [
      { station: 1, x: 0, y: 0 }, { station: 2, x: 0, y: 11 },
    ]);
    const d = data.drills.drills.find((x) => x.id === 'drill-opening-play-games') || overlayById['drill-opening-play-games'];
    const canvas = resolveDiagramCanvas(d.diagram);
    assert.equal(canvas.lengthM, 54);
    assert.equal(canvas.widthM, 20);
    assert.equal(canvas.stationCount, 2);
    const svg = renderDiagram(d.diagram, { lang: 'en', collapseIdentical: false });
    assert.match(svg, /data-canvas="54x20"/);
    assert.match(svg, /54×20m/);
    // two station outlines exist (plus possibly zone rects)
    const rects = svg.match(/stroke-width="2"/g) || [];
    assert.ok(rects.length >= 2, `expected >=2 station outlines, got ${rects.length}`);
  });
});

describe('D1 — 11v11 fallback always explains the U13+ / 20 / 2 GK rule', () => {
  for (const [label, over] of [
    ['19+1 U13', { ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, players: 19, goalkeepers: 1 }],
    ['20+1 U13', { ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, players: 20, goalkeepers: 1 }],
    ['U10 11v11 20+2', { ageCategory: 'U9-U10', ageGroup: 'U9-U10', birthYear: 2017, players: 20, goalkeepers: 2 }],
  ]) {
    it(`${label} exposes a coach-facing why (no ids)`, () => {
      const s = generateSession(baseRequest({
        ...over, durationMin: 75, formatId: 'eleven-v-eleven', prefer11v11: true, gameMoment: 'inPossession',
      }), ctx(), { seed: 42 });
      assert.notEqual(s.gameSize, '11v11');
      assert.ok(s.gameSizeNote, `${label} missing gameSizeNote`);
      assert.match(s.gameSizeNote.en, /U13/i);
      assert.match(s.gameSizeNote.en, /20 outfield/i);
      assert.match(s.gameSizeNote.en, /exactly 2 goalkeepers/i);
      assert.match(s.gameSizeNote.he, /U13/);
      assert.match(s.gameSizeNote.he, /20/);
      assert.match(s.gameSizeNote.he, /2 שוערים|שוערים בדיוק/);
      assert.ok(!/u13-intermediate|pop-6v5-half|AC-PRO|ssgByAge/.test(noteBlob(s)));
    });
  }
});

describe('D3 — water is not shown twice; timeline still sums to duration', () => {
  it('dedupes stacked water items and keeps the sum', () => {
    const stacked = [
      { kind: 'phase', durationMin: 40, text: 'Train' },
      { kind: 'water', durationMin: 1, text: 'Water' },
      { kind: 'water', durationMin: 1, text: 'Water' },
      { kind: 'transition', durationMin: 3, text: 'Transition' },
    ];
    const out = dedupeWaterItems(stacked, 'en');
    const waters = out.filter((it) => it.kind === 'water');
    const trans = out.filter((it) => it.kind === 'transition');
    assert.equal(waters.length, 0, 'water next to a transition should fold into it');
    assert.equal(trans.length, 1);
    assert.equal(trans[0].durationMin, 5);
    assert.match(trans[0].text, /water/i);
    assert.equal(out.reduce((a, it) => a + it.durationMin, 0), 45);
  });

  it('generated 75-min sessions have no consecutive water items and sum to 75', () => {
    const s = generateSession(baseRequest({ durationMin: 75, ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, players: 14, goalkeepers: 1, formatId: 'ptp' }), ctx(), { seed: 42 });
    const tl = s.timeline || buildSessionTimeline(s, { lang: 'en' });
    assert.equal(timelineDuration(tl), 75);
    for (let i = 1; i < tl.items.length; i++) {
      assert.ok(!(tl.items[i - 1].kind === 'water' && tl.items[i].kind === 'water'), 'consecutive water items');
    }
    const waterish = tl.items.filter((it) => it.kind === 'water' || /water|שתייה/i.test(it.text || ''));
    // at most one water-labelled item per boundary — already no consecutives
    assert.equal(s.time.totalCheck, 75);
  });
});

describe('D6 — cannot generate without a moment or a parsed topic', () => {
  it('defaults alone do not count as a chosen objective', () => {
    const m = mergeRequest({ defaults: data.defaults, parsed: {}, request: { ageCategory: 'U13', durationMin: 75 }, chipSources: { ageCategory: 'selected', durationMin: 'selected' } });
    assert.equal(m.gameMoment, undefined);
    assert.equal(m.principle, undefined);
    assert.equal(detectedHasObjective(m), false);
    assert.equal(detectedHasObjective({ gameMoment: 'outOfPossession' }), true);
  });
});
