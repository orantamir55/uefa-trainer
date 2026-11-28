# v2.4

- Build time: 2026-11-20 20:14:19 Asia/Jerusalem
- standalone.html: 7476018 bytes, sha256 `91ff6f82f9434474d001c11cbf7f878ee57816d003d5072ab5c975600182867e`
- Library snapshot: data/session_framework.pinned.json — sha256 `aeeede6dab1f3648b3db66efa99e95a523da3e10067a3674c584cad47680bdfa`, source mtime 2026-11-20 19:56:50 Asia/Jerusalem, pinned 2026-11-20 19:59:12 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
- Library: /workspace/uefa-framework/session_framework.json md5 3d747f00be419be8eda19745c707eb90 (professor library batch 1: 41 sessions, 246 drills)
- npm test: 423/423 (incl. e2e index + standalone, never-message-only sweep)
- validate:v2 OK (0 errors, 0 warnings); validate-scaling: 246 drills, 8970 (N,gk) combos, 0 errors
- build:standalone OK (dist/standalone.html)
- print-rtl: 509/509 lines in order, min full-print LCS 100%
- IFA mapping: IFA table (פרסום 630), ילדים ג׳ = U12 (ages 11–12) → U11–U12 PTP

## Notes
v2.4 — binding rule (Oran via the captain, 20.11.2026): every coach request returns a FULL session; a message / clarifying question alone is never an output.

- Youth PTP sessions (U9–U12) are open: js/release-config.js wave2Gate = 'off' (no preview label). 'preview' / 'hard' still exist; in every mode a full plan is returned (hard → Oran's session-001 as the nearest plan).
- Oran's session-001 stays THE plan for its own topic below U13 (unchanged content).
- New fallback chain (js/generator-v2.js resolveV2Fallback): same parent first (nearest sub, any age distance, smallest first), then relaxed allocation, then broader categories (open pools first), last resort any category per slot. Never 11v11 below U13, never waiting players.
- scripts/allocate.mjs allocateRelaxed: drill's own scaling → more/fewer units → nearest unit-size variant → best-fit legacy shape (everyone plays). Adapted blocks carry an honest note.
- No topic recognised → general session + note «לא זיהינו נושא…» (app + pipeline); the moment / ambiguity question screens were removed.
- Notes kept: «הנושא הקרוב ביותר: …» (also for a broader category, flagged v2Topic.broader).
- IFA names follow the IFA table (פרסום 630 פרק ז', 2026/27), confirmed by Oran 20.11.2026: ילדים ג׳ = U12 (born 2015, ages 11–12, 9v9) → U11–U12 PTP session. General spelling rules: ג׳/ג'/ג/גימל, ילדי→ילדים, טרומים/טרום (no letter = U9–U10), «טרום ילדים ג», hyphen, «נערים» (= U15–U16), school grade «כיתה ג׳» → U9 (grade+6). «N ילדים ג׳» is no longer read as a player count.
- New test tests/never-message-only.test.js (sweep ages U9–adult × 6–26 players × topics incl. nonsense/empty, IFA names, GK 0–2 × gate modes) + e2e «יסודות הגנה לילדים ג׳» (→ U11–U12, 7 PTP blocks) on index and standalone.
- Professor library batch 1 loaded (session_framework.json md5 3d747f00be419be8eda19745c707eb90 → data/session_framework.pinned.json): 41 sessions, 246 drills; validate 0 errors, validate-scaling 8970 combos 0 errors. Library content itself not edited.
- Gate open covers ALL youth PTP sessions incl. newly imported templates (review.approved=true, no label) — not only release-config.
- Parser topics: כיסוי, לחץ ראשון, מגן ראשון/שני, עמידת גוף, יסודות הגנה / הגנה בסיסית → existing sub-topics pressure-cover-balance / defending-1v1 (synonyms in data/taxonomy-index.json; no new ids).
- Bug fix: «לבני 9-10» was parsed as U13. Age ranges in years are now general: (ל|ה|מ|כ)בני/בנות/גילאי/גיל X-Y, «X עד Y», «בין X ל-Y» → younger end + its U-band; «בין 12 ל-14 שחקנים» is not an age.
- Generator prefers a WHOLE matching sessionTemplate (age band + topic, scored by request-text overlap) over assembling drills.
- Youth team-size cap per area (≤7 a side U9–U10, ≤9 U11–U12, incl. GK) passed into scaling — guards against library scalings that allow 10v10+2GK in youth.
- IFA mapping lives in ONE place: data/ifa-age-groups.json (u / productCategory / birthYear per name).
- Tests whose expectations encoded the old content gap for pressure-cover-balance (now filled by batch 1) were moved to a still-empty topic (defending-the-box).
