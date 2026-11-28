// v2.10: equipmentFormula.perUnit.miniGoals is a first-class schema key,
// scales with units, and shows in HE/EN (screen and print-full).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeValidator } from '../scripts/validate-schema-v2.mjs';
import { allocate } from '../scripts/allocate.mjs';
import { equipmentFor } from '../js/generator-v2.js';
import { renderV2Plan } from '../js/render-v2.js';
import { claimsIn, orgCounts } from '../scripts/lint-counts.mjs';

const schema = JSON.parse(readFileSync(new URL('../docs/schema-v2/session-v2.schema.json', import.meta.url), 'utf8'));
const { run, def } = makeValidator(schema);
const perUnitSchema = def('scaling').properties.equipmentFormula.properties.perUnit;

const unitDrill = (over = {}) => ({
  id: 'syn-minigoals',
  minPlayers: 6,
  maxPlayers: 26,
  areaM: { length: 30, width: 20 },
  equipmentCounts: { balls: 8, cones: 8, bibs: 8, goals: 2, miniGoals: 0 },
  scaling: {
    unit: { attack: { base: 4, min: 2, max: 7 }, defense: { base: 3, min: 1, max: 6 }, neutrals: { base: 1, min: 0, max: 2 }, gk: { base: 1, min: 0, max: 1 } },
    ratio: { attackMinusDefense: 1 },
    unitSize: { min: 4, max: 13 },
    units: { min: 1, max: 4 },
    surplus: ['addNeutral', 'addTargetPlayer', 'addToAttack', 'addUnit'],
    shortage: ['removeNeutral', 'removeFromAttack', 'useSmallerVariant', 'removeUnit'],
    areaPerPlayerM2: { min: 40, max: 90 },
    gkPolicy: 'optional',
    noGkReplacement: 'smallGoals',
    equipmentFormula: { perUnit: { cones: 8, bibs: 8, goals: 2, miniGoals: 2 } },
    ...over,
  },
});

test('schema-v2 accepts miniGoals on equipmentFormula.perUnit and still rejects unknown keys', () => {
  const ok = run(perUnitSchema, { cones: 4, bibs: 14, goals: 2, miniGoals: 2 }, '$');
  assert.deepEqual(ok.errors, []);
  const bad = run(perUnitSchema, { cones: 4, bibs: 14, goals: 2, miniGoals: 2, flags: 1 }, '$');
  assert.ok(bad.errors.some((e) => /unexpected property "flags"/.test(e.msg)), bad.errors);
  const neg = run(perUnitSchema, { miniGoals: -1 }, '$');
  assert.ok(neg.errors.some((e) => /minimum/.test(e.msg)), neg.errors);
});

test('allocate() multiplies perUnit.miniGoals by the number of units', () => {
  let seen = 0;
  for (let N = 6; N <= 26; N++) {
    for (let gk = 0; gk <= 2; gk++) {
      const a = allocate(unitDrill(), N, gk);
      if (!a) continue;
      seen += 1;
      assert.equal(a.equipment.miniGoals, 2 * a.units.length, `N=${N} gk=${gk}`);
      assert.equal(a.equipment.goals, 2 * a.units.length);
      assert.equal(a.equipment.cones, 8 * a.units.length);
    }
  }
  assert.ok(seen > 0);
});

test('equipmentFor() prefers the formula and names mini-goals in HE and EN', () => {
  const d = unitDrill();
  const a = allocate(d, 16, 2);
  assert.ok(a && a.units.length >= 1);
  const eq = equipmentFor(d, a, null, { playerAllocation: { perArea: a.perArea } });
  assert.equal(eq.counts.miniGoals, 2 * a.units.length);
  assert.match(eq.he, new RegExp(`${eq.counts.miniGoals} שערים קטנים`));
  assert.match(eq.en, new RegExp(`${eq.counts.miniGoals} mini-goals`));
});

test('render-v2 shows mini-goals in the equipment row (HE and EN; print-full class)', () => {
  const d = unitDrill();
  const a = allocate(d, 16, 2);
  const eq = equipmentFor(d, a, null, { playerAllocation: { perArea: a.perArea } });
  const item = {
    id: 'P1',
    durationMin: 10,
    name: { he: 'בדיקה', en: 'Check' },
    equipment: eq,
    playerAllocation: { perArea: a.perArea, formatLabel: a.formatLabel },
    coachingPoints: { he: ['א', 'ב', 'ג'], en: ['a', 'b', 'c'] },
  };
  const session = { blocks: [item], outfieldPlayers: 14, goalkeepers: 2, players: 16 };
  const face = (lang) => (x) => (typeof x === 'string' ? x : (x?.[lang] || x?.he || x?.en || ''));
  const he = renderV2Plan(session, { lang: 'he', face: face('he'), renderDiagram: () => '' });
  const en = renderV2Plan(session, { lang: 'en', face: face('en'), renderDiagram: () => '' });
  assert.match(he, /data-testid="drill-equipment-P1"/);
  assert.match(he, /print-full-only/);
  assert.match(he, /שערים קטנים/);
  assert.match(en, /data-testid="drill-equipment-P1"/);
  assert.match(en, /mini-goals/);
  assert.doesNotMatch(en, /[\u0590-\u05FF]/);
});

test('lint:counts does not treat miniGoals as players', () => {
  assert.equal(claimsIn('ציוד: 2 שערים קטנים ו־8 קונוסים.').length, 0);
  assert.equal(claimsIn('Equipment: 2 mini-goals and 8 cones.').length, 0);
  const c = orgCounts({ attack: 6, defense: 6, gk: 2, miniGoals: 2, goals: 2, balls: 14, cones: 12, bibs: 20 });
  assert.deepEqual({ A: c.A, B: c.B, N: c.N, GK: c.GK }, { A: 6, B: 6, N: 0, GK: 2 });
});
