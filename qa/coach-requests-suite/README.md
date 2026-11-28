# Coach-requests content-quality suite

Reusable gate for the soccer-trainer session generator: runs a bank of realistic coach free-text requests against the standalone app and checks that every generated session has a matching topic, complete drill content (organisation, procedure, coaching points, diagram with players), times that sum to the duration, no raw/placeholder tokens, no wrong-language text, and the age / 20+2 rules (no full 11v11 before U13; full 11v11 only with 20 outfield + 2 GK).

This suite exists because a real first request — «אימון במעבר מהגנה להתקפה» — once produced empty drills and was missed by earlier QA.

## Prerequisites

- Chrome at `/usr/bin/google-chrome`
- `puppeteer-core` from the QA install: `/workspace/qa/node_modules` (the runner resolves it automatically)
- App under test: `file:///workspace/soccer-trainer/dist/standalone.html` (no seed parameter)
- Node 18+ (ESM)

The runner always uses a **fresh headless Chrome profile**. It does not attach to a desktop browser.

## How to run

From this directory:

```bash
cd /workspace/qa/coach-requests-suite
node run.mjs
```

From anywhere:

```bash
node /workspace/qa/coach-requests-suite/run.mjs
```

Filter by id, a substring of the request text, or an expected moment:

```bash
node run.mjs --filter oran-01
node run.mjs --filter oran
node run.mjs --filter transitionDefenceToAttack
```

Exit code is `0` when every request passes (including `PASS-clarify`), `1` when at least one fails, `2` on a runner crash.

## Request bank

`requests.json` holds 70+ realistic free-text requests (~half Hebrew, ~half English): varied phrasing, slang, typos, short and long. Coverage:

- All game moments: in possession, out of possession, transition defence→attack, transition attack→defence, set pieces
- Session types: PTP, phase of play, SSG, possession, technical / warm-up oriented, 11v11 where valid
- Ages U9–U19 and senior; varied player counts, GK and durations
- Oran's exact request «אימון במעבר מהגנה להתקפה» (`oran-01`) and close variants (מעברים, קונטרה, transition, counter-attack, אחרי חטיפה)

Moment / principle ids follow `/workspace/uefa-framework/` (`vocabulary.json`, `game-principles.json`, `session_framework.json`).

Each entry has: `id`, `lang`, `text`, `expectedMoment` (and optional principle / age / players / GK / duration / format / `expectFull11v11` / `expectClarify`).

Vague requests that correctly ask for a game-moment clarification and do not generate a plan are marked **PASS-clarify**.

## What is asserted

For every request, after typing the text (language switched to `lang`), answering a clarification / moment gate using the expected moment when needed, and generating:

1. **Topic** — `gameMoment` / principle / theme on `__exportSession` (or `__LAST_SESSION__`) matches the expected moment; the plan title / summary and drills should relate.
2. **Content** — every visible drill / train block has non-empty organisation (`חלוקה` / `drill-groups-*`), procedure / description (`drill-how-*`), at least one coaching point (`drill-points-*`), and a rendered SVG diagram with player markers.
3. **Times** — `time.totalCheck` equals `durationMin`, and the UI shows `סכום: N / N` (or the English equivalent).
4. **Clean text** — no `undefined` / `null` / placeholders / raw ids (`ip-…`, `phase-of-play`, `ceil(n/2)`, …); no wrong-language visible text (Hebrew UI: unexpected Latin; English UI: Hebrew except the language button).
5. **Age rules** — no full 11v11 at U9–U12; 20+2 required for a full 11v11; requests marked `expectFull11v11` are checked in both directions.

## Output

- `results.json` and `results.md` — in this folder and also under `results/`
- PNG screenshots in `results/` for **every failure**, and always for the `oran-*` requests (including a pass)

The markdown table columns are: id, lang, text, result (`pass` / `pass-clarify` / `fail`), failed checks, short detail, screenshot file name.
