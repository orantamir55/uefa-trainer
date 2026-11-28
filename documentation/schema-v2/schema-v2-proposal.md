# הצעת סכמה v2 — אימון בעומק רף אורן

תאריך עדכון: 11.11.2026, 22:24 (שעון ישראל, Asia/Jerusalem)  
יישור לאצווה 1 ולדלתא, כולל שמונה ההחלטות: ראו `docs/schema-v2/alignment-with-delta.md`.  
יעד המאגר: כ-715 תרגילים (565 + כ-150 וריאנטים 11v11 ל-U13+). **ההרחבה קפואה עד שהמאמן מאשר את אצווה 1.**  
סטטוס: עודכן לפי תשובות המומחה לשלושת הפערים (`modernPrinciples`, `targetLicenceLevel`/`references`/`source`, ו-`successCriteria` גם ב-P4). **רף אורן גובר.** אין שינוי בקוד או בנתונים הקיימים; העדכון הוא תחת `docs/schema-v2/` בלבד.  
בסיס: `/workspace/standards/oran-session-depth-example.md`, `/workspace/standards/oran-chatgpt-system-prompt-11v11.md`, `/workspace/standards/oran-chatgpt-system-prompt-ptp.md`, והמסגרת ב-`/workspace/uefa-framework/` (יישור שמות — ראו §13).

## 1. מטרה

כל אימון שהמערכת מייצרת חייב לעמוד ברף אורן לפי הגיל: ב-U9–U12 — בדיוק 7 בלוקי P/T בסדר הקבוע P1,P2,T1,T2,T3,P3,P4 (רף העומק + סטנדרט PTP); מ-U13 — בדיוק 4 חלקים בסדר activation, practice, mainTraining, finalGame (סטנדרט 11v11). אין תרגילים ריקים ולא תרגילים בלי יריב. בכל אימון כותרת אחידה, רמת רישיון (`targetLicenceLevel`) ומקור (`source`); ב-11v11 גם עקרונות מודרניים, וסיום של עקרונות/טעויות/מסרים. ב-P4 וב-`finalGame` חובה `successCriteria`.

הסכמה תומכת בזה בלי לשבור את פורמטי PTP ו-11v11 הקיימים, ובלי עלות, LLM או שירותים בתשלום — הכל רץ מקומית ובאופליין.

## 2. עקרונות מחייבים

- **רף אורן גובר** על כללי עומק ישנים (כולל מגבלת 2–3 דגשים לפי גיל).
- **תאימות לאחור.** אימון v1 (שדות `phases[]`, `formatId: "ptp"` או `"eleven-v-eleven"`, `trainBlocks`, `organisation` / `coachingPoints` / `diagram`) נשאר תקין. v2 מוסיף שדות ואינו מוחק שדות.
- **שער איכות.** תרגיל לא מוצג בלי ארגון, דגשי אימון ותרשים — ונוסף לזה, ב-v2, בלי מהלך ובלי «מה קורה באיבוד».
- **אופליין וללא עלות.** JSON סטטי, חיפוש בצד הלקוח, Service Worker, בלי חשבון, בלי CDN בתשלום, בלי לפרוס החוצה. השרת המקומי נשאר על `127.0.0.1` (לא `0.0.0.0`).
- **חישוב, לא ניחוש.** היחס המספרי בפועל והקצאת השחקנים (`playerAllocation`) מחושבים ממספר השחקנים ומארגון התרגיל; סכום השחקנים בכל האזורים שווה בדיוק למספר השחקנים באימון.
- **תוכן מקצועי.** כל טקסט אימון, תרשים, כלל ניקוד וסיכום הוא באחריות המומחה. המחולל רק מרכיב לפי כללים. בנוסח אורן נוגעים רק ב-`source: "oran-example"`.

## 3. מה יש היום (v1) ומה חסר ביחס לרף

היום האימון בנוי מפורמט עם 4–5 **שלבים** (`phases`): ב-PTP אלה `play-1` / `train` / `play-2` / `cool-down`; ב-11v11 אלה `warm-up` / `whole-1` / `part` / `whole-2` / `cool-down`. בשלב האימון אפשר כמה `trainBlocks`, אבל המבנה הגלוי למאמן הוא שלושה חלקים עיקריים (משחק–אימון–משחק).

