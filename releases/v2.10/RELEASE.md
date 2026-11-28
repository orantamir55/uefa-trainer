# v2.10

- Build time: 2026-11-28 14:38:30 Asia/Jerusalem
- standalone.html: 6710868 bytes, sha256 `f0eb50f7c75c2673ff4be27d4cc07ee46e11ea0a9827dee756f6e0d0bbab274e`
- Library snapshot: data/session_framework.pinned.json — sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf`, source mtime 2026-11-28 14:21:20 Asia/Jerusalem, pinned 2026-11-28 14:21:31 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.10 gates

- Library: load base v2.9 pin `data/session_framework.pinned.json` md5 `b13039de557b3ac682ed9a1a1d4ea80f` (never 1e). Overlay `/workspace/team-handoff/batch-v210-merged.json` md5 `18aeef3c7c28d3da88cb4d7d3ef55e41`. Live pinned `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79`, sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf` (331 professor drills / 46 templates; product shows 125 drills / 46 templates). 1e `/workspace/uefa-framework/session_framework.json` md5 `abded39e8184404d267e730254c35855` untouched. v2.9 standalone sha256 still `4343c92543c0dbd1179bcab73809b6ad258eb9cd583fc24d6e2233b8299ac9b8`. merge.source: EN `f7d7e6d222badbe7798f7644f3b20b71`, HE `967266688f4783d9d68be71c77e050ff`, merged `18aeef3c7c28d3da88cb4d7d3ef55e41`. Unmapped Hebrew labels: 0.
- npm test: 551/551 (fail 0, 390.3s; incl. e2e).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0; live session_framework.json OK; diagram v2 228/331).
- validate-scaling: 331 drills, 12390 (N, gk) combos, 0 errors, 0 flagged.
- lint:glossary: 0 display hits (product 0, batches 0); matcher-input excluded 47. After import, `apply:glossary` 21 mechanical UI replacements (vocabulary 11, game-principles 10); official `glossary-manual-review.md` not overwritten.
- lint:batch-parity: OK 124 drills (v27 + v28 + v29 + v210), 0 diffs vs standalone `__INLINE_DATA__` (hidden drills vs pinned; later batches win).
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164, local 0) · 240 sessions / 1371 blocks, session rows 0, diagram notes 215. Report `/workspace/release-notes/v2.10-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · 331 drills.
- lint:hebrew: UI 1074 strings · errors 0; library 47900e93 5708 texts · 15 spelling findings in 10 drills (report-only) · exit 0.
- lint:mobile-overlap: 125 shown diagrams · failing 0 · pairs 0 (stackNarrow on). The three captain-unhidden drills all passed, so they stay shown.
- lint:en-no-hebrew: shown drills 125, templates 46 · data 0, render 0, dom 0 · OK 0 hits.
- print-rtl: OK · 75 numeric runs · 6216 Hebrew word pairs · 573/573 lines in order · min full-print LCS 98.5%.
- print-check:fast: 104/104 one-page (100.0%).
- sweep-v2 --sample 4000: 4000 requests, 4000 plans (3802 nearest-topic), 0 honest no-plan, 0 errors (316.1s).
- checks29.py (v2.9 pitch rule) on 107 shown merged+override diagrams: D1 0, D2 0, shot-in-goal 0, players-inside 0, line criterion 0, identical 0. (`gkLabel` 89 is official bilingual `{he: "ש", en: "GK"}`; not a layout fail.)
- Content checks on the merged load: mid-block `equipmentFormula.perUnit.miniGoals` = 2 is shown in HE («שערים קטנים») and EN («mini-goals»), scaled by unit count; rest-defence perUnit.miniGoals = 0 is omitted from the equipment line in both languages (authored `equipmentCounts.miniGoals` 2 is the two-pitch example, not the formula). att-corner legend shows roleLabels, including «א» / «שחקן איזון» (HE) and «A» / «Balance player» (EN); no «מ». counter arrows: receiver run is order 2, pass is order 3.
- Gate run: 2026-11-28 14:19–14:36 Asia/Jerusalem. VAR approved 14:21 with no blockers; captain green light 14:21. Publish was not run. v2.6–v2.9 releases were not overwritten. There is no v2.7.1.

## Notes
### v2.10: 125 תרגילים מוצגים, מיזוג v210, miniGoals בפורמולה, שלושה תרגילים שחזרו לתצוגה

- **ספרייה:** בסיס קפיאת v2.9 `data/session_framework.pinned.json` / `releases/v2.9/session_framework.pinned.json` md5 `b13039de557b3ac682ed9a1a1d4ea80f`. **לא** נטען מ־1e (`abded39e`, לא נדרס). מעל הבסיס: אצוות v210 הממוזגת `/workspace/team-handoff/batch-v210-merged.json` md5 `18aeef3c7c28d3da88cb4d7d3ef55e41` (4 תרגילים, 3 diagramOverrides). הספרייה הנעוצה של v2.10 `data/session_framework.pinned.json` md5 `47900e93d19548cf43cee8de39165b79`, sha256 `7b38b2ed201d6e9c196994b73a0fabda0b33f1a917aac2643fd6717d9976addf` (331 תרגילים ו־46 תבניות אצל הפרופסור; המוצר מציג 125/46).
- **merge.source:** EN `f7d7e6d222badbe7798f7644f3b20b71` (הפרופסור), HE `967266688f4783d9d68be71c77e050ff` (המשרוקית), ממוזג `18aeef3c7c28d3da88cb4d7d3ef55e41`. כלל המיזוג: גאומטריה מהאנגלית; תוויות עבריות לפי מזהה עצם; זוגות en/he ב־teamLabels. תוויות עבריות בלי מיפוי: 0.
- **הצגה:** 125 = 122 מ־v2.9 ועוד 3 ששוחררו באישור הקפטן (28.11.2026, 14:16 שעון ישראל): `drill-u15-ssg-main-8v7-cond`, `drill-senior-mdp1-main-8v8-recover`, `drill-oran-t2-4v3-wide-overlap`. שלושתם נשארו מוצגים כי כל השערים, כולל lint:mobile-overlap 0, עברו על הגרסה הממוזגת. 28 overlays ו־3 תבניות מקומיות נשארים מוסתרים.
- **miniGoals:** הסכמה מקבלת `equipmentFormula.perUnit.miniGoals` (phase 1). ב־v210: mid-block perUnit=2 (מוצג בציוד בעברית ובאנגלית, כפול מספר היחידות); rest-defence perUnit=0 (לא מופיע בשורת הציוד).
- **תיקוני ה־VAR בשרטוט:** ב־`drill-u17-sp-prac-7v6-att-corner` יש מקרא roleLabels, כולל «א» / «שחקן איזון»; ב־`drill-u17-tda-main-8v7-counter` ריצת המקבל היא סדר 2 והמסירה סדר 3.
- **שערים בריצה (28.11.2026 14:19–14:36 שעון ישראל):** ראו `v2.10-gates.md`. ירוק בכל השערים. הקפטן אישר ב־14:21, וה־VAR אישר ב־14:21 בלי חוסמים. לא הורץ publish. קפיאות v2.6–v2.9 לא נדרסו. sha של v2.9 נשאר `4343c925…`.

## נשאר לשבוע הבא

1. v2.11: שדרוג השרטוטים לרמת Easy2Coach (7 שיפורים, ראו `/workspace/qa/easy2coach-benchmark.md`).
2. v2.12: הוספת שלבים (phases) לשרטוט.
