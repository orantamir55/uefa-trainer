# דוח אבן דרך 1 — Soccer Trainer (סטטי)

**תאריך:** 6 בנובמבר 2026 (Asia/Jerusalem, UTC+2)  
**מיקום:** `/workspace/soccer-trainer`  
**שרת מקומי:** `http://127.0.0.1:8080/`  
**שפות:** עברית + אנגלית (RTL/LTR)  
**עלות ריצה:** אפס — בלי LLM, בלי דיפלוי חיצוני חובה

---

## 1. מה נבנה

אב-טיפוס סטטי מלא לאימון כדורגל לילדים/נוער לפי מודל **Play–Train–Play** (PTP), עם:

- מחולל תוכניות דטרמיניסטי (seed)
- מנתח טקסט חופשי מבוסס אוצר מילים UEFA (בלי LLM)
- שערי גיל ומספרים ל-11v11 (מוצר: `full11v11MinAge=13`, כלל שדה 20+2)
- מצב מגרש (טיימר ידני Start/Stop/+1, התראות, עדכון חלוקה)
- הדפסת **דף מגרש** = בדיוק עמוד A4 אחד
- ניסיון 30 יום לפי שעון Asia/Jerusalem (חסימה מ-00:00 ביום 31)

מקור UI: UX v1 → v1.2 → **v1.2.1** (גובר על קונפליקטים).  
מקור תוכן: `/workspace/uefa-framework` (ייבוא, לא המצאה).

---

## 2. עץ קבצים (מקוצר)

```
README.md
css/styles.css
data/age-categories.json
data/config.json
data/defaults.json
data/drills.json
data/game-principles.json
data/id-catalog.json
data/import-meta.json
data/parser-lexicon.json
data/rules-config.json
data/schema.json
data/session-formats.json
data/session-templates.json
data/vocabulary.json
docs/ai-cost-estimate.md
docs/coach-equipment-pitch-ranges.md
docs/coach-practicality-checklist.md
docs/diagram-gallery.html
docs/drills-field-review-v1.md
docs/free-text-parsing.md
docs/full11v11-age-decision.md
docs/import-framework-report.json
docs/mvp-decisions-status.md
docs/print-check/field-120.pdf
docs/print-check/field-75.pdf
docs/print-check/preview-120.html
docs/print-check/preview-75.html
docs/screenshots/01-home.png
docs/screenshots/02-plan.png
docs/screenshots/03-field.png
docs/screenshots/04-print-field-a4.png
docs/screenshots/05-diagram-gallery.png
docs/screenshots/diagram-gallery.png
docs/screenshots/home.png
docs/smoke/curl-results.txt
docs/smoke/shot-field.html
docs/smoke/shot-plan.html
docs/smoke/shot.html
docs/tech-proposal.md
docs/testids.md
docs/ux-v1-field-review.md
i18n/en.json
i18n/he.json
index.html
js/ages.js
js/app.js
js/diagram.js
js/format-aliases.js
js/generator.js
js/i18n.js
js/ids.js
js/load.js
js/parser.js
js/trial.js
js/validator.js
manifest.webmanifest
package.json
scripts/import-framework.mjs
sw.js
tests/diagram.test.js
tests/fewer-players.test.js
tests/generator.test.js
tests/helpers.js
tests/parser.test.js
tests/schema.test.js
tests/trial.test.js
tests/validator.test.js
```

---

## 3. הפעלה ופקודות

```bash
cd /workspace/soccer-trainer
python3 -m http.server 8080 --bind 127.0.0.1
# דפדפן: http://127.0.0.1:8080/

node --test tests/*.test.js
node scripts/import-framework.mjs   # ייבוא מחדש מ-/workspace/uefa-framework
```

בדיקת הדפסה (Headless Chrome):

```bash
google-chrome --headless --no-pdf-header-footer \
  --print-to-pdf=docs/print-check/field-75.pdf \
  http://127.0.0.1:8080/docs/print-check/preview-75.html
pdfinfo docs/print-check/field-75.pdf   # Pages: 1
```

