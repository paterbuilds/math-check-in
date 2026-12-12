# SDD ledger — Stage 5 Geometry part — plan: docs/superpowers/plans/2026-12-11-stage5-geometry-and-data.md (Tasks G1–G9)
Spec: docs/superpowers/specs/2026-12-11-stage5-geometry-and-data-design.md (+ current-design.md, Stage 4/3/2/parent designs, decisions.md). Read the design, `current-design.md`, `decisions.md` and this ledger first.
Branch: plan/stage5-geometry (its own worktree), from `plan/stage5-geometry-and-data`.
BASE: this task's commit (see stage5-sdd-ledger.md) — the Task F4 commit "test: stage 5 engine helpers, per-part bounds, part ledgers"; the foundation ledger records its SHA.
Never push, merge to master or deploy without the user's yes. Stop when the last task is complete; do not merge.

## How to resume
Read this ledger, then `git log`, then continue at the first task not marked complete. Commit this ledger with every task (in the same commit, or right after it), so a fresh session can resume from the branch alone.

## File ownership (plan Global Constraints; design §13.1)
- **File ownership after the foundation** (design §13.1): a part edits only its own files. The shared files are `types.ts`, `strands.ts`, `skillmap/index.ts`, `items/index.ts`, `classify.ts`, `Visual.tsx`, `config.ts`, `engine/engine.ts`, `engine.test.ts`, `skillmap.test.ts`, `exportImport.ts`, `tests/helpers/*` except the part's own bound file, `decisions.md`, `current-design.md` and the other part's files. A change to any of them stops the task: message the controller session. Only the Geometry part edits `theme.css`, and only for the calculator grid and the formula-sheet panel.
- This part owns (design §13.1 table): `skillmap/geometry.ts`, `items/geometry/**`, `errors/geometry.ts`, `visuals/geometry.tsx`, `Calculator.tsx`, the formula sheet component, `speakMath.ts`, `answers.ts` (alsoAccept grading), `Question.tsx` (sheet button), `theme.css` (calculator and sheet panel only), the existing `calculator`, `speakMath` and `answers` test files, `tests/**/geometry*`, `tests/helpers/bounds/geometry.ts`, the Geometry ledger (this file).
- **A shared-file change: stop and message the controller session.** Never edit a shared file. The controller makes the change on `plan/stage5-geometry-and-data` and records it as an F ruling; both parts then merge it in (`git merge plan/stage5-geometry-and-data`).

## Measurement baseline (Stage 5 Task F1, reproduced by Task F4 through tests/helpers/simStudent.ts)
- Knows-everything student, 5% slips, run seed 7, student seeds 1–20: seed 17 = 228 questions; mean 223.15; max 231; min 209.
- Not yet: 18 of 1162 tested units (1.55%); none on fewer than 2 misses (bound: ≤ 2% of tested units).
- Knows-everything, no slips, student seed 17: 222 questions.
- Bound: `KNOWS_EVERYTHING_BOUND = BASE_BOUND (245) + DATA_ALLOWANCE + GEOMETRY_ALLOWANCE` (tests/helpers/bounds/base.ts). This part owns `tests/helpers/bounds/geometry.ts` (`GEOMETRY_ALLOWANCE`, starts at 0): after each template task, run `tests/domain/engine.geometry.test.ts` (knows-everything, 5% slips, seeds 1–20, helpers from tests/helpers/simStudent.ts), record seed 17 / mean / max / min and the not-yet rate here, and raise `GEOMETRY_ALLOWANCE` to the measured max − BASE_BOUND + 20 if needed (never lower it).
- engine.test.ts (shared) no longer depends on one lucky seed (Task F4): knows-everything premise tests use slip 0, the question bound and the not-yet rate run over seeds 1–20, and the remaining random-student tests search seeds for one meeting their stated premise. If a shared engine test still breaks on this branch, message the controller; never edit it.

## Tasks
