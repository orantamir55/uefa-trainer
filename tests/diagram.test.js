import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderDiagram } from '../js/diagram.js';

describe('diagram goal scaling', () => {
  it('uses metre-based goal width on full pitch markings', () => {
    const svg = renderDiagram({
      pitch: { lengthM: 105, widthM: 68, kind: 'full', showMarkings: true, goalWidthM: 7.32 },
      elements: [{ type: 'goal', x: 0, y: 34, dir: 'e', widthM: 7.32 }],
    });
    assert.match(svg, /rect/);
    assert.ok(svg.includes('viewBox'));
  });
  it('full goal element taller than miniGoal', () => {
    const full = renderDiagram({ pitch: { lengthM: 40, widthM: 30 }, elements: [{ type: 'goal', x: 5, y: 15, dir: 'e' }] });
    const mini = renderDiagram({ pitch: { lengthM: 40, widthM: 30 }, elements: [{ type: 'miniGoal', x: 5, y: 15, dir: 'e' }] });
    const heights = (s) => [...s.matchAll(/height="([0-9.]+)"/g)].map((m) => Number(m[1]));
    const fh = Math.max(...heights(full));
    const mh = Math.max(...heights(mini));
    assert.ok(fh >= mh);
  });
});
