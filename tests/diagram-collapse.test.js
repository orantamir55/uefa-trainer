import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collapseIdenticalStations,
  stationsGeometricallyIdentical,
  groupIdenticalStations,
  identicalPitchesLabel,
  stationBoxesOf,
  stationsInARow,
  stackStationsVertically,
  renderDiagram,
  DIAGRAM_DISPLAY_MAX_PX,
  STATION_IDENTITY_TOL_M,
} from '../js/diagram.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const drills = JSON.parse(readFileSync(join(root, 'data/drills.json'), 'utf8')).drills;
const byId = Object.fromEntries(drills.map((d) => [d.id, d]));
const i18nHe = JSON.parse(readFileSync(join(root, 'i18n/he.json'), 'utf8'));
const i18nEn = JSON.parse(readFileSync(join(root, 'i18n/en.json'), 'utf8'));

function copyPitch(base, station, ox, oy) {
  return {
    ...base,
    station,
    ...(base.x != null ? { x: base.x + ox, y: base.y + oy } : {}),
    ...(base.x1 != null ? { x1: base.x1 + ox, y1: base.y1 + oy, x2: base.x2 + ox, y2: base.y2 + oy } : {}),
  };
}

function threeIdentical() {
  const proto = [
    { kind: 'player', team: 'attack', x: 4, y: 6, label: '1', station: 1 },
    { kind: 'player', team: 'defense', x: 16, y: 8, label: '1', station: 1 },
    { kind: 'ball', x: 5, y: 6, station: 1 },
    { kind: 'arrow', style: 'pass', x1: 5, y1: 6, x2: 12, y2: 7, order: 1, station: 1 },
    { kind: 'cone', x: 2, y: 2, station: 1 },
    { kind: 'cone', x: 18, y: 14, station: 1 },
  ];
  const elements = [
    ...proto,
    ...proto.map((e) => copyPitch(e, 2, 24, 0)),
    ...proto.map((e) => copyPitch(e, 3, 48, 0)),
  ];
  return {
    version: 2,
    canvas: { lengthM: 68, widthM: 16, stationCount: 3, stationSizeM: { lengthM: 20, widthM: 16 }, gapM: 4, layout: 'along-length' },
    stationBoxes: [
      { station: 1, x: 0, y: 0, lengthM: 20, widthM: 16 },
      { station: 2, x: 24, y: 0, lengthM: 20, widthM: 16 },
      { station: 3, x: 48, y: 0, lengthM: 20, widthM: 16 },
    ],
    elements,
  };
}

test('identicalPitchesLabel matches i18n in HE and EN', () => {
  assert.equal(identicalPitchesLabel(3, 2, 'he'), '×3 מגרשים · 2 בכל מגרש');
  assert.equal(identicalPitchesLabel(3, 2, 'en'), '×3 pitches · 2 per pitch');
  assert.equal(i18nHe['diagram.identicalPitches'], '×{n} מגרשים · {k} בכל מגרש');
  assert.equal(i18nEn['diagram.identicalPitches'], '×{n} pitches · {k} per pitch');
  assert.equal(i18nHe['diagram.identicalPitches'].replace('{n}', '3').replace('{k}', '2'), identicalPitchesLabel(3, 2, 'he'));
  assert.equal(i18nEn['diagram.identicalPitches'].replace('{n}', '2').replace('{k}', '1'), identicalPitchesLabel(2, 1, 'en'));
});

test('stationsGeometricallyIdentical ignores pitch offset and tolerates small drift', () => {
  const spec = threeIdentical();
  const [a, b, c] = stationBoxesOf(spec);
  assert.equal(stationsGeometricallyIdentical(spec, a, b), true);
  assert.equal(stationsGeometricallyIdentical(spec, a, c), true);
  const drifted = JSON.parse(JSON.stringify(spec));
  const el = drifted.elements.find((e) => e.station === 2 && e.kind === 'player' && e.team === 'attack');
  el.x += STATION_IDENTITY_TOL_M * 0.4;
  const boxes = stationBoxesOf(drifted);
  assert.equal(stationsGeometricallyIdentical(drifted, boxes[0], boxes[1]), true);
  el.x += 2;
  assert.equal(stationsGeometricallyIdentical(drifted, boxes[0], boxes[1]), false);
});