---

## 4. בדיקות

| מדד | ערך |
|-----|-----|
| סה״כ | 152 |
| עברו | 152 |
| נכשלו | 0 |

```
ℹ tests 152
ℹ suites 25
ℹ pass 152
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 273.539042
```

כיסוי עיקרי:

- תקציב זמן מדויק 45–120 דק׳ (PTP ו-11v11)
- דטרמיניזם לפי seed
- שערי גיל U12/U13 + גודל כדור 4→U13 / 5 מ-U14
- 20+2 + fallback לפי תבנית; בלי fallback → `AC-PRO-11`
- `ssgByAge["11-12"]` — ברירת מחדל = **הכניסה הראשונה בקובץ** (כרגע `["9v9","7v7"]`), עובד גם בסדר הפוך
- Parser: `parserRules`, `contextTerms`, **AC-VOCAB-02** (ambiguous תמיד chip)
- Trial: יום 31 בחצות ישראל
- Validator: AC-PRO-09/10/11, 40% play, שטח לשחקן

---

## 5. ייבוא UEFA מול placeholder

| פריט | כמות |
|------|------|
| תרגילים ב-`drills.json` | 28 |
| תרגילים אמיתיים (framework) | ~26 |
| placeholders / pop-* | ~2 |
| תבניות session | 17 |
| תבניות 11v11 עם `fallback` | 8 / 8 |
| אוצר מילים | יובא (`ambiguousTerms` + `requiresClarification: true`, `parserRules`, `contextTerms`) |

דיאגרמות: מפרטי framework הומרו ל-SVG (`diagramSource: 'dev-generated'` היכן שאין נכס מקורי).

דוח ייבוא: `docs/import-framework-report.json`.

---

## 6. החלטות מוצר קריטיות

| # | החלטה | מימוש |
|---|--------|--------|
| גיל 11v11 מלא | `full11v11MinAge=13` (ילדים ב׳ / נולד 2014) | `rules-config` + validator AC-PRO-09; U12=⛔ |
| U9–U12 | SSG + Phase-of-Play בלבד | מחולל + שבבי פורמט |
| U11/U12 | שבבים נפרדים | `age-categories` |
| כדור | #4 עד U13, #5 מ-U14 | `ages.js` |
| מספרים 11v11 | ≥20 שדה + ≥2 שוערים | `full11v11MinOutfield/MinGK` + `full11v11Requirements` |
| חוסר מספרים | fallback **ספציפי לתבנית**; אחרת AC-PRO-11 | `generator.js` |
| U11–U12 SSG | `ssgByAge["11-12"]=["9v9","7v7"]` (ראשון=ברירת מחדל) | `ages.defaultGameSize` קורא סדר קובץ |
| שוערים UX v1.2.1 | שבבי radiogroup 0/1/2, ברירת מחדל 1; שדה 6–26 ברירת מחדל 14 | `gkChipGroup` + `syncGameShape` באשף וב«עדכון החלוקה» |
| AC-VOCAB-02 | ambiguous תמיד שאלת הבהרה; primary כברירת מוצעת; לא resolve שקט לפי משקל | `parser.js` + בדיקות |
| הדפסה | דף מגרש = Pages:1 | `css/styles.css` + `docs/print-check/field-{75,120}.pdf` |

פירוט גיל: `docs/full11v11-age-decision.md`.

---

## 7. UX v1.2.1 — שוערים

- `role="radiogroup"` + כפתורי `role="radio"` עם `aria-checked`
- מפתחות מיקרוקופי: `gk.opt0` / `gk.opt1` / `gk.opt2`
- testids: `gk-chips`, `gk-opt-0|1|2`, `fewer-gk-chips`, `fewer-gk-opt-0|1|2`
- שינוי קורא ל-`syncGameShape()` (כלל 20+2 / autoPhase)
- **אין** −/+ לשוערים ואין מתג כן/לא

---

## 8. Smoke

