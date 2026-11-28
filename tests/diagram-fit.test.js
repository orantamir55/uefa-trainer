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
  const svg = svgOnly(renderDiagram(uneven, { lang: 'en' }));
  const grass = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*data-pitch="1"/g)].map((m) => m.slice(1).map(Number));
  assert.deepEqual(grass, [[0, 0, 50, 40], [54, 12.5, 20, 15]]);
  const vb = svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
  const [, , vw, vh] = [vb[0], vb[1], vb[0] + vb[2], vb[1] + vb[3]];
  // station 2 and its players sit inside the viewBox, with padding
  assert.ok(vb[0] < 0 || vb[0] <= 0, 'left padding or origin');
  assert.ok(vb[0] + vb[2] >= 74, `viewBox must reach the canvas end, got ${vb}`);
  assert.ok(vb[1] + vb[3] >= 40);
});

test('measureDiagramFit flags a player pair closer than 22px and an object past the canvas, at phone width', () => {
  const tight = {
    version: 2,
    canvas: { lengthM: 30, widthM: 20 },
    elements: [
      { kind: 'player', team: 'attack', x: 10, y: 10, label: '1' },
      { kind: 'player', team: 'defense', x: 10.2, y: 10, label: '1' }, // ~0.2 m apart → well under 22px
    ],
  };
  const m = measureDiagramFit(tight, { cssWidth: CSS_WIDTH, minCentrePx: MIN_CENTRE_PX });
  assert.ok(m.displayW >= 360 - 30 && m.displayW <= 390, `displayW ${m.displayW} should be in the phone band (or the 343 design cap)`);
  assert.ok(m.issues.some((i) => i.kind === 'overlap' && i.px < 22), m.issues);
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

test('libraryFitIssues: live mode reports overlap as non-blocking; file mode blocks it', () => {
  const drill = {
    id: 'drill-fit-overlap-fixture',
    diagram: {
      version: 2,
      canvas: { lengthM: 20, widthM: 20 },
      elements: [
        { kind: 'player', team: 'attack', x: 10, y: 10, label: '1' },
        { kind: 'player', team: 'defense', x: 10.3, y: 10, label: '2' },
      ],
    },
  };
  const lib = { drillsDoc: { drills: [drill] } };
  const live = libraryFitIssues(lib, { fileMode: false });
  assert.ok(live.some((r) => r.kind === 'overlap' && r.blocking === false));
  const file = libraryFitIssues(lib, { fileMode: true });
  assert.ok(file.some((r) => r.kind === 'overlap' && r.blocking === true));
});

test('design token: a player is 22px across at the design width (two radii)', () => {
  assert.equal(DIAGRAM_SIZES.playerR * 2, 22);
});
