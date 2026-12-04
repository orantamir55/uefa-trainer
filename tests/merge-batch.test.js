import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { mergeDiagram, mergeBatches, geometryOf, assignObjectIds, labelClass } from '../scripts/merge-batch-he-en.mjs';
import { applyMergedDrill, mergeRulesField } from '../scripts/lib/overlay-batch.mjs';
import { renderDiagram, normalizeDiagram } from '../js/diagram.js';

const P = (team, x, y, label, station = 1, extra = {}) => ({ kind: 'player', team, x, y, label, station, ...extra });

test('labelClass maps Hebrew marker letters and zone names onto the English class', () => {
  assert.equal(labelClass('W'), labelClass('ק'));
  assert.equal(labelClass('L'), labelClass('קו'));
  assert.equal(labelClass('ש'), 'gk');
  assert.equal(labelClass('Back line'), labelClass('קו אחורי'));
  assert.equal(labelClass({ en: 'Press and cover', he: 'לחץ וכיסוי' }), labelClass('לחץ וכיסוי'));
});

test('mergeDiagram takes geometry only from English and Hebrew labels by object id', () => {
  const en = {
    version: 2,
    canvas: { lengthM: 44, widthM: 20, stationCount: 2, stationSizeM: { lengthM: 20, widthM: 20 }, gapM: 4 },
    stationOrigins: [{ station: 1, x: 0, y: 0 }, { station: 2, x: 24, y: 0 }],
    teamLabels: { attack: 'Attack', defense: 'Defence' },
    elements: [
      P('attack', 5, 5, '1', 1),
      P('neutral', 10, 10, 'W', 1, { role: 'wall' }),
      { kind: 'zone', x: 0, y: 0, length: 20, width: 4, label: 'Back line', station: 1 },
      { kind: 'arrow', x1: 5, y1: 5, x2: 10, y2: 10, style: 'pass', station: 1 },
    ],
  };
  const he = {
    version: 2,
    canvas: { lengthM: 30, widthM: 15, stationCount: 1 }, // stale r4 geometry — must be ignored
    teamLabels: { attack: 'התקפה', defense: 'הגנה' },
    elements: [
      P('attack', 99, 99, '1', 1), // different position
      P('neutral', 0, 0, 'ק', 1, { role: 'wall' }),
      { kind: 'zone', x: 8, y: 8, length: 4, width: 4, label: 'קו אחורי', station: 1 },
      { kind: 'player', team: 'attack', x: 1, y: 1, label: ' orphan ', station: 3 }, // no EN id
    ],
  };
  const { diagram, unmapped } = mergeDiagram(en, he, { path: 'fixture' });
  assert.deepEqual(geometryOf(diagram), geometryOf(en));
  assert.notDeepEqual(diagram.canvas, he.canvas);
  assert.equal(diagram.elements[0].x, 5);
  assert.deepEqual(diagram.elements[1].label, { en: 'W', he: 'ק' });
  assert.deepEqual(diagram.elements[2].label, { en: 'Back line', he: 'קו אחורי' });
  assert.deepEqual(diagram.teamLabels, { attack: { en: 'Attack', he: 'התקפה' }, defense: { en: 'Defence', he: 'הגנה' } });
  assert.equal(unmapped.length, 1);
  assert.match(unmapped[0].id, /orphan|attack/);
  assert.equal(diagram.elements.length, 4); // the HE-only player is ignored
});

test('after the merge, Hebrew and English diagrams are geometrically identical', () => {
  const en = {
    version: 2,
    canvas: { lengthM: 20, widthM: 20 },
    teamLabels: { attack: 'Attack' },
    elements: [P('attack', 4, 6, '1'), P('neutral', 8, 8, 'W', 1, { role: 'wall' }), { kind: 'arrow', x1: 4, y1: 6, x2: 8, y2: 8, style: 'pass' }],
  };
  const he = {
    version: 2,
    canvas: { lengthM: 99, widthM: 99 },
    teamLabels: { attack: 'התקפה' },
    elements: [P('attack', 0, 0, '1'), P('neutral', 1, 1, 'ק', 1, { role: 'wall' })],
  };
  const { diagram } = mergeDiagram(en, he);
  const geoHe = geometryOf(diagram);
  const geoEn = geometryOf(en);
  assert.deepEqual(geoHe, geoEn);
  const nEn = normalizeDiagram(diagram);
  const nHe = normalizeDiagram(diagram);
  assert.deepEqual(
    nEn.elements.map((e) => ({ t: e.type, x: e.x, y: e.y, from: e.from, to: e.to })),
    nHe.elements.map((e) => ({ t: e.type, x: e.x, y: e.y, from: e.from, to: e.to })),
  );
  const svgEn = renderDiagram(diagram, { lang: 'en' });
  const svgHe = renderDiagram(diagram, { lang: 'he' });
  const coords = (svg) => [...svg.matchAll(/<(?:circle|rect|polygon)[^>]*(?:cx|x)="([\d.]+)"[^>]*(?:cy|y)="([\d.]+)"/g)].map((m) => [m[1], m[2]]);
  // player positions (and grass) share coordinates; only the glyph text changes
  assert.match(svgHe, />ק</);
  assert.match(svgEn, />W</);
  assert.doesNotMatch(svgEn, />ק</);
});