בתרגיל יש כבר `organisation`, `howItWorks`, `coachingPoints`, `diagram`, `organisationNumbers` ו-`stations` עם קנבס רב-תחנות. חסרים במפורש (ומכוסים ב-v2): 7 בלוקי PTP או 4 חלקי 11v11, מגרשים מקבילים, נייטרלים ויחס מחושב, מהלך/ניקוד/איבוד, 3–5 דגשים, `pressureLevel` / `gameScenario`, כותרת אחידה, וב-11v11 גם עקרונות/טעויות/מסרים.

## 4. שני מודלים לפי גיל (`structureModel`)

`structureModel` הוא `"PTP-blocks"` (U9–U12) או `"four-part-11v11"` (U13+). אפשרות WPW **בוטלה**. הפורמטים הישנים `"ptp"` / `"eleven-v-eleven"` נשארים ככינוי תאימות בלבד. בכל אימון, בשני המודלים, חובה כותרת אחידה לפי אורן:

`title` (כותרת), `ages` (גילאים), `numberOfPlayers` (מספר שחקנים), `duration` (משך), `mainTopic` (נושא מרכזי), `sessionObjectives[]` (מטרות האימון), וגם `source`, `targetLicenceLevel` (ראו §12.13).

השמות הוותיקים (`ageCategory` / `ageBand`, `players` / `plannedPlayers`, `durationMin`, `centralFocus` / `emphasis`, `subObjectives`) נשארים ככינויים וחייבים להסכים עם שדות הכותרת.

### 4.1 `"PTP-blocks"` — U9–U12, בדיוק 7 בלוקים

- **בדיוק 7** בלוקי P/T, בסדר הקבוע **P1, P2, T1, T2, T3, P3, P4**. כלל 5–7 **בוטל**.
- **P1** הוא חימום ממוקד בנושא האימון (עם כדור, בתרחיש משחק). **P4** הוא משחק או תחרות קצרים ומהנים לסיום, כדי שהשחקנים יוצאים בהרגשה טובה. ב-P4 **חובה** `successCriteria`.
- `modernPrinciples[]` **אופציונלי** ב-PTP-blocks (ברמת האימון ו/או הבלוק).
- לכל בלוק: `name`, `durationMin`, `transitionMin` (בדרך כלל 1–2, **כלול** במשך הבלוק), `organisation` (כולל מידות ו-`playerAllocation` / נייטרלים לפי תשובות 3–4), `pressureLevel`, `gameScenario` (מצב המשחק האמיתי שהבלוק משחזר), ויתר שדות העומק (מהלך, דגשים, תרשים…).
- **`pressureLevel`:** `none` | `passive` | `semiActive` | `live`. **אין תרגילים בלי יריב.** לפי סטנדרט PTP של אורן («real game scenario under the right pressure level») הערכים המותרים הם **`passive` / `semiActive` / `live` בלבד**. `none` נכשל באימות.
- **שחרור/שיחה (`closing`)** הוא מקטע נפרד, לא בין שבעת הבלוקים. ברירת מחדל 0–5 דק'; בדוגמה של אורן (90 דק') `durationMin: 0`. הדקות **כן** נספרות במשך האימון.
- כלל אימות: `sum(blocks[].durationMin) + closing.durationMin === duration` — בדיוק.
- שאלות, סיכום, 3–5 דגשים, נייטרלים והקצאה — לפי תשובות 1–7 ו-10 (ראו §12). אין `dropPriority`.

### 4.2 `"four-part-11v11"` — U13+, בדיוק 4 חלקים

סדר קבוע, בלי חלקים נוספים:

1. `activation` — פתיחה משחקית: עם כדור, העלאת דופק, קשב, קצר, דינמי, תחרותי, קשור לנושא. בלי חימום סטטי ובלי טכניקה יבשה.
2. `practice` — חזרות ממוקדות על עקרונות הנושא בתבנית משחק, איכות, החלטות, תזמון, מיקום, תקשורת ותפקידים. פונקציונלי.
3. `mainTraining` — ליבת האימון; מצבי משחק אמיתיים, קבוצה או יחידה, קשר ישיר ל-11v11; מורכבות גבוהה יותר: יריב, מעברים, החלטות, אזורים, כיוונים, יעדי משחק ועקרונות קבוצתיים.
4. `finalGame` — משחק תחרותי, עם חוקים/תנאים שמחזקים את הנושא, הקרוב ביותר למשחק, מינימום עצירות, וקריטריון הצלחה ברור (`successCriteria`, **חובה**).

