# v2.8

- Build time: 2026-11-28 10:41:52 Asia/Jerusalem
- standalone.html: 6556455 bytes, sha256 `1d962106eb2266b92bee5752d79c26b3ecfd6d927e3d428ea8190e3f447704e7`
- Library snapshot: data/session_framework.pinned.json — sha256 `49a626b109b6dfb68492807d8bb251c9c2cdbb98812ebf37d901f082a5aa1a8f`, source mtime 2026-11-28 10:23:06 Asia/Jerusalem, pinned 2026-11-28 10:23:07 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
# v2.8 gates

- Library: load base `/workspace/team-handoff/session_framework.base-v28.json` md5 `32c84519024a9083ccb1b0d72fd96f57` (post-glossary pinned copy; never 1e). Overlay `/workspace/team-handoff/batch-v27-merged.json` md5 `0d1d1d05191c2d718774c062fab68346` then `/workspace/team-handoff/batch-v28-merged.json` md5 `c1227d3d3dc82eb01220271554cc2b8b`. Live pinned `data/session_framework.pinned.json` md5 `274fa7f4e16778161672bf68a1983bd9`, sha256 `49a626b109b6dfb68492807d8bb251c9c2cdbb98812ebf37d901f082a5aa1a8f` (331 professor drills / 46 templates; product shows 119 drills / 46 templates). 1e `/workspace/uefa-framework/session_framework.json` md5 `abded39e8184404d267e730254c35855` untouched. merge.source: EN `cb75d9a2cec7ab9951c7092eb8ebed66` (r10), HE `eb14f3f1944e00db222029c70c4aae67`, merged `c1227d3d3dc82eb01220271554cc2b8b`.
- npm test: 539/539 (fail 0, 386.1s; incl. e2e, unseen held-out structural 100%, in-suite schema-v2 sweep sample 4000 with 0 validator and 0 structural errors, hidden-drills 119, session-001 with hidden oran-t2/oran-p4 filled from shown drills).
- validate:v2 OK (library 0 errors, 0 warnings; example sessions 0/0; live session_framework.json OK; diagram v2 228/331).
- validate-scaling: 331 drills, 12390 (N, gk) combos, 0 errors, 0 flagged.
- lint:glossary: 0 display hits (product 0, batches 0); matcher-input excluded 47. Raw v28 merged: 0 display hits (`/workspace/team-handoff/glossary-v28-batch-hits.md`).
- lint:batch-parity: OK 100 drills (v27 + v28), 0 diffs vs standalone `__INLINE_DATA__` (hidden drills vs pinned; later v28 diagramOverrides win over v27 diagrams).
- lint:counts: 164 mismatches · blocking 0 · not blocking 164 (id 164, local 0) · 240 sessions / 1371 blocks, session rows 0, diagram notes 194. Report `/workspace/release-notes/v2.8-count-mismatches.md`. v2.6 report unchanged, md5 `f28463471b7225cdd17b30ceff63bd0e`.
- lint:diagram-fit: overflow 0 · overlap 0 · blocking 0 · 331 drills.
- lint:hebrew: UI 1073 strings · errors 0; library 274fa7f4 5708 texts · 15 spelling findings in 10 drills (report-only) · exit 0.
- print-rtl: OK · 69 numeric runs · 6176 Hebrew word pairs · 568/568 lines in order · min full-print LCS 98.4%.
- print-check:fast: 104/104 one-page (100.0%).
- sweep-v2 --sample 4000: 4000 requests, 4000 plans (3871 nearest-topic), 0 honest no-plan, 0 errors (378.1s).
- Template generate: 46/46 full sessions, 0 empty (1 oran-example, 42 nearest-topic [4 nearest + 38 nearest-pool], 3 full plans without a nearest-topic mode label).
- Diagram checks.py on the 119 loaded/merged+override diagrams (v2): D1 0, D2 0, shot-in-goal 0, players-inside 0, line criterion 0, identical 0. (`gkLabel` 61 is official bilingual `{he: "ש", en: "GK"}` vs a string-only `"GK"` check; not a layout fail.)
- Gate run: 2026-11-28 10:10–10:40 Asia/Jerusalem. Did not run stock `npm run gates` / `library:load` (those would overwrite the v2.6 counts report). v2.6 and v2.7 releases were not overwritten. There is no v2.7.1.

## Notes
### v2.8: 119 תרגילים מוצגים, מיזוג v27+v28, תיקון progressions/equipmentCounts של v2.7, שערי שחרור ירוקים

