# הצעה טכנית v2 — MVP ליצירת אימוני כדורגל למאמנים

**פרויקט:** Soccer Trainer  
**תאריך:** 6 בנובמבר 2026  
**סטטוס:** v2 — הצעה, לא יישום

### Changelog
| גרסה | שינוי |
|------|--------|
| v1 | Stack סטטי, מודל בסיסי, rule-based, i18n, החלטות פתוחות |
| v2 | משוב מאמן שטח (מודל+פלט+דיאגרמות), צ'קליסט פרקטיות+validator, ניסיון 30 יום ואז הרשמה **חינמית**, backend ל-entitlement בלבד; נתיב תשלום **לא מתוכנן**; backend/LLM **לא מאושרים — אפס עלות עכשיו** |

**כיוון מאושר:** static-first · generator rule-based · AI אופציונלי מאוחר יותר.

---

## 1. Stack

| שכבה | בחירה | הערה |
|------|--------|------|
| Frontend | HTML/CSS/vanilla JS (ES modules), בלי build | מובייל-ראשון, RTL |
| תוכן | JSON ב-repo + JSON Schema | מאומת ב-CI / `node --test` |
| Hosting | GitHub Pages / Netlify / Vercel | סטטי + PWA |
| Backend (רזה) | **לא מאושר כעת** — הכל מקומי | בעתיד אפשר Supabase; **עלות אפס עכשיו**, בלי חשבונות בתשלום |
| Generator | Client-side, deterministic (seed) | לא תלוי בשרת |

**החלטת עלות (אורן):** אפס עלויות נוספות בשלב זה. אין LLM, אין שירותי ענן בתשלום, אין חשבונות שעלולים לחייב. הכל רץ מקומית ובחינם.

**Backend בעתיד בלבד (לא מאושר):** Supabase או מקביל — רק אם יאושר במפורש. עד אז trial/הרשמה הם stub ב-`localStorage`.

---

## 2. מודל נתונים

זרימה: `CoachRequest` → (`SessionTemplate` + `Drill[]`) → מועמד `GeneratedSession` → **`validateSession`** → תוצאה או דחייה.

### CoachRequest
```json
{
  "birthYear": 2015,
  "ageCategory": "ילדים-ט",
  "level": "בינוני",
  "players": 14,
  "goalkeepers": 1,
  "coaches": 1,
  "durationMin": 75,
  "theme": "מסירות",
  "equipment": { "balls": 8, "cones": 20, "bibs": 10, "miniGoals": 2, "goals": 0 },
  "pitchType": "half",
  "field": { "lengthM": 50, "widthM": 30 },
  "language": "he"
}
```
- `pitchType`: `full` | `half` | `quarter` | `small-sided` | `indoor` (+ מידות מפורשות או fraction).
- **גיל ישראלי:** קלט שנת לידה → מיפוי לקטגוריה (ילדים ט׳, נערים ג׳ וכו׳) לפי עונה. טבלת מיפוי placeholder ב-`data/age-categories.json` עד אישור מומחה UEFA / מאמן.
- ציוד = **כמויות**, לא רשימת בוליאנים.

### SessionTemplate
פאזות עם `timeShare` + `transitionMin` (ברירת מחדל 2–4, מ-`rules-config`).

**חשבון זמן (דוגמה 75 דק׳, 5 פאזות, מעבר 3 דק׳):**
```
transitions = (phases - 1) × transitionMin     → 4 × 3 = 12
budgetForDrills = durationMin - transitions      → 75 - 12 = 63
phaseDuration[i] = round(budgetForDrills × timeShare[i])
```
סכום הפאזות + המעברים ≤ `durationMin` (כלל ⛔).

