import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncV2Diagram, countStations, wantFromBreakdown, mismatchNote } from '../js/diagram-sync.js';
import { sessionMismatches } from '../scripts/lint-counts.mjs';
import { renderV2Card } from '../js/render-v2.js';
import { renderDiagram } from '../js/diagram.js';
const renderBlockV2 = (extra) => renderV2Card({ id: 'P1', durationMin: 10, name: { he: 'משחק' }, playerAllocation: { perArea: [] }, ...extra }, { blocks: [], players: 8, goalkeepers: 0 }, { lang: 'he', face: (x) => x, renderDiagram, readOnly: true });

const P = (team, x, y, label) => ({ kind: 'player', team, x, y, label: label == null ? undefined : String(label), station: 1 });
const base = () => ({
  version: 2, canvas: { lengthM: 40, widthM: 30 }, direction: 'right',
  elements: [
    { kind: 'zone', x: 0, y: 0, length: 40, width: 30, station: 1 },
    P('attack', 10, 8, 1), P('attack', 10, 15, 2), P('attack', 10, 22, 3), P('attack', 18, 15, 4),
    P('defense', 26, 10, 1), P('defense', 26, 20, 2), P('defense', 32, 15, 3), P('defense', 22, 25, 4),
    { kind: 'goal', x: 40, y: 15, facing: 'left', station: 1 },
    { kind: 'ball', x: 11, y: 9, station: 1 },
    { kind: 'arrow', style: 'pass', x1: 10, y1: 8, x2: 18, y2: 15, order: 1, station: 1 }, // 1 → 4
  ],
});
const area = (attack, defense, neutrals = 0, gk = 0, extra = {}) => [{ players: attack + defense + neutrals + gk, breakdown: { attack, defense, neutrals, gk, ...extra } }];
const players = (d, team) => d.elements.filter((e) => e.kind === 'player' && e.team === team);

test('sync works on a copy: the library diagram is never changed', () => {
  const lib = base(); const before = JSON.stringify(lib);
  syncV2Diagram(lib, area(5, 3));
  assert.equal(JSON.stringify(lib), before);
});
test('removing: highest label first, never a player who starts or ends an arrow', () => {
  const { diagram, synced } = syncV2Diagram(base(), area(2, 3));
  assert.ok(synced);
  assert.deepEqual(players(diagram, 'attack').map((p) => p.label).sort(), ['1', '4']); // 1 and 4 hold the pass
  assert.deepEqual(players(diagram, 'defense').map((p) => p.label).sort(), ['1', '2', '3']);
  assert.equal(diagram.elements.filter((e) => e.kind === 'arrow').length, 1);
});
test('removing a player tied to an arrow only when nobody else is left: his arrow goes, the ball follows', () => {
  const { diagram } = syncV2Diagram(base(), area(1, 4));
  assert.equal(players(diagram, 'attack').length, 1);
  assert.equal(diagram.elements.filter((e) => e.kind === 'arrow').length, 0);
});
test('adding: next labels, inside the pitch, clear of every other player', () => {
  const { diagram, synced } = syncV2Diagram(base(), area(6, 5));
  assert.ok(synced);
  assert.deepEqual(players(diagram, 'attack').map((p) => p.label), ['1', '2', '3', '4', '5', '6']);
  assert.deepEqual(players(diagram, 'defense').map((p) => p.label), ['1', '2', '3', '4', '5']);
  const all = diagram.elements.filter((e) => e.kind === 'player');
  for (const p of all) {
    assert.ok(p.x > 0 && p.x < 40 && p.y > 0 && p.y < 30, `${p.team}${p.label} inside`);
    for (const q of all) if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 1.5, `${p.team}${p.label} vs ${q.team}${q.label}`);
  }
});
test('neutrals, target players and goalkeepers are synced too; a new goalkeeper goes to a goal', () => {
  const { diagram } = syncV2Diagram(base(), area(4, 4, 1, 1, { targetPlayer: 1 }));
  assert.equal(players(diagram, 'neutral').length, 2); // 1 neutral + 1 target player
  const [gk] = players(diagram, 'gk');
  assert.ok(gk && gk.x > 36 && Math.abs(gk.y - 15) < 1);
  const [c] = countStations(diagram);
  assert.deepEqual({ A: c.A, B: c.B, N: c.N, GK: c.GK }, wantFromBreakdown(area(4, 4, 1, 1, { targetPlayer: 1 })[0].breakdown));
});
test('stations: each station follows its own area', () => {
  const d = base();
  d.canvas = { lengthM: 84, widthM: 30, stationCount: 2, stationSizeM: { lengthM: 40, widthM: 30 }, gapM: 4 };
  for (const e of base().elements) d.elements.push({ ...e, station: 2, x: e.x + 44, ...(e.x1 != null ? { x1: e.x1 + 44, x2: e.x2 + 44 } : {}) });
  const areas = [{ breakdown: { attack: 5, defense: 4 } }, { breakdown: { attack: 4, defense: 3 } }];
  const { diagram, synced } = syncV2Diagram(d, areas);
  assert.ok(synced);
  const st = countStations(diagram);
  assert.deepEqual(st.map((s) => [s.A, s.B]), [[5, 4], [4, 3]]);
  assert.ok(diagram.elements.filter((e) => e.kind === 'player' && e.station === 2).every((p) => p.x >= 44));
});
test('a gap above 50% of the base keeps the diagram and returns the exact note', () => {
  const r = syncV2Diagram(base(), area(9, 8));
  assert.equal(r.synced, false);
  assert.equal(r.note.he, 'התרשים מציג 4 נגד 4. אצלכם: 9 נגד 8.');
  assert.deepEqual(r.note, mismatchNote({ A: 4, B: 4, N: 0, GK: 0 }, { A: 9, B: 8, N: 0, GK: 0 }));
  assert.equal(r.diagram.elements.filter((e) => e.kind === 'player').length, 8);
});
test('the note is printed under the diagram', () => {
  const html = renderBlockV2({ diagram: base(), diagramNote: { he: 'התרשים מציג 4 נגד 4. אצלכם: 9 נגד 8.', en: 'x' } });
  assert.match(html, /data-testid="diagram-note-[^"]+">התרשים מציג 4 נגד 4\. אצלכם: 9 נגד 8\.</);
});
test('every generated block: diagram counts = organisation (or the exact note), whole squad placed — lint:counts sample', async () => {
  const r = await sessionMismatches({ sample: 120 });
  assert.ok(r.built > 40 && r.blocks > 200, `built ${r.built}`);
  assert.deepEqual(r.rows.map((x) => `${x.id} · ${x.field}: ${x.written} ≠ ${x.shown}`), []);
});
