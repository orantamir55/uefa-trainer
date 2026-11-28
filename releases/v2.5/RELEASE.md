# v2.5

- Build time: 2026-11-20 21:51:10 Asia/Jerusalem
- standalone.html: 8481105 bytes, sha256 `e212898f7b885229bc3ae77416f2eabb9a6a6dcb2ca18e6e00df28aeb73bf105`
- Library snapshot: data/session_framework.pinned.json — sha256 `fdf268c0471191db9810c750d210a386bb8d9786228d827268a96d4a6186c3be`, source mtime 2026-11-20 21:08:00 Asia/Jerusalem, pinned 2026-11-20 21:09:29 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
- Library: /workspace/uefa-framework/session_framework.json md5 0be7b8ef8ce390639ab2c7be8e7729ca (pinned sha256 fdf268c04711…; 46 sessions, 281 drills, 114 with diagram v2)
- npm test: 486/486 (incl. e2e index + standalone, harsh bank, schema v2 sweep, never-message-only, diagram v2 60 tests, hidden-drills)
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0)
- validate-scaling: 281 drills, 10842 (N,gk) combos, 0 errors, 0 flagged
- build:standalone OK (dist/standalone.html)
- print-rtl: OK, 537/537 lines in order, min full-print LCS 99.8%, 4705 Hebrew word pairs
- Gate run: 2026-11-20 21:48 Asia/Jerusalem (one final run)

## Notes
### v2.5: תרשימי v2 ו«המהות»
- **ספרייה:** session_framework.json md5 0be7b8ef8ce390639ab2c7be8e7729ca (281 תרגילים, 46 תבניות, 114 תרגילים עם diagram v2).
- **תרשימי v2:**
  - מנוע חדש (js/diagram.js) לפי design-spec §17. viewBox במטרים, וסמלים בגודל קבוע בפיקסלים: שחקן 22px ושוער 20px.
  - סוגי קווים: מסירה רציפה, תנועה מקווקוות, כדרור גלי, בעיטה כפולה. לכל חץ יש מספר רצף, ולכל תרשים יש מקרא.
  - שוער בצבע הקבוצה (side, או הסקה לפי השער שהוא עומד בו). התווית בעברית היא «ש».
  - direction=both: חץ אנכי כשהשערים למעלה ולמטה, ובלי שערים אין חץ.
  - רכיבים חדשים: line, teamLabels ו-roleLabels (במקרא).
- **«המהות»:** בראש כל כרטיס, מהבלוק בתבנית או מהתרגיל. שורת «הבנו את הבקשה כך» לבקשה עמומה.
- **תיקוני מנוע:**
  - חצים נעצרים לפני הסמל, וראש החץ תמיד גלוי. חצי הלוך-חזור מוזזים זה מזה.
  - מספרי הרצף בשכבה העליונה: לא על שחקן, לא על כדור ולא על ראש חץ.
  - תוויות אזור לא נחתכות: רקע לבן, וכשאין מקום נקי מוצגת אות (A, B) והטקסט עובר למקרא.
  - שער קטן בגודל מינימלי ומעל השחקנים. כדור על שחקן מוצג ליד הרגליים. halo לבן לטקסט.
  - תוויות מידה תמיד גלויות.
  - בתרשימים באנגלית לא מוצג טקסט בעברית.
- **תרגילים מוסתרים (data/hidden-drills.json, קובץ המקור לא שונה):**
  - drill-u11-cover-p3-8v8-plus-2gk-cover-all-time: תרשים דחוס, לא מובן מהשרטוט.
  - drill-u9-cover-p3-7v7-cover-all-time: הלוחץ רץ אל שחקן בלי כדור, ואין רגע איבוד. ממתין לפרופסור אחרי 27.11.
  - לאף אחד מהם אין תחליף שאושר ע"י שתי הבודקות, ולכן בלוק P3 הוסר משתי תבניות הכיסוי.
- **אימוני 6 בלוקים:** כשאין תבנית מלאה מתאימה, האימון יוצא בלי P3 (droppedSlots). הזמן מחולק באופן יחסי והסכום שווה למשך שהתבקש. מוצגת שורה אחת למאמן: «בלוק אחד הושמט זמנית, והזמן חולק בין שאר הבלוקים», במסך ובהדפסה המלאה (לא בדף האחד).
- **נבדק בעין:** review15, recheck11, recheck6 ו-recheck1 (body-t3 עבר אצל ה-VAR).
- **נדחה לאחרי 27.11:**
  - outsideM ב-rondo;
  - teamLabels ו-roleLabels בנתונים;
  - תיקון ה-id 4v4 ב-body-t3 (בפועל 3 נגד 3 + נייטרל);
  - נתוני 1v1d (מסירה 4 חוצה את הכדרור) והכיסוי (שני תרגילי P3);
  - זום אוטומטי (קיים בסיס) ו-viewport/חיתוך;
  - 167 תרגילים בספרייה בלי diagram v2 (281 פחות 114) עדיין לא הומרו.
