// Property test (requirement 3, v2.1): an age written in YEARS, in any wording and any position in the request,
// maps to the 2026/27 IFA age group in data/ifa-age-groups.json (U-N = born in 2027−N; 18–19 = נוער; 20+ = בוגרים).
// Seeded generator → reproducible; ~600 random requests per run.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runPipeline } from './harsh/pipeline.mjs';
import { uToProductCategory } from '../js/ages.js';

const IFA = JSON.parse(readFileSync(new URL('../data/ifa-age-groups.json', import.meta.url), 'utf8'));
function groupFor(n) {
  if (n >= 20) return IFA.groups.find((g) => g.id === 'senior');
  if (n >= 18) return IFA.groups.find((g) => g.id === 'noar');
  // fallback: a year without its own IFA row uses the product category + born 2027−N
  return IFA.groups.find((g) => g.u === `U${n}` && g.birthYear) || { u: `U${n}`, productCategory: uToProductCategory(n), birthYear: 2027 - n };
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, a) => a[Math.floor(r() * a.length)];

const WORDINGS = [
  (n) => `בני ${n}`, (n) => `בנות ${n}`, (n) => `גיל ${n}`, (n) => `בגיל ${n}`, (n) => `${n} שנים`, (n) => `ילדים בני ${n}`,
  (n) => `שחקנים בני ${n}`, (n) => `גילאי ${n}`, (n) => `בני ה-${n}`,
  (n) => `age ${n}`, (n) => `aged ${n}`, (n) => `${n}-year-olds`, (n) => `${n} year olds`, (n) => `${n} years old`, (n) => `under ${n}`, (n) => `Under-${n}`,
];
const TOPICS = ['לחיצה גבוהה', 'בניית משחק מאחור', 'יתרון מספרי', 'pressing', 'counter-attack', 'קרנות בהתקפה'];
const COUNTS = ['14 שחקנים ושוער', '16 players and a keeper', '20 שחקנים ו-2 שוערים', '12 שחקנים', '18 outfield 2 gk'];
const DUR = ['60 דקות', '75 min', '90 דקות', ''];

it('property: years in any wording → IFA 2026/27 group (data/ifa-age-groups.json)', () => {
  const r = rng(20261114);
  const bad = [];
  let n0 = 0;
  for (let i = 0; i < 600; i++) {
    const n = 9 + Math.floor(r() * 14); // 9..22
    const age = pick(r, WORDINGS)(n);
    const parts = [age, pick(r, COUNTS), pick(r, TOPICS), pick(r, DUR)].filter(Boolean);
    // any order, any separator
    for (let k = parts.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [parts[k], parts[j]] = [parts[j], parts[k]]; }
    const text = parts.join(pick(r, [', ', ' ', ' · ', '; ']));
    const out = runPipeline(text);
    const q = out.request;
    if (!q) continue; // a clarify on the topic is fine; the age is checked when a request exists
    n0++;
    const g = groupFor(n);
    const want = n >= 20 ? 'senior' : g.productCategory;
    if (q.ageCategory !== want) bad.push(`«${text}» → ${q.ageCategory} (want ${want} / ${g.u})`);
    if (n <= 19 && Number(q.ageYears) !== n) bad.push(`«${text}» → ageYears ${q.ageYears} (want ${n})`);
    if (g.birthYear && Number(q.birthYear) !== g.birthYear) bad.push(`«${text}» → born ${q.birthYear} (want ${g.birthYear})`);
    if (g.birthYears && !g.birthYears.includes(Number(q.birthYear))) bad.push(`«${text}» → born ${q.birthYear} (want ${g.birthYears})`);
    // the old bug: a bare «בני N» read as U13
    if (n !== 13 && q.ageCategory === 'U13') bad.push(`«${text}» → U13`);
    // below U13: never an 11v11 plan
    if (n <= 12 && out.session?.v2 && out.session.v2.structureModel !== 'PTP-blocks') bad.push(`«${text}» → ${out.session.v2.structureModel}`);
  }
  assert.ok(n0 >= 500, `checked ${n0}`);
  assert.deepEqual(bad.slice(0, 12), [], `${bad.length} violations`);
});
