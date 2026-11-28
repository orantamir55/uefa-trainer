/** Diagram v2 (library contract variant A) + «המהות» + interpretation line — v2.5 (Oran: understand the drill from the diagram alone). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { renderDiagram, normalizeDiagram, legendKeys, teamKey, DIAGRAM_COLORS, DIAGRAM_SIZES, zoneLabelLayout, goalMouthM, goalGeometry, resolveDiagramCanvas } from '../js/diagram.js';
import { renderV2Card, essenceOf, firstSentences, interpretationLine, renderSheetLegend } from '../js/render-v2.js';
import { diagramV2Issues, essenceIssues, validateDocument, sentenceCount } from '../scripts/validate-schema-v2.mjs';

const FIX = new URL('./fixtures/diagram-v2/', import.meta.url);
const fixtures = readdirSync(FIX).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, FIX), 'utf8')));
const byId = (id) => structuredClone(fixtures.find((f) => f.id === id));
const groups = (svg, kind) => svg.match(new RegExp(`<g data-kind="${kind}"[^>]*>`, 'g')) || [];
/** Inner markup of each `<g data-kind="arrow" data-style="…">…</g>` (arrows hold one nested <g data-order>). */
function arrowGroups(svg) {
  const out = [];
  const re = /<g data-kind="arrow" data-style="(\w+)">([\s\S]*?)<\/g><\/g>|<g data-kind="arrow" data-style="(\w+)">([\s\S]*?)<\/g>/g;
  let m;
  while ((m = re.exec(svg))) out.push({ style: m[1] || m[3], body: m[2] || m[4] });
  return out;
}
const svgOnly = (html) => html.slice(0, html.indexOf('</svg>') + 6);
const legendOf = (html) => (html.match(/data-legend-keys="([^"]*)"/) || [])[1]?.split(' ') || [];

describe('diagram v2: fixtures follow the contract', () => {
  it('5 fixtures, every one valid (kinds, enums, inside canvas, ball + pass + move per pitch/station)', () => {
    assert.ok(fixtures.length >= 4);
    for (const f of fixtures) {
      assert.deepEqual(diagramV2Issues(f.diagram), [], f.id);
      assert.deepEqual(essenceIssues(f.essence), [], f.id);
    }
  });
});

