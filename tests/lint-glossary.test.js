import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyToString, isTitleField, collectHits, loadBanned, DEFERRED_IDS, embedKeepEnglish, pathIsMatcherInput, MATCHER_INPUT_KEYS } from '../scripts/lib/glossary.mjs';
import { bidiIsolateHtml } from '../js/render-v2.js';
import { scanHebrewLatin, scriptFitsLang, pickLocalized } from '../js/coach-text.js';

test('apply-glossary: fixed phrases and adjective agreement', () => {
  const a = applyToString('לחיצה גבוהה ואז לחיצה מיידית', { isTitle: false });
  assert.equal(a.text, 'לחץ גבוה ואז לחץ מיידי');
  const b = applyToString('אחרי איבוד — לחיצה קרובה, לא לחיצה עיוורת.', { isTitle: false });
  assert.equal(b.text, 'אחרי איבוד — לחץ קרוב, לא לחץ עיוור.');
  const c = applyToString('אם הלחיצה נשברת הלוחצים חוזרים', { isTitle: false });
  assert.equal(c.text, 'אם הלחץ נשבר הלוחצים חוזרים');
  const d = applyToString('פריצת הלחיצה שווה אחת', { isTitle: false });
  assert.equal(d.text, 'פריצת הלחץ שווה אחת');
});

test('apply-glossary: titlesOnly and typo מגנים; מאזן is not guessed', () => {
  const t = applyToString('הגשה וסיום', { isTitle: true });
  assert.equal(t.text, 'הגבהה וסיום');
  const body = applyToString('אחד התוקפים מגיש, השני תוקף את ההגשה', { isTitle: false });
  assert.equal(body.text, 'אחד התוקפים מגיש, השני תוקף את ההגשה');
  const g = applyToString('המגנים עולים ומגנים על המרווח', { isTitle: false });
  assert.equal(g.text, 'המגינים עולים ומגינים על המרווח');
  const m = applyToString('והמאזן מעכב אותם.', { isTitle: false });
  assert.equal(m.text, 'והמאזן מעכב אותם.');
  assert.equal(m.manual.length, 1);
  assert.equal(m.manual[0].form, 'מאזן');
});

test('apply-glossary: keepEnglish rest defence and cut-back; skips אפשרית agreement', () => {
  const r = applyToString('בנייה מהר, והגנת מנוחה.', { isTitle: false });
  assert.equal(r.text, 'בניית משחק מאחור, ו־rest defence.');
  const k = applyToString('ותמיד שניים נשארים מאחור כהגנת מנוחה.', { isTitle: false });
  assert.equal(k.text, 'ותמיד שניים נשארים מאחור כ־rest defence.');
  const title = applyToString('הגנת מנוחה בזמן החזקה', { isTitle: true });
  assert.equal(title.text, 'rest defence בזמן החזקה');
  const c = applyToString('החזרה לאחור מהקו (קאטבק)', { isTitle: true });
  assert.equal(c.text, 'cut-back (קאטבק)');
  const body = applyToString('מסירה, החזרה לאחור מהקו, וסיום', { isTitle: false });
  assert.equal(body.text, 'מסירה, החזרה לאחור מהקו, וסיום');
  const a = applyToString('כשהלחיצה המיידית לא אפשרית: ריצות חזרה', { isTitle: false });
  assert.equal(a.text, 'כשהלחיצה המיידית לא אפשרית: ריצות חזרה');
  assert.ok(a.manual.some((x) => x.form === 'לחיצה'));
});

test('bidiIsolateHtml wraps keepEnglish terms in bdi dir=ltr', () => {
  const html = bidiIsolateHtml('שומרים rest defence מאחורי הכדור, ואז cut-back.');
  assert.ok(html.includes('<bdi dir="ltr">rest defence</bdi>'));
  assert.ok(html.includes('<bdi dir="ltr">cut-back</bdi>'));
  assert.equal(embedKeepEnglish('rest defence', 'ו'), 'ו־rest defence');
});

test('isTitleField matches name/title/topic labels, not diagram labels or synonyms', () => {
  assert.equal(isTitleField('drills[0].name.he'), true);
  assert.equal(isTitleField('subCategories[0].label.he'), true);
  assert.equal(isTitleField('drills[0].flow.he'), false);
  assert.equal(isTitleField('drills[0].diagram.elements[0].label.he'), false);
  assert.equal(isTitleField('subCategories[0].synonyms.he[0]'), false);
});

