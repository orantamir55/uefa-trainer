import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSurface, allowsYouthHalf, isYouthTrainPhase } from '../js/diagram-v211-layout.js';
import { renderDiagram } from '../js/diagram.js';
import { ARROW_STYLE_V211 } from '../js/diagram-v211-draw.js';

const areaHalf = { x: 0, y: 0, lengthM: 52.5, widthM: 40 };
const areaSmall = { x: 20, y: 20, lengthM: 22, widthM: 16 };
const areaBig = { x: 0, y: 0, lengthM: 50, widthM: 40 }; // 2000 m²

test('U9–U12: half only for phaseRole play or isPhaseOfPlay (spec §8.2 / §15 Q4)', () => {
  const spec = { elements: [] };
  assert.equal(resolveSurface(spec, areaHalf, { age: 'U10', phaseRole: 'play' }), 'half');
  assert.equal(resolveSurface(spec, areaHalf, { age: 'U11', phaseRole: 'play-1' }), 'half');
  assert.equal(resolveSurface(spec, areaHalf, { age: 'U12', phaseRole: 'play-2' }), 'half');
  assert.equal(resolveSurface(spec, areaHalf, { age: 'U9', isPhaseOfPlay: true }), 'half');
  assert.equal(allowsYouthHalf(spec, { age: 'U10', phaseRole: 'play' }), true);
});

test('U9–U12 Train (rondo, 1v1–4v4, stations) never uses half — zoom to the real area', () => {
  const spec = { elements: [] };
  assert.equal(isYouthTrainPhase({ phaseRole: 'train' }), true);
  assert.equal(resolveSurface(spec, areaSmall, { age: 'U10', phaseRole: 'train' }), 'zoom');
  assert.equal(resolveSurface(spec, areaSmall, { age: 'U11', phaseRole: 'practice' }), 'zoom');
  assert.equal(resolveSurface(spec, areaSmall, { age: 'U9', phaseRole: 'rondo' }), 'zoom');
  // Train wins even if isPhaseOfPlay is set by mistake
  assert.equal(resolveSurface(spec, areaHalf, { age: 'U10', phaseRole: 'train', isPhaseOfPlay: true }), 'training'); // 52.5×40 > 1,500 m², still not half
  assert.equal(allowsYouthHalf(spec, { phaseRole: 'train', isPhaseOfPlay: true }), false);
  // large practice area → training surface, still not half
  assert.equal(resolveSurface(spec, areaBig, { age: 'U12', phaseRole: 'train' }), 'training');
});

test('U13+ may still use half for a phase-of-play or a large area with a pitch', () => {
  const spec = { pitch: { theme: 'grass' }, elements: [{ kind: 'goal', x: 0, y: 32 }] };
  assert.equal(resolveSurface(spec, areaHalf, { age: 'U14', isPhaseOfPlay: true }), 'half');
});

test('Q6: pass is a solid line, movement / run is dashed', () => {
  assert.equal(ARROW_STYLE_V211.run, 'move');
  assert.equal(ARROW_STYLE_V211.movement, 'move');
  const spec = {
    version: 2,
    canvas: { lengthM: 20, widthM: 16 },
    elements: [
      { kind: 'player', team: 'attack', x: 4, y: 8 },
      { kind: 'player', team: 'attack', x: 16, y: 8 },
      { kind: 'arrow', style: 'pass', x1: 4, y1: 8, x2: 16, y2: 8 },
      { kind: 'arrow', style: 'movement', x1: 4, y1: 6, x2: 16, y2: 6 },
      { kind: 'arrow', style: 'run', x1: 4, y1: 10, x2: 16, y2: 10 },
    ],
  };
  const html = renderDiagram(spec, { lang: 'en', widthPx: 360, tier: 'mobile' });
  const svg = (html.match(/<svg[\s\S]*?<\/svg>/) || [html])[0];
  const styles = [...svg.matchAll(/<g data-kind="arrow" data-style="([^"]+)"[^>]*>([\s\S]*?)<\/g>/g)]
    .map((m) => ({ style: m[1], dashed: /stroke-dasharray/.test(m[2]) }));
  const by = Object.fromEntries(styles.map((s) => [s.style, s.dashed]));
  assert.equal(by.pass, false, 'pass must be solid');
  assert.equal(by.move, true, 'movement/run must be dashed (canonical style move)');
  assert.equal(styles.filter((s) => s.style === 'move').length, 2);
});
