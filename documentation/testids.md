# data-testid convention

Prefix by screen/area. Stable for QA.

| testid | Element |
|--------|---------|
| `app-root` | Root mount |
| `lang-switch` | Language toggle |
| `trial-banner` | Trial status |
| `home-headline` | Home title |
| `free-text-input` | Free-text request box |
| `create-plan-btn` | Create plan |
| `quick-picks` / `quick-*` | Quick chips |
| `repeat-last-btn` | Repeat last |
| `signup-title` / `signup-name` / `signup-email` / `signup-submit` | Registration stub |
| `plan-title` / `plan-summary` / `plan-seed` | Plan header |
| `session-output` | Session container |
| `phase-{id}` | Phase card |
| `diagram-{id}` | Diagram container |
| `drill-name-{id}` / `drill-time-{id}` / `drill-equipment-{id}` / `drill-groups-{id}` / `drill-how-{id}` / `drill-points-{id}` | Drill card fields (checklist order after diagram) |
| `numbers-adapt-{id}` | Unusual-numbers adaptation line |
| `alternatives-{id}` / `alt-{id}-{n}` | Swap alternatives |
| `phase-time-{id}` / `phase-time-inc-{id}` / `phase-time-dec-{id}` | Phase duration edit |
| `field-mode-btn` / `field-mode` / `field-timer` / `field-next-btn` / `field-prev-btn` / `field-exit-btn` | Field mode |
| `fewer-players-btn` | Fewer players arrived |
| `export-json-btn` | Export JSON |
| `share-btn` | Web Share / copy |
| `print-field-btn` / `print-full-btn` | Print modes |
| `refine-btn` / `refine-sheet` / `format-*` / `players-*` / `gk-*` / `coach-*` | Refine sheet |
| `depth-toggle` / `depth-brief` / `depth-full` | Detail depth |
| `readonly-banner` | Post-trial read-only |
| `validation-hard` / `validation-warn` | Validator output |

Also: `window.__exportSession()`, `window.__LAST_SESSION__`, `?seed=123`.
| `gk-chips` | GK radiogroup (0/1/2) in refine wizard |
| `gk-opt-0` / `gk-opt-1` / `gk-opt-2` | GK chip buttons |
| `fewer-gk-chips` | GK radiogroup in «עדכון החלוקה» |
| `fewer-gk-opt-0` / `fewer-gk-opt-1` / `fewer-gk-opt-2` | Fewer-players GK chips |
| `fewer-sheet` / `fewer-players-stepper` | Fewer players sheet |
| `game-auto-phase` | Banner when shape falls back from 11v11 |
