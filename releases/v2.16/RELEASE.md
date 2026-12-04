# v2.16

- Build time: 2026-12-04 19:26:26 Asia/Jerusalem
- standalone.html: 6617716 bytes, sha256 `6fc517f450456821d46ef1464d33aacabee00c2584f3253b379b778246b39738`
- Library snapshot: data/session_framework.pinned.json — sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf`, source mtime 2026-11-28 14:21:20 Asia/Jerusalem, pinned 2026-11-28 14:21:31 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.16 gates

- Library: same live pin as v2.15, `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79` (331 professor drills / 46 templates; product shows 110 drills / 46 templates). 1e untouched. v2.15 standalone sha256 still `dae6dfbb87fbe6103a1c019b866db4a9f1c227df146a98c4a31ad59757150665`.
- npm test: 583/583 (fail 0, 468.6s; incl. e2e; PTP headings, multi-area, hidden-drills 110).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0). validate-scaling: 331 drills, 0 errors.
- lint:glossary: 0 hits.
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164). Report `/workspace/release-notes/v2.16-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · shown product library · 110 drills.
- lint:hebrew: UI 1115 strings · errors 0; library 47900e93 · 15 spelling findings (report-only) · exit 0.
- lint:mobile-overlap: 110 shown · failing 0 · pairs 0.
- lint:en-no-hebrew: shown 110, templates 46 · OK 0 hits.
- lint:token-spacing: shown=110 measured=110 failing-diagrams=0 failing-pairs=0 · exit 0. Report `/workspace/qa/v211/token-spacing.md`.
- lint:viewport-fit: shown=110 measured=110 failing=0 overflows=0 · exit 0. Report regenerated from our lint at 2026-12-04 19:24:50 Asia/Jerusalem (`/workspace/qa/v211/viewport-fit.md`); do not trust the 18:32 overwrite (measured=126).
- lint:diagram-phases: overlay 12 · issues 0 · blocking 0. (3 hidden overlay drills were dropped from `data/diagram-phases.json`.)
- print-rtl: OK · 644/644 lines in order · min full-print LCS 97.5%.
- Gate run: 2026-12-04 19:16–19:24 Asia/Jerusalem. Publish was not run. v2.6–v2.15 releases were not overwritten.

15 drills hidden in v2.16 (not rewritten):

Token-spacing (11):
`drill-oran-t2-4v3-wide-overlap`, `drill-u11-protect-t3-4v4-plus-1gk-protect-goal-goalkeeper`, `drill-senior-oop-main-7v7-mid-block-trigger`, `drill-u15-sp-prac-corners-defending`, `drill-u9-body-t3-4v4-trap-wing`, `drill-u15-ssg-main-8v7-cond`, `drill-u13-tec-act-4v4-turn`, `drill-u14-rondo-prac-4v4-plus-3-directional`, `drill-u11-ip-t2-6v6-plus-2-switch`, `drill-u14-tda-prac-7v7-plus-2-secure-regain`, `drill-u17-sp-prac-7v6-att-corner`.

Viewport-fit (3):
`drill-u17-tad-main-9v9-recover-shape`, `drill-u13-ssg-final-9v9-play-through-thirds`, `drill-senior-md-prac-md4-6v6-intensive`.

Mobile-overlap (1):
`drill-u15-ssg-11v11-conditioned`.

## Notes
# v2.16

כותרות PTP (U9–U12) מתחילות בקוד: «P1 · משחק פתיחה · 10′», בעברית ובאנגלית, במסך, בהדפסה ובהדפסה מלאה. שינוי תצוגה בלבד. בלי פרסום.

תרגיל עם כמה מגרשים שונים מקבל שרטוט ברוחב מלא לכל מגרש, זה מתחת לזה, עם כותרת A, B, C. מגרשים זהים נשארים ×N. אם יש יותר מ־4 מספרי שלב, השלבים יורדים לרשימה מתחת לשרטוט, ועל החץ נשאר מספר קטן. חל גם על הדפסה.

שער חדש `lint:viewport-fit`: ב־360px אף אלמנט (שחקן, תווית, מספר, חץ) לא יוצא ממסגרת השרטוט. `lint:token-spacing` (36) מכסה גם תוויות ומספרי שלב. תרגיל שנשאר נכשל — מוסתר, לא נכתב מחדש.

15 תרגילים הוסתרו (הרשימה ב-developer.md ובדוח השערים). 28 תרגילי overlay מ-v2.6 ו-3 תבניות מקומיות נשארים מוסתרים. הספרייה החיה של הפרופסור לא נערכה.

## נשאר לשבוע הבא

- 28 תרגילי overlay מ-v2.6, 3 תבניות מקומיות, ו-15 תרגילי v2.16 שנכשלו ב-viewport-fit / token-spacing / mobile-overlap — מוסתרים (לא לגעת, לא לשכתב).
- להמיר עוד תרגילים לשלבים, באותה שיטה, רק היכן שסדר החיצים חד-משמעי.