לכל חלק: `name`, `durationMin`, `objective`, `organisation` (כולל מידות ו-`playerAllocation` / נייטרלים), `equipment`, `procedure` (מהלך), `coachingPoints`, `rulesConstraints` (חוקים/הגבלות), `loadProgression` (העמסה/התקדמות), ו-`modernPrinciples[]` (**חובה, לפחות 2 בכל חלק**). מומלץ גם `pressureLevel` ו-`gameScenario` (אותו שער: אין תרגיל בלי יריב).

ברמת האימון ב-four-part-11v11 **חובה** גם `modernPrinciples[]` (אותה מנייה). `targetLicenceLevel` הוא `B` או `A` לפי מורכבות התוכן (בדרך כלל `B` לאימון 11v11 באקדמיית נוער; `A` למורכבות בכירה/עילית).

**אין מקטע שחרור** באימון ארבעת החלקים. המעברים כלולים בתוך החלקים. כלל אימות: `sum(parts[].durationMin) === duration` — בדיוק.

בסוף האימון, חובה (≥3 כל אחד): `keyPrinciples[]` (עקרונות שהמאמן רוצה לראות), `commonMistakes[]` (טעויות נפוצות לתקן), `coachingCues[]` (מסרי אימון קצרים לשימוש תוך כדי משחק).

**כלל 20+2:** אימון 11v11 מלא דורש 20 שחקני שדה + 2 שוערים. אם יש פחות, `finalGame` יורד למשחק הגדול ביותר האפשרי או ל-phase of play (`fallback.format`: `"largest-possible-game"` או `"phase-of-play"`, עם `drillId` אמיתי).

ב-`phases[]` של v1 אפשר להטיל: activation→`warm-up` / `play-1`, practice→`part`, mainTraining→`whole-1`, finalGame→`whole-2`. זה היטל תאימות בלבד — המבנה הסמכותי הוא `parts[]`.

### 4.3 אימון PTP של 60 דק' — כל שבעת הבלוקים נשארים

כלל ההשמטה **בוטל**. אימון 60 דק' **שומר את כל 7 הבלוקים**. לכל בלוק `minDurationMin` של כ-6 דק', ו-**P4 כ-5 דק'**. אין `dropPriority`.

דוגמה ל-60 דק' (סכום 60, `closing: 0`): P1 8, P2 8, T1 9, T2 10, T3 10, P3 10, P4 5.

## 5. מגרשים מקבילים

לכל בלוק (ולתרגיל) יש מערך `pitches[]` וגם `parallelAreas` (ראו §13 ליישור שמות). כל מגרש: `id`, `lengthM` / `widthM` במטרים כשהמקור ציין אותם, `layout`, `rotationDeg`, `originM`.

פריסת הקנבס נשמרת בנוסחה שאושרה: לאורך `(n×L+(n−1)×gap)×W`, ראשית k = `((k−1)(L+gap), 0)`; לרוחב אותו חישוב על הציר השני.

אם המקור לא ציין מידות (בדוגמה: T1 «חצי מגרש», T2 «חצי רוחב», P4 «מגרשים קטנים») — `dimensionsUnspecified: true`, בלי להמציא מטרים רשמיים כאילו אורן כתב אותם. תרשים סכמטי מותר, ומסומן כך.

## 6. נייטרלים, הקצאת שחקנים ויחס מספרי

### 6.1 נייטרל וג'וקר הם מילים נרדפות

