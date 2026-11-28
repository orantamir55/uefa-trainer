#!/usr/bin/env node
/** Heavier generate + validate + visible-text sweep (200+ sessions). */
import { writeFileSync } from 'node:fs';
import { generateSession } from '../js/generator.js';
import { validateSession } from '../js/validator.js';
import { isFullPitchElevenStyle } from '../js/drill-ids.js';
import { scanInternalVisible, visibleSessionText } from '../js/coach-text.js';
import { data, baseRequest, load } from '../tests/helpers.js';
import { buildSessionV2 } from '../js/generator-v2.js';
import { visibleV2Text, makeV2Face } from '../js/render-v2.js';
import { organisationForSession, scanHebrewLatin } from '../js/coach-text.js';
import { validateDocument } from './validate-schema-v2.mjs';
import { structureErrors } from './sweep-v2.mjs';
const V2_SCHEMA = load('docs/schema-v2/session-v2.schema.json');

const ctx = () => ({
  drillsDoc: data.drills, formatsDoc: data.formats, agesDoc: data.ages,
  rules: data.rules, principlesDoc: data.principles, templatesDoc: data.templates,
});

const ages = [
  { ageCategory: 'U10', ageGroup: 'U9-U10', birthYear: 2017, ageYears: 10, players: 12, goalkeepers: 1, formatId: 'ptp' },
  { ageCategory: 'U12', ageGroup: 'U12', birthYear: 2015, ageYears: 12, players: 14, goalkeepers: 1, formatId: 'ptp' },
  { ageCategory: 'U13', ageGroup: 'U13', birthYear: 2014, ageYears: 13, players: 14, goalkeepers: 1, formatId: 'ptp' },
  { ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, ageYears: 16, players: 20, goalkeepers: 2, formatId: 'eleven-v-eleven', prefer11v11: true, field: { lengthM: 105, widthM: 68 }, pitchType: 'full11' },
  { ageCategory: 'U16', ageGroup: 'U16', birthYear: 2011, ageYears: 16, players: 16, goalkeepers: 1, formatId: 'ptp' },
];
const seeds = Array.from({ length: 80 }, (_, i) => (i + 1) * 13 + 5);
const fails = [];
let n = 0;
for (const seed of seeds) {
  for (const age of ages) {
    n += 1;
    try {
      const req = baseRequest({ ...age, durationMin: 75, gameMoment: 'outOfPossession' });
      const s = generateSession(req, ctx(), { seed });
      const v = validateSession(s, s.request || req, data.rules, { principlesIds: new Set() });
      if (v.hard.some((h) => h.code === 'AC-COACH-02')) fails.push({ seed, age: age.ageCategory, err: 'AC-COACH-02' });
      const cool = s.phases.find((p) => /cool/.test(String(p.phaseRole || p.phaseId)));
      if (cool && (cool.drill.isFallback || /^fallback-/.test(cool.drill.id))) fails.push({ seed, age: age.ageCategory, err: 'empty-cooldown' });
      if (age.ageYears <= 12) {
        for (const p of s.phases) {
          if (isFullPitchElevenStyle(p.drill)) fails.push({ seed, age: age.ageCategory, err: `11-style ${p.drill.id}` });
        }
      }
      const text = [visibleSessionText(s, 'he'), visibleSessionText(s, 'en'), JSON.stringify(s.gameSizeNote || '')].join('\n');
      const hits = scanInternalVisible(text).filter((h) => h !== 'camelCase-key');
      if (hits.length) fails.push({ seed, age: age.ageCategory, err: hits.join(',') });
      // schema v2 document for the same request + seed (what the UI renders)
      const v2req = { ...(s.request || req), ageYears: s.ageYears ?? age.ageYears };
      const v2 = buildSessionV2(v2req, { drillsDoc: data.drills, templatesDoc: data.templates }, { seed });
      if (!v2) fails.push({ seed, age: age.ageCategory, err: 'no v2 document' });
      else {
        const errs = [...validateDocument(v2, V2_SCHEMA).errors, ...structureErrors(v2, { ...v2req, ageYears: v2.ageYears, players: Number(v2req.players), goalkeepers: Number(v2req.goalkeepers) || 0, durationMin: Number(v2req.durationMin) })];
        if (errs.length) fails.push({ seed, age: age.ageCategory, err: `v2: ${errs.slice(0, 3).join('; ')}` });
        const mk = (lang) => makeV2Face((v) => organisationForSession(v == null ? '' : typeof v === 'string' ? v : (v[lang] || v.he || v.en || ''), { lang, players: v2req.players, goalkeepers: v2req.goalkeepers }), lang);
        const heV2 = visibleV2Text(v2, { lang: 'he', face: mk('he') });
        const v2hits = [...scanInternalVisible(`${heV2}\n${visibleV2Text(v2, { lang: 'en', face: mk('en') })}`).filter((h) => h !== 'camelCase-key'), ...scanHebrewLatin(heV2)];
        if (v2hits.length) fails.push({ seed, age: age.ageCategory, err: `v2 text: ${v2hits.slice(0, 4).join(',')}` });
      }
    } catch (e) {
      fails.push({ seed, age: age.ageCategory, err: String(e.message || e) });
    }
  }
}
const report = { total: n, fail: fails.length, fails: fails.slice(0, 40) };
writeFileSync('/workspace/soccer-trainer-v2/docs/print-check/seed-sweep.json', JSON.stringify(report, null, 2));
console.log(`seed-sweep ${n - fails.length}/${n} ok`);
if (fails.length) {
  console.error(fails.slice(0, 15));
  process.exit(1);
}