### Drill
```json
{
  "id": "pass-triangle-01",
  "name": { "he": "משולש מסירות", "en": "Passing triangle" },
  "areaM": { "length": 20, "width": 15 },
  "groups": 3,
  "stations": 1,
  "equipmentCounts": { "balls": 3, "cones": 6, "bibs": 0, "miniGoals": 0, "goals": 0 },
  "equipmentScalesWithPlayers": false,
  "adaptations": {
    "oddPlayer": "joker",
    "shortNumbers": "shrink-area-3v3",
    "noMiniGoals": "cones-as-goal"
  },
  "variations": { "easier": ["הגנה פסיבית"], "harder": ["מקסימום 2 מגעים"] },
  "workRest": { "reps": 4, "workSec": 90, "restSec": 30 },
  "setupId": "triangle-grid",
  "setupTags": ["cones-triangle"],
  "diagram": { "type": "spec", "elements": [] },
  "ageBands": ["ילדים-ט", "ילדים-י"],
  "minPlayers": 6, "maxPlayers": 16,
  "themes": ["מסירות"], "phaseTypes": ["טכני"],
  "coachingPoints": { "he": ["גוף פתוח"], "en": ["open body"] },
  "whatToLookFor": { "he": "מעל 5 מסירות רצופות", "en": "..." }
}
```

### דיאגרמה (חובה ב-MVP)
**המלצה:** JSON diagram spec → רינדור ל-SVG בצד לקוח (שחקנים, קונוסים, שערים, חצים, מידות). יתרונות: עריכה קלה, RTL/print ידידותי, בלי נכסי תמונה. חלופה: קובץ SVG סטטי — פחות גמיש.

### GeneratedSession
בקשה + `templateId` + `seed` + פאזות (כל אחת עם `durationMin`, `drill`, `alternatives[2–3]` מדורגות) + `validation` + `timeline[]` (שעות אמיתיות).

### קליטת תוכן UEFA
JSON מגרסה ב-repo (`_schemaVersion`, `_note`) + JSON Schema; או `scripts/import-spreadsheet.mjs` מ-CSV/xlsx. עד שהמומחה מספק — הכל מסומן example.

---

## 3. Generator + Validator (צ'קליסט פרקטיות)

1. סינון לפי גיל / נושא / סוג פאזה / שחקנים / ציוד / שטח.
2. ניקוד **setup-continuity** (העדפת אותו `setupId` / הרחבה).
3. לכל פאזה: 2–3 חלופות מדורגות (לא regenerate אקראי); deterministic עם `seed`.
4. בדיקת כמויות ציוד מצטברות ושטח מול המגרש.
5. **`validateSession(session, request, rulesConfig)`** על כל מועמד וכל חלופה:
   - הפרת ⛔ → דחייה (לא מוצג למאמן).
   - שאר הסעיפים → `warnings[]`.

### `data/rules-config.json`
כל סף מספרי **רק כאן** (לא בקוד), עם:
```json
{ "_note": "pending UEFA expert confirmation", "_source": "coach-practicality-checklist.md" }
```
דוגמאות לשדות: `maxQueueWaitSec`, `transitionMinDefault`, `transitionMinRebuild`, `drinkBreakMinNormal` / `Hot`, `hotTempC`, `minActivePlayRatio`, `minGameRatioAges9to12`, `maxDrillMinByAge`, `minGapBetweenStationsM`, `areaPerPlayerPossessionM2`, `forbidBallLessFitnessAges`, …

מימוש בפועל: `js/validator.js` (טהור) + בדיקות ב-`tests/` לכל כלל ⛔.

### מיפוי צ'קליסט → אכיפה ב-MVP