נייטרל (וגם «ג'וקר») הוא **תמיד עם הקבוצה שמחזיקה את הכדור**. מבנה אחיד:

```
neutral: {
  count: 2,
  position: "inside" | "wall" | "endline",
  touchLimit: 2,          // ברירת מחדל 2; בלוק יכול לדרוס
  canScore: false
}
```

אין תפקיד נפרד של ג'וקר. ב-P1 של אורן: «נגיעה אחת או שתיים» נשמר בנוסח; המספר המבני הוא ברירת המחדל 2, עם אפשרות לדריסה בבלוק.

### 6.2 `playerAllocation` (חובה)

```
playerAllocation: {
  perArea: [ { areaId, players, shape, breakdown } ],
  surplusHandling: "targetPlayer" | "extraNeutral" | "waves" | "rotation"
}
```

**כלל אימות:** סכום השחקנים בכל האזורים ב-`perArea` שווה בדיוק ל-`players` / `plannedPlayers` של האימון.

סדר עדיפות לעודף:

1. עודף של 1–2 שחקנים הופך לשחקן מטרה על קו השער או לשחקן-קיר (למשל P1: 4v4 + 2 נייטרלים בפנים + 1 קיר = 11 בכל מגרש; 11+11=22).
2. גלים (`waves`).
3. רוטציה מהצד עם משימה פעילה, ויחס עבודה:מנוחה **≤ 1:1** (אין תור דומם ארוך מזמן העבודה).

היחס המספרי בפועל (4+2v4 → 6v4) ממשיך להיות מחושב: נייטרל `inside` מצטרף לתוקפים שמחזיקים את הכדור.

### 6.3 הערת 10-מול-12, ו-T1 14/22

נוסח הארגון של אורן נשמר. בנפרד מתועדת אי-ההתאמה ומתווספת ההקצאה:

- צורת הבסיס של P1 היא 4v4+2 = **10** למגרש; אורן כתב «12 שחקנים בכל מגרש» (2×12=24) מול כותרת של 22. לפי כלל העודף: +1 שחקן-קיר למגרש → **11+11=22**. אין «לתקן» את נוסח אורן — רק להקצות ולציין.
- **T1 פעילים 14 מתוך 22** (7 בכל אזור × 2). שמונת הנותרים בגלים (`waves`), יחס מנוחה:עבודה 8:14 ≤ 1:1.

## 7. שדות התרגיל והבלוק

| שדה | חובה ב-v2 | הערות |
| --- | --- | --- |
| `organisation` | כן | כולל מגרשים, חלוקה, נייטרלים, יחס, פעילות |
| `flow` / `sequence` + `rules` (מהלך) | כן | חוקים, רצף, מגבלות נגיעה |
| `scoring` / `rules.scoring` | כן | ניקוד מובנה + טקסט |
| `onLossOfPossession` / `onLossRule` | כן | מה קורה באיבוד |
| `coachingPoints` | **3–5 בכל גיל** | הכלל הישן 2–3 **מבוטל**. המלצה ל-U9–U10: 3 דגשים, קצרים |
| `diagram` | כן, לא ריק | + `dimensionsUnspecified` כשהמקור לא ציין מטרים |
| `drillType` | כן, **נפרד מ-`gameMoment`** | ראו §9.6; המנייה לפי `schema_delta_v2.md` |
| `playerAllocation` | כן, בבלוק | סכום האזורים = מספר השחקנים |
| `progressionOf` | כשיש התקדמות על אותו ארגון | `{ blockId, rulesDelta }`; **לכל היותר 2 בלוקים רצופים** על אותו ארגון |
| `minDurationMin` | כן, בבלוק PTP | כ-6 דק'; ב-P4 כ-5. אין `dropPriority` |
| `pressureLevel`, `gameScenario` | כן, בבלוק PTP | מותר: `passive` / `semiActive` / `live` בלבד. אין תרגיל בלי יריב |
| `transitionMin` | כן, בבלוק | 1–2 בדרך כלל, כלול ב-`durationMin` |
| `questionsForPlayers` (בבלוק) | אופציונלי, 1–2 | **מומלץ בבלוקי T** |
| `successCriteria` | כן, ב-`finalGame` **וגם ב-P4** | קריטריון הצלחה ברור |
| `modernPrinciples[]` | כן ב-four-part-11v11 (אימון + כל חלק, לפחות 2 בחלק); אופציונלי ב-PTP-blocks | מנייה: `scanning` / `decisionMaking` / `bodyShape` / `timing` / `communication` / `spaceExploitation` / `transitionReaction` / `unitCoordination` |
| `targetLicenceLevel` | כן, בכל אימון ובכל תרגיל | ברירת מחדל `C` ב-PTP; `B` או `A` ב-11v11 לפי התוכן |
| `references[]` | כן באימון, לפחות 1 (אופציונלי בתרגיל) | `{name, url?, country, note}`; להשראה בלבד, לעולם לא נוסח מועתק. אימונים עם `source: "oran-example"` **פטורים** |
| `source` | כן, בכל אימון | `"oran-example"` פוטר מ-`references[]` |

## 8. סיכום מקצועי ושאלות לשחקנים

- `professionalSummary` / `sessionSummary` — חובה; ההתקדמות הלוגית בין הבלוקים.
- **שאלות ברמת האימון: 2–4, חובה.** בדוגמה של אורן שלוש: «מתי אנחנו תוקפים מהר?», «איפה היה היתרון?», «למה פספסנו אותו?».
- **שאלות ברמת הבלוק: 1–2, אופציונלי**, ומומלץ בבלוקי T. בדוגמת אורן אפשר להוסיף אותן כשדה מוסף (`addedField`), בלי לייחס אותן לאורן.

## 9. מאגר של אלפי תרגילים — פריסה, חיפוש וטעינה אופליין

### 9.1–9.4 פריסה, SW ו-standalone

נשאר כפי שהוצע: אינדקס דחוס + שאטים לפי `gameMoment` / `drillType`, טעינה עצלה, מטמון Service Worker מקומי (`soccer-trainer-v2`). הערכות ל-3,000 תרגילים: אינדקס 0.6–0.8 MB (חיפוש <5 ms), שאט 0.6–0.9 MB, בניית אימון 100–200 ms בפעם הראשונה ו-<80 ms מהמטמון, הורדת כל המאגר ~30 MB ב-2–5 שניות.

`standalone.html` מטמיע רק ליבה + אינדקס (יעד 1.5–2.5 MB, לא אלפי תרגילים ב-HTML אחד). המאגר המלא רץ כ-PWA על `http://127.0.0.1` בלבד.

### 9.5 מה המומחה מחבר

נוסח המהלך, הניקוד, האיבוד, 3–5 דגשים והתרשים; כללי `playerAllocation`; תבניות 7 בלוקי PTP או 4 חלקי 11v11; מאגר סיכומים ושאלות; אישור מיפוי וזמנים. אין LLM ואין יצירת תוכן אוטומטית.

### 9.6 סדר מילוי המאגר ו-`drillType`

`drillType` נפרד מ-`gameMoment`. ערכים (לפי רשימת המומחה): `warmUp`, `technique`, `rondo`, `smallSidedGame`, `phaseOfPlay`, `finishing`, `setPiece`, `goalkeeping`, `ballConditioning`.

סדר המילוי:

1. אימון אורן (שבעת התרגילים + התבנית).
2. **אצווה 1 (עודכן):** 1-2 אימונים לכל אחד מ-10 נושאים, **בשני המודלים** (PTP-blocks ו-four-part-11v11).
3. אחר כך התקפה / הגנה.
4. שאר הסוגים, באצוות של כ-50.

## 10. תוכנית מיגרציה

1. **הרחבה רכה.** שדות v2 כאופציונליים; הוולידטור מתריע על חסרים. בלי שבירת v1.
2. **פורמט בלוקים + היטל תאימות + כלל הזמנים.** `sum(blocks)+closing === duration` ב-PTP; `sum(parts) === duration` ב-11v11. דוגמת אורן כתבנית ייחוס, כולל `playerAllocation`.
3. **השלמת הליבה הקיימת** (28 התרגילים) למהלך, ניקוד, איבוד, נייטרל/יחס, `drillType` ו-`pitches` — באישור המומחה. שער «אין תרגיל ריק» מורחב; 3–5 דגשים.
4. **אינדקס + שאטים + SW.** ה-standalone נשאר ליבה. החיפוש עובר לאינדקס.
5. **מילוי המאגר לפי §9.6**, בלי פריסה החוצה ובלי שירותים בתשלום.

## 11. קבצים בהצעה זו

- `docs/schema-v2/schema-v2-proposal.md` — המסמך הזה
- `docs/schema-v2/session-v2.schema.json` — JSON Schema עם `if`/`then` לפי `structureModel`
- `docs/schema-v2/example-session-u12-overload-90.json` — PTP-blocks, U12, 90 דק', 7 בלוקים (דוגמת אורן)
- `docs/schema-v2/example-session-u14-build-up-11v11-90.json` — four-part-11v11, U14, 90 דק', 4 חלקים
- `docs/schema-v2/example-session-u10-play-forward-60.json` — PTP-blocks, U10, 60 דק', כל 7 הבלוקים

## 12. החלטות המומחה (רף אורן גובר)

1. **שחרור** (ב-PTP-blocks בלבד) הוא מקטע נפרד, לא בין שבעת הבלוקים; הדקות בתוך משך האימון. ברירת מחדל 0–5 דק'; בדוגמה של אורן (90 דק') 0. ב-four-part-11v11 אין שחרור.
2. לכל בלוק `transitionMin` (בדרך כלל 1–2), כלול בדקות הבלוק. סכום הבלוקים + השחרור שווה למשך **בדיוק** (כלל אימות).
3. `playerAllocation` עם `perArea[]` ו-`surplusHandling`: `targetPlayer` / `extraNeutral` / `waves` / `rotation`. סכום השחקנים בכל האזורים = מספר השחקנים באימון. עדיפות: (א) עודף 1–2 → מטרה/קיר (P1: 4v4+2 בפנים+1 קיר = 11 למגרש); (ב) גלים; (ג) רוטציה מהצד עם משימה ויחס ≤ 1:1. בדוגמה: נוסח אורן נשמר, מתווספת הקצאה, ומצוינת אי-ההתאמה 10-מול-12; T1 פעילים 14/22.
4. נייטרל וג'וקר הם מילים נרדפות (תמיד עם מחזיק הכדור): `neutral { count, position: inside|wall|endline, touchLimit (ברירת מחדל 2, בלוק יכול לדרוס), canScore: false }`.
5. `progressionOf`: `blockId` + `rulesDelta`; לכל היותר 2 בלוקים רצופים על אותו ארגון.
6. 3–5 דגשים בכל בלוק **בכל הגילאים**; הכלל הישן 2–3 מבוטל. המלצה ל-U9–U10: 3, קצרים.
7. שאלות לשחקנים ברמת האימון: 2–4, חובה. ברמת הבלוק: 1–2, אופציונלי, מומלץ ב-T.
8. **עודכן:** אימון PTP של 60 דק' **שומר את כל 7 הבלוקים**, כל אחד לפחות כ-6 דק', ו-P4 כ-5 דק'. אין השמטת בלוקים ואין `dropPriority`. נשאר `minDurationMin`. דוגמה: P1 8, P2 8, T1 9, T2 10, T3 10, P3 10, P4 5.
9. **עודכן:** `structureModel`: `PTP-blocks` (U9–U12, בדיוק 7 בלוקים בסדר הקבוע; P1 חימום על הנושא, P4 משחק/תחרות קצרים ומהנים) או `four-part-11v11` (U13+, בדיוק 4 חלקים: activation, practice, mainTraining, finalGame). WPW בוטל. כלל 20+2 נשאר: אם חסרים שחקנים, `finalGame` יורד למשחק הגדול ביותר האפשרי או ל-phase of play.
11. (תוספת PTP:) לכל בלוק `pressureLevel` ו-`gameScenario`. אין תרגיל בלי יריב; מותר רק `passive` / `semiActive` / `live`.
10. **עודכן:** `drillType` נפרד מ-`gameMoment`. סדר מילוי המאגר: אימון אורן; אצווה 1 היא **1-2 אימונים לכל אחד מ-10 נושאים, בשני המודלים**; אחר כך התקפה/הגנה; אחר כך שאר הסוגים באצוות של כ-50.
12. `modernPrinciples[]`, מנייה: `scanning` | `decisionMaking` | `bodyShape` | `timing` | `communication` | `spaceExploitation` | `transitionReaction` | `unitCoordination`. **חובה** ב-four-part-11v11 ברמת האימון **וגם בכל חלק** (לפחות 2 בכל חלק). **אופציונלי** ב-PTP-blocks.
13. `targetLicenceLevel` **חובה בכל אימון ובכל תרגיל**. ברירת מחדל `C` ל-PTP; ב-11v11 `B` או `A` לפי התוכן. `references[]` במבנה `{name, url?, country, note}`: לפחות 1 **חובה בכל אימון** (אופציונלי בתרגיל), לשימוש כהשראה בלבד ולעולם לא כנוסח מועתק. אימונים עם `source: "oran-example"` **פטורים** מדרישת המקורות (שדה `source` עצמו חובה).
14. `successCriteria` **חובה** ב-`finalGame`, **וגם ב-P4** ב-PTP-blocks.

