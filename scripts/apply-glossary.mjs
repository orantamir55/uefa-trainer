#!/usr/bin/env node
/**
 * Apply safe mechanical glossary replacements across the live product library
 * (including the hidden archive and overlays), UI display strings, and write
 * a manual-review list for anything that is not a safe swap.
 *
 *   node scripts/apply-glossary.mjs [--dry-run]
 *
 * Does not touch: 1e source, releases/, /workspace/qa, parser-lexicon, parser JS,
 * synonym/alias/terms fields, or rest-defence / cut-back (deferred).
 */
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import {
  PRODUCT_JSON, applyToDocument, writeJson, absOf,
} from './lib/glossary.mjs';

const dry = process.argv.includes('--dry-run');
const allReplacements = [];
const allManual = [];
const byArea = new Map();

function addArea(area, n) {
  byArea.set(area, (byArea.get(area) || 0) + n);
}

for (const entry of PRODUCT_JSON) {
  const file = absOf(entry);
  if (!existsSync(file)) {
    console.error(`missing ${file}`);
    continue;
  }
  const raw = readFileSync(file, 'utf8');
  const doc = JSON.parse(raw);
  const ctx = applyToDocument(doc, { file: entry.file, area: entry.area });
  allReplacements.push(...ctx.replacements);
  allManual.push(...ctx.manual);
  addArea(entry.area, ctx.replacements.length);
  if (!dry && ctx.replacements.length) writeJson(file, doc);
  console.log(`${dry ? 'dry ' : ''}${entry.area}: ${ctx.replacements.length} replacements, ${ctx.manual.length} manual in ${entry.file}`);
}

console.log(`\napply-glossary: ${allReplacements.length} replacements, ${allManual.length} manual mentions (before dedup)${dry ? ' [dry-run, nothing written]' : ''}`);
for (const [area, n] of byArea) console.log(`  ${area}: ${n}`);


const groups = new Map();
for (const m of allManual) {
  const key = `${m.form}\0${m.banned || ''}\0${m.sentence}`;
  if (!groups.has(key)) groups.set(key, { ...m, locations: [] });
  groups.get(key).locations.push({ file: m.file, path: m.path, area: m.area });
}
const items = [...groups.values()].sort((a, b) => (a.form.localeCompare(b.form, 'he') || a.sentence.localeCompare(b.sentence, 'he')));
const formCount = new Map();
for (const it of items) formCount.set(it.form, (formCount.get(it.form) || 0) + 1);

// The official review (with «נוסח חדש») is a source of truth. Do not overwrite it.
// Leftovers from a later pass go to glossary-manual-review-2.md.
const MANUAL = '/workspace/team-handoff/glossary-manual-review-2.md';
const lines = [
  '# רשימת מילון ידנית למשרוקית',
  '',
  'עודכן: 28.11.2026, שעון ישראל. אחרי ההחלפה המכנית הבטוחה לפי `/workspace/team-handoff/hebrew-glossary.json` גרסה 1.2 (כולל keepEnglish: rest defence ו-cut-back).',
  '',
  'לא ניחשנו ולא החלפנו במקום שאין החלפה מכנית בטוחה (התאם מספר ומין במשפט). רשימת הדחייה (`DEFERRED_IDS`) ריקה — «הגנת מנוחה» הוחלף ב-rest defence בכל מקום, ו-«החזרה לאחור מהקו» הוחלף ב-cut-back בכותרות בלבד.',
  '',
  `**${items.length} פריטים לסקירה** (משפטים ייחודיים): ${[...formCount.entries()].map(([f, n]) => `«${f}» × ${n}`).join(', ') || 'אין'}.`,
  '',
];
let i = 0;
for (const it of items) {
  i += 1;
  lines.push(`## ${i}. «${it.banned || it.form}»`);
  lines.push('');
  lines.push(`- **צורה אסורה:** «${it.banned || it.form}»`);
  lines.push(`- **מונח מוצע:** «${it.suggested || ''}»`);
  lines.push(`- **סיבה:** ${it.reason || ''}`);
  lines.push('- **מיקומים:**');
  for (const loc of it.locations) {
    lines.push(`  - קובץ: \`/workspace/soccer-trainer-v2/${loc.file}\` · נתיב: \`${loc.path}\` · אזור: ${loc.area}`);
  }
  lines.push('- **המשפט:**');
  lines.push('');
  lines.push(`  «${(it.sentence || '').replace(/\s+/g, ' ')}»`);
  lines.push('');
}
if (!dry) {
  writeFileSync(MANUAL, `${lines.join('\n')}\n`);
  console.log(`manual list: ${items.length} unique → ${MANUAL}`);
} else {
  console.log(`manual list (dry): ${items.length} unique`);
}
