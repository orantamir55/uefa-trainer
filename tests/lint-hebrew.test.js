import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { structural, lint } from '../scripts/lint-hebrew.mjs';

const codes = (t, o = {}) => structural(t, 'x', o).map((f) => f[1]);
const hasHunspell = !spawnSync('hunspell', ['-D'], { encoding: 'utf8' }).error;

test('lint:hebrew (ב) catches truncated text', () => {
  assert.ok(codes('השחקנים מוסרים את').includes('ends-connector'));
  assert.ok(codes('מסירה קדימה עם').includes('ends-connector'));
  assert.ok(codes('מוסרים לשחקן,').includes('ends-comma'));
  assert.ok(codes('מוסרים לשחקן —').includes('ends-hyphen'));
  assert.ok(codes('הכדור עובר למאמ').includes('cut-word'));
  assert.ok(codes('מוסרים… ואז').includes('ellipsis'));
  assert.ok(codes('משחק (4 נגד 4').includes('bracket'));
  assert.ok(codes('שחקן «מטרה').includes('quote'));
});
test('lint:hebrew (ב) keeps complete sentences and list numbering', () => {
  assert.deepEqual(codes('החלוץ יוצא ראשון. לא לפני.'), []);
  assert.deepEqual(codes('המרכז סגור קודם, האגף אחר כך'), []);
  assert.deepEqual(codes('1) מתחילים 3 נגד 2. 2) מצטרף שחקן.'), []);
  assert.deepEqual(codes('ילדים ב\''), []);
  assert.deepEqual(codes('סה"כ 20 דקות.'), []);
  assert.deepEqual(codes(' ועוד ', { fragmentAware: true }), []);
});
test('lint:hebrew (ג) catches Latin glued to Hebrew and double spaces', () => {
  assert.ok(codes('שחקןs נוספים.').includes('latin-in-word'));
  assert.ok(codes('שני  שחקנים.').includes('double-space'));
  assert.deepEqual(codes('גיל U13 ומעלה.'), []);
});
test('lint:hebrew (א) flags words outside he_IL and the allowlist', { skip: !hasHunspell && 'hunspell not installed' }, () => {
  const f = lint([{ where: 'x', text: 'השחקנים מוסרים קדימה לנייטרל וקשקשבלבל.' }], { fragmentAware: false });
  assert.deepEqual(f.filter((x) => x.cat === 'א').map((x) => x.word), ['וקשקשבלבל']);
});
test('lint:hebrew UI strings have no truncated text or foreign characters', { skip: !hasHunspell && 'hunspell not installed' }, async () => {
  const { uiStrings } = await import('../scripts/lib/hebrew-strings.mjs');
  const f = lint(uiStrings(), { fragmentAware: true }).filter((x) => x.cat !== 'א');
  assert.deepEqual(f.map((x) => `${x.where}: ${x.msg}`), []);
});