## 13. יישור שמות שדות

המומחה פרסם רשימת שדות ב-`/workspace/uefa-framework/schema_delta_v2.md`. חלק מהשמות שם קדמו לתשובות §12. **המומחה יישר את שמות השדות אצלו בדלתא לפי השמות בהצעה זו, ויסמן אי-התאמות.** עד שהדלתא תעודכן, שומרים כאן גם כינויים לתאימות. רף אורן והתשובות ב-§12 גוברים במקרה של סתירת כללים (למשל: סכום הבלוקים **פלוס** `closing` שווה למשך; ו-`playerAllocation` חייב להסתכם ב-22, בלי לשכתב את נוסח אורן). השמות בקובץ הזה וב-`session-v2.schema.json` הם החוזה העובד למפתח.

| בהצעה זו / בתשובות המומחה | ב-`schema_delta_v2.md` | הערה |
| --- | --- | --- |
| `structureModel`: `PTP-blocks` \| `four-part-11v11` | `format`: `PTP` \| `11v11` \| `block-session` | WPW בוטל; דרוש יישור שם |
| `players` | `plannedPlayers` | כינוי |
| `ageCategory` (למשל U12) | `ageBand` (ראשי: `U11-U12`) | שניהם |
| `centralFocus` | `emphasis` | כינוי |
| `professionalSummary` | `sessionSummary` | כינוי |
| `structure` | `structureCodes` | כינוי |
| `type` (`P`\|`T`) | `tag` (`P`\|`T`) | כינוי |
| `index` | `order` | כינוי |
| `flow` / `howItWorks` | `sequence` + `rules` | משלימים |
| `onLossOfPossession` | `onLossRule` | כינוי |
| `scoring` | `rules.scoring` | כינוי |
| `organisationNumbers` / `computedRatio` | `numericalRatio` | משלימים |
| `pitches` / `pitchLayout` | `parallelAreas` | משלימים |
| `playerAllocation` (חדש, §12.3) | לא הופיע בדלתא; שם `playersPerArea: 12` ב-P1 לפי נוסח אורן | חוזה האריזה החדש; בדלתא «לא לתקן» 22-מול-24 — עכשיו: הקצאה ל-22 + הערת 10-מול-12 |
| `closing` (חדש, §12.1) | בלי בלוק שחרור; `sum(blocks)===durationMin` | מתיישב כש-`closing=0`; הכלל המעודכן כולל את השחרור |
| `transitionMin` (חדש, §12.2) | הפסקות שתייה בתוך זמן הבלוק | |
| `progressionOf` (`blockId`+`rulesDelta`) | `progressionFromPrevious` (נוסח) | גם מבני וגם פרוזה |
| `minDurationMin` (כ-6; P4 כ-5); בלי `dropPriority` | לא בדלתא | כלל 60 דק' עודכן: כל 7 הבלוקים נשארים |
| `pressureLevel`, `gameScenario` | לא בדלתא | חובה ב-PTP; אין `none` |
| `parts[]`, `keyPrinciples`, `commonMistakes`, `coachingCues`, `rulesConstraints`, `loadProgression`, `successCriteria` | לא בדלתא | סטנדרט 11v11 של אורן |
| כותרת אחידה: `ages`, `numberOfPlayers`, `duration`, `mainTopic`, `sessionObjectives` | `title`, `plannedPlayers`, `emphasis`… | כינויים, חובה בשני המודלים |
| `drillType` | `drillType` (מנייה מלאה) | **משתמשים במניית הדלתא** |
| שאלות אימון 2–4; בלוק 1–2 אופציונלי (מומלץ ב-T) | ≥2 באימון; בתרגילים שלנו ≥2 | בדוגמת אורן השאלות הן ברמת האימון |
| `neutral.position` / `touchLimit` / `canScore` | `neutrals.count`, `withTeamInPossession`, `touchLimit` כטקסט | מיזוג לפי §12.4 |
| `id` (הקובץ) | `session-001-oran-example`, `drill-oran-p1-…` | שני המזהים בדוגמה |
| `modernPrinciples[]` (מנייה קבועה; חובה ב-11v11, אופציונלי ב-PTP) | לא בדלתא | תשובה לפער 1 |
| `targetLicenceLevel` (`C` / `B` / `A`) בכל אימון ותרגיל | לא בדלתא | תשובה לפער 2; PTP=`C` |
| `references[]` `{name, url?, country, note}` | לא בדלתא | חובה באימון, אלא אם `source: "oran-example"` |
| `source` | הופיע כערך בדוגמת אורן | שדה חובה; `"oran-example"` פוטר מ-`references[]` |
| `successCriteria` גם ב-P4, לא רק ב-`finalGame` | לא בדלתא | תשובה לפער 3 |

המומחה יישר את שמותיו בדלתא לפי הטבלה הזו ויסמן אי-התאמות. אין לשבור שמות v1, ואין למחוק כינויים.