test('lint:glossary deferred list is empty (rest defence and cut-back enabled) and collectHits respects titlesOnly', () => {
  assert.deepEqual(DEFERRED_IDS, []);
  const banned = loadBanned();
  assert.ok(banned.some((b) => b.form === 'הגנת מנוחה' && b.keepEnglish && !b.deferred));
  assert.ok(banned.some((b) => b.form === 'החזרה לאחור מהקו' && b.titlesOnly && b.keepEnglish));
  const titleHits = collectHits('הגשה וסיום', 'drills[0].name.he', banned);
  assert.ok(titleHits.some((h) => h.form === 'הגשה'));
  const bodyHits = collectHits('תוקף את ההגשה מול שני מגינים', 'drills[0].flow.he', banned);
  assert.equal(bodyHits.some((h) => h.form === 'הגשה'), false);
  const ok = collectHits('רונדו מעברים', 'subCategories[36].label.he', banned);
  assert.equal(ok.some((h) => h.form === 'רונדו מעברי'), false);
  const bad = collectHits('רונדו מעברי', 'subCategories[36].label.he', banned);
  assert.ok(bad.some((h) => h.form === 'רונדו מעברי'));
});

test('apply-glossary does not glue unrelated slash pairs', () => {
  const a = applyToString('האטה / השהיה של ההתקפה', { isTitle: true });
  assert.equal(a.text, 'האטה / השהיה של ההתקפה');
  const b = applyToString('לפי עמדה: מגן / מגן התקפי', { isTitle: true });
  assert.equal(b.text, 'לפי עמדה: מגן / מגן התקפי');
  const c = applyToString('להכריח את היריב אחורה/החוצה.', { isTitle: false });
  assert.equal(c.text, 'להכריח את היריב אחורה/החוצה.');
  const d = applyToString('לחץ / לחיצה', { isTitle: true });
  assert.equal(d.text, 'לחץ');
});

test('keepEnglish terms are allowed in the Hebrew UI latin scan and scriptFitsLang', () => {
  assert.deepEqual(scanHebrewLatin('שומרים rest defence מאחור, ואז cut-back.'), []);
  assert.deepEqual(scanHebrewLatin('ו־rest defence'), []);
  assert.ok(scanHebrewLatin('לחץ Press גבוה').includes('Press'));
  assert.equal(scriptFitsLang('rest defence', 'he'), true);
  assert.equal(scriptFitsLang('cut-back (קאטבק)', 'he'), true);
  assert.equal(scriptFitsLang('High press now', 'he'), false);
  assert.equal(pickLocalized({ he: 'rest defence', en: 'rest defence' }, 'he'), 'rest defence');
});

test('matcher-input field-type allowlist covers synonyms, terms and parserRules', () => {
  assert.ok(MATCHER_INPUT_KEYS.includes('synonyms'));
  assert.ok(MATCHER_INPUT_KEYS.includes('terms'));
  assert.ok(MATCHER_INPUT_KEYS.includes('parserRules'));
  assert.ok(MATCHER_INPUT_KEYS.includes('reason'));
  assert.equal(pathIsMatcherInput('taxonomy-index.json.subCategories[19].synonyms.he[0]'), true);
  assert.equal(pathIsMatcherInput('vocabulary.json.tad-rest-defence.terms.he[1]'), true);
  assert.equal(pathIsMatcherInput('vocabulary.json.parserRules.exceptionsDoNotStrip[6].stem'), true);
  assert.equal(pathIsMatcherInput('vocabulary.json.parserRules.exceptionsDoNotStrip[7].reason'), true);
  assert.equal(pathIsMatcherInput('taxonomy-index.json.subCategories[18].definition.he'), false);
  assert.equal(pathIsMatcherInput('session_framework.pinned.json.drills[178].flow.he'), false);
  const banned = loadBanned();
  const syn = collectHits('הגנת מנוחה', 'taxonomy-index.json.subCategories[19].synonyms.he[0]', banned);
  assert.ok(syn.some((h) => h.form === 'הגנת מנוחה'));
  // lint itself must ignore that path via pathIsMatcherInput, not by dropping the hit from collectHits
  assert.equal(pathIsMatcherInput('taxonomy-index.json.subCategories[19].synonyms.he[0]'), true);
});
