# סטטוס החלטות MVP בפרוטוטיפ

| החלטה | מימוש |
|--------|--------|
| גיל: קטגוריה ישראלית + תווית UEFA | `formatAgeLabel` מציג למשל «נערים ג׳ · U15–U16» |
| רישיון אופציונלי משפיע רק על עומק הסבר | לא בפילטר תרגילים; משנה מספר נקודות אימון + שאלות מאמן ב-full |
| Trial 30 יום, יצירה ללא הגבלה; הרשמה מוקדמת; אחרי 30 יום צפייה 7 ימים ואז שער | `js/trial.js` + שעון injectable; stub ב-localStorage |
| הדפסה/PDF עם שרטוטים | `print-field` (A4 אחד) ו-`print-full`; דיאגרמות SVG |
| עריכה: רק החלפת תרגיל מחלופות + שינוי זמן פאזה עם איזון אוטומטי | `swapPhaseDrill` + `rebalancePhaseDuration` |
| מחוץ לסקופ: methodology filter / team profiles / microcycle | לא נבנו |
| מספרים חריגים: התאמה אוטומטית עם הסבר על הכרטיס | `unusualNumbersAdaptation`; נבדק 6–26 × GK 0–2 |
| PTP = Play–Train–Play | תוויות he/en + פורמט UEFA |
| 11v11 מלא מ-U13 (ילדים ב׳); U9–U12=SSG + link11v11Principle / שלבי משחק | validator AC-PRO-09/10 |
| Parser מקומי בלבד, אפס עלות | `docs/free-text-parsing.md` |