מתוך `docs/smoke/curl-results.txt` (6 בנוב׳ 2026, 18:52 Asia/Jerusalem):

- כל נתיבי הליבה מחזירים HTTP 200
- בדיקות 152/152
- PDF דף מגרש 75 ו-120: **Pages: 1** (A4)

צילומי מסך: `docs/screenshots/01-home.png` … `05-diagram-gallery.png`.

---

## 9. טבלת בדיקת קבלה (MVP / v1.1–v1.2.1)

| פריט | סטטוס | הערה |
|------|--------|------|
| PTP Play–Train–Play | ✅ | phase id `train` |
| עברית+אנגלית | ✅ | i18n מסונכרן מ-microcopy |
| Seed דטרמיניסטי | ✅ | |
| Parser vocabulary-first | ✅ | parserRules + contextTerms |
| AC-VOCAB-02 ambiguous chip | ✅ | requiresClarification default true; שבב בבית לפני יצירה + בתוכנית |
| גיל 11v11 = U13 | ✅ | גבול U12/U13 (2015/2014) |
| 20+2 + template fallback | ✅ | |
| AC-PRO-11 בלי fallback | ✅ | |
| שבבי GK 0/1/2 | ✅ | v1.2.1 |
| ssgByAge 11–12 סדר קובץ | ✅ | ["9v9","7v7"] |
| מצב מגרש בלי auto-start | ✅ | Start/Stop/+1 |
| עדכון חלוקה + הקטנת שטח | ✅ | |
| דף מגרש A4=1 | ✅ | pdfinfo |
| Trial יום-31 ישראל | ✅ | |
| אפס עלות / בלי LLM | ✅ | |

---

## 10. פערים / אי-התאמות ידועים

1. **דיאגרמות** — חלקן `dev-generated` מהמפרט (לא קבצי UEFA מקוריים לכל תרגיל).
2. **2 תרגילי pop-*** נשארו כממלאי מקום לשלבי PoP כשאין תרגיל תואם.
3. **תוכנית מלאה (`print-full`)** — לא חייבת להיות עמוד אחד (פורמט קורס); נבדק רק דף מגרש.
4. **צילומי מסך של האפליקציה החיה** — חלקם מ-harness סטטי (`docs/smoke/shot-*.html`) כי זרימת האשף דורשת אינטראקציה; ה-UI האמיתי ב-`js/app.js` תואם.
5. **קונפליקט FA Future Fit (U14)** מול החלטת מוצר U13 — מתועד ב-`full11v11-age-decision.md`; המוצר גובר.
6. אין דיפלוי לייצור באבן דרך זו (מכוון).

---

## 11. QA hooks

- testids: `docs/testids.md`
- `__LAST_SESSION__` ב-window אחרי יצירה
- `?seed=` ב-URL
- `data-testid` על שבבי GK, טיימר, הדפסה, refine, fewer-sheet

---

## 12. סיכום

אבן דרך 1 הושלמה: אב-טיפוס סטטי עובד בעברית/אנגלית, מיובא מ-UEFA, תואם UX v1.2.1 (שבבי שוערים), שומר על כלל 20+2 עם fallback לתבנית, AC-VOCAB-02, ברירת מחדל SSG לפי סדר הקובץ, הדפסת דף מגרש בעמוד A4 אחד, ו-152 בדיקות ירוקות.


---

## 13. עדכון UX v1.2.2 (+ תיקוני באגים מצילום 02-plan)

**תאריך:** 6 בנובמבר 2026 (Asia/Jerusalem)

