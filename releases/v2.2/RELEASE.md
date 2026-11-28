# v2.2

- Build time: 2026-11-14 09:31:16 Asia/Jerusalem
- standalone.html: 6201919 bytes, sha256 `1379020b225e26a6983999dfdeb56f8d076ef17ee6d5f4aa8cc3ab8a36db93f9`
- Library snapshot: data/session_framework.pinned.json — sha256 `8ca0695779bd0518a5aed0ac87bb5d517e320feaa77d81d4fa3ad68c86b18836`, source mtime 2026-11-13 22:13:24 Asia/Jerusalem, pinned 2026-11-13 22:28:13 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
- Scope: v2.2 = only the 5 QA fixes (immediate nearest-player press → pressing/counter-press; goalkeeper subject dominates, never leaves the GK family silently; nearest-topic note invariant + possession-retention / GK-in-team-play synonyms + MD± sign; under-N / U-N / Hebrew under-N ages; gate message names the requested topic(s)).
- npm test: 413/413 pass (incl. new tests/v22-fixes.test.js: generated variants per item, under-N forms × N=8..21)
- print-rtl: OK — 521/521 Hebrew lines in order, full-print LCS 100% (OCR skipped: no free local OCR tool)
- QA public suite run.mjs (unchanged copy in /tmp, APP → this build): 58 pass + 4 clarify + 11 conflicts by decision — identical fail set to v2.1 (wave-2 gate U9–U12 ×9, age-u17 mid-block clarify, tad-05 by decision)
- Not re-run in v2.2 (budget): sweep:v2, seed-sweep, full unseen sweep, full print-check matrix.
