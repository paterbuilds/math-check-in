# SDD ledger — Stage 5 Data part — plan: docs/superpowers/plans/2026-12-11-stage5-geometry-and-data.md (Tasks D1–D6)
Spec: docs/superpowers/specs/2026-12-11-stage5-geometry-and-data-design.md (+ current-design.md, Stage 4/3/2/parent designs, decisions.md). Read the design, `current-design.md`, `decisions.md` and this ledger first.
Branch: plan/stage5-data (its own worktree), from `plan/stage5-geometry-and-data`.
BASE: the foundation-complete commit "docs: stage 5 foundation complete" on plan/stage5-geometry-and-data (SHA in the next line once recorded).
BASE SHA: 02b1d02
Never push, merge to master or deploy without the user's yes. Stop when the last task is complete; do not merge.

## How to resume
Read this ledger, then `git log`, then continue at the first task not marked complete. Commit this ledger with every task (in the same commit, or right after it), so a fresh session can resume from the branch alone.

## File ownership (plan Global Constraints; design §13.1)
- **File ownership after the foundation** (design §13.1): a part edits only its own files. The shared files are `types.ts`, `strands.ts`, `skillmap/index.ts`, `items/index.ts`, `classify.ts`, `Visual.tsx`, `config.ts`, `engine/engine.ts`, `engine.test.ts`, `skillmap.test.ts`, `exportImport.ts`, `tests/helpers/*` except the part's own bound file, `decisions.md`, `current-design.md` and the other part's files. A change to any of them stops the task: message the controller session. Only the Geometry part edits `theme.css`, and only for the calculator grid and the formula-sheet panel.
- This part owns (design §13.1 table): `skillmap/data.ts`, `items/data/**`, `errors/data.ts`, `visuals/data.tsx`, `visuals/data.css`, `tests/**/data*`, `tests/helpers/bounds/data.ts`, the Data ledger (this file).
- **A shared-file change: stop and message the controller session.** Never edit a shared file. The controller makes the change on `plan/stage5-geometry-and-data` and records it as an F ruling; both parts then merge it in (`git merge plan/stage5-geometry-and-data`).

## Measurement baseline (Stage 5 Task F1, reproduced by Task F4 through tests/helpers/simStudent.ts)
- Knows-everything student, 5% slips, run seed 7, student seeds 1–20: seed 17 = 228 questions; mean 223.15; max 231; min 209.
- Not yet: 18 of 1162 tested units (1.55%); none on fewer than 2 misses (bound: ≤ 2% of tested units).
- Knows-everything, no slips, student seed 17: 222 questions.
- Bound: `KNOWS_EVERYTHING_BOUND = BASE_BOUND (245) + DATA_ALLOWANCE + GEOMETRY_ALLOWANCE` (tests/helpers/bounds/base.ts). This part owns `tests/helpers/bounds/data.ts` (`DATA_ALLOWANCE`, starts at 0): after each template task, run `tests/domain/engine.data.test.ts` (knows-everything, 5% slips, seeds 1–20, helpers from tests/helpers/simStudent.ts), record seed 17 / mean / max / min and the not-yet rate here, and raise `DATA_ALLOWANCE` to the measured max − BASE_BOUND + 20 if needed (never lower it).
- engine.test.ts (shared) no longer depends on one lucky seed (Task F4): knows-everything premise tests use slip 0, the question bound and the not-yet rate run over seeds 1–20, and the remaining random-student tests search seeds for one meeting their stated premise. If a shared engine test still breaks on this branch, message the controller; never edit it.

## Tasks
Session start (2026-12-12): this worktree's branch is `claude/hungry-heyrovsky-ac8c99` (the app's worktree branch; it plays the role of `plan/stage5-data`). ff-only from master was refused (master had 64050e5, d9f102d: docs/.gitignore only); on the controller's instruction it was reset to `plan/stage5-geometry-and-data` at 376fa68 (02b1d02 is an ancestor). Skill workspace (git-ignored briefs/reports): .superpowers/sdd/2026-12-11-stage5-geometry-and-data/ in this worktree.
Models: Opus implementers and reviewers for D1–D5 and D6's sample review; Sonnet for small fix re-reviews (user: models by fit).