### מה השתנה
1. **הדפסה:** שורות תוכנית מלאה (התאמות, מדד הצלחה, שאלות לצוות, קישור ל-11v11) מסומנות `print-full-only`; ב-`@media print` — `body.print-sheet .print-full-only { display: none }`. מצב הדפסת דף מגרש משתמש ב-`print-sheet` (ועדיין `print-field` ככינוי).
2. **מיקרוקופי:** `field.fewer` / `field.fewerTitle` / `field.transTitle` מסונכרנים מ-`microcopy.md`; כפתור מצב מגרש משתמש ב-`field.fewer`.
3. **בדיקות 11PLAY-01…05** מ-design-spec (קלט מדויק + תוצאה צפויה).
4. **באג תווית גיל:** המקור — `formatAgeLabel` תמיד לקח `ifaLayers[0]`, כך שברוב-שנים (U15–U16 / U17–U19 / U9–U10) כל השנים קיבלו את שכבת הגיל הצעירה. בנוסף צילום העשן `02-plan` הקשיח בטעות «ילדים א׳ (U12)». תיקון: בחירת שכבה לפי `birthYear`; בלי birthYear — מפת תוויות בטוחה. **קובץ המומחה לא שונה** (הלידה/שמות שם תקינים; המוצר מפצל U11/U12).
5. **באג מזהים ב-UI:** צילום העשן הציג `phaseId`/`drill.id`; בכרטיסים — `phaseLabel` פספס `cool-down`, וקישור 11v11 הציג `code` של principle. תיקון: שמות שלב מ-i18n, `drillName()` בלי id, אין id בטקסט גלוי (בדיקת סריקה).
6. **באג תרגיל כפול:** המחולל לא שמר `used` ברמת הסשן — אותו `pop-unit-press-01` חזר ב-Play ו-Train. תיקון: מזהים ייחודיים לכל הסשן (ראשי+חלופות), סינון לפי `phaseTypes`/`phaseRoles`, fallback עם אזהרה במקום כפילות.

### בדיקות
172 עברו / 0 נכשלו (כולל 11PLAY, birth-year labels, unique drills, no visible ids).

### טבלת pdfinfo — דף מגרש (כולם Pages: 1, A4)

| קובץ | Pages |
|------|-------|
| field-sheet-45-brief/full | 1 |
| field-sheet-75-brief/full | 1 |
| field-sheet-90-brief/full | 1 |
| field-sheet-120-brief/full | 1 |
| designer ux/v1/print-check (75/120 × brief/full) | 1 (התאמה) |

### אי-התאמות מול המעצב
- למעצב אין PDF ל-45/90 ב-print-check — אצלנו נוספו ונבדקו (גם Pages:1).
- שמות שלבים במיקרוקופי הם «משחק פתיחה / אימון / משחק יישום» (לא המילים הקצרות «משחק 1»); תואם microcopy.md.
- קובץ המומחה `age-categories.json` עדיין מציג פסי U11-U12 מאוחד בקטגוריות; המוצר מפצל ל-U11/U12 נפרדים (מכוון) — lookup לפי שנת לידה תואם.

---

## 14. עדכון v1.2.3 — ייבוא מסגרת, מצב מגרש, שער QA, קובץ עצמאי

**תאריך:** 6 בנובמבר 2026 (Asia/Jerusalem, UTC+2)

### ייבוא מסגרת
- `scripts/import-framework.mjs` ייבא 28 תרגילים אמיתיים (בלי ממלאי מקום); `pop-6v5-half-01` ו-`pop-unit-press-01` הם תרגילים מלאים.
- כל 28 השרטוטים מסומנים `expert-reviewed` (ממירים + `scripts/diagram-overrides.mjs`).
- תבניות שומרות `trainDrills` (דקות מדויקות כשהן נכנסות בתקציב), `fallbackDrillId`, `trainPhaseId`.
- כינויים: `drill-u13-11v11-build-up-simple` → `drill-u13-pop-build-up`, `drill-u13-11v11-compact-unit-press` → `drill-u13-pop-compact-press` (דרך `js/drill-ids.js`).
- `smallerVariant` כשמגיעים פחות שחקנים.
- `ssgByAge['11-12'] = ['9v9','7v7']` (ברירת מחדל 9v9); `13+` / `14+` = `['11v11','9v9','phase-of-play']`.
- שרטוטים: שחקנים ממוספרים; מסירה רציפה / ריצה מקווקוו / כדרור גלי; שערים מלאים 7.32 על קווי השער; 7v7 45×32, 9v9 68×50, רוחב קרן 64. גלריה: `docs/diagram-gallery.html`.
- **לא יושם במלואו:** מגרש שני במשחקוני פתיחה (פער 4 מ׳ / +24 y) — לא צויר כדי לא לשקר על מידות 25×20 המפורסמות.