| סעיף צ'קליסט | סוג | מימוש מתוכנן |
|--------------|-----|----------------|
| 1.1 תרגיל בטווח min–max שחקנים | ⛔ | enforced |
| 1.2–1.6 עודף / אי-זוגי / הגעה חלקית / תחנות / איזון | רגיל | warning (דורש שדות adaptations בספרייה) |
| 1.7 זמן המתנה בתור ≤ 30 שנ׳ | רגיל | warning (`maxQueueWaitSec`) |
| 2.1 שטח תרגיל נכנס במגרש | ⛔ | enforced |
| 2.2–2.6 הגדרת חצי מגרש / רבע / שטח לשחקן / שער גדול | רגיל | warning / חלקית enforced לשער |
| 3.1 כמויות ציוד ≤ מה שהוזן | ⛔ | enforced (גם מצטבר) |
| 3.2–3.6 חלופות ציוד / ציוד נדיר | רגיל | warning |
| 4.1 מאמן לבד → אין תחנות מקבילות שונות | ⛔ | enforced |
| 4.2–4.5 נראות / מגיש / מעבר / הסבר קצר | רגיל | warning / not yet (תוכן) |
| 5.* רמות / קל-קשה | רגיל | warning אם חסר `variations` |
| 6.1 סכום זמנים + מעברים ≤ משך | ⛔ | enforced |
| 6.2–6.7 מעברים / שתייה / איחורים / שיחה / % פעיל / % משחק | רגיל | warning (+ חישוב מ-rules-config) |
| 7.1 אין כושר בלי כדור בגילאי 9–12 | ⛔ | enforced |
| 7.2–7.5 משך ריכוז / כדור / שפה / עצימות בוגרים | רגיל | warning |
| 8.1 אין בעיטות לכיוון תחנה שכנה | ⛔ | enforced (מטא-דאטה כיוון/אזור) |
| 8.2 אין בעיטה לשער מסוכנת בלי שוער מתאים | ⛔ | enforced |
| 8.3–8.7 מרווח / שערים / חימום / מגע / חום | רגיל | warning |
| 9.1 שרטוט חובה | ⛔ | enforced (אין תרגיל בלי `diagram`) |
| 9.2–9.9 שדות כרטיס + סדר תצוגה | רגיל | enforced בסדר ה-UI (דיאגרמה ראשונה) |
| 9 ברמת אימון: סיכום / ציר זמן / מצב מגרש / A4 / החלף / עברית פשוטה | רגיל | enforced ב-UI (PWA/print/alternatives); מונחים טכניים — i18n |

תרחישי QA הקשים מהצ'קליסט → מקרי בדיקה ב-`tests/scenarios.test.js`.

---

## 4. פלט ו-UX

**כרטיס תרגיל — סדר חובה (לפי צ'קליסט §9):**  
1) שרטוט SVG · 2) שם קצר · 3) זמן / שינוי כלל · 4) מה צריך · 5) איך מחלקים · 6) איך זה עובד · 7) נקודות אימון · 8) קל/קשה · 9) מה לחפש.

**מצב מגרש (טלפון):** פונט גדול, פאזה אחת למסך, טיימר לפי `workRest`, הבא/הקודם, Wake Lock API כשנתמך.  
**Offline:** Service Worker / PWA cache.  
**הדפסה:** עמוד A4 אחד, קומפקטי, דיאגרמות קטנות (`@media print`).  
**החלפת תרגיל:** 2–3 חלופות שעברו validator.

ממשק בעברית פשוטה — בלי מונחי קוד (לא PTP / phase / theme באנגלית למשתמש).

---

## 5. i18n

`i18n/he.json` + `i18n/en.json`; `lang`/`dir` על `<html>`; CSS logical properties. תוכן תרגילים דו-לשוני בשדות.

---

## 6. ניסיון 30 יום → הרשמה חינמית

**מדיניות מאושרת:** אחרי 30 יום המשתמש נרשם בחינם (שם + אימייל). **תשלום לא מתוכנן.**

### מעקב trial — אפשרויות

| אפשרות | חיכוך | קל לעקוף? | הערה |
|--------|--------|-----------|------|
| localStorage בלבד | נמוך | כן (ניקוי דפדפן) | מתאים ל**פרוטוטיפ** |
| מזהה מכשיר אנונימי בשרת | בינוני | בינוני (מכשיר חדש) | בלי אימייל |
| **חשבון קל בהרשמה / בסוף trial** (magic link או Google) | בינוני | נמוך | trial מחובר לחשבון |

**המלצה למוצר:** Supabase Auth (magic link ו/או Google) + רשומת entitlement בשרת (`trialStartedAt`, `trialEndsAt`, `plan`).  
**בפרוטוטיפ:** שער trial מקומי בלבד — stub ששומר `{ name, email, trialStartedAt }` ב-`localStorage`, בלי מסך תשלום ובלי שרת.

### מודל entitlement
```json
{ "plan": "trial" | "registered", "trialStartedAt": "...", "trialEndsAt": "...", "status": "active" | "expired" }
```
- בטעינת האפליקציה: בדיקת סטטוס.
- Offline: grace קצר (למשל 72 שעות מהבדיקה האחרונה המוצלחת) — ערך ב-`rules-config` / קונפיג אפליקציה.
- אחרי פקיעה: חסימת יצירה חדשה עד הרשמה חינמית → `plan: registered`.

### עלויות (מאומתות מדפי תמחור רשמיים, נוב׳ 2026)

