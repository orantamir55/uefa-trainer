# v2.3

- Build time: 2026-11-20 19:14:29 Asia/Jerusalem
- standalone.html: 6293820 bytes, sha256 `f8044691a152e7fda635cade1fc025895d5aa2f5fe52821afa287ff615089300`
- Library snapshot: data/session_framework.pinned.json — sha256 `abea8979f2b137d040813aebffd893f3e07a72a7252b1b1e8869059d5eda5bfe`, source mtime 2026-11-20 18:57:25 Asia/Jerusalem, pinned 2026-11-20 18:58:13 Asia/Jerusalem, validate:v2 0 errors / 0 warnings
- Frozen: this folder is never modified after it is cut (npm run release refuses to overwrite).

## Gates
- Library: /workspace/uefa-framework/session_framework.json md5 0529b5467fae1d59c73a40dfefbb97d0 (professor delivery 4, everyday Hebrew + scaling for 197 drills)
- npm test: 410/410
- validate:v2 OK; validate-scaling --strict: 197 drills, 6450 (N,gk) combos, 0 errors
- print-rtl: 509/509 lines, LCS 100%

## Notes
Oran's v2.3 feedback: 4-question opening screen; player count in header and full allocation per block (scaling via scripts/allocate.mjs); all sign-up/trial/licence text removed (trialDays stripped on import); everyday Hebrew UI and library text. Final game below 20+2 is exempt from the scaling filter (captain's fallback). Zero-waiting check ignores negated mentions.
