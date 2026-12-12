# SDD ledger — plan: docs/superpowers/plans/2026-12-11-stage5-geometry-and-data.md
Spec: docs/superpowers/specs/2026-12-11-stage5-geometry-and-data-design.md (+ current-design.md, Stage 4/3/2/parent designs, decisions.md)
Branch: plan/stage5-geometry-and-data (worktree .superpowers/worktrees/stage5), from master 26526aa (src identical to 108ee9b). Baseline: vitest 2534 passed / 4 skipped.
Scope of this ledger: foundation (F1–F4) and integration (I1–I3). Data and Geometry parts keep their own ledgers (stage5-data-ledger.md, stage5-geometry-ledger.md).
User approved design + plan and said "Approve, start build" (2026-12-12). Never push/merge to master/deploy without the user's yes.
Models (by fit, user memory): F1 Sonnet; F2, F3, F4 Opus implementers; reviewers Opus for F2/F3/F4, Sonnet for F1.
Resume: read this file, `git log`, continue at the first task not marked complete. Briefs/reports: .superpowers/sdd/2026-12-11-stage5-geometry-and-data/ (git-ignored).

## Pre-flight scan
| Tasks | Shared file/interface | Finding |
|---|---|---|
| F1 self | guard tests on unchanged src cannot be RED | Ruling P2 |
| F1↔F2..F4 | stage4-backup.json, speak-stage4 hashes consumed by import / speak tests | OK |
| F2 self | skillmap.test reads GEOMETRY_ENTRIES/DATA_ENTRIES while both empty | OK: "each entry exists" vacuous until parts fill them; entry list equality kept for strands 1–8 |
| F2↔F3 | types.ts edited by both | OK: sequential |
| F3 self | `renderDataVisual(v: DataVisual)` — DataVisual/GeometryVisual not defined | Ruling P3 |
| F3↔D/G | VisualSpec fields fixed in F3, consumed by D1/G1 and templates | OK |
| F4 self | engine.test.ts rewrite must keep the same figures as F1 (Step 2) | OK |
| F2↔I1 | SPOT_CHECK_PRIORITY lives in engine/engine.ts (plan says so; design said config.ts) | OK, plan + design §13.1 amended |
| G2 | plan says Calculator `press(s, key)`; code has `calcStep(s, key)` | Ruling P4 |
| ledger | skill workspace progress.md vs plan's tracked ledger | Ruling P1 |

Ruling P1: the live ledger is this tracked file (plan: "each part's ledger is committed with each task"), not the git-ignored workspace progress.md — so a fresh session can resume from the branch alone — cost: none.
Ruling P2: F1's import and speak-hash tests are regression guards on unchanged source; they pass at once, RED is not required (as Stage 3/4 fixture tasks) — cost: none.
Ruling P3: F3 defines `type DataVisual = Extract<VisualSpec, { kind: 'dataTable' | 'barGraph' | 'lineGraph' | 'pieChart' | 'dotPlot' }>` and `GeometryVisual` likewise (shape2d, circle, solid, unitGrid) in types.ts — cost: none.
Ruling P4: G2's `press(s, key)` means the existing `calcStep(s, key)`; keys '√', 'x²', 'π' — cost: none.

## Tasks
Task F1: BASE 26526aa; implementer dispatched (Sonnet)
Task F1: implementer DONE_WITH_CONCERNS (ac2c5c5). Baseline (5% slips, seeds 1–20, run seed 7): seed 17 228; mean 223.15; max 231; min 209; not yet 18/1162 tested units (1.55%). Fixture seed 1: neg-add mastered, sci-notation not yet, typed signed + sci answers, 6 sign errors, skillBaselineAt, pending item.
Ruling F1: the fixture student also knows exp-evaluate and dec-multiply — sci-notation is never asked without its prerequisites, so the brief's "fails sci-notation" needs them — cost: none.
Task F1: review dispatched (Sonnet)
Task F1: minor (deferred): exportImport.test Stage 5 check hard-codes the first 8 strands (second strand list); fixture generator lacks a comment on dec-multiply. Controller checked: git diff 108ee9b..ac2c5c5 -- src is empty.
Task F1: complete (commits 26526aa..ac2c5c5, review clean)
Task F2: BASE ac2c5c5; implementer dispatched (Opus)
Task F2: (BASE is really 7a6c97c, the F1 ledger commit.) implementer DONE_WITH_CONCERNS (7f44c81). Colours: geometry #B08050, data #8E9AAF. skillmap.test Stage 1–4-only checks now scoped to order ≤ 8 (UP_TO_STAGE4). exportImport needed no change (validator already accepts). Classifier dispatch after tagged choices, before signed branch.
Task F2: review dispatched (Opus)
Task F2: review spec ❌ — Important: exportImport.test Stage 2/3 fixture tests hard-code later strands (break on first part skill). Fix round 1 dispatched (+ minor: geometry↔data no-edge guard; grep for other hand lists).
Task F2: minor (deferred): SkillDetail keeps fractions || note>0 (superset of brief); errors.test dynamic imports.
Task F2: fix round 1/5 (2 addressed, 0 open — fixture tests derive later strands from STRANDS order; geometry↔data no-edge guard; commits 7f44c81..b748cdd)
Task F2: complete (commits 7a6c97c..b748cdd, review clean after fix round 1). Note for checkpoint: eyeball the two new colours (#B08050, #8E9AAF; slate is near Number sense blue).
Task F3: BASE (set after ledger commit); implementer dispatched (Opus)
Task F3: BASE ff4bea7. implementer DONE_WITH_CONCERNS (63670d4). signedNumber exported from cueBattery.ts.
Ruling F2: pictureCues counts axis tick labels as printed numbers; a dotPlot labels every whole number min..max (binds the Data renderer, D1); table numbers are labelled by their row; a choice matches tallest/shortest/first/last by value or by category name; dot plots have no first/last rule; pictures without values are skipped — cost if wrong: a cue rule slightly over- or under-counts; the parts can ask the controller to amend.
Task F3: review dispatched (Opus)
Task F3: review spec ✅; Important: unit-bearing choices ("25%", "12 ft") read null → items score at chance instead of being left out. ⚠️ pie fraction labels (design §8.6 allows) and yard-minus-patio shape missing.
Ruling F3: fixed in F3 now, since parts cannot edit shared types later — pieChart `show?: 'percent' | 'fraction'`; Shape2d 'rectangleWithHole' (width, height, inner a, b); trapezoid side/slant keys documented; SHAPE2D_LABEL_KEYS const; bar/line length assert; dot plot 'tallestStack' rule — cost: small, additive.
Task F3: fix round 1 dispatched
Task F3: fix round 1/5 (7 addressed, 0 open — unit-tolerant readNumber, unreadable items left out; pie show fraction; rectangleWithHole; trapezoid keys; SHAPE2D_LABEL_KEYS; length asserts; tallestStack; commits 63670d4..59254df)
Task F3: minor (deferred): readNumber reads "2nd shift" as 2 (category labels starting with a number); shape labels type allows any key on any shape (parts test against SHAPE2D_LABEL_KEYS); D1 renderer test should check tick labels match printedNumbers.
Task F3: complete (commits ff4bea7..59254df, review clean after fix round 1)
Task F4: implementer dispatched (Opus)