| שירות | Free / התחלה | מתי מתחילים לשלם | מקור |
|--------|----------------|-------------------|------|
| **Supabase** | $0; 2 פרויקטים; 500 MB DB; 50K MAU; 5 GB egress; pause אחרי שבוע חוסר פעילות | Pro מ-$25/חודש (כולל $10 compute credits לפרויקט Micro אחד); מעבר ל-Pro כשצריך בלי pause / יותר מ-2 פרויקטים / מעבר ל-50K MAU | https://supabase.com/pricing |
| **Firebase** | Spark ללא עלות (מכסות); Auth ~50K MAU; Firestore 1 GiB + 50K reads/יום | Blaze pay-as-you-go אחרי המכסות; Functions רק ב-Blaze | https://firebase.google.com/pricing |
| **Vercel** | Hobby $0 (שימוש אישי; מגבלות העברה/בקשות) | Pro $20/חודש לשימוש מסחרי/צוות | https://vercel.com/pricing |
| **Netlify** | Free $0 עם 300 credits/חודש (hard limit) | Personal $9 / Pro מ-$20 כשנגמרים credits או לצוות | https://www.netlify.com/pricing |

**שורה תחתונה לעלות MVP:** Static hosting חינמי + Supabase Free ≈ **$0** כל עוד יש פעילות קלה (כדי לא להיכנס ל-pause) ומתחת ל-50K MAU. עלייה צפויה ראשונה: Supabase Pro (~$25) אם חייבים uptime בלי pause או סביבת staging נפרדת.

תשלום / סליקה: **לא מתוכנן** (אין Stripe / Cardcom ברשימת ההחלטות).

### פרטיות
המשתמשים הם **מאמנים**, לא קטינים. אוספים מינימום (שם, אימייל). חובה: מדיניות פרטיות + תנאי שימוש. בקצרה מול חוק הגנת הפרטיות בישראל: מטרת שימוש ברורה, הסכמה, אבטחה סבירה, זכות עיון/תיקון/מחיקה — ייעוץ משפטי לפני עלייה לאוויר.

---

## 7. בדיקות

- Unit ל-generator (seed, continuity, alternatives).
- Unit ל-validator — **חובה לכל כלל ⛔**.
- תרחישי QA מהצ'קליסט (6 השורות בטבלה).
- JSON Schema ל-drills / templates / rules-config.
- Smoke: `python3 -m http.server` + `curl`.

---

## 8. החלטות פתוחות לאורן

**הוחלט:** שפות he+en מהיום הראשון; פרוטוטיפ פנימי בלבד (בלי קישור ציבורי / דיפלוי).

1. **Budget / backend:** אפס עלות כעת (מאושר). מתי (אם בכלל) לאשר backend בעתיד?
2. **שיטות התחברות (למוצר):** magic link / Google / שניהם? (בפרוטוטיפ: stub מקומי)
3. **AI:** האם בכלל בשלב מאוחר לניסוח בלבד?
4. **פורמט תוכן UEFA:** Spreadsheet לעריכת המומחה, או JSON ישירות?
5. **מי מאשר מיפוי קטגוריות גיל** (שנת לידה → ילדים ט׳ / נערים ג׳ וכו׳) — מומחה UEFA, מאמן שטח, או שניהם?
6. **תשלום:** לא מתוכנן (הרשמה חינמית אחרי trial).

---

## נספח — ספייק קיים

```
soccer-trainer/
  css/          (ריק)
  data/         (ריק)
  js/           (ריק)
  tests/        (ריק)
  docs/
    tech-proposal.md              ← מסמך זה (v2)
    coach-practicality-checklist.md
```
אין קוד אפליקציה עדיין — תיעוד בלבד.


## Product rule — full 11v11 min age (updated)

**Oran final decision (2026-11-06):** `full11v11MinAge = 13` (U13 / ילדים ב׳, born 2014 in season 2026/27). U9–U12 use small-sided games linked to 11v11 principles; an 11v11 request at U12 or younger redirects to focused phases of play with an explanation. Validator AC-PRO-09 hard-fails full 11v11 below U13. Boundary tests: U12 (2015) vs U13 (2014). Israeli category labels in `age-categories` match the UEFA expert file (born 2014 = ילדים ב׳ = U13); the expert file’s older product note of min age 14 is overridden by this decision. See `docs/full11v11-age-decision.md`.
