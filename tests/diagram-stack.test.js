import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderDiagram, stationsInARow, stationRows, stackStationsVertically, resolveDiagramCanvas } from '../js/diagram.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const drills = JSON.parse(readFileSync(join(root, 'data/drills.json'), 'utf8')).drills;
const byId = Object.fromEntries(drills.map((d) => [d.id, d]));

test('stationsInARow: Oran 3v2→4v3 is 3 in a row even with a slightly inset third pitch', () => {
  const d = byId['drill-oran-t1-3v2-to-4v3'];
  assert.ok(d, 'shown set includes drill-oran-t1-3v2-to-4v3');
  assert.equal(stationsInARow(d.diagram), 3);
});

test('stationsInARow: 4v3 kick-or-pass is 3 in a row', () => {
  const d = byId['drill-u9-fin-t1-4v3-choose-finish'];
  assert.ok(d, 'shown set includes drill-u9-fin-t1-4v3-choose-finish');
  assert.equal(stationsInARow(d.diagram), 3);
});

test('stationsInARow: 5-lane and 6-square grids have a row of 3', () => {
  assert.equal(stationsInARow(byId['drill-u9-ip-t1-1v1-channels'].diagram), 3);
  assert.equal(stationsInARow(byId['drill-u15-cond-prac-1v1-shield-and-turn'].diagram), 3);
  assert.equal(stationRows(byId['drill-u15-cond-prac-1v1-shield-and-turn'].diagram).length, 2);
});

test('stationsInARow: a two-pitch diagram stays at 2 (no stack trigger)', () => {
  const two = drills.find((d) => stationsInARow(d.diagram) === 2);
  assert.ok(two, 'library has a 2-in-a-row drill');
  const stacked = stackStationsVertically(two.diagram);
  assert.equal(stacked, two.diagram);
  assert.equal(stationsInARow(two.diagram), 2);
});

test('stackStationsVertically: a 3-in-a-row of long pitches becomes a column, source untouched', () => {
  const src = byId['drill-oran-t1-3v2-to-4v3'].diagram;
  const before = JSON.stringify(src);
  const out = stackStationsVertically(src);
  assert.equal(JSON.stringify(src), before, 'source diagram is not mutated');
  assert.ok(out !== src);
  assert.equal(out.canvas.stationCount, 3);
  assert.equal(stationsInARow(out), 1);
  assert.equal(out.canvas.layout, 'along-width');
  assert.equal(out.canvas.lengthM, 40, 'column width is the widest station (40m, not 118m)');
  assert.ok(out.canvas.widthM > 80, `column height should exceed one row, got ${out.canvas.widthM}`);
  const xs = out.canvas.stationOrigins.map((o) => o.x);
  const ys = out.canvas.stationOrigins.map((o) => o.y);
  assert.ok(xs.every((x) => x === 0), 'all stations share x=0');
  assert.ok(ys[0] < ys[1] && ys[1] < ys[2], 'stations are stacked in y');
  const st3 = (src.elements || []).filter((e) => e.station === 3 && Number.isFinite(e.x));
  const st3out = (out.elements || []).filter((e) => e.station === 3 && Number.isFinite(e.x));
  if (st3.length && st3out.length) {
    assert.notEqual(st3[0].y, st3out[0].y, 'station-3 elements move in y');
  }
});

test('stackStationsVertically: a 3×2 grid of small squares becomes 2×3, not a skinny 1×6 column', () => {
  const src = byId['drill-u15-cond-prac-1v1-shield-and-turn'].diagram;
  const out = stackStationsVertically(src);
  assert.equal(stationsInARow(out), 2);
  assert.equal(stationRows(out).length, 3);
  assert.ok(out.canvas.lengthM < 30, `two-up width should be about two 10m squares, got ${out.canvas.lengthM}`);
  assert.ok(out.canvas.widthM < 50, `three rows should stay well under a 6-square column, got ${out.canvas.widthM}`);
});

test('renderDiagram: signature collapse stacks remaining pitches; stackNarrow still applies when collapse is off', () => {
  const src = byId['drill-oran-t1-3v2-to-4v3'].diagram;
  const def = renderDiagram(src, { lang: 'he' });
  const explicit = renderDiagram(src, { lang: 'he', stackNarrow: true });
  const stripId = (h) => String(h).replace(/data-diagram-id="[^"]+"/g, '');
  assert.equal(stripId(def), stripId(explicit), 'default matches stackNarrow: true');
  const off = renderDiagram(src, { lang: 'he', collapseIdentical: false, stackNarrow: false });
  const stacked = renderDiagram(src, { lang: 'he', collapseIdentical: false, stackNarrow: true });
  const viewBox = (html) => {
    const m = String(html).match(/viewBox="([^"]+)"/);
    return m ? m[1].split(/\s+/).map(Number) : null;
  };
  const wide = viewBox(off);
  const tall = viewBox(stacked);
  const collapsed = viewBox(def);
  assert.ok(wide && tall && collapsed);
  assert.ok(wide[2] > wide[3], `uncollapsed along-length viewBox should be wider than tall, got ${wide}`);
  assert.ok(tall[3] > tall[2], `stackNarrow column should be taller than wide, got ${tall}`);
  assert.ok(collapsed[3] > collapsed[2], 'collapsed representatives sit one per row');
  assert.notEqual(off, stacked);
});
