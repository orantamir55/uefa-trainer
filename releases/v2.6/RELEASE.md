# v2.6

- Build time: 2026-11-27 19:41:37 Asia/Jerusalem
- standalone.html: 4679914 bytes, sha256 `697d1c50e549663a739cd20e62576210e6e506a27c6b75adf36c0d1e878b31e9`
- Library snapshot: data/session_framework.pinned.json — sha256 `8d63a45c5be5aa30a5844533b264d70bb441ddaf8a3d453a1c25df96a9fd4f8e`, source mtime 2026-11-27 18:32:05 Asia/Jerusalem, pinned 2026-11-27 18:46:07 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
- Library: /workspace/uefa-framework/session_framework.json md5 abded39e8184404d267e730254c35855 (pinned sha256 8d63a45c5be5aa30a5844533b264d70bb441ddaf8a3d453a1c25df96a9fd4f8e; live 46 sessions, 281 drills; product shows 25 drills / 46 templates)
- npm test: 513/513 (fail 0; incl. e2e index + standalone D4/D5 English, unseen held-out structural 100% / 0 structFail, schema-v2 sweep sample 4000, print-one-page, hidden-drills, never-message-only)
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0; live session_framework.json OK)
- validate-scaling: 281 drills, 10842 (N, gk) combos, 0 errors, 0 flagged
- build:standalone OK (dist/standalone.html 3959477 bytes)
- print-rtl: OK · 66 numeric runs · 5526 Hebrew word pairs · 567/567 lines in order · min full-print LCS 98.9% (puppeteer-core resolved from soccer-trainer-v2; local Chrome; /workspace/qa not edited)
- print-check:fast: 104/104 one-page (100.0%), including the U10 75-min field sheet
- lint:hebrew: UI 1072 strings · errors 0; library abded39e 5293 texts · findings 0
- lint:counts: 160 mismatches · blocking 0 · not blocking 160 (id 160, local 0) · 240 sessions / 1371 blocks, diagram notes 132
- sweep-v2 --sample 4000: 4000 requests, 4000 plans (4000 nearest-topic), 0 honest no-plan, 0 errors (661.0s)
- Template generate: 46/46 full sessions, 0 empty, 46 with «הנושא הקרוב ביותר» / «Nearest topic»
- Gate run: 2026-11-27 19:39 Asia/Jerusalem (`npm run gates` exit 0, plus validate-scaling and print-check:fast)

## Notes
### v2.6: 25 תרגילים מאושרים, נושא קרוב, שערים ירוקים
- **ספרייה:** `/workspace/uefa-framework/session_framework.json` md5 `abded39e8184404d267e730254c35855` (מנה 1e, נעוצה; sha256 `8d63a45c5be5aa30a5844533b264d70bb441ddaf8a3d453a1c25df96a9fd4f8e`; 281 תרגילים ו־46 תבניות אצל הפרופסור). מנה 1f לא נכתבה.
- **הצגה (shownOnly):** רק 25 התרגילים מ־`hebrew-clear-b1d-review.md`, «רשימת סטטוס לגרסה v2.6» — כל פריט (א) או (ב) אחרי הוצאת cover-p3 וכל `drill-oran-*`. רשימה אחת להחלפה ב־`data/hidden-drills.json`. תוכן התרגילים והתוויות לא נערכו.
  - (א) עברו במלואם: `drill-u9-body-t3-4v4-trap-wing`, `drill-u9-recover-p2-2v2-plus-1n-transition-after-loss`, `drill-u11-protect-t3-4v4-plus-1gk-protect-goal-goalkeeper`.
  - (ב) 21 ממתינים להחלפת תווית `scoring.basisNote` אצל הפרופסור (לא לערוך במוצר).
  - ה־25: `drill-u15-ssg-prac-8v8` ((ב) עם ⚑ על פער בשערים).
- **מוסתרים, לא נמחקו ולא נערכו:** שני cover-p3 נשארים `onHidden: drop-block`. שבעת `drill-oran-*` (כולל p4) ב־`hide`. רשומה מפורשת גוברת על shownOnly. 28 תרגילי overlay ו־3 תבניות מקומיות נשארים מוסתרים. הפניות: `u13-intermediate-11v11-building-up` → `u13-intermediate-four-part-ip-buildup`; `u11-u12-intermediate-ptp-pressing` → `u11-u12-intermediate-ptp-blocks-def-compactness`; `u13-intermediate-ptp-creating-chances` מוסתרת בלי הפניה. session-001 נשארת במבנה (לא נערכה); המחולל ממלא מהספרייה המוצגת.
- **נושא קרוב / אימון ריק:** כל בקשה מקבלת אימון מלא עם התווית «הנושא הקרוב ביותר» / «Nearest topic». 46/46 תבניות: 0 ריקים, 46 עם התווית. סריקת schema-v2 (4000): 4000 תוכניות, כולן nearest-topic, 0 ריקים, 0 שגיאות. lint:counts בנה 240 אימונים / 1371 בלוקים, 0 ריקים.
- **תיקוני מנגנון לשערים (בלי לגעת בתוכן תרגילים, בלי /workspace/qa, בלי holdout-private, בלי להרפות כוונת שער):**
  - ממשק אנגלי (e2e D4/D5): בחירת מחרוזת לפי שפה בלבד (`pickLocalized` / `scriptFitsLang`) ב־UI, במקרא התרשים, ב־taxonomy, ב־i18n וב־render-v2. תוויות קבוצה/תפקיד עבריות בנתונים לא נשפכות למסך האנגלי; במקום זאת מוצגות ברירות המחדל באנגלית (Attack/Defence). אין נפילה he↔en, ופיצול מזהה באנגלית רק כשהשפה היא en.
  - דף שדה בעמוד אחד: כיווץ CSS כללי (הסתרת שדות אופציונליים ב־`display:none` בגיליון השדה, זום לכרטיסי v2) בלי לחתוך טקסט ב־`overflow:hidden` (כדי ש־print-rtl יישאר עקבי בין DOM ל־PDF) ובלי להשמיט תוכן שהשער דורש.
  - print-rtl: `puppeteer-core` כ־devDependency בפרויקט, עם נסיגה ל־`soccer-trainer` ואז ל־qa; Chrome מקומי (`/usr/bin/google-chrome`). בלי הורדה בתשלום, בלי עריכת `/workspace/qa`.
  - unseen held-out: תיוג nearest-fallback מודע לתפקיד/משבצת, ומחרוזות ממשק בעברית בלי נפילה לאנגלית — מנגנון כללי, בלי ביטויים ספציפיים ובלי קריאת holdout-private. 0 כשלי מבנה.
- **שערים בריצה הסופית (27.11.2026 19:39 שעון ישראל):** npm test 513/513; validate:v2 ו־validate-scaling 0 שגיאות (10842 צירופים); print-rtl OK; print-check:fast 104/104 עמוד אחד; lint:hebrew 0 שגיאות; lint:counts **0 חוסמות**.
- **נותר אחרי ההקפאה (לא חוסם שער):**
  - 21 תרגילים מוצגים ממתינים להחלפת תווית `scoring.basisNote` אצל הפרופסור; `drill-u15-ssg-prac-8v8` עדיין מסומן בפער בשערים.
  - 166 תרגילים בספרייה החיה עדיין בלי diagram v2 (115/281 הומרו).
  - 28 overlays + 3 תבניות מקומיות + cover-p3 + oran נשארים מוסתרים.
