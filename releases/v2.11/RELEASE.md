# v2.11

- Build time: 2026-11-28 17:38:02 Asia/Jerusalem
- standalone.html: 6726172 bytes, sha256 `dd12c28b9bca0d22555b4f1fd015d8bc09dcb71396fa669e84c3c122eae7a6ec`
- Library snapshot: data/session_framework.pinned.json — sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf`, source mtime 2026-11-28 14:21:20 Asia/Jerusalem, pinned 2026-11-28 14:21:31 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.11 gates

- Library: same live pin as v2.10, `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79`, sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf` (331 professor drills / 46 templates; product shows 120 drills / 46 templates). 1e `/workspace/uefa-framework/session_framework.json` md5 `abded39e8184404d267e730254c35855` untouched. v2.10 standalone sha256 still `f0eb50f7c75c2673ff4be27d4cc07ee46e11ea0a9827dee756f6e0d0bbab274e`.
- npm test: 564/564 (fail 0, 515.9s; incl. e2e).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0; live session_framework.json OK; diagram v2 228/331).
- validate-scaling: 331 drills, 12390 (N, gk) combos, 0 errors, 0 flagged.
- lint:glossary: 0 display hits (product 0, batches 0); matcher-input excluded 47.
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164, local 0) · 240 sessions / 1371 blocks, session rows 0, diagram notes 177. Report `/workspace/release-notes/v2.11-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · shown product library · 120 drills (same 36px / overflow thresholds; `--live` still lints the pinned 331).
- lint:hebrew: UI 1102 strings · errors 0; library 47900e93 5708 texts · 15 spelling findings in 10 drills (report-only) · exit 0.
- lint:mobile-overlap: 120 shown diagrams · failing 0 · pairs 0 (stackNarrow on, 360px).
- lint:en-no-hebrew: shown drills 120, templates 46 · data 0, render 0, dom 0 · OK 0 hits.
- lint:token-spacing: 120 shown · failing diagrams 0 · failing pairs 0 · min 36px at 360px · exit 0.
- print-rtl: OK · 67 numeric runs · 6072 Hebrew word pairs · 574/574 lines in order · min full-print LCS 98.4%.
- Five leftover shown drills were hidden before this run (captain 28.11.2026 17:12 Asia/Jerusalem): `drill-u13-rondo-11v11-shape-then-break`, `drill-u15-ssg-11v11-conditioned`, `drill-u17-tda-prac-6v5-break`, `drill-u15-tad-main-8v7-rest-defence`, `drill-u17-tad-main-9v9-recover-shape`. Full-screen view for full pitches was deferred. 28 overlays and 3 local templates stay hidden.
- Gate run: 2026-11-28 17:27–17:36 Asia/Jerusalem. Publish was not run. v2.6–v2.10 releases were not overwritten. There is no v2.7.1.

## Notes
# v2.11 notes

### v2.11: מפרט השרטוט, מיקום תוויות כללי, הסתרת חמישה תרגילים שנשארו כושלים

- **ספרייה:** אותה נעיצה כמו v2.10, `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79`, sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf` (331 תרגילים ו־46 תבניות אצל הפרופסור). לא נטען מ־1e (`abded39e`, לא נדרס). המוצר מציג **120 תרגילים / 46 תבניות** (125 מ־v2.10 פחות חמישה שהוסתרו, ראו למטה). 28 overlays ו־3 תבניות מקומיות נשארים מוסתרים.
- **שרטוט v2.11:** לא מקטינים אסימונים. קוטר 28 פיקסלים (מילוי 24 + טבעת לבנה 2). S_min 36 פיקסלים בין מרכזים ברוחב 360px; קודם zoom לשטח, אחר כך `relaxTokens` עד 1.5 מ' / 40 חזרות. מיקום תוויות כללי (`placeLabels211`): מועמדים, AABB מול אסימונים/קונוסים/שערים/תוויות, קווי מנהיג; ה־viewBox יכול לגדול לגובה בלבד, לא מעבר לתקרת CSS 560px.
- **שאלה 4 (§15) נסגרה** (הפרופסור, 28.11.2026 16:25 שעון ישראל; המעצב עדכן את המפרט ב־16:26): `half` מותר רק בחלקי Play של PTP (`phaseRole: play`, או `play-1`/`play-2`) ובתרגילי `isPhaseOfPlay`. בחלק ה-Train (רונדו, 1v1–4v4, תחנות, `practice`/`activation`) מציגים `zoom` לשטח האמיתי, לא חצי מגרש. Train גובר על `isPhaseOfPlay` שגוי. משטח מפורש ב־`pitch.surface` גובר. U9–U12 לעולם לא מקבלים full מרומז.
- **שאלה 6 אושרה:** מסירה = קו רציף, תנועה = קו מקווקו.
- **הסתרה (הקפטן, 28.11.2026 17:12 שעון ישראל):** הוסתרו חמשת התרגילים המוצגים שעדיין נכשלו ב־lint:mobile-overlap / lint:token-spacing / lint:diagram-fit אחרי העבודה על המפרט. ראו «נשאר לשבוע הבא». `data/session_framework.pinned.json` לא נערך.
- **תצוגת מסך מלא למגרש מלא** (החלטת הקפטן, אפשרות ג, 16:24) נדחתה ל־v2.12 — לא הוקפאה עבודה חלקית.
- sha של v2.10 standalone נשאר `f0eb50f7c75c2673ff4be27d4cc07ee46e11ea0a9827dee756f6e0d0bbab274e`. קפיאות v2.6–v2.10 לא נדרסו. לא הורץ publish.

