# Full 11v11 training age — product decision

**Oran final (2026-11-06):** `full11v11MinAge = 13` · `forbidFull11v11MaxAge = 12`

| Age | Training format |
|-----|-----------------|
| U9–U12 | Small-sided games linked to 11v11 principles; 11v11 request → focused phases of play + explanation |
| U13+ (ילדים ב׳+) | Full 11v11 session format allowed |

## Season 2026/27 boundary

| Birth year | Band | IFA name | Product 11v11 session |
|------------|------|----------|------------------------|
| 2015 | U12 | ילדים ג׳ | blocked (SSG / phases of play) |
| 2014 | U13 | ילדים ב׳ | allowed |

## Israeli labels vs UEFA expert file

- **Labels match:** born 2014 = ילדים ב׳ = U13 (same in `uefa-framework/age-categories.json` and `age-categories.ifa-proposed.json`).
- **Discrepancy (product age only):** the expert/framework files still document **training** `full11v11MinAge = 14` (FA Future Fit keeps U13 on 9v9). Oran’s final product decision **overrides to 13**, aligning training with IFA **match** format at ילדים ב׳. Soccer-trainer `data/*` uses 13; do not copy 14 from the framework file without an explicit product change.

## Code

- Thresholds live in `data/rules-config.json` (and mirrored in `session-formats.defaultByAge` / `age-categories.formatTransition`).
- Generator redirects under-min-age 11v11 requests to PTP + `preferPhaseOfPlay` **before** `pickFormat`.
- Validator AC-PRO-09 hard-fails full 11v11 when `ageYears <= forbidFull11v11MaxAge`.
- Boundary tests: `tests/generator.test.js`, `tests/validator.test.js` (U12 vs U13, birth years 2015/2014).
