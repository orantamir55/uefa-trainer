// v2.16: distinct areas get stacked full-width diagrams (A, B, C); >4 step numbers become a list.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderDiagram, splitDistinctAreaSpecs, collapseIdenticalStations, uniqueArrowOrders } from '../js/diagram.js';

const drills = JSON.parse(readFileSync(new URL('../data/drills.json', import.meta.url), 'utf8')).drills;
const drill = drills.find((d) => d.id === 'drill-u14-wide-act-4v4-width');

describe('multi-area diagrams (v2.16)', () => {
  it('splits the 64m 5m-corridor drill into distinct full-width areas A and B', () => {
    assert.ok(drill);
    const collapsed = collapseIdenticalStations(drill.diagram);
    const areas = splitDistinctAreaSpecs(collapsed);
    assert.ok(areas.length >= 2, `expected ≥2 distinct areas, got ${areas.length}`);
    assert.deepEqual(areas.map((a) => a.letter), areas.map((a, i) => 'ABCDEFGH'[i]));
    const html = renderDiagram(drill.diagram, { lang: 'he', widthPx: 360, drillId: drill.id });
    assert.match(html, /data-testid="diagram-area-heading-A">A</);
    assert.match(html, /data-testid="diagram-area-heading-B">B</);
    assert.equal((html.match(/class="diagram-area"/g) || []).length, areas.length);
    assert.ok((html.match(/svg data-diagram-id=/g) || []).length >= areas.length);
    const en = renderDiagram(drill.diagram, { lang: 'en', widthPx: 360, drillId: drill.id });
    assert.match(en, /data-testid="diagram-area-heading-A">A</);
  });

  it('moves more than 4 step numbers to a list and keeps compact numbers on the arrows', () => {
    const html = renderDiagram(drill.diagram, { lang: 'he', widthPx: 360, drillId: drill.id });
    const collapsed = collapseIdenticalStations(drill.diagram);
    const areas = splitDistinctAreaSpecs(collapsed);
    const main = areas[0].spec;
    assert.ok(uniqueArrowOrders(main).length > 4);
    assert.match(html, /data-testid="diagram-steps"/);
    assert.match(html, /השלבים/);
    assert.match(html, /data-testid="diagram-step-1"/);
    assert.match(html, /data-compact="1"/);
    const en = renderDiagram(drill.diagram, { lang: 'en', widthPx: 360, drillId: drill.id });
    assert.match(en, />Steps</);
  });
});