### Pre-flight scan (Part D)
| Tasks | Shared file/interface | Finding |
|---|---|---|
| D1 self | `assertDrawable(v)` "used by the D2–D5 property tests", but tests/helpers/* is shared | Ruling D1 |
| D1 self | bar values on step/2; plan silent on line points, dot plots | Ruling D1 |
| D1↔F3 | renderer must print exactly what `printedNumbers` counts (Ruling F2): every tick min..max by step on bar/line axes, every whole number on a dot plot, pie total, fraction labels for show 'fraction' | OK: binds D1 |
| D1↔D2–D5 | VisualSpec fields fixed in F3 (types.ts shared); templates consume them | OK |
| D2 self | Files list owns cueBatteryData/engine.data/data.test; `tests/ui/visuals.data.test.tsx` and `tests/e2e/data.spec.ts` named by the plan | OK: plan-named test files are this part's |
| D2↔D3–D5 | dataCommon.ts builders (wrongCell, gridlineSlip, differenceSlips) consumed later | OK: sequential |
| D2↔D4 | DATA_ENTRIES ['read-bar-graph'] in D2, + 'median' in D4; F2 strand list says both | OK: own file, D4 completes it |
| D2–D5↔errors | classifyData dispatch already in classify.ts (F2); dataOperands `{ ask: string; values; labels? }` in types.ts | OK: ask values are strings |
| D3 self | "largest share" exempt from tallest rule by name, with a D ruling | OK: ruling made in D3 |
| D4 self | pad kind fixed per template, not per answer (Review Focus #5) | OK |
| D5 self | probability may join DATA_ENTRIES after measurement | OK: own file, D ruling then |
| D6 self | e2e mean item with calculator: G2 keys not needed (four-function calculator exists) | OK |
| any | needs a shared-file change (speakMath, types, classify, helpers) | stop and message controller |

Ruling D1: `assertDrawable(v: DataVisual)` lives in `src/domain/items/data/drawable.ts` (this part's folder; importable by the renderer test and by D2–D5 template tests, unlike a test file). It throws unless: bar values are multiples of step/2 within 0..max; line points are min + k·step/2 within min..max; dot plot values are whole and within min..max (≤ 20); pie percents are > 0 and sum to 100 (2–6 slices); tables have ≤ 6 rows × 5 columns and rows as wide as the header; categories and values lengths match — why: the plan needs a shared helper and the part cannot edit tests/helpers; Review Focus #1 is about bars "or points" — cost if wrong: move one file.
Baseline: vitest 2600 passed / 6 skipped at 376fa68.
Task D1: BASE 29cde11; implementer dispatched (Opus)
Task D1: implementer DONE_WITH_CONCERNS (6f90c0d) — data.tsx draws all five kinds (HTML table; SVG graphs 600 wide, ≤ 360 tall, max-height min(450px, 62vh)); patterns dv-p0…dv-p6, dashes + round/square markers; rendered numbers = printedNumbers as a set; assertDrawable in items/data/drawable.ts; tests/ui/visuals.data.test.tsx 82 tests; full suite 2682 passed / 6 skipped; typecheck clean.
Candidate ruling: assertDrawable also requires a value axis to be a whole number of steps (at most 12, `MAX_AXIS_STEPS`) from 0 (bars) or min (lines) to max, a line graph to have 2–12 points, a dot plot to have whole min < max spanning at most 20 (`MAX_DOT_PLOT_SPAN`), and a fraction pie's fractions to have denominators of at most 20 (`MAX_PIE_DENOMINATOR`; types.ts says "never 33") — why: every tick from start to max is printed (Ruling F2), so a ragged top or 30 ticks cannot be drawn readably — cost if wrong: loosen one constant.
Candidate ruling: a pie `total` prints as "Total: $2,400" when unit is "$", else "Total: 40 people" (number, then unit) — templates choose the unit word accordingly — cost: none.
Candidate ruling: the table stays inside the figure role="img" with the generic aria-label "Table" (the shared F3 test in student.test.tsx requires a figure with role img for every data kind), so its cells are presentational to screen readers, like every other picture's readings — the read-aloud never reads table values; the <th scope> markup is kept for when that changes — cost if wrong: a shared-test change via the controller.
Task D1: review (Opus) — spec ❌ on pie labels; Important: (1) pie labels pushed only downward can collide with the total line or clip past the viewBox, long labels unwrapped; (2) percent→fraction logic duplicated in data.tsx and drawable.ts. Fix round 1 dispatched (resume implementer).
Task D1: minor (deferred): fixed pattern ids dv-p0… repeat if two data pictures share a page; horizontal-bar tick labels can overlap at 12 steps with a wide category column; line legend can run off the left edge with long series labels; gridlines at stroke-opacity 0.4 ≈ 2.5:1 in normal contrast (< 3:1 for graphics; half-step reading leans on them — final review should weigh); test reads a cwd-relative path; no negative-tick sample for the F2 parity test.
Task D1: ⚠️ unverifiable from diff: SVG text readability at text-large/xl, real heights at every text size, table text contrast → D6 e2e at 1366×650 covers height; final review to weigh text-size scaling.
Task D1: fix round 1 commit 586d7db — pie labels laid out per side downwards then back up within [below the title, above the total or bottom edge], moved labels pushed out clear of the circle with a leader; a label too long for the side room puts its value on a second line (growing upwards above the centre); one `percentToFraction` exported from drawable.ts used by renderer and assertDrawable; new tests: label boxes inside the viewBox and clear of title, total and each other (review case [44,2,2,2,2,48] + total, bunched bottom/top, long labels, long-label fraction pie, both sample pies), percentToFraction = percentFraction, 17-char slice label rejected. vitest file 91 passed; full suite 2691 passed / 6 skipped; typecheck clean.
Candidate ruling: assertDrawable rejects a pie slice label longer than 16 characters (`MAX_SLICE_LABEL`), so a label with its value on a second line always fits beside the pie — cost if wrong: raise the constant after checking the layout test.
Task D1: fix round 1/5 (2 addressed, 0 open — pie labels clamped both ways inside [title, total], second line for long values, bounds/overlap tests; one percentToFraction; commits fbc3172..9e49fa0). Re-review (Sonnet) clean.
Task D1: minor (deferred): leftover double blank line data.tsx:164; label-box test hard-codes 18 / 9.6 instead of the renderer's constants; "long labels" test uses truncated label text.
Ruling D2: assertDrawable's limits beyond Ruling D1 stand — value axis a whole number of steps up to max, ≤ 12 steps (MAX_AXIS_STEPS); line graph 2–12 points; dot plot whole min < max spanning ≤ 20 (MAX_DOT_PLOT_SPAN); fraction-pie denominators ≤ 20 (MAX_PIE_DENOMINATOR); pie slice labels ≤ 16 characters (MAX_SLICE_LABEL) — why: every tick is printed (F2), so axes must be readable, and long labels must fit beside the pie; templates D2–D5 must stay inside them — cost if wrong: loosen one constant.
Ruling D3: a pie total prints "Total: $2,400" when unit is "$", else "Total: 40 people" — templates pick the unit word to suit — cost: none.
Ruling D4: the table stays inside figure role="img" with aria-label "Table" (shared F3 test in student.test.tsx requires role img for every data kind); like every picture, its readings are not exposed to screen readers and the read-aloud never reads them (design §4) — cost if wrong: a shared-test change via the controller.
Task D1: complete (commits 29cde11..9e49fa0, review clean after fix round 1)
