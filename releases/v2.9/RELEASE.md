# v2.9

- Build time: 2026-11-28 13:20:27 Asia/Jerusalem
- standalone.html: 6635563 bytes, sha256 `4343c92543c0dbd1179bcab73809b6ad258eb9cd583fc24d6e2233b8299ac9b8`
- Library snapshot: data/session_framework.pinned.json — sha256 `d8c495d4e2eb7237cd6c81c00cf0d0343d6b87c9b029a825b06bc10691f215c4`, source mtime 2026-11-28 12:55:12 Asia/Jerusalem, pinned 2026-11-28 12:55:29 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.9 gates

- Library: load base `releases/v2.8/session_framework.pinned.json` md5 `274fa7f4e16778161672bf68a1983bd9` (= `32c84519024a9083ccb1b0d72fd96f57` + v2.7 and v2.8 batch overlays; never 1e). Overlay `/workspace/team-handoff/batch-v29-merged.json` md5 `40de356958ad97df9182a113ed66e591`. Live pinned `data/session_framework.pinned.json` md5 `b13039de557b3ac682ed9a1a1d4ea80f`, sha256 `d8c495d4e2eb7237cd6c81c00cf0d0343d6b87c9b029a825b06bc10691f215c4` (331 professor drills / 46 templates; product shows 122 drills / 46 templates). 1e `/workspace/uefa-framework/session_framework.json` md5 `abded39e8184404d267e730254c35855` untouched. merge.source: EN `76d9fbabc2e136465d1a5c2132e1f034`, HE `3a414562c686bf4aef06321aac37ad35`, merged `40de356958ad97df9182a113ed66e591`.
- npm test: 546/546 (fail 0, 430.2s; incl. e2e).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0; live session_framework.json OK; diagram v2 228/331).
- validate-scaling: 331 drills, 12390 (N, gk) combos, 0 errors, 0 flagged.
- lint:glossary: 0 display hits (product 0, batches 0); matcher-input excluded 47.
- lint:batch-parity: OK 120 drills (v27 + v28 + v29), 0 diffs vs standalone `__INLINE_DATA__` (hidden drills vs pinned). Later batches win: a later `drills[]` entry or `diagramOverride` replaces the earlier expected value. A drill hidden on purpose is compared to the pin.
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164, local 0) · 240 sessions / 1371 blocks, session rows 0, diagram notes 189. Report `/workspace/release-notes/v2.9-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · 331 drills.
- lint:hebrew: UI 1075 strings · errors 0; library b13039de 5708 texts · 15 spelling findings in 10 drills (report-only) · exit 0.
- lint:mobile-overlap: 122 shown diagrams · failing 0 · pairs 0 (stackNarrow on, the v2.9 default). Thresholds: player–player / player–cone fail if AABB overlap ≥ 1px on both axes; label–player / label–label fail if overlap width and height both exceed 2px.
- lint:en-no-hebrew: shown drills 122, templates 46 · data 0, render 0, dom 0 · OK 0 hits. English view has no U+0590–U+05FF in shown titles, text, diagram labels, teamLabels or legends.
- print-rtl: OK · 75 numeric runs · 6080 Hebrew word pairs · 574/574 lines in order · min full-print LCS 98.5%.
- print-check:fast: 104/104 one-page (100.0%).
- sweep-v2 --sample 4000: 4000 requests, 4000 plans (3807 nearest-topic), 0 honest no-plan, 0 errors (335.0s).
- Diagram checks29.py (v2.9 pitch rule) on the 104 shown merged+override diagrams: D1 0, D2 0, shot-in-goal 0, players-inside 0, line criterion 0, identical 0. (`gkLabel` 85 is official bilingual `{he: "ש", en: "GK"}` vs a string-only `"GK"` check; not a layout fail.) checks.py (v2.8 pitch rule) on the same set: D1 0, D2 0, shot-in-goal 0, identical 0; the only layout findings are on `drill-u17-sp-prac-7v6-att-corner` (inside 10, line 1), already listed as leftover (3).
- Gate run: 2026-11-28 afternoon Asia/Jerusalem, after captain decision (ב) re-hid `drill-oran-t2-4v3-wide-overlap`. Did not run stock `npm run gates` as a single command (bare `lint:counts` would overwrite the v2.6 counts report). v2.6, v2.7 and v2.8 releases were not overwritten. There is no v2.7.1. Did not run publish-release.sh.

## Notes
### v2.9: 122 תרגילים מוצגים, מיזוג v29, ערמת תחנות במובייל כברירת מחדל, שערי שחרור ירוקים

- **ספרייה:** בסיס קפיאת v2.8 `releases/v2.8/session_framework.pinned.json` md5 `274fa7f4e16778161672bf68a1983bd9` (= `32c84519024a9083ccb1b0d72fd96f57` + שכבות האצווה של v2.7 ו־v2.8). **לא** נטען מ־1e (`abded39e`, לא נדרס). מעל הבסיס: אצוות v29 הממוזגת `/workspace/team-handoff/batch-v29-merged.json` md5 `40de356958ad97df9182a113ed66e591` (20 תרגילים, 51 diagramOverrides). הספרייה הנעוצה של v2.9 `data/session_framework.pinned.json` (וגם `releases/v2.9/session_framework.pinned.json`) md5 `b13039de557b3ac682ed9a1a1d4ea80f`, sha256 `d8c495d4e2eb7237cd6c81c00cf0d0343d6b87c9b029a825b06bc10691f215c4` (331 תרגילים ו־46 תבניות אצל הפרופסור; המוצר מציג 122/46).
- **merge.source:** EN `76d9fbabc2e136465d1a5c2132e1f034`, HE `3a414562c686bf4aef06321aac37ad35`, ממוזג `40de356958ad97df9182a113ed66e591`. כלל המיזוג: גאומטריה מהאנגלית; תוויות עבריות לפי מזהה עצם; זוגות en/he ב־teamLabels. תוויות עבריות בלי מיפוי: 0.
- **הצגה:** 122 = 119 מ־v2.8 ועוד 3 ששוחררו (`drill-u11-ssg-t1-5v4-step-up`, `drill-u11-ssg-p1-4v4-directional`, `drill-oran-p4-3v2-four-seconds`). `drill-oran-t2-4v3-wide-overlap` הוסתר שוב (החלטת קפטן (ב), 28.11.2026): תווית אחת יושבת על שחקן במובייל (lint:mobile-overlap, label–player). `drill-u15-ssg-main-8v7-cond` ו־`drill-senior-mdp1-main-8v8-recover` נשארים מוסתרים. 28 overlays ו־3 תבניות מקומיות נשארים מוסתרים.
- **ערמת תחנות (stackNarrow):** ברירת מחדל במוצר ובשער. כשיש יותר משתי תחנות בשורה, התצוגה עוברת לטור (או לשתיים בשורה אם יחס הגובה/רוחב של הטור עולה על 3). שינוי תצוגה בלבד, בלי לערוך תוכן תרגילים.
- **שערים חדשים:** `lint:mobile-overlap` (Chrome 360px, תיבות CSS אמיתיות) ו־`lint:en-no-hebrew` (מבט אנגלית בלי תווים עבריים). שניהם 0. `lint:batch-parity` משווה v27+v28+v29; אצווה מאוחרת מנצחת גם ב־`drills[]` וגם ב־diagramOverrides.
- **שערים בריצה הסופית (28.11.2026, אחה״צ שעון ישראל):** ראו `v2.9-gates.md`. אין v2.7.1; קפיאות v2.6, v2.7 ו־v2.8 לא נדרסו. לא הורץ publish.

## נשאר לשבוע הבא

1. `drill-u15-ssg-main-8v7-cond` ו־`drill-senior-mdp1-main-8v8-recover` נשארים מוסתרים עד להרחבת השטח.
2. להוסיף `miniGoals` ל־`equipmentFormula.perUnit` בסכמת schema-v2.
3. `drill-u17-sp-prac-7v6-att-corner` משתמש בסימני אותיות עבריות בלי מקרא, והאות «מ» מייצגת מילה שהמילון אוסר: להוסיף מקרא, ולסמן את שחקן האיזון ב־«א».
4. `drill-oran-t2-4v3-wide-overlap` הוסתר שוב, כי תווית אחת יושבת על שחקן במובייל (lint:mobile-overlap, label–player).
