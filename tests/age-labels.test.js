import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  categoryFromBirthYear, formatAgeLabel, ifaLabelForBirthYear, ageFromBirthYear,
} from '../js/ages.js';
import { data } from './helpers.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const expert = JSON.parse(readFileSync(join('/workspace/uefa-framework/age-categories.json'), 'utf8'));

/** Expected mapping 2026/27 (IFA פרסום 630 + product U split). */
const EXPECTED = {
  2018: { u: 'U9', cat: 'U9-U10', ifaHe: "ילדים טרום ג'" },
  2017: { u: 'U10', cat: 'U9-U10', ifaHe: "ילדים טרום ב'" },
  2016: { u: 'U11', cat: 'U11', ifaHe: "ילדים טרום א'" },
  2015: { u: 'U12', cat: 'U12', ifaHe: "ילדים ג'" }, // IFA table: ילדים ג׳ = born 2015 = U12
  2014: { u: 'U13', cat: 'U13', ifaHe: "ילדים ב'" },
  2013: { u: 'U14', cat: 'U14', ifaHe: "ילדים א'" },
  2012: { u: 'U15', cat: 'U15-U16', ifaHe: "נערים ג'" },
  2011: { u: 'U16', cat: 'U15-U16', ifaHe: "נערים ב'" },
  2010: { u: 'U17', cat: 'U17-U19', ifaHe: "נערים א'" },
  2009: { u: 'U18', cat: 'U17-U19', ifaHe: 'נוער' },
  2008: { u: 'U19', cat: 'U17-U19', ifaHe: 'נוער' },
  2007: { u: 'senior', cat: 'senior', ifaHe: 'בוגרים' },
};

describe('birth year → category + IFA/U labels (2007–2018)', () => {
  for (const year of Object.keys(EXPECTED).map(Number).sort((a, b) => b - a)) {
    it(`${year} → ${EXPECTED[year].u} / ${EXPECTED[year].ifaHe}`, () => {
      const exp = EXPECTED[year];
      const cat = categoryFromBirthYear(year, data.ages);
      assert.equal(cat, exp.cat, `categoryId for ${year}`);
      const he = formatAgeLabel(cat, data.ages, 'he', year);
      const en = formatAgeLabel(cat, data.ages, 'en', year);
      assert.ok(he.includes(exp.ifaHe) || he.startsWith(exp.ifaHe), `he label for ${year}: got "${he}"`);
      // Must NOT show the wrong IFA letter for U12/U13/U14
      if (year === 2015) assert.ok(!he.includes("ילדים א'"), 'U12 must not be ילדים א׳');
      if (year === 2015) assert.ok(he.includes("ילדים ג'"), 'U12 = ילדים ג׳ (IFA table)');
      if (year === 2014) assert.ok(he.includes("ילדים ב'"));
      if (year === 2013) assert.ok(he.includes("ילדים א'"));
      assert.ok(en.length > 0);
      const info = ifaLabelForBirthYear(year, data.ages, 'he');
      assert.equal(info.expectedIfaHe, exp.sourcedIfaHe || exp.ifaHe);
      // Cross-check expert birth years where they publish them
      const expertLookup = expert.singleYearLookup2026_27 || {};
      if (expertLookup[String(year)]) {
        const eu = String(expertLookup[String(year)]).split(' ')[0];
        if (year >= 2008 && year <= 2018) {
          // Expert may still band U11-U12; product splits — U label digit must match
          const digit = exp.u.replace(/\D/g, '');
          assert.ok(eu.includes(digit) || eu === exp.u || (exp.u === 'U11' && eu.startsWith('U11')) || (exp.u === 'U12' && eu.includes('12')),
            `expert lookup ${year}=${eu} vs product ${exp.u}`);
        }
      }
    });
  }

  it('expert file birth years for 2013–2015 match product (report if not)', () => {
    const discrepancies = [];
    for (const [y, exp] of Object.entries(EXPECTED)) {
      const eu = expert.singleYearLookup2026_27?.[y];
      if (!eu) continue;
      const digit = exp.u.replace(/\D/g, '');
      if (exp.u !== 'senior' && !String(eu).includes(digit) && !String(eu).startsWith(exp.u)) {
        discrepancies.push({ year: y, expert: eu, product: exp.u });
      }
    }
    // Expert bands U11-U12 together in categories but lookup should still be per-year
    assert.equal(discrepancies.length, 0, JSON.stringify(discrepancies));
  });
});