- **ספרייה:** בסיס נעוץ אחרי המילון והתיקונים הידניים `/workspace/team-handoff/session_framework.base-v28.json` md5 `32c84519024a9083ccb1b0d72fd96f57`. **לא** נטען מ־1e (`abded39e`, לא נדרס). מעל הבסיס: אצוות v27 הממוזגת `0d1d1d05` ואצוות v28 הממוזגת `c1227d3d3dc82eb01220271554cc2b8b`. הספרייה הנעוצה של v2.8 `data/session_framework.pinned.json` (וגם `releases/v2.8/session_framework.pinned.json`) md5 `274fa7f4e16778161672bf68a1983bd9`, sha256 `49a626b109b6dfb68492807d8bb251c9c2cdbb98812ebf37d901f082a5aa1a8f` (331 תרגילים ו־46 תבניות אצל הפרופסור; המוצר מציג 119/46).
- **למה 32c84519 שונה מקפיאת v2.7:** זה צפוי. אחרי קפיאת v2.7 הוחל המילון v1.2 והתיקונים הידניים על הספרייה החיה. v2.8 נטען מעל העותק הנעוץ ההוא, לא מעל ספריית הקפיאה `69fcfd7b`.
- **תיקון פער v2.7 (ממצאי ה־VAR אושרו במדויק):** מול `batch-v27-merged.json` (`0d1d1d05`) וספריית הקפיאה `69fcfd7b`: `progressions` — 43 תרגילים נשארו עם נוסח 1e, ו־7 `oran-*` בלי progressions מהמיזוג; `equipmentCounts` — 50/50 נשארו ערכי 1e ברמת העל (במיזוג הם תחת `numbers.equipmentCounts`); לא נטענו `numbers.referenceSquad` / `allActiveAt22` / `perStation`; ב־40 תרגילים רשימת `stations.playersPerStation` קוצרה למספר הראשון. **שורש:** שכבת הטעינה של v2.7 העתיקה רשימת שדות / flatten חלקי של `numbers.*`, לא את כל שדות המיזוג. `merge-batch-he-en.mjs` עצמו שמר את השדות. **תיקון כללי (בלי קפיאה מחדש של v2.7, בלי v2.7.1):** `scripts/lib/overlay-batch.mjs` מעתיק כל שדה (flatten של `numbers`/`library`, בלי לקצר מערכים; `timings`→`workRest`; נקודות אימון במבנה `{he,en}`). שער `lint:batch-parity` מול ה־standalone (ומוסתרים מול הנעוץ). v2.8 נושא את השדות הנכונים גם מ־v27 וגם מ־v28.
- **merge.source:** EN `cb75d9a2cec7ab9951c7092eb8ebed66` (r10), HE `eb14f3f1944e00db222029c70c4aae67`, ממוזג `c1227d3d3dc82eb01220271554cc2b8b`. בקובץ המיזוג רק en+he; ה־md5 הרשמי הוא של הקובץ הזה. לא נעשה שימוש ב־`/tmp/v28merge-he` ולא ב־`mkmerge.py`.
- **הצגה:** 119 = 75 מ־v2.7, פחות 6 notReady שכבר היו בספרייה (`drill-u11-ssg-t1-5v4-step-up`, `drill-u11-ssg-p1-4v4-directional`, `drill-senior-mdp1-main-8v8-recover`, `drill-u15-ssg-main-8v7-cond`, `drill-oran-t2-4v3-wide-overlap`, `drill-oran-p4-3v2-four-seconds`), ועוד 50 תרגילים חדשים. 28 overlays ו־3 תבניות מקומיות נשארים מוסתרים. 59 diagramOverrides הוחלו. session-001 נשארת במבנה; t2 ו־p4 המוסתרים ממולאים בזמן יצירה מתרגילים מוצגים.
- **lint:counts:** כלל כללי — יחס NvM שהוא משחק-משנה / אזור (באגף, במרכז, עמדה ממוספרת, שחקני קו) אינו נספר כמניין כל התרגיל; «משחקים 8 נגד 7» בלי מכשיר עדיין חוסם. `--file` על האצווה הממוזגת: 0 חוסמות. על החי: 0 חוסמות, 164 שורות id כמו ב־v2.7.
- **שערים בריצה הסופית (28.11.2026 10:10–10:40 שעון ישראל):** ראו `v2.8-gates.md`. אין v2.7.1; קפיאות v2.6 ו־v2.7 לא נדרסו.
