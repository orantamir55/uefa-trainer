# v2.12

- Build time: 2026-11-28 18:20:28 Asia/Jerusalem
- standalone.html: 6737680 bytes, sha256 `875f67625e21cc6746d2ea820e3d8d1c047455602834a1d16ac9a6c5bd6a4e0f`
- Library snapshot: data/session_framework.pinned.json — sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf`, source mtime 2026-11-28 14:21:20 Asia/Jerusalem, pinned 2026-11-28 14:21:31 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.12 gates

- Library: same live pin as v2.11/v2.10, `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79`, sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf` (331 professor drills / 46 templates; product shows 120 drills / 46 templates). 1e untouched. v2.11 standalone sha256 still `dd12c28b9bca0d22555b4f1fd015d8bc09dcb71396fa669e84c3c122eae7a6ec`.
- npm test: 570/570 (fail 0, 525.5s; incl. e2e).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0; live session_framework.json OK).
- validate-scaling: 331 drills, 12390 (N, gk) combos, 0 errors, 0 flagged.
- lint:glossary: 0 display hits (product 0, batches 0).
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164, local 0) · 240 sessions / 1371 blocks, session rows 0, diagram notes 177. Report `/workspace/release-notes/v2.12-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · shown product library · 120 drills.
- lint:hebrew: UI 1107 strings · errors 0; library 47900e93 5708 texts · 15 spelling findings in 10 drills (report-only) · exit 0.
- lint:mobile-overlap: 120 shown diagrams · failing 0 · pairs 0 (stackNarrow on, 360px).
- lint:en-no-hebrew: shown drills 120, templates 46 · data 0, render 0, dom 0 · OK 0 hits.
- lint:token-spacing: 120 shown · failing diagrams 0 · failing pairs 0 · min 36px at 360px · exit 0.
- lint:diagram-phases: overlay 5 · issues 0 · blocking 0.
- print-rtl: OK · 67 numeric runs · 6072 Hebrew word pairs · 574/574 lines in order · min full-print LCS 98.4%.
- Gate run: 2026-11-28 18:10–18:19 Asia/Jerusalem. Publish was not run. v2.6–v2.11 releases were not overwritten. There is no v2.7.1.

## Notes
# v2.12 notes

### v2.12: שלבים בשרטוט (מינימלי), בלי לגעת בספרייה של הפרופסור

- **בסיס:** v2.11, `releases/v2.11/standalone.html` sha256 `dd12c28b9bca0d22555b4f1fd015d8bc09dcb71396fa669e84c3c122eae7a6ec`. אותה נעיצה `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79`. לא נטען מ־1e. המוצר עדיין מציג 120 תרגילים / 46 תבניות. sha של v2.11 לא השתנה.
- **סכמה:** `diagram.phases[]` אופציונלי, 2–4 פריטים. לכל שלב `label: {he,en}` ו־`orders` — מספרי ה־`order` של החיצים שמוצגים בשלב. הכי פשוט שעובר ולידציה. תרגיל בלי שלבים מצויר בדיוק כמו ב־v2.11.
- **תצוגה:** לשוניות «שלב 1/2/3» / «Phase 1/2/3» מעל השרטוט (מובייל-ראשית, נגישות: tablist / tab / tabpanel, חצים במקלדת). ברירת המחדל היא שלב 1. השלבים מצטברים: שלב k מציג חיצים 1…k.
- **הדפסה:** בגיליון השדה / הגיליון החד-עמודי מודפס **שלב 1 בלבד**, כדי לא לשבור את בדיקת העמוד האחד. ב־print-full כל השלבים מופיעים זה מתחת לזה, עם כותרת השלב.
- **המרה:** חמישה תרגילים מוצגים, בלי תוכן חדש, מתוך סדר החיצים הקיים (רק כשהסדר חד-משמעי, 2–4 ערכים רציפים מ־1). זה אוברליי מוצר ב־`data/diagram-phases.json` בלבד — לא נערכו `session_framework.pinned.json` ולא התרשימים ב־`data/drills.json`:
  - `drill-u17-tda-main-8v7-counter` (ריצת המקבל סדר 2, מסירה סדר 3) — 4 שלבים
  - `drill-u17-sp-prac-7v6-att-corner` — 3 שלבים
  - `drill-u15-ssg-prac-8v8` — 2 שלבים
  - `drill-u9-rondo-p1-4v2-break` — 4 שלבים
  - `drill-u14-fin-act-4v3-cross` — 4 שלבים
- **שער:** `lint:diagram-phases` בודק התאמה לסדר המכני, תוויות, טווח «שלב N» בטקסט, ושאין phases בנעיצה או ב־drills.json.

## נשאר לשבוע הבא

1. המרת עוד תרגילים לשלבים (אותו אוברליי מכני, בלי לגעת בספרייה של הפרופסור).
2. **תצוגת מסך מלא למגרש מלא** (החלטת הקפטן, אפשרות ג, 16:24 שעון ישראל) — נדחתה ב־v2.11 (17:12) ולא הוקפאה חלקית.
3. חמישה תרגילים שהוסתרו ב־v2.11 כי נכשלו בשערי השרטוט:
   - `drill-u13-rondo-11v11-shape-then-break` — מגרש מלא 11v11; לא מגיע ל־36 פיקסלים בין מרכזים ב־360px (הכי קצר 31.3px).
   - `drill-u15-ssg-11v11-conditioned` — מגרש מלא 11v11; לא מגיע ל־36 פיקסלים בין מרכזים ב־360px (הכי קצר 35.6px).
   - `drill-u17-tda-prac-6v5-break` — חפיפת תווית–תווית: שני תגי סדר נלחצים מול תקרת הגובה 560px.
   - `drill-u15-tad-main-8v7-rest-defence` — שתי חפיפות שחקן–קונוס; הרחקת הקונוסים הייתה מורידה את ריווח השחקנים מתחת ל־36 פיקסלים בתוך תקרת ה־1.5 מ'.
   - `drill-u17-tad-main-9v9-recover-shape` — חפיפת AABB בין שני שחקנים (המרחק בין המרכזים ≥36 פיקסלים באלכסון, התיבות עדיין חופפות).
4. v2.12 נשאר: שאלות פתוחות מ־§15 (חוץ מ־4 ו־6 שנסגרו ב־v2.11).