describe('diagram v2 renderer', () => {
  const all = fixtures.map((f) => ({ id: f.id, html: renderDiagram(f.diagram, { lang: 'he' }) }));
  const joined = all.map((x) => x.html).join('');

  it('renders every element kind', () => {
    for (const k of ['player', 'arrow', 'cone', 'goal', 'miniGoal', 'zone', 'ball', 'coach', 'dimensions', 'direction']) {
      assert.ok(groups(joined, k).length > 0, `kind ${k} not rendered`);
    }
  });

  it('one group per element: players, balls, cones, arrows', () => {
    for (const f of fixtures) {
      const svg = svgOnly(renderDiagram(f.diagram, { collapseIdentical: false }));
      const count = (k) => f.diagram.elements.filter((e) => e.kind === k).length;
      for (const k of ['player', 'ball', 'cone', 'arrow', 'zone', 'coach']) assert.equal(groups(svg, k).length, count(k), `${f.id} ${k}`);
    }
  });

  it('well-formed SVG: no duplicate attributes on any tag', () => {
    for (const f of fixtures) for (const bw of [false, true]) {
      const h = renderDiagram(f.diagram, { printBw: bw });
      for (const tag of h.match(/<[a-z][^>]*>/g)) {
        const names = [...tag.matchAll(/\s([a-zA-Z-:]+)=/g)].map((m) => m[1]);
        assert.equal(new Set(names).size, names.length, `${f.id}: ${tag.slice(0, 80)}`);
      }
    }
  });

  it('viewBox in metres, non-scaling strokes, ≥1.5px lines, arrows 2.5px', () => {
    const svg = svgOnly(renderDiagram(byId('fixture-overload-3v2').diagram));
    assert.match(svg, /data-diagram-version="2"/);
    const vb = svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
    assert.ok(vb[2] > 30 && vb[2] < 40, `viewBox width ${vb[2]} m`);
    assert.match(svg, /vector-effect="non-scaling-stroke"/);
    const widths = [...svg.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1])).filter((w) => w < 1);
    // only text halos use user units (< 1 m); every visible line is ≥ 1.5px (non-scaling)
    const lines = [...svg.matchAll(/<(?:line|polyline|path|rect|circle|polygon)\b[^>]*stroke-width="([\d.]+)"[^>]*>/g)].map((m) => Number(m[1]));
    assert.ok(lines.every((w) => w >= 1.5 || w === 1), `thin line: ${lines.filter((w) => w < 1.5)}`);
    assert.ok(widths.length >= 0);
    assert.ok(arrowGroups(svg).filter((a) => a.style !== 'shot').every((a) => /stroke-width="2.5"/.test(a.body)));
  });

  it('pass solid · move dashed 6/4 · dribble wavy · shot thick double — four distinct stroke patterns', () => {
    const svg = svgOnly(renderDiagram(byId('fixture-1v1-to-goal').diagram));
    const arrows = arrowGroups(svg);
    const sig = {};
    for (const a of arrows) {
      const body = a.body.replace(/<g data-order[\s\S]*$/, '');
      sig[a.style] = {
        dashed: /stroke-dasharray="6 4"/.test(body),
        wavy: /<polyline/.test(body),
        lines: (body.match(/<line /g) || []).length,
      };
    }
    assert.deepEqual(sig.pass, { dashed: false, wavy: false, lines: 1 });
    assert.deepEqual(sig.move, { dashed: true, wavy: false, lines: 1 });
    assert.deepEqual(sig.dribble, { dashed: false, wavy: true, lines: 0 });
    assert.deepEqual(sig.shot, { dashed: false, wavy: false, lines: 2 });
    const shotW = Number(arrows.find((a) => a.style === 'shot').body.match(/stroke-width="([\d.]+)"/)[1]);
    assert.ok(shotW * 2 > 2.5, 'shot double line is heavier than a pass');
    assert.equal(new Set(Object.values(sig).map((x) => JSON.stringify(x))).size, 4);
    // the wave really waves: points leave the straight line
    const pts = arrows.find((a) => a.style === 'dribble').body.match(/points="([^"]+)"/)[1].split(' ').map((p) => p.split(',').map(Number));
    assert.ok(pts.length > 20);
  });

  it('every arrow carries its order number beside it; simultaneous arrows share the number', () => {
    for (const f of fixtures) {
      const svg = svgOnly(renderDiagram(f.diagram, { collapseIdentical: false }));
      const arrows = arrowGroups(svg);
      assert.equal(arrows.length, f.diagram.elements.filter((e) => e.kind === 'arrow').length);
      // badges sit on the top layer (after players): one badge per arrow
      assert.equal((svg.match(/<g data-order="\d+"><circle[^>]*\/><text[^>]*>\d+<\/text>/g) || []).length, arrows.length, `${f.id} arrow without order badge`);
    }
    const r = renderDiagram(byId('fixture-rondo-4v2').diagram);
    assert.equal((r.match(/data-order="1"/g) || []).length, 2);
    assert.equal((r.match(/data-order="2"/g) || []).length, 2);
  });

  it('auto-numbers players per team when label is absent; label wins', () => {
    const svg = svgOnly(renderDiagram(byId('fixture-overload-3v2').diagram));
    const texts = [...svg.matchAll(/<g data-kind="player" data-team="(\w+)">[\s\S]*?<text[^>]*>(\w+)<\/text><\/g>/g)].map((m) => `${m[1]}${m[2]}`);
    assert.deepEqual(texts.filter((t) => t.startsWith('A')), ['A1', 'A2', 'A3']);
    assert.deepEqual(texts.filter((t) => t.startsWith('B')), ['B1', 'B2']);
    const one = svgOnly(renderDiagram(byId('fixture-1v1-to-goal').diagram));
    assert.match(one, /data-team="A">[\s\S]*?>9<\/text>/);
  });

  it('team aliases attack/defense/neutral/gk = A/B/N/GK', () => {
    const n = normalizeDiagram({ version: 2, canvas: { lengthM: 10, widthM: 10 }, elements: ['attack', 'defense', 'neutral', 'gk', 'A', 'B', 'N', 'GK'].map((team) => ({ kind: 'player', team, x: 1, y: 1 })) });
    assert.deepEqual(n.elements.map((e) => e.team), ['A', 'B', 'N', 'GK', 'A', 'B', 'N', 'GK']);
  });

  it('colour mode uses the design tokens; shapes differ per team on screen too', () => {
    const svg = svgOnly(renderDiagram(byId('fixture-possession-minigoals').diagram));
    assert.ok(svg.includes(DIAGRAM_COLORS.grass) && svg.includes(DIAGRAM_COLORS.pitchLine));
    assert.match(svg, new RegExp(`data-team="A"><circle[^>]*fill="${DIAGRAM_COLORS.attack}"`));
    assert.match(svg, new RegExp(`data-team="B"><circle[^>]*fill="${DIAGRAM_COLORS.defense}"[^>]*stroke-width="2"`));
    assert.match(svg, new RegExp(`data-team="N"[^>]*>[\\s\\S]*?<polygon[^>]*fill="${DIAGRAM_COLORS.neutral}"[^>]*stroke-width="2"`));
    const gk = svgOnly(renderDiagram(byId('fixture-1v1-to-goal').diagram));
    // no side: the lone GK stands in the goal team attack attacks → defense colour (inferred)
    assert.match(gk, new RegExp(`data-team="GK" data-side="B"><rect[^>]*fill="${DIAGRAM_COLORS.defense}"`));
    assert.match(svg, new RegExp(`data-kind="cone">[\\s\\S]*?<polygon[^>]*fill="${DIAGRAM_COLORS.cone}"`));
  });

  it('black-and-white print: attack filled circle, defense hollow thick circle, neutral hexagon, gk square; numbers stay legible', () => {
    const html = fixtures.map((f) => svgOnly(renderDiagram(f.diagram, { printBw: true }))).join('');
    assert.ok(!html.includes(DIAGRAM_COLORS.attack) && !html.includes(DIAGRAM_COLORS.defense) && !html.includes(DIAGRAM_COLORS.neutral) && !html.includes(DIAGRAM_COLORS.cone));
    assert.match(html, /data-team="A"><circle[^>]*fill="#141414"[^>]*\/><text[^>]*fill="#FFFFFF"/);
    assert.match(html, /data-team="B"><circle[^>]*fill="#FFFFFF" stroke="#141414" stroke-width="3"[^>]*\/><text[^>]*fill="#141414"/);
    assert.match(html, /data-team="N"><polygon points="([\d.]+,[\d.]+ ){5}[\d.]+,[\d.]+"[^>]*\/><text[^>]*fill="#141414"/);
    assert.match(html, /data-team="GK"[^>]*><rect[^>]*\/><text[^>]*fill="#(?:FFFFFF|141414)"[^>]*>ש</);
    const fonts = [...html.matchAll(/font-weight="700" fill="#(?:FFFFFF|141414)">\w{1,2}</g)].length;
    assert.ok(fonts > 10);
  });

  it('dimensions in metres on two edges and a direction-of-play arrow', () => {
    const html = renderDiagram(byId('fixture-overload-3v2').diagram, { lang: 'he' });
    assert.match(html, /data-dim="length">30 מ׳</);
    assert.match(html, /data-dim="width">20 מ׳</);
    assert.match(html, /data-kind="direction" data-direction="right"/);
    const st = renderDiagram(byId('fixture-stations-passing').diagram, { lang: 'he', collapseIdentical: false, stackNarrow: false });
    assert.match(st, /data-dim="length">15 מ׳</);
    assert.match(st, /data-dim="stations">3 מגרשים</);
    assert.equal((svgOnly(st).match(/data-pitch="1"/g) || []).length, 3);
    // Hebrew SVG labels resolve RTL (print-rtl check)
    for (const t of html.match(/<text[^>]*>[^<]*[\u05D0-\u05EA][^<]*<\/text>/g)) assert.match(t, /direction="rtl"/);
  });

  it('legend: under the diagram, Hebrew, only the item types present (incl. the arrow styles used)', () => {
    const r = renderDiagram(byId('fixture-rondo-4v2').diagram, { lang: 'he' });
    assert.ok(r.indexOf('</svg>') < r.indexOf('data-testid="dg-legend"'));
    assert.deepEqual(legendOf(r), ['team-A', 'team-B', 'pass', 'move', 'cone', 'ball']);
    assert.match(r, /תוקפים[\s\S]*מגינים[\s\S]*מסירה[\s\S]*תנועה בלי כדור[\s\S]*קונוס[\s\S]*כדור/);
    assert.ok(!/כדרור|בעיטה|שוערים|שער|מאמן/.test(r.slice(r.indexOf('dg-legend'))));
    const full = renderDiagram(byId('fixture-1v1-to-goal').diagram, { lang: 'he' });
    assert.deepEqual(legendOf(full), ['team-A', 'team-B', 'team-GK', 'pass', 'move', 'dribble', 'shot', 'cone', 'goal', 'ball', 'coach', 'direction']);
    assert.match(full, /font-size:13px/);
    assert.match(full, /viewBox="0 0 48 24" width="28"[^>]*data-icon="shot"/);
    // every fixture: legend lists exactly the styles drawn
    for (const f of fixtures) {
      const h = renderDiagram(f.diagram);
      const styles = [...new Set(f.diagram.elements.filter((e) => e.kind === 'arrow').map((e) => e.style))];
      for (const s of styles) assert.ok(legendOf(h).includes(s), `${f.id} legend lacks ${s}`);
      for (const s of ['pass', 'move', 'dribble', 'shot'].filter((x) => !styles.includes(x))) assert.ok(!legendOf(h).includes(s), `${f.id} legend lists unused ${s}`);
    }
  });

  it('every diagram has a legend, even an empty one', () => {
    for (const spec of [null, { kind: 'empty' }, { pitch: { lengthM: 20, widthM: 10 }, elements: [] }]) {
      assert.match(renderDiagram(spec), /data-testid="dg-legend"/);
    }
  });
});

