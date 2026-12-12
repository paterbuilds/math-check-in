# SDD ledger — Stage 5 Geometry part — plan: docs/superpowers/plans/2026-12-11-stage5-geometry-and-data.md (Tasks G1–G9)
Spec: docs/superpowers/specs/2026-12-11-stage5-geometry-and-data-design.md (+ current-design.md, Stage 4/3/2/parent designs, decisions.md). Read the design, `current-design.md`, `decisions.md` and this ledger first.
Branch: plan/stage5-geometry (its own worktree), from `plan/stage5-geometry-and-data`.
BASE: the foundation-complete commit "docs: stage 5 foundation complete" on plan/stage5-geometry-and-data (SHA in the next line once recorded).
BASE SHA: 02b1d02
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
Session start 2026-12-12. Worktree branch: `claude/infallible-thompson-dc1bad` (the app's worktree branch; it stands in for `plan/stage5-geometry` — integration merges this branch). The fast-forward from master was refused (master had 64050e5, d9f102d, docs and .gitignore only); on the controller's word the branch was reset to `plan/stage5-geometry-and-data`, HEAD 376fa68 (02b1d02 is an ancestor). Baseline here: vitest 2600 passed / 6 skipped.
Models (user: by fit, not cost): Opus implementers and reviewers G1–G8 and G9's sample review; Sonnet for small fix re-reviews.
Briefs/reports: .superpowers/sdd/2026-12-11-stage5-geometry-and-data/ in this worktree (git-ignored).

### Pre-flight scan (Part G)
| Tasks | Shared file/interface | Finding |
|---|---|---|
| G1 self | GeometryVisual kinds fixed by F3 (shape2d incl. rectangleWithHole, circle, solid, unitGrid), SHAPE2D_LABEL_KEYS | OK: G1 draws exactly these |
| G2 self | classifier "unrounded → unknown" lives in classifyGeometry, but G2's file list omits errors/geometry.ts | Ruling G1 |
| G2 self | `press(s, key)` = existing `calcStep` (P4); `exact` field exists | OK |
| G2↔G6/G7/G8 | round.ts (`piKeys`, `sqrtRounded`, `roundHalfUp`, `PI_15`) consumed by circle, solid and Pythagorean templates | OK: sequential |
| G3 self | Step 1 fetch of the official sheet — implementers never dispatch subagents | Ruling G2 |
| G3 self | e2e "both panels open at 1366 × 650" needs a calculator-on formulaSheet skill, first registered in G5 | Ruling G3 |
| G3 self | button on "every item of a formulaSheet skill (hand-built until G4)": Question.tsx reads `SKILLS.find(item.skillId)` | OK: unit test injects a hand-built skill or mocks SKILLS; no shared edit |
| G4↔G5..G8 | geoCommon.ts tagged builders; classifyGeometry reads geoOperands | OK: sequential, each task extends |
| G4..G8 | cross-strand prerequisites add-multidigit, mul-facts, mul-multidigit, div-facts, dec-multiply, exp-evaluate, sqrt | OK: all exist |
| G4..G8 ↔ shared skillmap.test / engine.test | new skills must not break shared tests | OK per F4; if one breaks, message the controller |
| G4/G6/G8 | GEOMETRY_ENTRIES grows ['area-triangle'] → + 'circle-area' → + 'pythagorean' | OK |
| G9 | e2e and sample review over all templates | OK (absorbs G3's e2e, Ruling G3) |

Ruling G1: G2 may edit `errors/geometry.ts` (owned by this part) for "correct value left unrounded → unknown", tested on hand-built items in a `tests/domain/errors.geometry.test.ts` — the plan puts the rule in classifyGeometry but omits the file from G2's list — cost: none.
Ruling G2: the controller (this session) fetches the official GED formula sheet before G3 and hands the implementer the transcription file plus URL and date; implementers never dispatch subagents — cost: none.
Ruling G3: G3 writes the formula-sheet unit tests (Escape, button, speaker, no Response change) but no e2e; `tests/e2e/geometry.spec.ts` is created in G9 and checks Review Focus #4 (calculator and sheet open together at 1366 × 650, Done reachable by scrolling, each closes with Escape and its button) once calculator-on geometry skills exist — cost: Review Focus #4 is verified in G9 instead of G3.
Task G1: BASE e4ff24c; implementer dispatched (Opus)
Formula sheet source (Ruling G2, G3 Step 1): https://www.ged.com/wp-content/uploads/math_formula_sheet.pdf, fetched 2026-12-12 ("2014 GED® Test Resources — Mathematics Formula Sheet & Explanation", © 2014 GED Testing Service). The bare ged.com host fails TLS; use www. Transcription: .superpowers/sdd/2026-12-11-stage5-geometry-and-data/ged-formula-sheet-transcription.md (copied into the G3 fixture).
FINDING: the official sheet DOES print square, rectangle, triangle and circle area, perimeter (square, rectangle, triangle) and circumference (with π ≈ 3.14), plus data definitions of mean and median; the Pythagorean theorem is in its Algebra section. Design §4/§8.1 and plan G3 assume those stay off. Raised with the controller (one message); G3 waits on the answer, G1–G2 continue.
Task G1: implementer DONE (this commit) — visuals/geometry.tsx draws every Shape2d (labels at their sides; dashed heights with right-angle marks on triangle/parallelogram/trapezoid when the height is labelled; rightTriangle corner mark; houseShape dashed roof height; rectangleWithHole shaded yard, labels a/b inside the hole), circles (radius/diameter × whole/half/quarter; a quarter with a diameter shows it dashed through the centre), oblique solids (hidden edges dashed; cone/pyramid dashed height; pyramid slant = apex to front-edge midpoint), unitGrid squares and cube stacks (data-tile, no text). 480-unit-wide SVGs ≤ 420 tall at 24rem; currentColor only; label halo via CSS paint-order in var(--bg); "Not drawn to scale" figcaption, also appended to the aria-label. Shapes follow readable same-unit label numbers, clamped to a readable aspect range (else a fixed proportion); templates (G4–G8) set notToScale when their numbers fall outside it. tests/ui/visuals.geometry.test.tsx 188 tests; full suite 2788 passed / 6 skipped; typecheck clean.
Ruling F5 (controller, 2026-12-12): the formula-sheet panel shows the official sheet's geometry part as printed — Area (square, rectangle, parallelogram, triangle, trapezoid, circle), Perimeter (square, rectangle, triangle), Circumference with π ≈ 3.14, Surface area and volume (with the p/B note), and the Pythagorean theorem — and leaves out the mean/median definitions (button is Geometry-only) and all GED branding/layout (formulas as text). G3's "no basic formulas" test becomes "panel matches the official-sheet fixture" (fixture = the transcription). Templates keep `formula` distractors (wrong formula, perimeter for area, radius for diameter). Final report must say whether this changes any skill's prompts or the formula-sheet skill's scope. Design §4/§8.1 wording is folded in by the controller at integration.
Task G1: implementer DONE_WITH_CONCERNS (71ec6d3): label sizes estimated in jsdom (OpenDyslexic not checked by eye); some pyramid/cone labels cross a line (halo); 450 px checked from viewBox only (G9 e2e confirms). Review dispatched (Opus).
Task G1: review spec ✅, quality Approved; no Critical/Important. ⚠️ 450 px and large-text rendering in real Chrome → G9 e2e; high-contrast class toggle in jsdom is decorative (currentColor assertion is the proxy).
Ruling G4: the "roughly to scale" ranges move out of the renderer into a pure domain module `src/domain/items/geometry/scale.ts` (owned), exporting `drawnToScale(v: GeometryVisual): boolean`; geometry.tsx imports it, and every G4–G8 template sets `notToScale` exactly when `!drawnToScale(visual)` (property test). Done in G4 as its first step — templates cannot otherwise know the clamp ranges (G1 review Minor 2) — cost: a small refactor of geometry.tsx in G4.
Task G1: minor (deferred → G4/G5 template ranges): unitGrid tiles drop below 18 px above ~24 cols / ~21 rows (geometry.tsx:577) — keep grid templates inside that; measure() misparses mixed numbers "3 1/2 ft" (templates use whole or one-place decimal labels only); max-height min(21rem,55vh) caps large-text labels below body size (comments overstate; G9 e2e checks); label-vs-unmeasured-edge crossing untested; local `label` shadows module `label()`; Shape/Solid identical wrappers; quarter circle with diameter draws the dashed diameter outside the quarter (G9 sample review).
Task G1: complete (commits e4ff24c..71ec6d3, review clean)