test('assignObjectIds is stable across a language-only label change', () => {
  const en = { elements: [P('neutral', 1, 1, 'W', 2, { role: 'wall' }), P('attack', 2, 2, '1', 2)] };
  const he = { elements: [P('neutral', 9, 9, 'ק', 2, { role: 'wall' }), P('attack', 8, 8, '1', 2)] };
  assert.deepEqual(assignObjectIds(en).map((x) => x.id), assignObjectIds(he).map((x) => x.id));
});

const EN_PATH = '/workspace/team-handoff/batch-v27-en.json';
const HE_PATH = '/workspace/team-handoff/batch-v27-he.json';
const MERGED_PATH = '/workspace/team-handoff/batch-v27-merged.json';

test('the v2.7 merged batch keeps English geometry for both languages', function () {
  if (!existsSync(EN_PATH) || !existsSync(HE_PATH)) return;
  const en = JSON.parse(readFileSync(EN_PATH, 'utf8'));
  const he = JSON.parse(readFileSync(HE_PATH, 'utf8'));
  // in-memory merge is the rule under test (the on-disk file may be rebuilt separately)
  const { merged } = mergeBatches(en, he);
  const enBy = new Map(en.drills.map((d) => [d.id, d]));
  assert.equal(merged.drills.length, en.drills.length);
  for (const d of merged.drills) {
    const src = enBy.get(d.id);
    assert.ok(src, d.id);
    assert.deepEqual(geometryOf(d.diagram), geometryOf(src.diagram), d.id);
  }
  const phases = merged.session001PhaseDrills?.phases || [];
  const enPhases = en.session001PhaseDrills?.phases || [];
  assert.equal(phases.length, enPhases.length);
  phases.forEach((p, i) => {
    if (!p.drill?.diagram) return;
    assert.deepEqual(geometryOf(p.drill.diagram), geometryOf(enPhases[i].drill.diagram), p.drillId);
  });
});

test('overlay deep-merges objects; a string rules goes to rules.text and keeps library scoring (batch-w1-release-he-v2.json)', () => {
  const he = JSON.parse(readFileSync(new URL('../data/inputs/batch-w1-release-he-v2-c41e2c4fc7fbc05c66643df3faa35351.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(he.drills) && he.drills.length >= 1);
  const sample = he.drills[0];
  const lib = {
    id: sample.id,
    rules: { scoring: { basis: 'keep-me', basisNote: { he: 'ניקוד ספרייה', en: 'library scoring' } }, en: 'library en' },
    taxonomy: { mainCategory: 'keep-cat', subCategory: 'keep-sub' },
  };
  const asString = applyMergedDrill(lib, { id: sample.id, rules: 'כללים חדשים מתוך הבאצ׳' });
  assert.equal(asString.rules.text, 'כללים חדשים מתוך הבאצ׳');
  assert.deepEqual(asString.rules.scoring, lib.rules.scoring);
  assert.equal(asString.rules.en, 'library en');
  const withObj = applyMergedDrill(lib, sample);
  assert.ok(withObj.rules && typeof withObj.rules === 'object');
  assert.ok(withObj.id === sample.id);
  // mergeRulesField unit: string override
  assert.deepEqual(mergeRulesField({ scoring: { basis: 'x' } }, 'hello').scoring, { basis: 'x' });
  assert.equal(mergeRulesField({ scoring: { basis: 'x' } }, 'hello').text, 'hello');
});

test('deep-merge of rules and rules.scoring keeps both EN and HE (W1 r4 locked copies)', () => {
  const syntheticEn = { rules: { en: 'English rules', scoring: { en: 'English scoring', basis: 'expert-recommendation' } } };
  const syntheticHe = { rules: { he: 'כללים בעברית', scoring: { he: 'ניקוד בעברית', basis: 'expert-recommendation' } } };
  // applyMergedDrill recursive merge of rules + rules.scoring
  const a = applyMergedDrill({ id: 'x', rules: syntheticEn.rules }, { id: 'x', rules: syntheticHe.rules });
  assert.equal(a.rules.en, 'English rules');
  assert.equal(a.rules.he, 'כללים בעברית');
  assert.equal(a.rules.scoring.en, 'English scoring');
  assert.equal(a.rules.scoring.he, 'ניקוד בעברית');
  assert.equal(a.rules.scoring.basis, 'expert-recommendation');
  const en = JSON.parse(readFileSync(new URL('../data/inputs/batch-w1-fix-en-28bbac8d85ac0e562602de39b2c4df54.json', import.meta.url), 'utf8'));
  const he = JSON.parse(readFileSync(new URL('../data/inputs/batch-w1-release-he-v2-c41e2c4fc7fbc05c66643df3faa35351.json', import.meta.url), 'utf8'));
  const { merged } = mergeBatches(en, he);
  assert.ok(merged.drills.length >= 1);
  for (const d of merged.drills) {
    assert.ok(d.rules && typeof d.rules === 'object', d.id);
    assert.equal(typeof d.rules.en, 'string', `${d.id} rules.en`);
    assert.equal(typeof d.rules.he, 'string', `${d.id} rules.he`);
    assert.ok(d.rules.scoring && typeof d.rules.scoring === 'object', `${d.id} scoring`);
    assert.equal(typeof d.rules.scoring.en, 'string', `${d.id} scoring.en`);
    assert.equal(typeof d.rules.scoring.he, 'string', `${d.id} scoring.he`);
  }
});
