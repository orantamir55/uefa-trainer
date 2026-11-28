# v2.1

- Build time: 2026-11-14 08:47:51 Asia/Jerusalem
- standalone.html: 6190526 bytes, sha256 `a042108f5de63f86da34bae1b7986d0769ffc3e2285f6d07a79f2ff652a19647`
- Library snapshot: data/session_framework.pinned.json — sha256 `8ca0695779bd0518a5aed0ac87bb5d517e320feaa77d81d4fa3ad68c86b18836`, source mtime 2026-11-13 22:13:24 Asia/Jerusalem, pinned 2026-11-13 22:28:13 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
- npm test: 408/408 pass (incl. new: age property 600 random wordings, print RTL PDF/PNG, wave-2 hard gate, 11v11 classification)
- QA public suite run.mjs (unchanged copy in /tmp, APP → this build): 62/73 (58 pass + 4 clarify). 11 conflicts by decision, all honest message / clarifying question, no empty plan:
  - wave-2 hard gate (U9–U12, captain 13.11): ip-04, oop-01, oop-04, sp-04, fmt-04, fmt-07, fmt-09, age-u11, short-02
  - mid block never becomes high press (captain): age-u17 → clarifying choice
  - recover-or-delay never becomes counter-press (same rule, generalised; captain to confirm): tad-05 → clarifying choice
- Unseen sweep (5 seeds): held-out 97.3–98.4%, dev 96.5–98.9%, 0 structural fails
- Harsh bank tests/harsh: 204/204 node + 204/204 headless Chrome DOM (no old-format DOM, nearest label, blocks in topic, no 11v11 < U13, no wave-2 plan). Paths: 110 nearest topic, 47 topic, 1 co-named, 24 clarify, 22 wave-2 gate message
- seed-sweep: 400/400
- sweep:v2 (engine): 260,820 requests, 0 validator errors
- print-check (A4 one page): 608/608
- print-rtl: OK — 521/521 Hebrew lines in order, full-print LCS 100%, 0 reversed words (OCR skipped: no free local OCR tool)
- validate:v2 on the library snapshot: 0 errors / 0 warnings (34 sessions, 197 drills)
- Config: js/release-config.js wave2Gate = 'hard'
