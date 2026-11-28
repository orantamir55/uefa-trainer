import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  isFullPitchArea211, declaredPitchSizeM211,
  FULLSCREEN_WIDTH_PX, FULLSCREEN_HEIGHT_PX,
  renderDiagram, measureDiagramFit,
} from '../js/diagram.js';
import { setDiagramCoordOverrides, applyDiagramCoordOverrides } from '../js/diagram-coord-overrides.js';
import { wrapDiagramFs213 } from '../js/diagram-fs.js';
import { tokenSpacingContextFor, loadTokenSpacingConfig } from '../scripts/lint-token-spacing.mjs';

const overlay = JSON.parse(readFileSync(new URL('../data/diagram-coord-overrides.json', import.meta.url), 'utf8'));
setDiagramCoordOverrides(overlay);

test('isFullPitchArea211 is by area, not by id', () => {
  assert.equal(isFullPitchArea211({ canvas: { lengthM: 100, widthM: 55 } }), true);
  assert.equal(isFullPitchArea211({ canvas: { lengthM: 55, widthM: 100 } }), true);
  assert.equal(isFullPitchArea211({ canvas: { lengthM: 100, widthM: 64 } }), true);
  assert.equal(isFullPitchArea211({ pitch: { surface: 'full' }, canvas: { lengthM: 40, widthM: 30 } }), true);
  assert.equal(isFullPitchArea211({ canvas: { lengthM: 64, widthM: 100 } }), true);
  assert.equal(isFullPitchArea211({ canvas: { lengthM: 70, widthM: 55 } }), false);
  assert.equal(isFullPitchArea211({ canvas: { lengthM: 50, widthM: 89 } }), false);
  assert.equal(isFullPitchArea211({ canvas: { lengthM: 60, widthM: 83 } }), false);
  assert.equal(isFullPitchArea211({ canvas: { lengthM: 60, widthM: 91, stationCount: 2, stationSizeM: { lengthM: 60, widthM: 64 } } }), false);
  const sz = declaredPitchSizeM211({ canvas: { lengthM: 100, widthM: 55 } });
  assert.equal(sz.lengthM, 100);
  assert.equal(sz.widthM, 55);
});

test('token-spacing: full pitches at 36 in 740×360; others stay 36 at 360', () => {
  const cfg = loadTokenSpacingConfig();
  assert.equal(cfg.viewportWidthPx, 360);
  assert.equal(cfg.minCentreToCentrePx, 36);
  const full = tokenSpacingContextFor({ canvas: { lengthM: 100, widthM: 55 } }, cfg);
  assert.equal(full.fullscreen, true);
  assert.equal(full.viewportWidthPx, FULLSCREEN_WIDTH_PX);
  assert.equal(full.viewportHeightPx, FULLSCREEN_HEIGHT_PX);
  assert.equal(full.minCentreToCentrePx, 36);
  const tall = tokenSpacingContextFor({ canvas: { lengthM: 64, widthM: 100 } }, cfg);
  assert.equal(tall.fullscreen, true);
  assert.equal(tall.rotate, true);
  assert.equal(tall.viewportWidthPx, 360);
  assert.equal(tall.viewportHeightPx, 740);
  assert.equal(tall.minCentreToCentrePx, 36);
  const other = tokenSpacingContextFor({ canvas: { lengthM: 70, widthM: 55 } }, cfg);
  assert.equal(other.fullscreen, false);
  assert.equal(other.viewportWidthPx, 360);
  assert.equal(other.minCentreToCentrePx, 36);
  const sheet = tokenSpacingContextFor({ canvas: { lengthM: 60, widthM: 91, stationCount: 2, stationSizeM: { lengthM: 60, widthM: 64 } } }, cfg);
  assert.equal(sheet.fullscreen, false);
});

test('coord overlay nudges a matched player and leaves the source untouched', () => {
  setDiagramCoordOverrides({
    'drill-demo': { moves: [{ kind: 'player', team: 'defense', n: 2, x: 10, y: 10, dx: 1, dy: -0.5 }] },
  });
  const spec = {
    version: 2,
    canvas: { lengthM: 20, widthM: 20 },
    elements: [
      { kind: 'player', team: 'defense', n: 2, x: 10, y: 10 },
      { kind: 'player', team: 'attack', n: 1, x: 4, y: 4 },
    ],
  };
  const out = applyDiagramCoordOverrides(spec, 'drill-demo');
  assert.equal(spec.elements[0].x, 10);
  assert.equal(out.elements[0].x, 11);
  assert.equal(out.elements[0].y, 9.5);
  assert.equal(out.elements[1].x, 4);
  assert.equal(applyDiagramCoordOverrides(spec, 'unknown'), spec);
  setDiagramCoordOverrides(overlay);
});

test('wrapDiagramFs213 adds an enlarge button only for full pitches', () => {
  const svg = '<svg data-diagram-id="x"></svg>';
  const full = wrapDiagramFs213(svg, 'field-diagram', { canvas: { lengthM: 100, widthM: 55 } }, 'he');
  assert.match(full, /data-testid="diagram-enlarge"/);
  assert.match(full, /aria-haspopup="dialog"/);
  assert.match(full, /הגדל/);
  const small = wrapDiagramFs213(svg, 'field-diagram', { canvas: { lengthM: 40, widthM: 30 } }, 'he');
  assert.doesNotMatch(small, /diagram-enlarge/);
  assert.match(small, /data-testid="field-diagram"/);
});

test('renderDiagram marks full pitches and fullscreen context', () => {
  const spec = {
    version: 2,
    canvas: { lengthM: 100, widthM: 55 },
    elements: [
      { kind: 'player', team: 'attack', n: 1, x: 20, y: 20 },
      { kind: 'player', team: 'defense', n: 1, x: 80, y: 40 },
    ],
  };
  const inline = renderDiagram(spec, { lang: 'en' });
  assert.match(inline, /data-full-pitch="1"/);
  const fs = renderDiagram(spec, { lang: 'en', context: { fullscreen: true, maxHPx: 360, minHPx: 0 }, widthPx: 740, tier: 'mobile' });
  assert.match(fs, /data-fullscreen="1"/);
  const m = measureDiagramFit(spec, { cssWidth: 740, minCentrePx: 36, tier: 'mobile', context: { fullscreen: true, maxHPx: 360, minHPx: 0 } });
  assert.equal(m.issues.filter((i) => i.kind === 'spacing' || i.kind === 'overlap').length, 0);
});
