# v2.7

- Build time: 2026-11-27 23:58:43 Asia/Jerusalem
- standalone.html: 5786258 bytes, sha256 `614647597e36cbe6b295ba043626c917360e7a3a3c9d69eeac44190c8d302a5f`
- Library snapshot: data/session_framework.pinned.json — sha256 `f1300ae664a18df96e45da69483771e2c46720f846f6bfcd99837ed7749c4184`, source mtime 2026-11-27 22:47:29 Asia/Jerusalem, pinned 2026-11-27 22:47:53 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
- Library: 1e base /workspace/uefa-framework/session_framework.json md5 abded39e8184404d267e730254c35855 (untouched) overlaid with /workspace/team-handoff/batch-v27-merged.json md5 0d1d1d05191c2d718774c062fab68346; pinned data/session_framework.pinned.json md5 69fcfd7b72666109d409b3b1cc4739eb, sha256 f1300ae664a18df96e45da69483771e2c46720f846f6bfcd99837ed7749c4184 (live 46 sessions, 281 drills; product shows 75 drills / 46 templates). merge.source: EN 9bb312409c4b516522d19f32c0152e38 (r7 final), HE 188f100eeb2fa88fb1720154092ed216, merged 0d1d1d05191c2d718774c062fab68346 (recorded in pinned metadata only; the merged batch was not edited).
- npm test: 525/525 (fail 0, 594.2s; incl. e2e index + standalone D4/D5 English, unseen held-out topic 98.1% / structural 100% / 0 structFail, in-suite schema-v2 sweep sample 4000 with 0 validator and 0 structural errors, print-one-page, hidden-drills, never-message-only)
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0; live session_framework.json OK; diagram v2 161/281)
- validate-scaling: 281 drills, 10842 (N, gk) combos, 0 errors, 0 flagged
- build:standalone OK (5,786,258 bytes; frozen sha256 614647597e36cbe6b295ba043626c917360e7a3a3c9d69eeac44190c8d302a5f)
- print-rtl: OK · 70 numeric runs · 5855 Hebrew word pairs · 576/576 lines in order · min full-print LCS 98.4% (puppeteer-core resolved from soccer-trainer-v2; local Chrome; /workspace/qa not edited)
- print-check:fast: 104/104 one-page (100.0%)
- lint:hebrew: UI 1073 strings · errors 0; library 69fcfd7b 5341 texts · 6 spelling findings in 5 drills (report-only) · exit 0
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164, local 0) · 240 sessions / 1371 blocks, session rows 0, diagram notes 227
- lint:diagram-fit: overflow 0 · overlap 260 · blocking 0 · live/pinned library (overflow blocks; live overlap listed, non-blocking; thresholds unchanged). 19 drills: drill-u11-gk-p2-3v3-plus-2gk (2, 20.2px), drill-u11-gk-t2-4v3-plus-2gk-build (1, 16.7px), drill-u13-ip-11v11-build-from-back (18, 17.6px), drill-u17-tda-11v11-counter-attack (18, 20.9px), drill-u15-tad-prac-6v5-counterpress (1, 20.8px), drill-u15-tad-11v11-counterpress (18, 20.9px), drill-u17-sp-11v11-corners (18, 20.9px), drill-u13-tec-11v11-back-to-goal (18, 17.6px), drill-u15-ssg-prac-8v8 (3, 20.8px), drill-u14-fin-11v11-crossing (18, 20.9px), drill-u15-gk-11v11-distribution (18, 20.9px), drill-u13-pdm-11v11-triggers (18, 17.6px), drill-u13-unitdef-11v11-defensive-line (18, 17.6px), drill-u14-unitfront-11v11-front-line (18, 20.9px), drill-u15-md1-11v11-set-pieces (18, 20.9px), drill-u13-low-11v11-low-block (18, 17.6px), drill-u14-wide-11v11-wide-play (18, 20.9px), drill-u15-fk-act-5v4-short (1, 19.1px), drill-u15-fk-11v11-free-kicks (18, 20.9px). Closest 16.7px.
- sweep-v2 --sample 4000: 4000 requests, 4000 plans (3845 nearest-topic), 0 honest no-plan, 0 errors (546.8s)
- Template generate: 46/46 full sessions, 0 empty (1 oran-example / session-001 exact, 41 nearest-topic [4 nearest + 37 nearest-pool], 4 full plans without a nearest-topic mode label)
- Gate run: 2026-11-27 23:44–23:53 Asia/Jerusalem (every `npm run gates` step exit 0, plus validate-scaling, print-check:fast, official `sweep-v2 --sample 4000`, and the 46-template generate sweep)