## נשאר לשבוע הבא

1. v2.12: הוספת שלבים (phases) לשרטוט.
2. **תצוגת מסך מלא למגרש מלא** (החלטת הקפטן, אפשרות ג, 16:24 שעון ישראל) — נדחתה ב־17:12 ולא הוקפאה חלקית: דיאלוג נגיש (Esc/חזרה, כפתור עברית/אנגלית), אופקי במובייל, 36 פיקסלים במסך מלא; במגרש מלא 24 פיקסלים בשורה והחפיפה במובייל 0. «מגרש מלא» לפי שטח/פורמט, לא לפי מזהה.
3. חמישה תרגילים שהוסתרו ב־v2.11 כי נכשלו בשערי השרטוט אחרי zoom + פיזור 1.5 מ' ומיקום תוויות כללי (הקפטן, 28.11.2026 17:12 שעון ישראל):
   - `drill-u13-rondo-11v11-shape-then-break` — מגרש מלא 11v11; לא מגיע ל־36 פיקסלים בין מרכזים ב־360px (הכי קצר 31.3px).
   - `drill-u15-ssg-11v11-conditioned` — מגרש מלא 11v11; לא מגיע ל־36 פיקסלים בין מרכזים ב־360px (הכי קצר 35.6px).
   - `drill-u17-tda-prac-6v5-break` — חפיפת תווית–תווית: שני תגי סדר נלחצים מול תקרת הגובה 560px.
   - `drill-u15-tad-main-8v7-rest-defence` — שתי חפיפות שחקן–קונוס; הרחקת הקונוסים הייתה מורידה את ריווח השחקנים מתחת ל־36 פיקסלים בתוך תקרת ה־1.5 מ'.
   - `drill-u17-tad-main-9v9-recover-shape` — חפיפת AABB בין שני שחקנים (המרחק בין המרכזים ≥36 פיקסלים באלכסון, התיבות עדיין חופפות).
4. שאלות פתוחות מ־§15 של מפרט השרטוט (v211-diagram-spec.md), **חוץ משאלות 4 ו־6 שנסגרו**:
   - 1. ערכת pale כברירת מחדל?
   - 2. תווית ×N דו-לשונית (נסגר חלקית: לפי שפת הממשק).
   - 3. כפתור הגדלה למסך מלא — ראו סעיף 2 לעיל (נדחה).
   - **4. U9–U12 ו-`half`: נסגר** (הפרופסור, 28.11.2026 16:25 שעון ישראל).
   - 5. מוקאפ u-3v3+N (אין תרגיל בשם זה בספרייה).
   - 6. **מוסכמת החצים אושרה:** מסירה = קו רציף, תנועה = קו מקווקו.
   - שאר הסעיפים: לפי ברירות המחדל שבמסמך.
