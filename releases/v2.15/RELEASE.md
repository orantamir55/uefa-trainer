# v2.15

- Build time: 2026-11-28 21:59:05 Asia/Jerusalem
- standalone.html: 6862553 bytes, sha256 `dae6dfbb87fbe6103a1c019b866db4a9f1c227df146a98c4a31ad59757150665`
- Library snapshot: data/session_framework.pinned.json — sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf`, source mtime 2026-11-28 14:21:20 Asia/Jerusalem, pinned 2026-11-28 14:21:31 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.15 gates

- Library: same live pin as v2.14, `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79` (331 professor drills / 46 templates; product shows 125 drills / 46 templates). 1e untouched. v2.14 standalone sha256 still `22996c4cf1538c04c5849475247304583c537efe4ee5e0cc20187a5db3b6b156`.
- npm test: 581/581 (fail 0, 495.3s; incl. e2e; +6 PTP heading tests).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0).
- lint:glossary: 0 hits.
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164). Report `/workspace/release-notes/v2.15-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · shown product library · 125 drills.
- lint:hebrew: UI 1107 strings · errors 0; library 47900e93 · 15 spelling findings (report-only) · exit 0.
- lint:mobile-overlap: 125 shown · failing 0 · pairs 0.
- lint:en-no-hebrew: shown 125, templates 46 · OK 0 hits.
- lint:token-spacing: 125 shown · failing 0 · exit 0.
- lint:diagram-phases: overlay 15 · issues 0 · blocking 0.
- print-rtl: OK · 555/555 lines in order · min full-print LCS 98.4%.
- Gate run: 2026-11-28 21:49–21:57 Asia/Jerusalem. Publish was not run. v2.6–v2.14 releases were not overwritten.

## Notes
# v2.15

כותרות הבלוקים באימון PTP (U9–U12) מוצגות כ-P1, P2, T1, T2, T3, P3, P4, באותו סדר, בעברית ובאנגלית. שינוי תצוגה בלבד (renderer / תוויות), בלי לגעת בתוכן התרגילים או בספרייה. בלי P5. בלי פרסום.

- התוויות ב-`BLOCK_LABEL` וב-`blockLabel` (תוכנית, הדפסה, הדפסה מלאה, מצב מגרש, שיתוף) הן הקודים עצמם בשתי השפות.
- אם לתבנית אין 7 בלוקים, ממפים לפי הסדר הקיים (7 העמדות הראשונות: `ptpDisplayHeading`).
- כל 26 תבניות PTP המוצגות ל-U9–U12 כבר היו עם בדיוק 7 בלוקים `P1,P2,T1,T2,T3,P3,P4` — אין תבניות שלא התאימו ל-7 בלוקים.
- תוויות ארבעת חלקי 11 נגד 11 (הפעלה / תרגול / אימון מרכזי / משחק סיום) לא השתנו.
- הקודים P1–P4 ו-T1–T3 נוספו ל-`HEBREW_LATIN_WHITELIST` (כותרות רשמיות, לא אנגלית חופשית; P5 לא מותר).
- מבחן ממוקד: `tests/ptp-headings.test.js`.

## נשאר לשבוע הבא

- 28 תרגילי overlay מ-v2.6 ו-3 תבניות מקומיות נשארים מוסתרים (לא לגעת, לא לשכתב).
- להמיר עוד תרגילים לשלבים, באותה שיטה, רק היכן שסדר החיצים חד-משמעי.