## Notes
### v2.7: 75 תרגילים מוצגים (25 מ־v2.6 + 50 מאצוות r7), מיזוג EN+HE נטען, שערים ירוקים
- **ספרייה:** בסיס מנה 1e `/workspace/uefa-framework/session_framework.json` md5 `abded39e8184404d267e730254c35855` (לא נדרס) עם שכבת `/workspace/team-handoff/batch-v27-merged.json` md5 `0d1d1d05191c2d718774c062fab68346`. הספרייה הנעוצה `data/session_framework.pinned.json` md5 `69fcfd7b72666109d409b3b1cc4739eb`, sha256 `f1300ae664a18df96e45da69483771e2c46720f846f6bfcd99837ed7749c4184` (281 תרגילים ו־46 תבניות אצל הפרופסור). מנה 1e במקור לא שונתה.
- **merge.source** (במטא־נתונים הנעוצים בלבד; קובץ המיזוג לא נערך כדי לא לשנות את 0d1d1d05): EN `9bb312409c4b516522d19f32c0152e38` (r7 סופי, 22:32), HE `188f100eeb2fa88fb1720154092ed216`, ממוזג `0d1d1d05191c2d718774c062fab68346`. לא r5 `4908088f`, ולא המיזוג הישן מ־eaef4c51 שהפיק 39d2c37c והוחלף.
- **הצגה (shownOnly):** בדיוק 75 תרגילים = 25 מ־v2.6 ואיחוד עם 50 מזהי האצווה בטבלת דוח r7 (אין חפיפה בין שתי הרשימות). כולל שני cover-p3 (`drill-u11-cover-p3-8v8-plus-2gk-cover-all-time`, `drill-u9-cover-p3-7v7-cover-all-time`) וכל שבעת `drill-oran-*` — הוסרו רשומות hide / drop-block המפורשות שלהם. כל השאר נשאר מוסתר דרך shownOnly. תוכן התרגילים והתוויות לא נערכו.
- **מוסתרים, לא נמחקו ולא נערכו:** 28 תרגילי overlay ו־3 תבניות מקומיות נשארים מוסתרים. הפניות התבניות כב־v2.6. session-001 נשארת במבנה (לא נערכה); כשתרגילי oran מוצגים המחולל יכול למלא אותה כ־oran-example.
- **אימון ריק:** 0. 46/46 תבניות ממלאות אימון מלא (1 oran-example, 41 עם תווית נושא קרוב, 4 אימונים מלאים בלי תווית מצב nearest). סריקת sweep-v2 רשמית (4000): 4000 תוכניות (3845 nearest-topic), 0 ריקים, 0 שגיאות (546.8 שנ׳). lint:counts בנה 240 אימונים / 1371 בלוקים, 0 שורות אימון ריק.
- **תיקוני מנגנון לשערים (בלי לגעת בתוכן תרגילים, בלי /workspace/qa, בלי holdout-private, בלי להרפות כוונת שער, בלי לשנות ספי lint:diagram-fit):**
  - lint:counts: השוואת תרשים ל־playerAllocation לפי התאמה, לא לפי מספר תחנות / אינדקס (תבנית עשויה להשתמש בתת־קבוצה + השלמה; תחנה מאושרת שלא בשימוש אינה שגיאה). 1:1 מחמיר נשאר כשאין דמיון.
  - oranMode: כשההקצאה מותאמת לסגל אחר, הארגון נכתב מחדש לפי areaText והתרשים/diagramNote מתעדכנים.
  - ניתוב נושא: resolveV2Fallback מנסה אותה משפחה / keep-main לפני מעבר להורה אחר (בקשות שוער/כדור פרטי לא מוסבות ל־SSG רק כי ל־SSG יש יותר תרגילים). taxonomyAlternates לא מתייחס לפגיעות חלשות («on the ball», גזע «קבלה» בתוך «קבלת החלטות») כנושא שני.
  - scrubCoachTerms: `+wall` / `+line` בעברית («ועוד שחקן קיר/קו»). interpretationLine לפי taxonomyLabel, לא לפי mainTopic ארוך עם פסיקים. WAIT_NEG מכסה «not waiting» / «אף אחד לא מחכה».
- **פתוח (לא חוסם, לשבוע הבא):** תוויות «2/3/4 מגרשים» שחלקן מוסתרות תחת שחקנים; 260 חפיפות מרכזי שחקנים (<22px) ב־19 תרגילים (הקרוב ביותר 16.7px). הרשימה ב־`v2.7-gates.md`.
- **שערים בריצה הסופית (27.11.2026 23:44–23:53 שעון ישראל):** npm test 525/525 (כולל e2e); validate:v2 ו־validate-scaling 0 שגיאות (10842 צירופים); print-rtl OK; print-check:fast 104/104 עמוד אחד; lint:hebrew 0 שגיאות (6 ממצאי איות בספרייה, דיווח בלבד); lint:counts **0 חוסמות**; lint:diagram-fit גלישה 0 / חפיפה 260 / חוסמות 0; sweep-v2 4000/4000, 0 שגיאות, 0 ריקים; 46/46 תבניות מלאות, 0 ריקים.
