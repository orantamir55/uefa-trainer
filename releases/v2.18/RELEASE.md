# v2.18

- Build time: 2026-12-04 21:29:24 Asia/Jerusalem
- standalone.html: 9365051 bytes, sha256 `f513e07768c243dd3cf1cf16d02683186f9362289a796698fcc101801d22f2b1`
- Library snapshot: data/session_framework.pinned.json — sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf`, source mtime 2026-11-28 14:21:20 Asia/Jerusalem, pinned 2026-11-28 14:21:31 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.18 gates

- Library: same live pin as v2.17, `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79` (331 professor drills / 46 templates; product shows 209 drills / 46 templates). 1e untouched. v2.17 standalone sha256 still `0c180f150fbae59d5328d6da30142160ac4f3a17b2c5ac1fb2c4fedf2ff2d2bd`.
- npm test: 585/585 (fail 0, 187.3s; incl. e2e index + standalone).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0).
- lint:glossary: 0 hits.
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164, local 0). Report `/workspace/release-notes/v2.18-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · shown product library · 209 drills.
- lint:hebrew: UI 1117 strings · errors 0; library 47900e93 · 15 spelling findings (report-only) · exit 0.
- lint:mobile-overlap: 209 shown · failing 0 · pairs 0.
- lint:en-no-hebrew: shown 209, templates 46 · OK 0 hits.
- lint:token-spacing: shown=209 measured=209 failing-diagrams=0 failing-pairs=0 · exit 0. Report `/workspace/qa/v211/token-spacing.md`.
- lint:viewport-fit: shown=209 measured=209 failing=0 overflows=0 · exit 0. Report `/workspace/qa/v211/viewport-fit.md`.
- lint:diagram-phases: overlay 11 · issues 0 · blocking 0.
- lint:part-fit: templates 0 · sweep 4000 requests, 2974 no-session, 0 violations. Uncovered topic×age: 476 (760 total; 284 covered). Menu hiding was not done (cancelled).
- lint:11v11-part4: templates 0 · sweep 2329 U13+ requests, 774 plans, 0 violations.
- print-rtl: OK · 611/611 lines in order · min full-print LCS 98.9%.
- Gate run: 2026-12-04 21:21–21:28 Asia/Jerusalem (official `npm run gates`, exit 0, no tee). Publish was not run. v2.6–v2.17 releases were not overwritten.

## Notes
# v2.18 notes

Base: v2.17 (sha256 `0c180f150fbae59d5328d6da30142160ac4f3a17b2c5ac1fb2c4fedf2ff2d2bd`). No publish.

- B4 r2 merged from locked copies only: EN `cadb3a609ee49570effd31120713006b`, HE `b47838417e4941b21f8034ef15824a9a` (15 mid-block / rest-defence / delay drills). All 15 passed diagram gates and part-fit and are shown.
- The 3 v2.17 token-spacing hides were re-shown after coordinate-overlay nudges only (no drill content edits): `drill-u17-tf-main-8v8-plus-2gk-long-pass-into-the-target-zone` (left target-zone label +2m x, clear of the width dim), `drill-u17-hp-prac-6v6-plus-2gk-the-touchline-trap` (trap-zone letter A −4m x, clear of badge 2), `drill-senior-hp-main-8v8-plus-2gk-man-oriented-then-zonal-press` (right-lane label +2m x, clear of badge 1). `labelOffsetM` is applied after auto-placement so v2.17 layouts stay put.
- Shown 209 / hidden 61 (28 v2.6 + 15 v2.16 + 18 v2.17 old part-4 finals) / 46 templates. Coverage 284/760. Gaps: `/workspace/team-handoff/coverage-gaps-top20.md`.
- Pin md5 `47900e93d19548cf43cee8de39165b79` unchanged. v2.17 sha unchanged. No publish.
