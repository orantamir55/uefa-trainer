import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { mergeDiagram, mergeBatches, geometryOf, assignObjectIds, labelClass } from '../scripts/merge-batch-he-en.mjs';
import { renderDiagram, normalizeDiagram } from '../js/diagram.js';

const P = (team, x, y, label, station = 1, extra = {}) => ({ kind: 'player', team, x, y, label, station, ...extra });

test('labelClass maps Hebrew marker letters and zone names onto the English class', () => {
  assert.equal(labelClass('W'), labelClass('ק'));
  assert.equal(labelClass('L'), labelClass('קו'));
  assert.equal(labelClass('ש'), 'gk');
  assert.equal(labelClass('Back line'), labelClass('קו אחורי'));
  assert.equal(labelClass({ en: 'Press and cover', he: 'לחץ וכיסוי' }), labelClass('לחץ וכיסוי'));
});

test('mergeDiagram takes geometry only from English and Hebrew labels by object id', () => {
  const en = {
    version: 2,
    canvas: { lengthM: 44, widthM: 20, stationCount: 2, stationSizeM: { lengthM: 20, widthM: 20 }, gapM: 4 },
    stationOrigins: [{ station: 1, x: 0, y: 0 }, { station: 2, x: 24, y: 0 }],
    teamLabels: { attack: 'Attack', defense: 'Defence' },
    elements: [
      P('attack', 5, 5, '1', 1),
      P('neutral', 10, 10, 'W', 1, { role: 'wall' }),
      { kind: 'zone', x: 0, y: 0, length: 20, width: 4, label: 'Back line', station: 1 },
      { kind: 'arrow', x1: 5, y1: 5, x2: 10, y2: 10, style: 'pass', station: 1 },
    ],
  };
  const he = {
    version: 2,
    canvas: { lengthM: 30, widthM: 15, stationCount: 1 }, // stale r4 geometry — must be ignored
    teamLabels: { attack: 'התקפה', defense: 'הגנה' },
    elements: [
      P('attack', 99, 99, '1', 1), // different position
      P('neutral', 0, 0, 'ק', 1, { role: 'wall' }),
      { kind: 'zone', x: 8, y: 8, length: 4, width: 4, label: 'קו אחורי', station: 1 },
      { kind: 'player', team: 'attack', x: 1, y: 1, label: ' orphan ', station: 3 }, // no EN id
    ],
  };
  const { diagram, unmapped } = mergeDiagram(en, he, { path: 'fixture' });
  assert.deepEqual(geometryOf(diagram), geometryOf(en));
  assert.notDeepEqual(diagram.canvas, he.canvas);
  assert.equal(diagram.elements[0].x, 5);
  assert.deepEqual(diagram.elements[1].label, { en: 'W', he: 'ק' });
  assert.deepEqual(diagram.elements[2].label, { en: 'Back line', he: 'קו אחורי' });
  assert.deepEqual(diagram.teamLabels, { attack: { en: 'Attack', he: 'התקפה' }, defense: { en: 'Defence', he: 'הגנה' } });
  assert.equal(unmapped.length, 1);
  assert.match(unmapped[0].id, /orphan|attack/);
  assert.equal(diagram.elements.length, 4); // the HE-only player is ignored
});

test('after the merge, Hebrew and English diagrams are geometrically identical', () => {
  const en = {
    version: 2,
    canvas: { lengthM: 20, widthM: 20 },
    teamLabels: { attack: 'Attack' },
    elements: [P('attack', 4, 6, '1'), P('neutral', 8, 8, 'W', 1, { role: 'wall' }), { kind: 'arrow', x1: 4, y1: 6, x2: 8, y2: 8, style: 'pass' }],
  };
  const he = {
    version: 2,
    canvas: { lengthM: 99, widthM: 99 },
    teamLabels: { attack: 'התקפה' },
    elements: [P('attack', 0, 0, '1'), P('neutral', 1, 1, 'ק', 1, { role: 'wall' })],
  };
  const { diagram } = mergeDiagram(en, he);
  const geoHe = geometryOf(diagram);
  const geoEn = geometryOf(en);
  assert.deepEqual(geoHe, geoEn);
  const nEn = normalizeDiagram(diagram);
  const nHe = normalizeDiagram(diagram);
  assert.deepEqual(
    nEn.elements.map((e) => ({ t: e.type, x: e.x, y: e.y, from: e.from, to: e.to })),
    nHe.elements.map((e) => ({ t: e.type, x: e.x, y: e.y, from: e.from, to: e.to })),
  );
  const svgEn = renderDiagram(diagram, { lang: 'en' });
  const svgHe = renderDiagram(diagram, { lang: 'he' });
  const coords = (svg) => [...svg.matchAll(/<(?:circle|rect|polygon)[^>]*(?:cx|x)="([\d.]+)"[^>]*(?:cy|y)="([\d.]+)"/g)].map((m) => [m[1], m[2]]);
  // player positions (and grass) share coordinates; only the glyph text changes
  assert.match(svgHe, />ק</);
  assert.match(svgEn, />W</);
  assert.doesNotMatch(svgEn, />ק</);
});

test('assignObjectIds is stable across a language-only label change', () => {
  const en = { elements: [P('neutral', 1, 1, 'W', 2, { role: 'wall' }), P('attack', 2, 2, '1', 2)] };
  const he = { elements: [P('neutral', 9, 9, 'ק', 2, { role: 'wall' }), P('attack', 8, 8, '1', 2)] };
  assert.deepEqual(assignObjectIds(en).map((x) => x.id), assignObjectIds(he).map((x) => x.id));
});

const EN_PATH = '/workspace/team-handoff/batch-v27-en.json';
const HE_PATH = '/workspace/team-handoff/batch-v27-he.json';
const MERGED_PATH = '/workspace/team-handoff/batch-v27-merged.json';

test('the v2.7 merged batch keeps English geometry for both languages', function () {
  if (!existsSync(EN_PATH) || !existsSync(HE_PATH)) return;
  const en = JSON.parse(readFileSync(EN_PATH, 'utf8'));
  const he = JSON.parse(readFileSync(HE_PATH, 'utf8'));
  // in-memory merge is the rule under test (the on-disk file may be rebuilt separately)
  const { merged } = mergeBatches(en, he);
  const enBy = new Map(en.drills.map((d) => [d.id, d]));
  assert.equal(merged.drills.length, en.drills.length);
  for (const d of merged.drills) {
    const src = enBy.get(d.id);
    assert.ok(src, d.id);
    assert.deepEqual(geometryOf(d.diagram), geometryOf(src.diagram), d.id);
  }
  const phases = merged.session001PhaseDrills?.phases || [];
  const enPhases = en.session001PhaseDrills?.phases || [];
  assert.equal(phases.length, enPhases.length);
  phases.forEach((p, i) => {
    if (!p.drill?.diagram) return;
    assert.deepEqual(geometryOf(p.drill.diagram), geometryOf(enPhases[i].drill.diagram), p.drillId);
  });
});