### מצב מגרש / מאמן שדה
- מיזוג בקשה: ברירות מחדל < טקסט שזוהה < שבבים שנבחרו (`js/request-merge.js`); בלי `birthYear: 2014` קשיח.
- טיימר Start/Stop/+1 מחובר; מבחן שעון מזויף ב-`js/field-timer.js`.
- שבבי שוער 0/1/2 ושבבי משך 45–120 בבית וב-refine.
- U13+: 11v11 מותר (20+2) אבל לא חובה; 6v5 / phase-of-play לא נדחים ב-U16.
- ברירת מגרש ל-11v11 מלא: 105×68; לא בוחרים תרגיל מעל `maxPlayers`.
- התאמת נושא ב-Train (לא מסירות כשמבקשים הגנה).
- עודפים לפי `organisationNumbers` (מחליפים / ג׳וקר / ניטרלי).
- מסך מעבר+שתייה בין שלבים; ציר זמן מ-17:00.
- בלי מזהים פנימיים / קודי AC / מפתחות i18n על המסך או בהדפסה; באנר ולידציה מוסתר בדף מגרש; ציוד מתורגם.

### שער QA
- AC-FT-GATE / AC-NLU-05: «תן לי משהו מגניב» ו-PTP בלי מהלך לא יוצרים תוכנית; «יסודות הגנה» כן.
- שבב גיל U11 קורא ל-`syncGameShape` (ברירת 9v9).
- Refine עם U13 + 20+2 מריץ מחולל מלא ל-11v11 (אלא אם נבחר PTP במפורש).
- גיליון «הגיעו פחות» נפתח גם ממצב מגרש; מחיל `recalculateForFewerPlayers` + `smallerVariant` בלי יצירה מחדש של 11v11.
- `common.langToEn` / `common.langToHe` קיימים; `t()` לא מחזיר מפתחות גולמיים.

### קובץ עצמאי (file://)
- `npm run build:standalone` → `dist/standalone.html`
- כתובת: `file:///workspace/soccer-trainer/dist/standalone.html`
- JS קלאסי משורשר, נתונים ב-`window.__INLINE_DATA__`, תרגום ב-`window.__I18N__`, CSS משובץ, בלי רישום SW ב-`file:`.
- טעינת נתונים דרך `js/load.js` (inline אם יש, אחרת fetch).
- ווי QA: `?seed=`, `__setNow`, `__setTrialStart`, `__exportSession`, `__LAST_SESSION__`.

### בדיקות
205 עברו / 0 נכשלו.

### pdfinfo — דף מגרש A4 = עמוד אחד

| קובץ | Pages | גודל דף |
|------|-------|---------|
| docs/print-check/field-45.pdf | 1 | A4 |
| docs/print-check/field-75.pdf | 1 | A4 |
| docs/print-check/field-90.pdf | 1 | A4 |
| docs/print-check/field-120.pdf | 1 | A4 |
| docs/print-check/field-u16-11v11.pdf | 1 | A4 |

### קונפליקטים (החלטת מוצר גוברת)
- FA Future Fit מתחיל 11v11 ב-U14; המוצר מתיר מ-U13.
- המומחה מאגד U11-U12 / U13-U14; המוצר מפצל שבבים נפרדים.
- ברירת המומחה ל-9–10 היא 5v5 (אומצה בייבוא); שכבת המוצר הישנה הייתה 7v7. אין החלטת מוצר מפורשת לשינוי — מתועד כאימוץ.

שרתי HTTP המקומיים נשארו פעילים: `http://127.0.0.1:8080/` ו-`http://172.17.0.1:8081/`.