test('a mirrored pitch is not geometrically identical, but count-signature collapse treats it as a copy', () => {
  const spec = threeIdentical();
  const h = 16;
  for (const e of spec.elements.filter((el) => el.station === 2)) {
    if (e.y != null) e.y = (0 + h) - (e.y - 0);
    if (e.y1 != null) { e.y1 = h - e.y1; e.y2 = h - e.y2; }
  }
  const [a, b] = stationBoxesOf(spec);
  assert.equal(stationsGeometricallyIdentical(spec, a, b), false);
  const out = collapseIdenticalStations(spec);
  assert.equal(out.stationBoxes.length, 1);
  assert.equal(out.stationBoxes[0].repeat, 3);
});

test('collapseIdenticalStations: three copies become one full-size pitch with ×3, source untouched', () => {
  const src = threeIdentical();
  const before = JSON.stringify(src);
  assert.equal(stationsInARow(src), 3);
  const out = collapseIdenticalStations(src);
  assert.equal(JSON.stringify(src), before, 'source is not mutated');
  assert.ok(out !== src);
  assert.equal(out.stationBoxes.length, 1);
  assert.equal(out.stationBoxes[0].repeat, 3);
  assert.equal(out.canvas.lengthM, 20);
  assert.equal(out.canvas.widthM, 16);
  const players = (out.elements || []).filter((e) => e.kind === 'player' || e.type === 'player');
  assert.equal(players.length, 2, 'elements of the dropped copies are removed');
  assert.deepEqual(groupIdenticalStations(src).map((g) => g.length), [3]);
});

test('collapseIdenticalStations: a unique pitch stays; only the identical pair collapses', () => {
  const src = threeIdentical();
  // station 3 has a different element count (signature), not just a shifted player
  src.elements.push({ kind: 'cone', x: 50, y: 8, station: 3 });
  const out = collapseIdenticalStations(src);
  assert.equal(out.stationBoxes.length, 2);
  const reps = out.stationBoxes.find((b) => b.repeat === 2);
  const uniq = out.stationBoxes.find((b) => !b.repeat);
  assert.ok(reps && uniq);
  assert.equal(stationsInARow(out), 1, 'remaining pitches each get their own row');
});

test('renderDiagram draws the ×N label in HE and EN and does not leak Hebrew into EN', () => {
  const src = threeIdentical();
  const he = renderDiagram(src, { lang: 'he' });
  const en = renderDiagram(src, { lang: 'en' });
  assert.match(he, /data-testid="pitch-repeat-label"/);
  assert.match(he, /×3 מגרשים/);
  assert.match(en, /data-testid="pitch-repeat-label"/);
  assert.match(en, /×3 pitches/);
  assert.doesNotMatch(en, /מגרשים/);
  assert.doesNotMatch(en, /[\u0590-\u05FF]/);
  assert.doesNotMatch(he, /style="[^"]*max-width:343px/);
  assert.doesNotMatch(en, /style="[^"]*max-width:343px/);
  assert.ok(DIAGRAM_DISPLAY_MAX_PX >= 640);
});

test('library: two identical 3v2-to-three-gates pitches collapse; a 3-in-a-row of different pitches still stackNarrows', () => {
  const identical = byId['drill-u11-pdm-t2-3v2-three-gates'];
  assert.ok(identical, 'shown set includes the two-pitch 3v2');
  const groups = groupIdenticalStations(identical.diagram);
  assert.ok(groups.some((g) => g.length === 2), `expected a pair of identical pitches, got ${JSON.stringify(groups.map((g) => g.length))}`);
  const out = collapseIdenticalStations(identical.diagram);
  assert.equal(out.stationBoxes.length, 1);
  assert.equal(out.stationBoxes[0].repeat, 2);
  const html = renderDiagram(identical.diagram, { lang: 'he' });
  assert.match(html, /×2 מגרשים/);

  const different = byId['drill-oran-t1-3v2-to-4v3'];
  assert.ok(different);
  const after = collapseIdenticalStations(different.diagram);
  // stations 1–2 share a count signature (two 3v2 pitches) and collapse; station 3 (4v3) stays
  assert.equal((after.stationBoxes || []).length, 2);
  assert.ok((after.stationBoxes || []).some((b) => b.repeat === 2));
  assert.equal(stationsInARow(after), 1, 'each remaining pitch sits on its own row');
});
