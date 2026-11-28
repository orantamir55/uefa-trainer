# v2.14

- Build time: 2026-11-28 20:45:08 Asia/Jerusalem
- standalone.html: 6861951 bytes, sha256 `22996c4cf1538c04c5849475247304583c537efe4ee5e0cc20187a5db3b6b156`
- Library snapshot: data/session_framework.pinned.json — sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf`, source mtime 2026-11-28 14:21:20 Asia/Jerusalem, pinned 2026-11-28 14:21:31 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.14 gates

- Library: same live pin as v2.13, `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79` (331 professor drills / 46 templates; product shows 125 drills / 46 templates). 1e untouched. v2.13 standalone sha256 still `92e8a9a9704d44529058138601b22efcdaf5d0b685f6717b52a2056b3787c25c`.
- npm test: 575/575 (fail 0, 589.9s; incl. e2e).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0).
- lint:glossary: 0 hits.
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164). Report `/workspace/release-notes/v2.14-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · shown product library · 125 drills.
- lint:hebrew: UI 1114 strings · errors 0; library 47900e93 · 15 spelling findings (report-only) · exit 0.
- lint:mobile-overlap: 125 shown · failing 0 · pairs 0.
- lint:en-no-hebrew: shown 125, templates 46 · OK 0 hits.
- lint:token-spacing: 125 shown · failing 0 · exit 0.
- lint:diagram-phases: overlay 15 · issues 0 · blocking 0.
- print-rtl: OK · 571/571 lines in order · min full-print LCS 98.4%.
- Gate run: 2026-11-28 20:33–20:44 Asia/Jerusalem. Publish was not run. v2.6–v2.13 releases were not overwritten.

## Notes
# v2.14

עוד תרגילים לשלבים, באותה שיטה כמו v2.12: overlay מכני מסדר החיצים, בלי תוכן חדש ובלי לערוך את ספריית הפרופסור. בלי פרסום.

נוספו 10 תרגילים מוצגים ל-`data/diagram-phases.json` (סה״כ 15), עם התקדמות חד-משמעית של 2–4 ערכי `order` רצופים מ-1, מחולקים לגילאים:

- U9–U12: `drill-u9-oop-p3-7v7-compact-game` (3), `drill-u9-fin-p4-3v2-close` (4), `drill-u11-protect-t3-4v4-plus-1gk-protect-goal-goalkeeper` (4), `drill-u11-ip-p1-3v3-plus-1-tempo` (4)
- U13–U16: `drill-u13-tec-act-4v4-turn` (4), `drill-u15-cond-prac-1v1-shield-and-turn` (3), `drill-u14-oop-11v11-high-press` (4)
- U17 / בוגרים: `drill-senior-mdp1-prac-6v6-circulate` (4), `drill-u17-tad-prac-6v6-rest-defence` (4), `drill-u17-pos-prac-central-midfielder-receive-and-switch` (4)

חמשת התרגילים של v2.12 נשארים. שלב k מציג את הסדרים 1…k. תרגיל בלי שלבים נשאר כמו ב-v2.13.

## נשאר לשבוע הבא

- 28 תרגילי overlay מ-v2.6 ו-3 תבניות מקומיות נשארים מוסתרים (לא לגעת, לא לשכתב).
- להמיר עוד תרגילים לשלבים, באותה שיטה, רק היכן שסדר החיצים חד-משמעי.
