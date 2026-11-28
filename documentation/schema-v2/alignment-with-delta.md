# יישור הסכמה ל-delta ולספריית אצווה 1

תאריך עדכון: 11.11.2026, 22:24 (שעון ישראל, Asia/Jerusalem)  
סטטוס: יישור תיעודי בלבד תחת `docs/schema-v2/`. אין שינוי ב-`js/` או ב-`data/`.  
מקורות: `/workspace/uefa-framework/schema_delta_v2.md`, `session_framework.json` (סכמה 2.0, 34 אימונים, 183 תרגילים), `session-taxonomy.json` (15/76).

כלל היישור: נתוני המומחה הם מקור האמת לשמות ולצורות, אלא אם השם שובר כלל קיים — ואחרי 11.11.2026 בערב, גם לפי שמונה ההחלטות שלמטה.

הסכמה מקבלת גם אימון בודד (הדוגמאות) וגם את מסמך הספרייה `session_framework.json` (`$defs.sessionFramework`).

---

## החלטות המומחה לשמונת הפריטים הפתוחים (יושמו בסכמה)

1. **אין פטור** לתרגילי fallback. `source` ו-`onLossOfPossession` / `onLossRule` **חובה בכל תרגיל**, כולל שני ה-phase-of-play. `YouthB` נשאר ערך תקין ב-`targetLicenceLevel` (`C` | `B` | `A` | `YouthB`).
2. **`primaryAgeBand`** חייב שם של רצועת הטקסונומיה: `U9-U10`, `U11-U12`, `U13`, `U14`, `U15-U16`, `U17-U19`, `senior`. לא `U11` / `U12`.
3. **`professionalSummary` הוא השם הקנוני.** `summary` מתקבל ככינוי **deprecated** (`deprecated: true` בסכמה). הוולידטור **חייב להזהיר** כשמופיע `summary` בלי `professionalSummary`. `sessionSummary` נשאר כינוי (לא deprecated) וחייב להסכים כששניהם קיימים.
4. **`fallback` חי ברמת האימון** (משפיע על כל חלקי ה-11v11), וחובה ב-`four-part-11v11`. `finalGame` רשאי להפנות אליו ב-`fallbackRef` (מזהה של `session.fallback.id`).
5. **יעד הספרייה הוא כ-715 תרגילים** (565 + כ-150 וריאנטים של 11v11 ל-U13+), באותו מבנה (`taxonomy`, `slotRole`, `poolScope`, `primaryAgeBand`, `ageAdaptations`). **ההרחבה קפואה עד שהמאמן מאשר את אצווה 1.** אין להרחיב את המאגר מעבר לאצווה 1 לפני האישור.
6. **`type` / `tag` הם מזהה הסלוט** (`P1`, `T2`, …), אותו ערך כמו `slotRole`. `P` / `T` **נגזרים** מהמזהה (P… = משחק, T… = אימון) ואינם הערך המאוחסן.
7. **`minDurationMin` חובה בבלוקי PTP** (רצפה כ-6 דק'; P4 כ-5). בחלקי four-part הוא **אופציונלי**.
8. **`structureModel: "four-part-11v11"` הוא הקנוני למבנה.** `formatId` הוא פורמט המשחק, ולכן ערכו באימוני U13+ הוא **`11v11`** (לא `four-part-11v11` ולא `eleven-v-eleven`). ב-PTP נשאר `pt-blocks` (כינוי ישן: `ptp`).

---

## מה יושר (סיכום קודם, מעודכן)

1. **`taxonomy.{mainCategory, subCategory}`** — חובה בכל אימון ובכל תרגיל. המנייה מ-`session-taxonomy.json` (15/76). אין להמציא מזהים.
2. **`sessionTopic`** — חובה בכל אימון. 15 מפתחות camelCase. מזהי הטקסונומיה ב-kebab-case הם מקור האמת לחיפוש ולכיסוי.
3. **שדות תרגיל:** `slotRole`, `poolScope` (P1, P4 ו-activation = `mainCategory`; השאר = `subCategory`), `primaryAgeBand`, `ageAdaptations[]`.
4. **`successCriteria`** — חובה ב-P4 וב-`finalGame`.
5. **`modernPrinciples[]`** — חובה ב-four-part-11v11 (אימון + כל חלק, ≥2); אופציונלי ב-PTP-blocks.
6. **`targetLicenceLevel`** — חובה בכל אימון ותרגיל; כולל `YouthB`.
7. **`references[]`** — `{name, url?, country, note}`; לפחות 1 באימון, אלא אם `source: "oran-example"`.
8. **מודל הבחירה:** PTP — 5 תרגילים מהמשנה (P2, T1, T2, T3, P3) ו-P1/P4 ממאגר הקטגוריה הראשית; four-part — 3 מהמשנה ו-activation מהקטגוריה הראשית. יעד אחרי האישור: כ-715 (ראו החלטה 5). **ההרחבה קפואה עד אישור המאמן לאצווה 1.**
9. **כינויים:** `duration` / `durationMin`, `numberOfPlayers` / `players` / `plannedPlayers`, `ages` + `ageBand`, `partType` + `partRole`. בלוק מצביע ל-`drillId` או מטמיע `drill`. תרשים: `elements` חובה; `pitch` או `canvas`.
10. **הדוגמאות עודכנו** לפי ההחלטות: `type`/`tag` = מזהה סלוט; U14 `formatId: "11v11"`, `fallback` ברמת האימון עם `id`, ו-`finalGame.fallbackRef`.

---

## תוצאות אימות (אחרי החלטות 1–8)

- שלוש הדוגמאות: **0 שגיאות**.
- `session_framework.json` כ-`sessionFramework`: **156 שגיאות** בסכמה, כולן בנתונים (הספרייה טרם עודכנה לסיבוב התיקון של המומחה).
  - 2 התרגילים הידועים, `pop-6v5-half-01` ו-`pop-unit-press-01`: חסר `source` וחסר `onLossOfPossession` / `onLossRule` (4 מופעים; צפוי עד סיבוב התיקון).
  - עדכונים שנדרשים לפי ההחלטות החדשות, עדיין לא בספרייה: 98 × חסר `minDurationMin` ב-14 אימוני PTP; 19 × `formatId` צריך להיות `11v11`; 7 תרגילי `oran-example` עם `primaryAgeBand: "U11"` במקום `U11-U12`; סשן #1 שומר `type`/`tag` כ-`P`/`T` במקום מזהה הסלוט.
- 34/34 אימונים נכשלים לפחות בשדה אחד מהנ״ל; 9/183 תרגילים נכשלים (7 אורן + 2 fallback).
- **אזהרות וולידטור (לא שגיאה):** 33 אימונים עם `summary` בלי `professionalSummary` (כינוי deprecated).

---

## TODO — הדלתא הבאה (שמות שדות טרם הונפקו; אין להמציא שמות)

- שדות לבעיטות חומות / set-piece: wall, trigger, roles — **שמות השדות יגיעו בדלתא הבאה.** כאן רק מקום שמור.
- תפקידים לשחקני עודף (surplus players) — **שמות השדות יגיעו בדלתא הבאה.** כאן רק מקום שמור.

אין להוסיף לשדות האלה שמות קמֶל-קייס או מבנה JSON עד שהדלתא תפורסם.
