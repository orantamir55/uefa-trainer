# v2.13

- Build time: 2026-11-28 19:40:12 Asia/Jerusalem
- standalone.html: 6858944 bytes, sha256 `92e8a9a9704d44529058138601b22efcdaf5d0b685f6717b52a2056b3787c25c`
- Library snapshot: data/session_framework.pinned.json — sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf`, source mtime 2026-11-28 14:21:20 Asia/Jerusalem, pinned 2026-11-28 14:21:31 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.13 gates

- Library: same live pin as v2.12/v2.11/v2.10, `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79`, sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf` (331 professor drills / 46 templates; product shows 125 drills / 46 templates). 1e untouched. v2.12 standalone sha256 still `875f67625e21cc6746d2ea820e3d8d1c047455602834a1d16ac9a6c5bd6a4e0f`.
- npm test: 575/575 (fail 0, 579.7s; incl. e2e).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0; live session_framework.json OK).
- lint:glossary: 0 display hits (product 0, batches 0).
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164, local 0) · 240 sessions / 1371 blocks, session rows 0, diagram notes 215. Report `/workspace/release-notes/v2.13-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · shown product library · 125 drills. Full pitches checked at 36 px in the landscape full-screen box (~740×360, tall pitches 360×740); overflow still at 360 px.
- lint:hebrew: UI 1114 strings · errors 0; library 47900e93 5708 texts · 15 spelling findings in 10 drills (report-only) · exit 0.
- lint:mobile-overlap: 125 shown diagrams · failing 0 · pairs 0 (stackNarrow on, 360px). Full pitches: overlap only (AABB); 36 px centres are lint:token-spacing in full-screen.
- lint:en-no-hebrew: shown drills 125, templates 46 · data 0, render 0, dom 0 · OK 0 hits.
- lint:token-spacing: 125 shown · failing diagrams 0 · failing pairs 0 · 36 px at 360 px; full pitches 36 px in landscape ~740×360 (tall full pitches 360×740) · exit 0.
- lint:diagram-phases: overlay 5 · issues 0 · blocking 0.
- lint:batch-parity: OK 124 drills (v27 + v28 + v29 + v210), 0 diffs vs standalone `__INLINE_DATA__`.
- print-rtl: OK · 75 numeric runs · 6213 Hebrew word pairs · 571/571 lines in order · min full-print LCS 98.4%.
- Gate run: 2026-11-28 19:27–19:39 Asia/Jerusalem. Publish was not run. v2.6–v2.12 releases were not overwritten. There is no v2.7.1.

## Notes
# v2.13

תצוגת מסך מלא למגרש מלא, ותיקוני קואורדינטות בשכבת המוצר לשלושה תרגילים שהוסתרו ב-v2.11. בלי לערוך את ספריית הפרופסור. בלי פרסום.

1. **הגדלה בלחיצה למגרש מלא (הגדרה כללית, לא לפי מזהה):**
   - מגרש מלא: `max(L,W) ≥ 90` ו-`min(L,W) ≥ 50`, או `pitch.surface === 'full'`. יריעת תחנות (למשל 60×91 לשני מגרשים 60×64) איננה מגרש מלא.
   - דיאלוג נגיש (`role="dialog"`, Esc, כפתור חזרה ב-history) עם כפתור עברית/אנגלית. במובייל: `screen.orientation.lock('landscape')`, ואם נכשל — סיבוב 90° ב-CSS. מגרש מלא גבוה (למשל 64×100) מיושר לציר הארוך של המסך (פריסה 360×740 + סיבוב).
   - `lint:token-spacing` / `lint:diagram-fit`: במגרש מלא — 36 פיקסלים בין מרכזים בתצוגת המסך המלא (לרוחב ~740×360). בתוך השורה, מגרש מלא חייב 0 חפיפה (`lint:mobile-overlap`, רק AABB; בלי רף 36 פיקסלים ב-360px). כל שאר התרשימים נשארים 36 פיקסלים ב-360px.

2. **תיקוני קואורדינטות רק ב-`data/diagram-coord-overrides.json`** (שכבת מוצר בזמן רינדור, בלי שינוי `session_framework.pinned.json` ובלי שינוי גיאומטריית המקור ב-`data/drills.json`):
   - `drill-u17-tda-prac-6v5-break` — הזזת מיקום מועדף של תגי סדר 5 ו-6 בתחנה 2 (בלי שינוי שחקנים, חיצים או מספרים בטקסט).
   - `drill-u15-tad-main-8v7-rest-defence` — הזזת שני קונוסים ב-1.8 מ' ימינה, על בד הציור.
   - `drill-u17-tad-main-9v9-recover-shape` — הזזת בלם 2 ב-0.9 מ' הרחק מהשוער, לביטול חפיפת AABB.

3. **הוחזרו לתצוגה** חמשת התרגילים שהוסתרו ב-v2.11, אחרי שעברו את כל השערים: `drill-u13-rondo-11v11-shape-then-break`, `drill-u15-ssg-11v11-conditioned`, `drill-u17-tda-prac-6v5-break`, `drill-u15-tad-main-8v7-rest-defence`, `drill-u17-tad-main-9v9-recover-shape`. המוצר מציג 125 תרגילים.

## נשאר לשבוע הבא

- 28 תרגילי overlay מ-v2.6 ו-3 תבניות מקומיות נשארים מוסתרים (לא לגעת, לא לשכתב, לא להגיש כחלופה).
- להמיר עוד תרגילים לשלבים (`diagram.phases`), באותה שיטה: overlay שלנו בלי לערוך את ספריית הפרופסור, רק היכן שסדר החיצים חד-משמעי.
