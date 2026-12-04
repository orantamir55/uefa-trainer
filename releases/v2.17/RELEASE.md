# v2.17

- Build time: 2026-12-04 20:51:20 Asia/Jerusalem
- standalone.html: 9036643 bytes, sha256 `0c180f150fbae59d5328d6da30142160ac4f3a17b2c5ac1fb2c4fedf2ff2d2bd`
- Library snapshot: data/session_framework.pinned.json — sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf`, source mtime 2026-11-28 14:21:20 Asia/Jerusalem, pinned 2026-11-28 14:21:31 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.17 gates

- Library: same live pin as v2.16, `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79` (331 professor drills / 46 templates; product shows 191 drills / 46 templates). 1e untouched. v2.16 standalone sha256 still `6fc517f450456821d46ef1464d33aacabee00c2584f3253b379b778246b39738`.
- npm test: 585/585 (fail 0, 187.2s; incl. e2e index + standalone).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0). validate-scaling: 331 drills, 0 errors.
- lint:glossary: 0 hits.
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164, local 0). Report `/workspace/release-notes/v2.17-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · shown product library · 191 drills.
- lint:hebrew: UI 1117 strings · errors 0; library 47900e93 · 15 spelling findings (report-only) · exit 0.
- lint:mobile-overlap: 191 shown · failing 0 · pairs 0.
- lint:en-no-hebrew: shown 191, templates 46 · OK 0 hits.
- lint:token-spacing: shown=191 measured=191 failing-diagrams=0 failing-pairs=0 · exit 0. Report `/workspace/qa/v211/token-spacing.md`.
- lint:viewport-fit: shown=191 measured=191 failing=0 overflows=0 · exit 0. Report `/workspace/qa/v211/viewport-fit.md`.
- lint:diagram-phases: overlay 11 · issues 0 · blocking 0. (`drill-u14-oop-11v11-high-press` was dropped from the overlay when that old final was hidden.)
- lint:part-fit: templates 0 · sweep 4000 requests, 3162 no-session, 0 violations. Uncovered topic×age: 512 (760 total; 248 covered). Menu hiding was not done (cancelled).
- lint:11v11-part4: templates 0 · sweep 2329 U13+ requests, 586 plans, 0 violations.
- print-rtl: OK · 612/612 lines in order · min full-print LCS 98.7%.
- Gate run: 2026-12-04 20:31–20:39 Asia/Jerusalem (official `npm run gates`, exit 0, no tee). Publish was not run. v2.6–v2.16 releases were not overwritten.

21 v2.17 hide records (18 newly listed old part-4 finals — 1 was already hidden in v2.16 — plus 3 token-spacing hides, not rewritten):

Old part-4 finals (replaced by the r6 105×68 games): `drill-u13-ip-11v11-build-from-back`, `drill-u14-oop-11v11-high-press`, `drill-u17-tda-11v11-counter-attack`, `drill-u15-tad-11v11-counterpress`, `drill-u17-sp-11v11-corners`, `drill-u13-tec-11v11-back-to-goal`, `drill-u13-rondo-11v11-shape-then-break`, `drill-u15-ssg-11v11-conditioned` (already hidden in v2.16), `drill-u14-fin-11v11-crossing`, `drill-u15-gk-11v11-distribution`, `drill-senior-bc-11v11-repeat-tempo`, `drill-u13-pdm-11v11-triggers`, `drill-u13-unitdef-11v11-defensive-line`, `drill-u14-unitfront-11v11-front-line`, `drill-u15-md1-11v11-set-pieces`, `drill-senior-mdp1-11v11-recovery`, `drill-u13-low-11v11-low-block`, `drill-u14-wide-11v11-wide-play`, `drill-u15-fk-11v11-free-kicks`.

Token-spacing (3): `drill-u17-tf-main-8v8-plus-2gk-long-pass-into-the-target-zone`, `drill-u17-hp-prac-6v6-plus-2gk-the-touchline-trap`, `drill-senior-hp-main-8v8-plus-2gk-man-oriented-then-zonal-press`.

## Notes
# v2.17

חלק 4 הוא משחק 11 נגד 11 מותנה על מגרש מלא 105×68. 19 משחקי הסיום החדשים (חלק 4 r6) נכנסו; 19 המשחקים הישנים הוסתרו. כשמגיעים פחות מ־20+2, המספרים מצטמצמים למשחק הגדול ביותר שכולל את כולם, והמגרש נשאר 105×68.

התאמת חלק קשיחה: כל חלק ממולא רק מתרגילים שמתאימים לתגית. אם אין התאמה — אין אימון, עם הודעה ברורה בעברית ובאנגלית. בלי נפילה לנושא אחר. לא הוסתר שום נושא מתפריט הבחירה של המאמן.

אושרו ומוזגו רק העותקים הנעולים: חלק 4 r6 (EN c6479527, HE 7523ddcf, כולל אזורי rest-defence ב־tad), W1 r4, B2 r3, B1, B3 r3, B1fill r3, meta 55418893. B4 לא נכנס. לא נעשה שימוש ב-r5.

3 תרגילים הוסתרו אחרי שערי השרטוט (token-spacing מתחת ל-36px ב-360px) — לא נכתבו מחדש. 28 תרגילי overlay מ-v2.6, 3 תבניות מקומיות, ו-15 תרגילי v2.16 נשארים מוסתרים. הספרייה החיה של הפרופסור וה-pin לא נערכו.

בלי פרסום.

## נשאר לשבוע הבא

- 28 תרגילי overlay מ-v2.6, 3 תבניות מקומיות, 15 תרגילי v2.16, ו-3 תרגילי v2.17 שנכשלו ב-token-spacing — מוסתרים (לא לגעת, לא לשכתב). 19 משחקי הסיום הישנים מוסתרים אחרי החלפת חלק 4.
- 512 צירופי נושא×גיל עדיין בלי אימון (ההודעה בעברית/אנגלית היא רשת ביטחון; לא הוסתר מהתפריט).
- B4 לא ב-v2.17.
