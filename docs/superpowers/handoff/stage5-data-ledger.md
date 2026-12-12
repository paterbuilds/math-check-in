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
