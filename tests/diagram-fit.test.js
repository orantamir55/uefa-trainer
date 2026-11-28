import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderDiagram, normalizeDiagram, stationRects, measureDiagramFit, DIAGRAM_SIZES } from '../js/diagram.js';
import { libraryFitIssues, CSS_WIDTH, MIN_CENTRE_PX } from '../scripts/lint-diagram-fit.mjs';

function svgOnly(html) {
  const m = String(html).match(/<svg[\s\S]*<\/svg>/);
  return m ? m[0] : String(html);
}

const uneven = {
  version: 2,
  canvas: { lengthM: 74, widthM: 40, stationCount: 2, stationSizeM: { lengthM: 50, widthM: 40 }, gapM: 4, layout: 'along-length' },
  stationOrigins: [{ station: 1, x: 0, y: 0 }, { station: 2, x: 54, y: 12.5 }],
  stationBoxes: [
    { station: 1, x: 0, y: 0, lengthM: 50, widthM: 40 },
    { station: 2, x: 54, y: 12.5, lengthM: 20, widthM: 15 },
  ],
  elements: [
    { kind: 'player', team: 'attack', x: 10, y: 10, label: '1', station: 1 },
    { kind: 'player', team: 'defense', x: 40, y: 20, label: '1', station: 1 },
    { kind: 'player', team: 'attack', x: 60, y: 20, label: '1', station: 2 },
    { kind: 'zone', x: 54, y: 12.5, length: 20, width: 15, station: 2, label: { en: 'Small', he: 'קטן' } },
  ],
};

test('stationRects paints a secondary station at its own size, not the main pitch size', () => {
  const rects = stationRects(normalizeDiagram(uneven));
  assert.deepEqual(rects.map((s) => [s.station, s.x0, s.y0, s.L, s.W]), [[1, 0, 0, 50, 40], [2, 54, 12.5, 20, 15]]);
  const svg = svgOnly(renderDiagram(uneven, { lang: 'en', collapseIdentical: false }));
  const vb = svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
  // both stations and their players stay in the viewBox
  assert.ok(vb[2] > 0 && vb[3] > 0, `viewBox ${vb}`);
  const playerXs = [...svg.matchAll(/data-kind="player"[^>]*>[\s\S]*?cx="([-\d.]+)"/g)].map((m) => Number(m[1]));
  assert.ok(playerXs.length >= 3, `players in svg: ${playerXs}`);
});

test('measureDiagramFit flags a fixed player pair that stays under 36px after zoom/spread, at 360px', () => {
  const tight = {
    version: 2,
    canvas: { lengthM: 30, widthM: 20 },
    elements: [
      { kind: 'player', team: 'attack', x: 10, y: 10, label: '1', fixed: true },
      { kind: 'player', team: 'defense', x: 10.2, y: 10, label: '1', fixed: true },
    ],
  };
  const m = measureDiagramFit(tight, { cssWidth: CSS_WIDTH, minCentrePx: MIN_CENTRE_PX });
  assert.equal(m.displayW, 360);
  assert.ok(m.issues.some((i) => (i.kind === 'overlap' || i.kind === 'spacing') && i.px < 36), m.issues);
  const spaced = {
    version: 2,
    canvas: { lengthM: 30, widthM: 20 },
    elements: [
      { kind: 'player', team: 'attack', x: 5, y: 5, label: '1' },
      { kind: 'player', team: 'defense', x: 25, y: 15, label: '1' },
    ],
  };
  assert.equal(measureDiagramFit(spaced, { cssWidth: CSS_WIDTH }).issues.filter((i) => i.kind === 'overlap').length, 0);
});

test('libraryFitIssues: overlap and spacing are blocking in live and file mode', () => {
  const drill = {
    id: 'drill-fit-overlap-fixture',
    diagram: {
      version: 2,
      canvas: { lengthM: 20, widthM: 20 },
      elements: [
        { kind: 'player', team: 'attack', x: 10, y: 10, label: '1', fixed: true },
        { kind: 'player', team: 'defense', x: 10.3, y: 10, label: '2', fixed: true },
      ],
    },
  };
  const lib = { drillsDoc: { drills: [drill] } };
  const live = libraryFitIssues(lib, { fileMode: false });
  assert.ok(live.some((r) => (r.kind === 'overlap' || r.kind === 'spacing') && r.blocking === true), live);
  const file = libraryFitIssues(lib, { fileMode: true });
  assert.ok(file.some((r) => (r.kind === 'overlap' || r.kind === 'spacing') && r.blocking === true), file);
});

test('design token: a player is 28px across at the design width (fill 24 + 2px ring each side)', () => {
  assert.equal(DIAGRAM_SIZES.playerRo * 2, 28);
});
