# Part criteria — Oran's definitions only (no additions)
Sources (binding, Oran): **PTP** = `/workspace/standards/oran-chatgpt-system-prompt-ptp.md` (cited `PTP:L<n>`); **11v11** = `/workspace/standards/oran-chatgpt-system-prompt-11v11.md` (cited `11:L<n>`).
Rule: wording in "quotes" is word for word from the source. Any field the source does not give = **not specified by source**. The "Checked by" column says how `part-tools/tag_drills.py` tests the quoted wording against library fields; it is a test of his words, not a new standard. Codes (G1, P4, A1…) are the fail codes used in `drill-part-tags.json`.
Not used on purpose (per Captain's correction): UEFA/FA/US-Soccer sources. `oran-session-depth-example.md` was not used either.

## Global rules
| id | Oran's wording | Source | Checked by (library field) |
|---|---|---|---|
| PTP-G | "Every training ahould include P1,P2,T1,T2,T3 ,P3 and P4 excercises." | PTP:L5 | template `structure` = 7 blocks P1,P2,T1,T2,T3,P3,P4 |
| G1 (PTP) | "do not include an excercise that does not emulate real game scenario under the right preasure level." | PTP:L5 | opposition present (`numericalRatio.defense` > 0). "Right pressure level" has no number in source → no intensity test. |
| G2 (PTP) | "The exercises should be modern and based on real game acenarios" | PTP:L5 | not measurable from fields; not tested |
| 11-G | "Session = exactly 4 parts" / "Must NOT: more than 4 parts" | 11:L4, L17 | template has exactly Activation, Practice, Main Training, Final Game |
| G1 (11v11) | "game-based only, no isolated technique" | 11:L10 | opposition present (same test as G1) |
| G2 (11v11) | "minimal queuing, max continuous involvement" | 11:L10 | `organisationNumbers.allActive` is not false |
| T | "every drill clearly linked to the topic" | 11:L10 | drill `gameMoment`(s) include the template `gameMoment` (applied to PTP too, because PTP:L7 says "P1 = warm-up focused on topic") |
| age | Binding (Captain, 2026-12-04, correcting the earlier off-by-one): 11v11 starts at ילדים ב = U13; U12 (ילדים ג) stays on PTP. Matches "ages 13+" in the 11v11 file (11:L1, L2, L10). Per the corrected IFA 2026/27 table below (UEFA calendar-year rule): PTP = U9–U12, 11v11 structure = U13+. | Captain, 2026-12-04 (aligns with 11:L1, L2, L10) | PTP = U9–U12 (including library band U11-U12). 11v11 structure from U13. The earlier `wrongFormatU12` list is void. |

## PTP (P1, P2, T1, T2, T3, P3, P4)
For each part: purpose, format, numbers, goals/direction, intensity, opposition, duration.

| Part | Purpose (quote) | Format | Numbers | Goals / direction | Intensity | Opposition | Duration | Checked by |
|---|---|---|---|---|---|---|---|---|
| **P1** | "P1 is a warm up excerise that should focus on that." (PTP:L5); summary line: "P1 = warm-up focused on topic" (PTP:L7) | "warm up excerise" (source word; game/practice/play not specified) | not specified by source | not specified by source | not specified by source | not specified by source (global G1 applies) | not specified by source | G1; topic tie (T); warm-up has no measurable field — library `slotRole` P1/activation is used as declared evidence only (code `P1-NOT-DECLARED-WARMUP`) |
| **P2** | named only: "P1,P2,T1,T2,T3 ,P3 and P4" (PTP:L5) | not specified by source | not specified by source | not specified by source | not specified by source | not specified by source (G1 applies) | not specified by source | G1 only |
| **T1** | named only (PTP:L5) | not specified by source | not specified by source | not specified by source | not specified by source | not specified by source (G1 applies) | not specified by source | G1 only |
| **T2** | named only (PTP:L5) | not specified by source | not specified by source | not specified by source | not specified by source | not specified by source (G1 applies) | not specified by source | G1 only |
| **T3** | named only (PTP:L5) | not specified by source | not specified by source | not specified by source | not specified by source | not specified by source (G1 applies) | not specified by source | G1 only |
| **P3** | named only (PTP:L5) | not specified by source | not specified by source | not specified by source | not specified by source | not specified by source (G1 applies) | not specified by source | G1 only |
| **P4** | "P4 should be a short and fun game or competition to leave the players happy at the end of the training." (PTP:L5); "P4 = short fun game/competition" (PTP:L7) | "game or competition" | not specified by source | not specified by source | not specified by source ("fun" is not measurable) | not specified by source (G1 applies) | "short" — no minutes in source | G1; "game or competition" = has a goal or scoring/points rule (`P4-NOT-GAME-OR-COMPETITION`); "short" = P4 is not longer than any other block of the same template (`S-NOT-SHORTEST-PART`, relative, no minutes invented) |

## 11v11 (Activation, Practice, Main Training / Game Training, Final Game)
| Part | Purpose (quote) | Format | Numbers | Goals / direction | Intensity | Opposition | Duration | Checked by |
|---|---|---|---|---|---|---|---|---|
| **Activation** | "Activation (game-like opening): ball, raise HR, attention, short, dynamic, competitive, tied to topic. No dry technique / static warm-up." (11:L5) | "game-like opening" | not specified by source | not specified by source | "raise HR" (no band given) | not specified by source (G1 applies: "no dry technique") | "short" — no minutes in source | G1, G2; "competitive" = goal/mini-goal, scoring rule, or points/score/win wording in rules (`A1-NOT-COMPETITIVE`); "short" relative to other parts (`S-NOT-SHORTEST-PART`); topic tie (T) |
| **Practice** | "Practice: focused rehearsal of topic principles via relevant game pattern; quality reps, decisions, timing, positioning, communication, roles. Functional." (11:L6) | "relevant game pattern" | not specified by source | not specified by source | not specified by source | not specified by source (G1 applies) | not specified by source | G1, G2, topic tie (T) |
| **Main Training / Game Training** | "Main Training / Game Training: core part; real match situations, team or unit, direct link to 11v11; higher complexity: opposition, transitions, decisions, zones, directions, game targets, team principles." (11:L7) | "real match situations, team or unit" | "team or unit" — no number in source | "directions, game targets" (list item; no required count) | not specified by source | "opposition" (listed) | not specified by source (core part; no minutes) | G1, G2; "game targets" = goal/mini-goal or scoring rule (`M2-NO-GAME-TARGET`); "direct link to 11v11" = `linkTo11v11` present (`M3-NO-LINK-TO-11V11`); topic tie (T) |
| **Final Game** | "Final Game: competitive, rules/conditions reinforcing topic, closest to real game, minimal stoppages, clear success criteria." (11:L8). Binding addition: Final Game = a full 11v11 on a full pitch with a topic condition (Oran, 2026-12-04, via the Captain). | game; full 11v11 on a full pitch | 11v11 (22 players including 2 GK) | two full goals implied by a full 11v11; topic condition required | not specified by source | not specified by source (G1 applies) | not specified by source | G1, G2; full 11v11 = `isFull11v11` and 22 players incl. 2 GK (`F1-NOT-FULL-11V11`, `F1-GK-COUNT`); full pitch = library flag `isFull11v11` (Oran gave no metres; existing 11v11 finals are 100×55 or 100×64; a reduced `areaM` fails) (`F1-NOT-FULL-PITCH`); "rules/conditions reinforcing topic" = rules text present (`F2-NO-RULES-CONDITION`) plus topic tie (T); "clear success criteria" = goal or scoring rule (`F3-NO-SUCCESS-CRITERIA`). |

## Age boundary (decided, corrected)
Captain, 2026-12-04: 11v11 starts at **ילדים ב = U13**; **U12 stays on PTP**. This matches "ages 13+" in `/workspace/standards/oran-chatgpt-system-prompt-11v11.md` (11:L1, L2, L10). An earlier reading of the same IFA table used `2026 − birth year` and wrongly set ילדים ב = U12; that is void. The correct rule (UEFA/FIFA calendar year, as in `soccer-trainer-v2/data/ifa-age-groups.json` and `age-categories.json`): for season YYYY/(YYYY+1), U-N = born on or after 1 January (YYYY − N + 1). For 2026/27, U13 = born 2014 = ילדים ב, U12 = born 2015 = ילדים ג. Binding mapping: **PTP = U9–U12**, **11v11 structure = U13+**. The `wrongFormatU12` section in `drill-part-tags.json` is void.

## Appendix — IFA categories (source-cited; not a part criterion)
U-age rule (UEFA/FIFA calendar year): for season YYYY/(YYYY+1), U-N = born on or after 1 January (YYYY − N + 1). For 2026/27, U13 = born 2014. Do not use `seasonStartYear − birth year` (that was the off-by-one).
Sources:
- Circular 630, "רישום לקראת עונת המשחקים 2026/27", chapter ז' "שנתוני הליגה לעונת 2026/27" (p. 13): https://www.football.org.il/files/%D7%A4%D7%A8%D7%A1%D7%95%D7%9D%20%D7%A8%D7%A9%D7%9E%D7%99%20630%20-%20%D7%97%D7%95%D7%96%D7%A8%20%D7%9E%D7%99%D7%95%D7%97%D7%93%20%D7%9C%D7%9E%D7%95%D7%A2%D7%93%D7%95%D7%A0%D7%99%D7%9D%20%D7%9C%D7%A7%D7%A8%D7%90%D7%AA%20%D7%A2%D7%95%D7%A0%D7%AA%20%D7%94%D7%9E%D7%A9%D7%97%D7%A7%D7%99%D7%9D%2026-27%20.pdf
- Championship regulations, August 2026 ("תקנון האליפות"), §30 and Appendix ו' pp. 80–83 (match formats): https://www.football.org.il/files/%D7%AA%D7%A7%D7%A0%D7%95%D7%9F%20%D7%94%D7%90%D7%9C%D7%99%D7%A4%D7%95%D7%AA%20-%20%D7%90%D7%95%D7%92%D7%95%D7%A1%D7%98%202026.pdf
- Product mapping (same sources, correct U-rule): `/workspace/soccer-trainer-v2/data/ifa-age-groups.json` and `age-categories.json` (status confirmed, season 2026/27).

| IFA category | Born (season 2026/27) | U-age (YYYY − N + 1) | Official match format (IFA) |
|---|---|---|---|
| נוער | 2008–2009 | U19–U18 | 11v11 |
| נערים א | 2010 | U17 | 11v11; 2×45 (§30) |
| נערים ב | 2011 | U16 | 11v11; 2×40 |
| נערים ג | 2012 | U15 | 11v11; 2×40 |
| ילדים א | 2013 | U14 | 11v11; 2×40 |
| **ילדים ב** | 2014 | **U13** | **11v11**, 2×40, offside, 11 m penalty, 16 m area (Appendix ו) |
| **ילדים ג** | 2015 | **U12** | **9v9**, three thirds 30+30+20, pitch 45–55 × 60–75 m, goals 5×2 m (Appendix ו) |
| טרום א | 2016 | U11 | **9v9** (same rules as ילדים ג) |
| טרום ב | 2017 | U10 | **7v7**, two pitches at once, half pitch 30–35 × 40–50 m, 2×35, no offside |
| טרום ג | 2018 (published band also 2019 = U8, outside the product range) | U9 | **7v7** (same rules as טרום ב) |
"טפים" is not a category in the 2026/27 IFA table. The table is per season: birth years shift one U-age each year.

**Verdict (binding, corrected):** the session-structure boundary does **not** move. **PTP = U9–U12** (ילדים ג and below); **11v11 structure = U13+** (ילדים ב and up). `validationRules.forbidFull11v11MaxAge` stays 12; `full11v11MinAge` stays 13. Library band U11-U12 stays on PTP. The earlier `wrongFormatU12` list and the U12 11v11 batch are void / archived.