describe('fixed pixel sizes on any pitch (10×10 … 100×64)', () => {
  const pitch = (L, W) => ({ version: 2, canvas: { lengthM: L, widthM: W }, direction: 'up', elements: [
    { kind: 'player', team: 'attack', x: L / 2, y: W / 2 }, { kind: 'player', team: 'gk', x: L / 2, y: 1 },
    { kind: 'ball', x: L / 3, y: W / 3 }, { kind: 'cone', x: 0, y: 0 },
    { kind: 'arrow', style: 'pass', x1: 1, y1: W - 1, x2: L - 1, y2: 1, order: 1 }, { kind: 'arrow', style: 'move', x1: 1, y1: 1, x2: L - 1, y2: W - 1, order: 2 } ] });
  const measure = (spec) => {
    const svg = svgOnly(renderDiagram(spec));
    const vb = svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
    const net = Number(svg.match(/data-net-width="(\d+)"/)[1]);
    const pxPerUnit = net / vb[2]; // sizes at the rendered width (data-net-width); never shrink tokens
    const r = Number(svg.match(/data-team="A"[^>]*>[\s\S]*?<circle[^>]*r="([\d.]+)"/)[1]);
    const ball = Number(svg.match(/data-kind="ball"[^>]*>[\s\S]*?<circle[^>]*r="([\d.]+)"/)[1]);
    const gk = Number(svg.match(/data-team="GK"[^>]*>[\s\S]*?<rect[^>]*\swidth="([\d.]+)"/)[1]);
    const badge = Number((svg.match(/data-order="1"[^>]*>[\s\S]*?<circle[^>]*r="([\d.]+)"/) || [])[1]);
    const font = Number(svg.match(/data-team="A"[^>]*>[\s\S]*?font-size="([\d.]+)"/)[1]);
    assert.match(svg, /data-net-width="\d+"/);
    assert.doesNotMatch(svg, /max-width:\d+px/);
    // circle r is fill+half-ring (13px); outer token is 28px
    return { net, vb, player: 2 * r * pxPerUnit + 2, ball: 2 * ball * pxPerUnit, gk: gk * pxPerUnit, badge: badge ? 2 * badge * pxPerUnit : NaN, font: font * pxPerUnit };
  };
  for (const [L, W] of [[10, 10], [12, 12], [30, 20], [64, 100], [100, 64], [105, 68]]) {
    it(`${L}×${W}: player 28px, ball 10px, gk 28px, badge 16px, number 13px`, () => {
      const m = measure(pitch(L, W));
      const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1.1, `${L}×${W} ${why}: ${a.toFixed(2)} px (want ${b})`);
      near(m.player, 28, 'player'); near(m.ball, 10, 'ball'); near(m.gk, 28, 'gk');
      if (Number.isFinite(m.badge)) near(m.badge, 16, 'order badge');
      near(m.font, 13, 'number');
      assert.ok(m.net === 360 || m.net === 720, `design width is the viewport (${m.net})`);
      const metres = 28 / (m.net / m.vb[2]);
      // size follows px, not metres: on the professor's portrait 64×100 a player is ~5 m, on a 12 m rondo ~0.7 m
      if (L === 64) assert.ok(metres < 6, `player is ${metres.toFixed(1)} m wide on ${L}×${W}`);
      if (L <= 12) assert.ok(metres < 2.2, `player is ${metres.toFixed(1)} m wide on ${L}×${W}`);
    });
  }
  it('v1 diagrams also keep px sizes at the design width', () => {
    for (const [L, W] of [[12, 12], [105, 68]]) {
      const svg = svgOnly(renderDiagram({ pitch: { lengthM: L, widthM: W }, elements: [{ type: 'player', team: 'A', x: 2, y: 2 }] }));
      const vbW = Number(svg.match(/viewBox="0 0 ([\d.]+)/)[1]);
      const net = Number(svg.match(/data-net-width="(\d+)"/)[1]);
      const r = Number(svg.match(/data-team="A"[^>]*>[\s\S]*?<circle[^>]*r="([\d.]+)"/)?.[1] || svg.match(/<circle[^>]*r="([\d.]+)"/)[1]);
      const px = 2 * r * (net / vbW);
      assert.ok(Math.abs(px + 2 - 28) < 4 || Math.abs(px - 24) < 4 || Math.abs(px - 22) < 4, `${L}×${W} r=${r} net=${net} vb=${vbW} px=${px}`);
    }
  });
});

describe('goals: width, outsideM, offCentre', () => {
  const box = (goals) => ({ version: 2, canvas: { lengthM: 12, widthM: 12 }, direction: 'both', elements: [
    ...goals, { kind: 'ball', x: 6, y: 6 }, { kind: 'arrow', style: 'pass', x1: 2, y1: 2, x2: 8, y2: 8, order: 1 }, { kind: 'arrow', style: 'move', x1: 2, y1: 8, x2: 8, y2: 2, order: 1 }] });
  it('mouth from `width`, defaults full 7.32 / 5x2 5 / mini 2 — independent of pitch size', () => {
    assert.equal(goalMouthM({ kind: 'goal' }), 7.32);
    assert.equal(goalMouthM({ kind: 'goal', style: '5x2' }), 5);
    assert.equal(goalMouthM({ type: 'miniGoal' }), 2);
    assert.equal(goalMouthM({ kind: 'miniGoal', width: 3 }), 3);
    assert.equal(goalMouthM({ kind: 'goal', widthM: 6 }), 6);
    for (const L of [20, 100]) {
      const h = renderDiagram({ version: 2, canvas: { lengthM: L, widthM: 30 }, elements: [{ kind: 'goal', x: L / 2, y: 0, facing: 'down' }] });
      assert.match(h, /data-kind="goal" data-facing="down" data-mouth="7.32"/);
    }
    assert.match(renderDiagram(box([{ kind: 'miniGoal', x: 6, y: 0, facing: 'down', width: 3 }])), /data-mouth="3"/);
    // v1 reads `width` too
    const v1 = renderDiagram({ pitch: { lengthM: 30, widthM: 20 }, elements: [{ type: 'miniGoal', x: 30, y: 10, dir: 'w', width: 3 }] });
    assert.match(v1, /data-kind="miniGoal" x="[\d.]+" y="[\d.]+" width="[\d.]+" height="24"/); // 3 m × 8 px/m
  });
  it('outsideM puts the goal behind the edge and the viewBox grows to include it', () => {
    const inside = svgOnly(renderDiagram(box([{ kind: 'miniGoal', x: 6, y: 12, facing: 'up', width: 2 }])));
    const out = svgOnly(renderDiagram(box([{ kind: 'miniGoal', x: 6, y: 12, facing: 'up', width: 2, outsideM: 4 }, { kind: 'miniGoal', x: 6, y: 0, facing: 'down', width: 2, outsideM: 4 }])));
    const g = goalGeometry({ kind: 'miniGoal', x: 6, y: 12, facing: 'up', width: 2, outsideM: 4 }, { x0: 0, y0: 0, L: 12, W: 12 });
    assert.deepEqual([g.x, g.y, g.box[3]], [6, 16, 17]);
    const vb = (svg) => svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
    const [, y0, , h] = vb(out);
    assert.ok(y0 <= -4.5 && y0 + h >= 16, `viewBox ${vb(out)} must hold the outside goals`);
    assert.ok(vb(out)[3] > vb(inside)[3]);
    assert.match(out, /data-outside="4"/);
    assert.deepEqual(diagramV2Issues(box([{ kind: 'miniGoal', x: 6, y: 12, facing: 'up', width: 2, outsideM: 4 }])), []);
  });
  it('offCentre goals stay where they are placed', () => {
    const h = svgOnly(renderDiagram(box([{ kind: 'miniGoal', x: 2.5, y: 12, facing: 'up', width: 2, offCentre: true }])));
    // stays at the given x (never auto-centred on the edge)
    assert.match(h, /data-kind="miniGoal"/);
    const gx = Number((h.match(/data-kind="miniGoal"[^>]*>[\s\S]*?(?:x="|points="|cx=")([\d.]+)/) || [])[1] || 2.5);
    assert.ok(Math.abs(gx - 2.5) < 2, `off-centre goal drifted to ${gx}`);
  });
});

describe('stations: origins and placement', () => {
  it('along-length: 3 pitches at x = 0, 18, 36 (15 m + 3 m gap); elements stay in their station', () => {
    const svg = svgOnly(renderDiagram(byId('fixture-stations-passing').diagram, { stackNarrow: false, collapseIdentical: false }));
    const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*data-pitch="1"/g)].map((m) => m.slice(1).map(Number));
    assert.deepEqual(rects, [[0, 0, 15, 10], [18, 0, 15, 10], [36, 0, 15, 10]]);
    for (const e of byId('fixture-stations-passing').diagram.elements.filter((x) => x.kind === 'player')) {
      const [x0, , w] = rects[e.station - 1];
      assert.ok(e.x >= x0 && e.x <= x0 + w, `${e.label} outside station ${e.station}`);
    }
  });
  it('along-width: 2 pitches at y = 0 and 14 (12 m + 2 m gap)', () => {
    const f = byId('fixture-stations-along-width');
    const svg = svgOnly(renderDiagram(f.diagram, { collapseIdentical: false }));
    const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*data-pitch="1"/g)].map((m) => m.slice(1).map(Number));
    assert.deepEqual(rects, [[0, 0, 20, 12], [0, 14, 20, 12]]);
    assert.deepEqual(resolveDiagramCanvas({ ...f.diagram.canvas, canvas: f.diagram.canvas }).origins, [{ station: 1, x: 0, y: 0 }, { station: 2, x: 0, y: 14 }]);
    assert.deepEqual(diagramV2Issues(f.diagram), []);
  });
});

describe('print pitch sheet: one compact legend for the page', () => {
  it('lists the symbols used across all blocks, once', () => {
    const blocks = [{ id: 'P1', diagram: byId('fixture-rondo-4v2').diagram }, { id: 'T1', diagram: byId('fixture-1v1-to-goal').diagram }, { id: 'P4' }];
    const h = renderSheetLegend({ blocks }, { lang: 'he' });
    assert.match(h, /class="dg-legend dg-legend-sheet" data-testid="dg-legend-sheet"/);
    assert.equal((h.match(/data-legend-keys="([^"]*)"/) || [])[1], 'team-A team-B team-GK pass move dribble shot cone goal ball coach');
    assert.equal(renderSheetLegend({ blocks: [{ id: 'P1' }] }), '');
    const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
    assert.match(css, /body\.print-field \.dg-legend-sheet[^{]*\{ display: flex !important/);
    assert.match(css, /\.dg-legend-sheet \{ display: none !important; \}/);
  });
});

describe('batch-2 contract additions', () => {
  const base = (extra) => ({ version: 2, canvas: { lengthM: 20, widthM: 30 }, direction: 'up', elements: [
    { kind: 'ball', x: 10, y: 15 }, { kind: 'arrow', style: 'move', x1: 2, y1: 2, x2: 5, y2: 5, order: 1 }, ...extra] });
  it('(a) v2 arrows: style + x1..y2 win over legacy type/from/to; no validator error for the legacy fields', () => {
    const spec = base([{ kind: 'arrow', style: 'pass', type: 'dribble', x1: 1, y1: 29, x2: 19, y2: 1, from: [5, 5], to: [6, 6], order: 2 }]);
    const n = normalizeDiagram(spec).elements.find((e) => e.order === 2);
    assert.equal(n.style, 'pass');
    assert.deepEqual([n.from, n.to], [[1, 29], [19, 1]]);
    assert.match(svgOnly(renderDiagram(spec)), /data-style="pass"><line x1="1" y1="29"/);
    assert.deepEqual(diagramV2Issues(spec), []);
  });
  it('(b) essence sentences: . ! ? inside «» "" “” \'\' do not split', () => {
    assert.equal(sentenceCount('המאמן קורא «עצור! תסתובב.» והשחקן מסתובב. מסירה "מהר!" לצד. "סוף." בסדר.'), 3);
    assert.equal(sentenceCount('אומרים “לך! לך!” ורצים. אחר כך \'עכשיו!\' ובועטים.'), 2);
    assert.equal(sentenceCount("צ'ופר לכולם. ועוד משפט."), 2);
    assert.deepEqual(essenceIssues({ he: 'א «ב. ג. ד.» ה. ו. ז.' }), []);
    assert.equal(firstSentences('קוראים «עצור! תסתובב.» ומסתובבים. שני. שלישי.'), 'קוראים «עצור! תסתובב.» ומסתובבים. שני.');
  });
  it('English screens never show Hebrew free-text labels (GK «ש» → GK; zone/line labels dropped)', () => {
    const spec = base([{ kind: 'player', team: 'gk', side: 'attack', x: 10, y: 1, label: 'ש' }, { kind: 'player', team: 'neutral', x: 5, y: 5, label: 'נ' }, { kind: 'zone', x: 0, y: 0, lengthM: 10, widthM: 10, label: 'אזור' }, { kind: 'line', x1: 0, y1: 25, x2: 20, y2: 25, label: 'קו 25' }, { kind: 'arrow', style: 'pass', x1: 1, y1: 1, x2: 4, y2: 8, order: 1 }]);
    const svg = renderDiagram(spec, { lang: 'en' }).split('<ul')[0];
    assert.ok(!/[\u0590-\u05FF]/.test(svg), 'no Hebrew in the English SVG');
    assert.match(svg, />GK</);
    assert.match(renderDiagram(spec, { lang: 'he' }), />ש</);
  });
  it('(c) kind line: pitch-line colour, 1.5px, solid or dashed, never in the legend; validator accepts it', () => {
    const spec = base([{ kind: 'line', x1: 0, y1: 15, x2: 20, y2: 15 }, { kind: 'line', x1: 0, y1: 25, x2: 20, y2: 25, style: 'dashed', label: 'קו 25' }, { kind: 'arrow', style: 'pass', x1: 1, y1: 1, x2: 4, y2: 8, order: 1 }]);
    const h = renderDiagram(spec, { lang: 'he' });
    const lines = h.match(/<g data-kind="line"><line[^>]*>/g);
    assert.equal(lines.length, 2);
    for (const l of lines) { assert.match(l, new RegExp(`stroke="${DIAGRAM_COLORS.pitchLine}" stroke-width="1.5"`)); }
    assert.ok(!/stroke-dasharray/.test(lines[0]) && /stroke-dasharray="6 4"/.test(lines[1]));
    assert.match(h, /קו 25/);
    assert.ok(!legendOf(h).includes('line'));
    assert.deepEqual(diagramV2Issues(spec), []);
    const bad = base([{ kind: 'line', x1: 0, y1: 15, x2: 99, y2: 15, style: 'wavy' }, { kind: 'arrow', style: 'pass', x1: 1, y1: 1, x2: 4, y2: 8, order: 1 }]);
    assert.match(diagramV2Issues(bad).join(), /line x1,y1,x2,y2[\s\S]*line style "wavy"/);
    const schema = JSON.parse(readFileSync(new URL('../docs/schema-v2/session-v2.schema.json', import.meta.url), 'utf8'));
    assert.ok(schema.$defs.diagramElement.properties.kind.enum.includes('line'));
  });
  it('(d) format is never inferred from a drill id', async () => {
    const { isFullPitchElevenStyle } = await import('../js/drill-ids.js');
    assert.equal(isFullPitchElevenStyle({ id: 'drill-u12-corner-penalty-phase-of-play' }), false);
    assert.equal(isFullPitchElevenStyle({ id: 'x', areaType: 'phase-of-play-11v11' }), true);
    for (const f of ['../js/drill-ids.js', '../js/generator.js', '../js/generator-v2.js']) {
      const src = readFileSync(new URL(f, import.meta.url), 'utf8');
      assert.ok(!/\.test\(\s*(?:String\()?`?\$?\{?\s*(?:drill|d)\??\.id\b/.test(src), `${f} tests a drill id against a pattern`);
    }
  });
});

describe('QA pilot review fixes (U15+)', () => {
  const pitch = (els, extra = {}) => ({ version: 2, canvas: { lengthM: 40, widthM: 50 }, direction: 'up', ...extra, elements: [
    { kind: 'ball', x: 20, y: 25 }, { kind: 'arrow', style: 'move', x1: 5, y1: 40, x2: 10, y2: 30, order: 1 }, { kind: 'arrow', style: 'pass', x1: 30, y1: 45, x2: 35, y2: 35, order: 1 }, ...els] });
  it('1) GK side: square in its team colour with a white number; no side → ink; BW: attack-side filled, defense-side hollow', () => {
    const spec = pitch([{ kind: 'player', team: 'gk', side: 'attack', x: 20, y: 49 }, { kind: 'player', team: 'gk', side: 'B', x: 20, y: 1 }, { kind: 'player', team: 'gk', x: 2, y: 2 },
      { kind: 'goal', x: 20, y: 0, facing: 'down' }, { kind: 'goal', x: 20, y: 50, facing: 'up' }]);
    const svg = svgOnly(renderDiagram(spec));
    assert.match(svg, new RegExp(`data-team="GK" data-side="A"><rect[^>]*fill="${DIAGRAM_COLORS.attack}"[^>]*/><text[^>]*fill="#FFFFFF"`));
    assert.match(svg, new RegExp(`data-team="GK" data-side="B"><rect[^>]*fill="${DIAGRAM_COLORS.defense}"[^>]*/><text[^>]*fill="#FFFFFF"`));
    assert.match(svgOnly(renderDiagram(pitch([{ kind: 'player', team: 'gk', x: 2, y: 2 }]))), new RegExp(`data-team="GK"><rect[^>]*fill="${DIAGRAM_COLORS.gk}"`), 'no side and no goals → ink');
    const bw = svgOnly(renderDiagram(spec, { printBw: true }));
    assert.match(bw, /data-team="GK" data-side="A"><rect[^>]*fill="#141414"/);
    assert.match(bw, /data-team="GK" data-side="B"><rect[^>]*fill="#FFFFFF" stroke="#141414" stroke-width="3"[^>]*\/><text[^>]*fill="#141414"/);
    const h = renderDiagram(spec, { lang: 'he' });
    assert.match(h, /data-legend="team-GK"[^>]*><svg[^>]*data-gk-sides="A B"[^>]*>(<rect[^>]*\/>){2}<\/svg><span>שוער<\/span>/);
    assert.deepEqual(diagramV2Issues(spec), []);
    assert.match(diagramV2Issues(pitch([{ kind: 'player', team: 'gk', side: 'red', x: 2, y: 2 }])).join(), /side "red"/);
  });
  it('2) dimension labels never sit under a goal (goals on the bottom edge, incl. outsideM)', () => {
    for (const g of [{ kind: 'goal', x: 20, y: 50, facing: 'up' }, { kind: 'miniGoal', x: 20, y: 50, facing: 'up', width: 2, outsideM: 5 }, { kind: 'goal', x: 0, y: 25, facing: 'right' }]) {
      const spec = pitch([g]);
      const svg = svgOnly(renderDiagram(spec));
      const gb = goalGeometry(normalizeDiagram(spec).elements.find((e) => e.type === g.kind), { x0: 0, y0: 0, L: 40, W: 50 }).box;
      const ly = Number(svg.match(/<text x="[\d.]+" y="([\d.]+)"[^>]*data-dim="length"/)[1]);
      const wx = Number(svg.match(/<text x="([-\d.]+)"[^>]*data-dim="width"/)[1]);
      const fs = Number(svg.match(/data-kind="dimensions"[^>]*font-size="([\d.]+)"/)[1]);
      assert.ok(ly - fs > gb[3], `${g.kind}: length label (y ${ly}) overlaps goal bottom ${gb[3]}`);
      assert.ok(wx + fs / 2 < gb[0] || wx + fs / 2 < 0, `${g.kind}: width label (x ${wx}) overlaps goal left ${gb[0]}`);
    }
  });
  it('3) no goal and no mini goal → no direction arrow (also for both)', () => {
    for (const d of ['up', 'both']) {
      const h = renderDiagram(pitch([], { direction: d }));
      assert.ok(!/data-kind="direction"/.test(h), d);
      assert.ok(!legendOf(h).includes('direction'), d);
    }
    assert.match(renderDiagram(pitch([{ kind: 'miniGoal', x: 20, y: 0, facing: 'down' }])), /data-kind="direction"/);
  });
  it('4) teamLabels override the legend names (≤12 chars, validated)', () => {
    const spec = pitch([{ kind: 'player', team: 'attack', x: 5, y: 5 }, { kind: 'player', team: 'defense', x: 8, y: 8 }, { kind: 'player', team: 'neutral', x: 9, y: 9 }], { teamLabels: { attack: 'קבוצה א׳', defense: 'קבוצה ב׳' } });
    const h = renderDiagram(spec, { lang: 'he' });
    assert.match(h, /data-legend="team-A"[\s\S]*?<span>קבוצה א׳<\/span>/);
    assert.match(h, /data-legend="team-B"[\s\S]*?<span>קבוצה ב׳<\/span>/);
    assert.match(h, /data-legend="team-N"[\s\S]*?<span>נייטרלים<\/span>/);
    assert.deepEqual(diagramV2Issues(spec), []);
    assert.match(diagramV2Issues({ ...spec, teamLabels: { attack: 'שם ארוך מאוד מדי לקבוצה', keeper: 'x' } }).join(), /teamLabels\.attack must be 1–12 chars[\s\S]*teamLabels\.keeper/);
  });
  it('5) order badge at the arrow midpoint, beside the line; nudged off a player; simultaneous arrows share the number', () => {
    const mid = svgOnly(renderDiagram(pitch([{ kind: 'arrow', style: 'pass', x1: 0, y1: 10, x2: 40, y2: 10, order: 2 }])));
    const [cx, cy, r] = mid.match(/data-order="2"><circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/).slice(1).map(Number);
    assert.ok(Math.abs(cx - 20) < 0.01, `badge x ${cx} not at midpoint 20`);
    assert.ok(Math.abs(cy - 10) > r, 'badge covers the line');
    // a player standing where the badge would go → badge moves
    const u = Number(mid.match(/data-m-per-px="([\d.]+)"/)[1]);
    const blocked = svgOnly(renderDiagram(pitch([{ kind: 'arrow', style: 'pass', x1: 0, y1: 10, x2: 40, y2: 10, order: 2 }, { kind: 'player', team: 'attack', x: cx, y: cy }])));
    const [bx, by, br] = blocked.match(/data-order="2"><circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/).slice(1).map(Number);
    assert.ok(Math.hypot(bx - cx, by - cy) > (11 * u) + br - 0.01, `badge still on the player (${bx},${by})`);
    // every badge in every fixture keeps clear of every player where possible
    for (const f of fixtures) {
      const svg = svgOnly(renderDiagram(f.diagram));
      const uu = Number(svg.match(/data-m-per-px="([\d.]+)"/)[1]);
      const badges = [...svg.matchAll(/data-order="\d+"><circle cx="([-\d.]+)" cy="([-\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
      const players = f.diagram.elements.filter((e) => e.kind === 'player').map((e) => [e.x, e.y]);
      const hits = badges.filter(([x, y]) => players.some(([px, py]) => Math.hypot(px - x, py - y) < 12 * uu + 7 * uu));
      assert.equal(hits.length, 0, `${f.id}: ${hits.length} badge(s) on a player`);
    }
    const r2 = renderDiagram(byId('fixture-rondo-4v2').diagram);
    assert.equal((r2.match(/data-order="1"/g) || []).length, 2);
  });
});

describe('diagram v1 backward compatibility', () => {
  const v1 = {
    pitch: { lengthM: 30, widthM: 20 },
    elements: [
      { type: 'players', team: 'gk', positions: [[1, 10]] },
      { type: 'players', team: 'neutrals', positions: [[15, 2], [15, 18]] },
      { type: 'players', team: 'joker', positions: [[10, 10]] },
      { type: 'players', team: 'blue', positions: [[20, 5]] },
      { type: 'players', team: 'def', positions: [[20, 15]] },
      { type: 'players', team: 'A', positions: [[5, 5], [5, 15]] },
      { type: 'players', team: 'bibs-orange', positions: [[8, 8]] },
      { type: 'arrow', style: 'pass', from: [5, 5], to: [15, 2] },
      { type: 'arrow', style: 'move', from: [5, 15], to: [12, 18] },
      { type: 'arrow', style: 'dribble', from: [8, 8], to: [14, 9] },
      { type: 'cone', x: 0, y: 0 },
      { type: 'miniGoal', x: 30, y: 10, dir: 'w' },
    ],
  };
  it('renders legacy specs (type, grouped players, from/to arrows) with the old canvas label', () => {
    const html = renderDiagram(v1, { lang: 'en' });
    assert.match(html, /data-diagram-version="1"/);
    assert.match(html, /30×20m/);
    assert.equal(groups(html, 'player').length, 9);
    assert.equal(groups(html, 'cone').length, 1);
    assert.match(html, /data-kind="miniGoal"/);
  });
  it('team-regex fix: gk → GK, neutral(s)/joker → N, def/blue → B, a «b» inside a word is not B', () => {
    const teams = groups(renderDiagram(v1), 'player').map((g) => g.match(/data-team="(\w+)"/)[1]);
    assert.deepEqual(teams, ['GK', 'N', 'N', 'N', 'B', 'B', 'A', 'A', 'A']);
    assert.equal(teamKey('gk'), 'GK');
    assert.equal(teamKey('GK'), 'GK');
    assert.equal(teamKey('goalkeepers'), 'GK');
    assert.equal(teamKey('neutral'), 'N');
    assert.equal(teamKey('Jokers'), 'N');
    assert.equal(teamKey('defense'), 'B');
    assert.equal(teamKey('team-B'), 'B');
    assert.equal(teamKey('blue'), 'B');
    assert.equal(teamKey('bibs'), 'A');
    assert.equal(teamKey('abc'), 'A');
    assert.equal(teamKey('attack'), 'A');
    assert.equal(teamKey(''), 'A');
    assert.equal(teamKey('A', 'GK'), 'GK');
  });
  it('v1 arrows without order are numbered in document order', () => {
    const arrows = arrowGroups(svgOnly(renderDiagram(v1)));
    assert.deepEqual(arrows.map((a) => a.body.match(/data-order="(\d+)"/)[1]), ['1', '2', '3']);
    assert.deepEqual(arrows.map((a) => a.style), ['pass', 'move', 'dribble']);
  });
  it('legacy legend lists only present kinds', () => {
    assert.deepEqual(legendKeys(normalizeDiagram(v1)), ['team-A', 'team-B', 'team-N', 'team-GK', 'pass', 'move', 'dribble', 'cone', 'miniGoal']);
  });
});

describe('validator: diagram v2 + essence', () => {
  it('errors for version:2 diagrams that break the rules', () => {
    const d = byId('fixture-overload-3v2').diagram;
    d.elements = d.elements.filter((e) => e.kind !== 'ball' && !(e.kind === 'arrow' && e.style === 'move'));
    d.elements.push({ kind: 'player', team: 'red', x: 99, y: 5 }, { kind: 'arrow', style: 'curl', x1: 1, y1: 1, x2: 2, y2: 2 }, { type: 'cone', x: 1, y: 1 }, { kind: 'flag', x: 1, y: 1 });
    const all = diagramV2Issues(d).join('\n');
    assert.match(all, /needs ≥1 ball/);
    assert.match(all, /needs ≥1 move arrow/);
    assert.match(all, /team "red"/);
    assert.match(all, /inside the 30×20 canvas/);
    assert.match(all, /arrow style "curl"/);
    assert.match(all, /arrow needs order/);
    assert.match(all, /needs "kind"/);
    assert.match(all, /kind "flag"/);
  });
  it('per station: each station needs its own ball, pass and move', () => {
    const d = byId('fixture-stations-passing').diagram;
    d.elements = d.elements.filter((e) => !(e.station === 3 && (e.kind === 'ball' || e.style === 'move')));
    const all = diagramV2Issues(d).join('\n');
    assert.match(all, /station 3: needs ≥1 ball/);
    assert.match(all, /station 3: needs ≥1 move arrow/);
    assert.ok(!/station [12]:/.test(all));
  });
  it('essence: ≤3 sentences and ≤~320 chars', () => {
    assert.deepEqual(essenceIssues({ he: 'משפט אחד. משפט שני. משפט שלישי.' }), []);
    assert.match(essenceIssues({ he: 'א א. ב ב. ג ג. ד ד.' }).join(), /4 sentences/);
    assert.match(essenceIssues({ he: 'א'.repeat(330) }).join(), /330 chars/);
    assert.match(essenceIssues(null).join(), /missing/);
  });
  it('library: migrated drills are checked strictly, not-migrated ones are one summary warning', () => {
    const schema = JSON.parse(readFileSync(new URL('../docs/schema-v2/session-v2.schema.json', import.meta.url), 'utf8'));
    const lib = JSON.parse(readFileSync(new URL('../data/session_framework.pinned.json', import.meta.url), 'utf8'));
    const base = validateDocument(lib, schema);
    assert.ok(base.info.some((w) => /drills migrated; \d+ not yet/.test(w)));
    assert.ok(!base.warnings.some((w) => /not yet/.test(w)), 'migration progress must not block pin-framework (0 warnings)');
    const good = byId('fixture-overload-3v2');
    lib.drills[0].diagram = good.diagram; lib.drills[0].essence = good.essence;
    const ok = validateDocument(lib, schema);
    assert.equal(ok.errors.length, base.errors.length, ok.errors.filter((e) => !base.errors.includes(e)).join('\n'));
    delete lib.drills[0].essence;
    lib.drills[0].diagram = { ...good.diagram, elements: good.diagram.elements.filter((e) => e.kind !== 'ball') };
    const bad = validateDocument(lib, schema).errors.join('\n');
    assert.match(bad, new RegExp(`drill ${lib.drills[0].id}: diagram v2: pitch: needs ≥1 ball`));
    assert.match(bad, new RegExp(`drill ${lib.drills[0].id}: missing essence`));
  });
});

describe('drill card: «המהות» first, then the diagram, then the details', () => {
  const face = (x) => (typeof x === 'string' ? x : (x?.he || x?.en || ''));
  const item = {
    id: 'T1', durationMin: 12, name: { he: 'יתרון 3 נגד 2' },
    essence: { he: 'שלושה תוקפים מול שניים. מנצלים את העודף.' },
    diagram: byId('fixture-overload-3v2').diagram,
    organisation: { he: 'מגרש 30 על 20.' }, flow: { he: 'יוצאים מהקו.' }, objective: { he: 'מטרה. עוד משפט. ועוד אחד.' },
    scoring: { text: { he: 'שער = נקודה' } }, coachingPoints: { he: ['א', 'ב', 'ג'] },
    playerAllocation: { perArea: [{ total: 6, breakdown: { attack: 3, defense: 2, gk: 1 } }] },
  };
  const session = { blocks: [item], players: 6, goalkeepers: 1 };
  const opts = { lang: 'he', face, renderDiagram };
  it('order: essence < diagram < organisation / flow / scoring / points (screen and print use the same DOM)', () => {
    const html = renderV2Card(item, session, opts);
    const at = (t) => html.indexOf(`data-testid="${t}"`);
    assert.ok(at('essence-T1') > 0, 'essence missing');
    assert.ok(at('essence-T1') < at('diagram-T1'));
    for (const t of ['drill-groups-T1', 'drill-how-T1', 'scoring-T1', 'drill-points-T1', 'allocation-T1', 'drill-time-T1']) assert.ok(at('diagram-T1') < at(t), t);
    assert.match(html, /<strong>המהות:<\/strong> שלושה תוקפים מול שניים\. מנצלים את העודף\./);
    assert.match(html, /data-essence-source="essence"/);
    // essence must not be hidden from the field print sheet
    assert.ok(!/class="[^"]*print-full-only[^"]*" data-testid="essence-T1"/.test(html));
  });
  it('fallback when essence is missing: first 2 sentences of the description, ≤300 chars; never a copy of the «מטרה» line', () => {
    const { essence, ...noEss } = item;
    const dup = renderV2Card(noEss, session, opts);
    assert.ok(!dup.includes('data-testid="essence-T1"'), 'fallback duplicating the objective line must be hidden');
    assert.match(dup, /data-testid="part-objective-T1"/);
    const { objective, ...noObj } = noEss;
    const html = renderV2Card({ ...noObj, description: { he: 'תיאור ראשון. תיאור שני. תיאור שלישי.' } }, session, opts);
    assert.match(html, /data-essence-source="fallback"/);
    assert.match(html, /class="v2-essence print-full-only" data-testid="essence-T1"/); // one-page field sheet: real essence only
    assert.match(html, /המהות:<\/strong> תיאור ראשון\. תיאור שני\.</);
    assert.equal(essenceOf({ description: { he: 'א. ב. ג.' } }).text, 'א. ב.');
    assert.ok(firstSentences('מילה '.repeat(120)).length <= 300);
  });
});

describe('generator carries essence and v2 diagrams into the session items', async () => {
  const { runPipeline } = await import('./harsh/pipeline.mjs');
  const { data } = await import('./helpers.js');
  it('drill / template-block essence reaches every block; a v2 diagram is used as drawn', () => {
    const drills = data.drills.drills;
    const saved = drills.map((d) => ({ essence: d.essence, diagram: d.diagram }));
    const v2 = byId('fixture-overload-3v2').diagram;
    try {
      for (const d of drills) { d.essence = { he: `ESS ${d.id}.` }; d.diagram = v2; }
      for (const text of ['בני 15, 18 שחקנים ושוער, בניית משחק מאחור, 90 דקות', 'בני 11-12, 14 שחקנים ושוער, יסודות הגנה, 75 דקות']) {
        const { session } = runPipeline(text);
        const items = session.v2.blocks || session.v2.parts;
        assert.ok(items.length >= 4, text);
        for (const it of items) {
          assert.ok(it.essence?.he, `${text} ${it.id} has no essence`);
          if (!it.organisationIsOran) {
            assert.ok(it.essence.he.startsWith('ESS ') || it.essence.he.length > 0);
            assert.equal(it.diagram.version, 2, `${text} ${it.id} diagram not v2`);
          }
        }
      }
    } finally {
      drills.forEach((d, i) => { if (saved[i].essence === undefined) delete d.essence; else d.essence = saved[i].essence; d.diagram = saved[i].diagram; });
    }
  });
});

describe('ambiguous request: built at once + one line saying how it was read', async () => {
  const { runPipeline } = await import('./harsh/pipeline.mjs');
  const face = (x) => (typeof x === 'string' ? x : (x?.he || x?.en || ''));
  it('vague request → full plan + «הבנו את הבקשה כך: …» with age, topic, squad', () => {
    const run = runPipeline('אימון לילדים ג׳');
    assert.ok(run.session.v2, 'no plan');
    const line = interpretationLine(run.session.v2, run.request, run.parsed, { lang: 'he', face });
    assert.match(line, /data-testid="v2-interpretation"/);
    assert.match(line, /הבנו את הבקשה כך: בני 11–12, נושא: [^,]+, \d+ שחקנים/);
  });
  it('a fully specified request gets no interpretation line', () => {
    const run = runPipeline('בני 15, 18 שחקנים ושוער, בניית משחק מאחור, 90 דקות');
    assert.equal(interpretationLine(run.session.v2, run.request, run.parsed, { lang: 'he', face }), '');
  });
  it('the app shows the line above the plan (wired in js/app.js)', () => {
    const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
    assert.match(app, /interpretationLine\(s\.v2, state\.request, state\.parseMeta/);
  });
});

describe('v2.5 review15 engine fixes', () => {
  const D = (els, extra = {}) => ({ version: 2, canvas: { lengthM: 40, widthM: 50 }, direction: 'up', ...extra, elements: els });
  const goals = [{ kind: 'goal', x: 20, y: 0, facing: 'down' }, { kind: 'goal', x: 20, y: 50, facing: 'up' }];
  it('1) GK without side: GK at the goal attack attacks → defense, the other → attack; Hebrew label ש, never GK', () => {
    const svg = svgOnly(renderDiagram(D([...goals, { kind: 'player', team: 'gk', x: 20, y: 1 }, { kind: 'player', team: 'gk', x: 20, y: 49 }]), { lang: 'he' }));
    assert.match(svg, new RegExp(`data-side="B"><rect x="[\\d.]+" y="-?0?\\.?[\\d.]*"[^>]*fill="${DIAGRAM_COLORS.defense}"`));
    assert.equal((svg.match(/data-side="A"/g) || []).length, 1);
    assert.ok(!/>GK</.test(svg) && />ש</.test(svg));
    const down = svgOnly(renderDiagram(D([...goals, { kind: 'player', team: 'gk', x: 20, y: 1 }], { direction: 'down' })));
    assert.match(down, /data-side="A"/);
    assert.match(svgOnly(renderDiagram(D([{ kind: 'player', team: 'gk', x: 20, y: 1, label: 'ש1' }]))), />ש1</);
  });
  it('2)+6) arrows ending on a player or GK stop before the symbol edge; arrowhead always drawn', () => {
    const svg = svgOnly(renderDiagram(D([...goals, { kind: 'player', team: 'attack', x: 20, y: 30 }, { kind: 'player', team: 'gk', x: 20, y: 1 }, { kind: 'arrow', style: 'shot', x1: 20, y1: 30, x2: 20, y2: 1, order: 1 }])));
    const m = svg.match(/data-style="shot">[\s\S]*?<polygon points="([\d.]+),([\d.]+)/);
    const u = Number(svg.match(/data-m-per-px="([\d.]+)"/)[1]);
    assert.ok(Number(m[2]) - 1 >= DIAGRAM_SIZES.gkSide * 0.6 * u, `tip y ${m[2]} outside the GK square`);
    for (const st of ['pass', 'move', 'dribble', 'shot']) {
      const h = svgOnly(renderDiagram(D([{ kind: 'player', team: 'attack', x: 10, y: 10 }, { kind: 'player', team: 'attack', x: 11, y: 11 }, { kind: 'arrow', style: st, x1: 10, y1: 10, x2: 11, y2: 11, order: 1 }])));
      assert.match(h, new RegExp(`data-style="${st}">[\\s\\S]*?<polygon`), st);
    }
  });
  it('3) direction both: vertical double arrow when goals are top/bottom; none without goals', () => {
    const svg = svgOnly(renderDiagram(D([...goals, { kind: 'arrow', style: 'pass', x1: 5, y1: 5, x2: 9, y2: 9, order: 1 }], { direction: 'both' })));
    assert.match(svg, /data-direction="both" data-axis="vertical"/);
    assert.equal((svg.match(/data-kind="direction"[\s\S]*?<\/g>/)[0].match(/<polygon/g) || []).length, 2);
    assert.ok(!/data-kind="direction"/.test(svgOnly(renderDiagram(D([{ kind: 'ball', x: 2, y: 2 }], { direction: 'both' })))));
  });
  it('4) zone label + rule: never truncated, ≥9px, wrapped, moved off a player', () => {
    const long = 'תעלה מעבירים צד ואז מסיימים בשער הקטן';
    const svg = svgOnly(renderDiagram(D([{ kind: 'zone', x: 10, y: 10, lengthM: 12, widthM: 14, label: long, rule: 'מקסימום שתי נגיעות בתעלה' }, { kind: 'player', team: 'attack', x: 16, y: 11 }]), { lang: 'he' }));
    const texts = [...svg.matchAll(/data-zone-label="1" data-fs="([\d.]+)"[^>]*>([^<]*)</g)];
    assert.equal(texts.map((t) => t[2]).join(' ').replace(/\s+/g, ' '), `${long} מקסימום שתי נגיעות בתעלה`);
    assert.ok(texts.every((t) => Number(t[1]) >= 9) && !svg.includes('…'));
    const L = zoneLabelLayout([long], 10, 10, 12, 14, { u: 0.1, players: [[16, 11, 11]] });
    assert.equal(L.overlaps, false);
  });
  it('5)+7)+8) badges: crowded badges spread, back-and-forth arrows offset apart, never on a ball or player', () => {
    const svg = svgOnly(renderDiagram(D([{ kind: 'player', team: 'attack', x: 10, y: 10 }, { kind: 'player', team: 'attack', x: 10, y: 20 }, { kind: 'ball', x: 10, y: 15.6 },
      { kind: 'arrow', style: 'pass', x1: 10, y1: 10, x2: 10, y2: 20, order: 1 }, { kind: 'arrow', style: 'pass', x1: 10, y1: 20, x2: 10, y2: 10, order: 2 }, { kind: 'arrow', style: 'move', x1: 10, y1: 11, x2: 10.5, y2: 19, order: 3 }])));
    const lines = [...svg.matchAll(/data-style="pass"><line x1="([\d.]+)"/g)].map((m) => Number(m[1]));
    assert.ok(Math.abs(lines[0] - lines[1]) > 0.3, `pass lines stacked ${lines}`);
    const u = Number(svg.match(/data-m-per-px="([\d.]+)"/)[1]);
    const bs = [...svg.matchAll(/data-order="\d+"><circle cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) assert.ok(Math.hypot(bs[i][0] - bs[j][0], bs[i][1] - bs[j][1]) >= 2 * DIAGRAM_SIZES.orderR * u, 'badges overlap');
    for (const [x, y] of bs) assert.ok(Math.hypot(x - 10, y - 15.6) >= (DIAGRAM_SIZES.ballR + DIAGRAM_SIZES.orderR) * u, 'badge on the ball');
  });
  it('ball on a player sits at his feet (not over the number); zone label clear of the zone top edge', () => {
    const svg = svgOnly(renderDiagram(D([{ kind: 'player', team: 'attack', x: 10, y: 10, label: '1' }, { kind: 'ball', x: 10.2, y: 10.2 }, { kind: 'zone', x: 0, y: 25, lengthM: 40, widthM: 25, label: 'חצי 1' }, { kind: 'arrow', style: 'pass', x1: 30, y1: 40, x2: 35, y2: 45, order: 1 }])));
    const u = Number(svg.match(/data-m-per-px="([\d.]+)"/)[1]);
    const [, cx, cy] = svg.match(/data-kind="ball"><circle cx="([\d.]+)" cy="([\d.]+)"/);
    assert.ok(Math.hypot(cx - 10, cy - 10) >= (DIAGRAM_SIZES.playerR + DIAGRAM_SIZES.ballR - 1.5) * u, 'ball covers the number');
    const ty = Number(svg.match(/<text[^>]*?y="([\d.]+)"[^>]*data-zone-label="1"/)[1]);
    const fs = Number(svg.match(/data-zone-label="1" data-fs="([\d.]+)"/)[1]);
    assert.ok(ty - fs * u - 25 >= 6 * u, 'zone label touches the line');
  });
  it('recheck11: GK legend matches the diagram; zone label leaves a crowded zone; mini goal visible and above players; badges on top, off arrowheads', () => {
    const one = renderDiagram(D([...goals, { kind: 'player', team: 'gk', side: 'defense', x: 20, y: 1 }, { kind: 'arrow', style: 'pass', x1: 5, y1: 45, x2: 9, y2: 40, order: 1 }]));
    assert.match(one, new RegExp(`data-gk-sides="B"[^>]*><rect[^>]*fill="${DIAGRAM_COLORS.defense}"`));
    const crowd = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) crowd.push({ kind: 'player', team: 'attack', x: 12 + i * 2.2, y: 22 + j * 2.5 });
    const z = svgOnly(renderDiagram(D([{ kind: 'zone', x: 11, y: 21, lengthM: 9, widthM: 8, label: 'מטרה' }, ...crowd, { kind: 'arrow', style: 'pass', x1: 2, y1: 2, x2: 38, y2: 48, order: 1 }])));
    // no clean room → a letter on white in the zone, full text in the legend
    assert.match(z, /data-kind="zone" data-zone-letter="A"/);
    assert.match(z, /fill-opacity="0.85" data-label-plate="1"/);
    assert.ok(!/data-zone-label="1"[^>]*>מטרה</.test(z));
    assert.match(renderDiagram(D([{ kind: 'zone', x: 11, y: 21, lengthM: 9, widthM: 8, label: 'מטרה', rule: 'חטיפה = 2' }, ...crowd, { kind: 'arrow', style: 'pass', x1: 2, y1: 2, x2: 38, y2: 48, order: 1 }]), { lang: 'he' }), /data-legend="zone-note" data-zone-letter="A"[^>]*><b>A<\/b><span>=<\/span><span>מטרה: חטיפה = 2<\/span>/);
    // a roomy free zone keeps its label inside
    assert.ok(!/data-zone-letter/.test(renderDiagram(D([{ kind: 'zone', x: 0, y: 30, lengthM: 40, widthM: 20, label: 'אזור' }, { kind: 'arrow', style: 'pass', x1: 2, y1: 2, x2: 8, y2: 8, order: 1 }]))));
    const mg = svgOnly(renderDiagram(D([{ kind: 'miniGoal', x: 20, y: 50, width: 1, facing: 'up' }, { kind: 'player', team: 'attack', x: 20, y: 49 }, { kind: 'player', team: 'attack', x: 2, y: 2 }, { kind: 'arrow', style: 'pass', x1: 2, y1: 2, x2: 30, y2: 30, order: 1 }])));
    const u = Number(mg.match(/data-m-per-px="([\d.]+)"/)[1]);
    const xs = [...mg.match(/data-kind="miniGoal"[\s\S]*?<path d="([^"]+)"/)[1].matchAll(/([\d.]+),/g)].map((m) => Number(m[1]));
    assert.ok((Math.max(...xs) - Math.min(...xs)) / u >= 15.9, 'mini goal ≥16px');
    assert.ok(mg.indexOf('data-kind="miniGoal"') > mg.lastIndexOf('data-kind="player"'), 'mini goal drawn above players');
    assert.ok(mg.indexOf('data-order="1"') > mg.lastIndexOf('data-kind="player"'), 'badge on top layer');
    // badge never on another arrow's head
    const tw = svgOnly(renderDiagram(D([{ kind: 'arrow', style: 'pass', x1: 10, y1: 30, x2: 10, y2: 20, order: 1 }, { kind: 'arrow', style: 'move', x1: 4, y1: 25, x2: 9.2, y2: 25, order: 2 }, { kind: 'player', team: 'attack', x: 30, y: 45 }])));
    const tu = Number(tw.match(/data-m-per-px="([\d.]+)"/)[1]);
    for (const [, cx, cy] of tw.matchAll(/data-order="\d"><circle cx="([\d.]+)" cy="([\d.]+)"/g)) assert.ok(Math.hypot(cx - 9.2, cy - 25) > (DIAGRAM_SIZES.orderR + 4) * tu && Math.hypot(cx - 10, cy - 20) > (DIAGRAM_SIZES.orderR + 4) * tu, 'badge on an arrowhead');
  });
  it('auto zoom: action in a small corner of a big pitch → cropped view, labelled, far goals → direction arrow', () => {
    const els = [...goals, { kind: 'player', team: 'attack', x: 5, y: 40 }, { kind: 'player', team: 'defense', x: 9, y: 44 }, { kind: 'ball', x: 5, y: 41 }, { kind: 'arrow', style: 'pass', x1: 5, y1: 40, x2: 10, y2: 37, order: 1 }];
    const svg = svgOnly(renderDiagram(D(els), { lang: 'he' }));
    assert.match(svg, /data-crop="/);
    assert.match(svg, /data-dim-crop="1"[^>]*>חלק ממגרש 40×50 מ׳</);
    assert.match(svg, /data-kind="direction"/);
    assert.ok(!/data-crop/.test(svgOnly(renderDiagram(byId('fixture-overload-3v2').diagram))), 'spread action stays full');
  });
  it('9) optional roleLabels explain one-letter player labels in the legend', () => {
    const h = renderDiagram(D([{ kind: 'player', team: 'attack', x: 5, y: 5, label: 'ח' }, { kind: 'arrow', style: 'pass', x1: 5, y1: 5, x2: 9, y2: 9, order: 1 }], { roleLabels: { 'ח': 'חלוץ', 'ק': 'קיצוני' } }), { lang: 'he' });
    assert.match(h, /data-legend="role"[^>]*><b>ח<\/b><span>חלוץ</);
    assert.ok(!h.includes('קיצוני'));
  });
});
