import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { data } from './helpers.js';
import {
  derivePhasesFromOrders212, filterDiagramByOrders212, normalizePhases212,
  phasesIssues212, renderDiagramPhases212, resolvePhases212, getDiagramPhasesOverlay,
} from '../js/diagram-phases.js';
import { renderDiagram } from '../js/diagram.js';
import { diagramV2Issues } from '../scripts/validate-schema-v2.mjs';
import { lintDiagramPhases } from '../scripts/lint-diagram-phases.mjs';

const COUNTER = 'drill-u17-tda-main-8v7-counter';
const CONVERTED = [
  'drill-u17-tda-main-8v7-counter',
  'drill-u17-sp-prac-7v6-att-corner',
  'drill-u15-ssg-prac-8v8',
  'drill-u9-rondo-p1-4v2-break',
  'drill-u14-fin-act-4v3-cross',
  'drill-u9-oop-p3-7v7-compact-game',
  'drill-u9-fin-p4-3v2-close',
  'drill-u11-protect-t3-4v4-plus-1gk-protect-goal-goalkeeper',
  'drill-u11-ip-p1-3v3-plus-1-tempo',
  'drill-u13-tec-act-4v4-turn',
  'drill-u15-cond-prac-1v1-shield-and-turn',
  'drill-u14-oop-11v11-high-press',
  'drill-senior-mdp1-prac-6v6-circulate',
  'drill-u17-tad-prac-6v6-rest-defence',
  'drill-u17-pos-prac-central-midfielder-receive-and-switch',
];

const drill = (id) => (data.drills.drills || data.drills).find((d) => d.id === id);

describe('diagram phases (v2.12)', () => {
  it('derives 4 cumulative phases from the counter drill arrow orders (run 2, pass 3)', () => {
    const d = drill(COUNTER);
    const phases = derivePhasesFromOrders212(d.diagram.elements);
    assert.equal(phases.length, 4);
    assert.deepEqual(phases.map((p) => p.orders), [[1], [1, 2], [1, 2, 3], [1, 2, 3, 4]]);
    assert.equal(phases[1].label.he, 'שלב 2');
    assert.equal(phases[1].label.en, 'Phase 2');
    const arrows = d.diagram.elements.filter((e) => e.kind === 'arrow');
    assert.ok(arrows.some((a) => a.order === 2 && a.style === 'move'));
    assert.ok(arrows.some((a) => a.order === 3 && a.style === 'pass'));
  });

  it('phase 2 of the counter keeps the receiver run and hides later arrows', () => {
    const d = drill(COUNTER);
    const phase2 = filterDiagramByOrders212(d.diagram, [1, 2]);
    const orders = phase2.elements.filter((e) => e.kind === 'arrow').map((e) => e.order).sort((a, b) => a - b);
    assert.deepEqual(orders, [1, 2]);
    assert.equal(phase2.elements.filter((e) => e.kind === 'player').length, d.diagram.elements.filter((e) => e.kind === 'player').length);
    const all = filterDiagramByOrders212(d.diagram, [1, 2, 3, 4]);
    assert.equal(all.elements.length, d.diagram.elements.length);
  });

  it('a drill without phases renders the same as v2.11 (no tabs)', () => {
    const d = (data.drills.drills || data.drills).find((x) => x.diagram?.version === 2 && !CONVERTED.includes(x.id));
    assert.ok(d, 'need a shown drill without an overlay');
    assert.equal(resolvePhases212(d.diagram, d.id), null);
    const stripId = (html) => html.replace(/data-diagram-id="dg\d+"/g, 'data-diagram-id="dg"');
    const plain = renderDiagram(d.diagram, { lang: 'he', widthPx: 360 });
    const wrapped = renderDiagramPhases212(d.diagram, { lang: 'he', widthPx: 360, drillId: d.id }, renderDiagram);
    assert.equal(stripId(wrapped), stripId(plain));
    assert.ok(!wrapped.includes('diagram-phase-tabs'));
    assert.ok(plain.includes('data-testid="diagram-svg"'));
  });

  it('overlay tabs use שלב N / Phase N and wrap the converted drills', () => {
    const overlay = getDiagramPhasesOverlay();
    assert.deepEqual(Object.keys(overlay).sort(), [...CONVERTED].sort());
    for (const id of CONVERTED) {
      const d = drill(id);
      const htmlHe = renderDiagramPhases212(d.diagram, { lang: 'he', widthPx: 360, drillId: id }, renderDiagram);
      const htmlEn = renderDiagramPhases212(d.diagram, { lang: 'en', widthPx: 360, drillId: id }, renderDiagram);
      const n = overlay[id].phases.length;
      assert.ok(n >= 2 && n <= 4, id);
      assert.ok(htmlHe.includes('role="tablist"') && htmlHe.includes('שלב 1'));
      assert.ok(htmlEn.includes('Phase 1') && !/[\u0590-\u05FF]/.test(htmlEn.match(/role="tab"[^>]*>Phase 1/)?.[0] || 'Phase 1'));
      assert.equal((htmlHe.match(/data-testid="diagram-phase-tab-/g) || []).length, n);
      assert.equal((htmlHe.match(/data-testid="diagram-phase-print-/g) || []).length, n);
    }
  });

  it('schema: optional phases validate; 1 item or unknown orders fail', () => {
    const d = drill(COUNTER);
    assert.deepEqual(diagramV2Issues({ ...d.diagram }), []);
    assert.deepEqual(diagramV2Issues({ ...d.diagram, phases: derivePhasesFromOrders212(d.diagram.elements) }), []);
    assert.ok(diagramV2Issues({ ...d.diagram, phases: [{ label: { he: 'שלב 1', en: 'Phase 1' }, orders: [1] }] }).some((m) => /2–4/.test(m)));
    assert.ok(phasesIssues212([
      { label: { he: 'שלב 1', en: 'Phase 1' }, orders: [1] },
      { label: { he: 'שלב 2', en: 'Phase 2' }, orders: [99] },
    ], d.diagram.elements).some((m) => /99/.test(m)));
    assert.equal(normalizePhases212([{ label: { he: '', en: 'Phase 1' }, orders: [1] }, { label: { he: 'שלב 2', en: 'Phase 2' }, orders: [1, 2] }]), null);
  });

  it('lint:diagram-phases is clean for the product overlay', () => {
    const rows = lintDiagramPhases({
      overlayDoc: JSON.parse(readFileSync(new URL('../data/diagram-phases.json', import.meta.url), 'utf8')),
      drillsDoc: data.drills,
      pinDoc: JSON.parse(readFileSync(new URL('../data/session_framework.pinned.json', import.meta.url), 'utf8')),
    });
    assert.deepEqual(rows, []);
  });
});
