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
Task F4: BASE b63fab1. implementer DONE_WITH_CONCERNS (5206187). engine.test 39 passed, figures = F1 (seed 17 228, mean 223.15, max 231, min 209, 1.55%); slip-0 knows-everything run 222. Full suite 2600/6; typecheck; builds; Playwright 12. Dummy-skill proof: 15 variants pass; only the 20-seed bound fails with 4–8 extra entries (intended allowance signal). Changed-test list in task-F4-report.md.
Ruling F4: the R8 student and the mul-facts student know no Stage 5 skill (a known Stage 5 skill above a failed one makes it assumed and breaks R8's premise) — cost: none; their premises are about Stages 1–4.
Task F4: minor (deferred → integration): gating checker ignores a gate met by a finished strand (R8); excluded by stated premise; engine.test ~32 s.
Task F4: review dispatched (Opus)
Task F4: review — Important: seed-search tests lack explicit timeouts (parts can't edit engine.test); part ledgers lack an explicit BASE SHA (controller bookkeeping — written after the fix). Minor: money-count rate guard loosened + tautology; slip-0 .every() restatements. Fix round 1 dispatched (timeouts + both minors).
Task F4: minor (deferred → integration): "weak student" gating test is not weak in practice (pre-existing).
Task F4: fix round 1/5 (3 addressed, 0 open — 60 s timeouts on every seed-search test; money-count ≥ 15 of 1–20; slip-0 restatements commented; commits 5206187..dc13c1c)
Task F4 tests changed (from task-F4-report.md): bound test split (20 seeds × 5% slips vs KNOWS_EVERYTHING_BOUND) from the premise test (slip 0, seed 17); R16, R19, the meaning/assumed spot-check tests and money-count's closing check use slip 0; premise + seed search 1–50 replaces fixed seeds in mul-multidigit [3], mul-facts step-down [5], R17 [71], R8 [151], frac-add-sub [111], mul-facts→fractions [121], §7.3 Negatives [1–4], §7.3 Exponents, S7 [121–125], weak-student gating [31–34], the knowsEverythingRuns gating tests [1–6]; money-count ≥ 15 of seeds 1–20; R8 and mul-facts students know no strand after order 8 (Ruling F4). Unchanged: cap, formats, recheck order, flags, speech off, determinism, R15, fixture statuses, not-yet rate.
Task F4: complete (commits b63fab1..dc13c1c, review clean after fix round 1)
FOUNDATION COMPLETE: parts branch from the commit 'docs: stage 5 foundation complete' (the commit that adds this line). Its SHA is written into both part ledgers' BASE line by the next commit.
Parts BASE = 02b1d02.
Parts proposed as session cards (2026-12-12): Data task_52624888, Geometry task_c3b4c335 (automated turn cannot start sessions; user starts them). Briefs tell each to fast-forward to plan/stage5-geometry-and-data first (cards start from master).
Ruling F5: The formula-sheet panel shows the official GED sheet's full geometry part as printed: area (square, rectangle, parallelogram, triangle, trapezoid, circle), perimeter (square, rectangle, triangle), circumference with π ≈ 3.14, surface area and volume, plus the Pythagorean theorem. It leaves out mean/median (the button is Geometry-only) and any GED branding. G3's test becomes 'matches the official fixture'. Source: https://www.ged.com/wp-content/uploads/math_formula_sheet.pdf, fetched 2026-12-12. Why: design §4 assumed the basic formulas were left off, which was factually wrong, and the user's binding choice was 'match the real GED'. Cost if wrong: basic-formula items test applying a formula rather than recalling it; if the user wants recall, the panel would drop those lines (a G3 change). Fold into the design and current-design at I3.
Ruling F5 confirmed by the user 2026-12-12 ("Keep full sheet").
Integration to-do (2026-12-12): Data Ruling D6 duplicated part of the shared fair-choices helper (fairPick); at I1, add the hook to the shared file and remove the copy. Watch the question count: after D2 alone, the knows-everything mean is 230 and the max is 242 (DATA_ALLOWANCE 17); check the combined total against the design's length target at I1.
Ruling F6 (2026-12-16, asked by Geometry at G8): in engine.test's spec §7.3 Exponents test, both students (sqrtStudent, expStudent) are now built with allButUpToStage4, so they know no Stage 5 skill, as in Ruling F4. A known pythagorean (prerequisite sqrt) is mastered, and the analysis then marks sqrt assumed across strands. Integration question for the user: should a calculator-on Stage 5 skill (pythagorean, which has a √ key) make sqrt assumed at all? Changing that would be an analysis.ts change.
Part D complete (2026-12-16) on refs/heads/claude/hungry-heyrovsky-ac8c99, ledger head b923877. Final code commit a1f827d, verified at b4eb217: 2848 passed, 6 skipped; typecheck clean; both builds OK; Playwright 16 passed. Knows-everything: seed 17 = 249, mean 251.8, max 265, min 237; not yet 1.23%; DATA_ALLOWANCE 40. For I1/I2: D6 fairPick hook; D21 add data.spec to the built project; the progress tower pushes pictures below 650 px; scroll to top on a new question; speakMath.test timeout under load; D18 Ratios order makes probability and pie charts late.
Part G complete (2026-12-16) on refs/heads/claude/infallible-thompson-dc1bad 762d895 (last code 4383334): 3317 passed, 6 skipped; typecheck clean; builds OK and Playwright 21 per the implementer. Knows-everything: seed 17 = 247, mean 249.35, max 263, min 235; not yet 1.24%; GEOMETRY_ALLOWANCE 38. Product questions for the user: pythagorean→sqrt assumed (F6); formula-sheet mastered while circle-area is not yet (G25); perimeter choices fixed at 2; the calculator still pushes the question down (pre-Stage 5). Next: I1, pending the user's yes to merge both branches here.
User decisions 2026-12-16 (the product questions; carry them out at integration, after the merge):
- U5-1: pythagorean no longer makes sqrt assumed; sqrt is asked itself (analysis.ts: no assumed edge where the calculator has the key).
- U5-2: formula-sheet waits on circle-area (not asked while circle-area is not yet), the same as the other strands' step-down rule (fix the walk, G25).
- U5-3: perimeter rectangle and fence items become typed answers instead of 2 choices.
- U5-4: screen fit: the calculator opens as a bottom panel like the formula sheet; each new question (and a reload) scrolls to the top; the header progress tower is capped so pictures fit 1366×650.

## Integration (session started 2026-12-16 by the controller; this session runs I1–I3)
Merged head e8ba492 (Data aec2f54, Geometry e8ba492; no conflicts). Check at e8ba492: typecheck clean; vitest 3564 passed / 6 skipped / 1 failed — engine.geometry.test "GEOMETRY_ALLOWANCE ≥ max − BASE_BOUND + 20": combined max 290 (needs 65, has 38). Expected: a part's allowance only covers its own strand.
Ruling F7: the per-part allowance self-checks retire in I1, not at Step 4: I1 folds the three bound files into one KNOWS_EVERYTHING_BOUND set provisionally from the merged measurement (max + 20), and Step 4 re-measures after U5-1..U5-4 and sets the final figure — why: the suite must be green before each task's commit, and the allowance checks cannot hold with both parts in — cost: none (the final figure still comes from the last measurement).
Ruling F8: D21 — data.spec.ts also runs in the `built` Playwright project (it makes its items in Node, so it works against the PWA build); geometry.spec.ts stays dev-only because it imports /src modules in the page, which exist only on the dev server — cost if wrong: Data e2e time doubles; Geometry's pictures are not exercised on the build (the knows-everything engine and unit tests still cover them).
Ruling F9: integration tasks are composed by the controller (the plan's I-steps plus the ledger's to-dos and U5 decisions); briefs live in the SDD workspace as task-I1-brief.md etc. — cost: none.
Task I1: BASE e8ba492 (+ ledger commit); implementer dispatched (Opus)
Task I1: BASE 1b4a447. implementer DONE_WITH_CONCERNS (cd9b586 spot-checks + one bound file tests/helpers/bounds.ts; 84b7b8f fairPick `rules` hook, fairDataPick wraps it — every template × n 2/3/4 × seeds 1–400 hashed identical before/after; 33cf2be data.spec also built, speak snapshot 30 s timeouts). Vitest 3572 / 6; typecheck clean; Playwright 29. Merged figures (5% slips, seeds 1–20): seed 17 278, mean 275.95, max 292, min 263, not yet 16/1433 (1.12%); KNOWS_EVERYTHING_BOUND 312 provisional. Concerns: median (a Data entry) is spot-checked only when mean is mastered first — test reaches it through rechecks as money-count does; perimeter premise via area-triangle (area-rect is assumed in the fresh run); Data passes `undefined` for fairPick's balance.
Task I1: review dispatched (Opus)
Ruling F10 (U5-1): "the prerequisite's operation has a calculator key" is skill-map data (an optional Skill field, set only on sqrt → √), not an id in the engine; not on exp-evaluate (general powers) nor four-function arithmetic (Stage 1–4 statuses must not change). The cut is per edge: an ancestor reached through any uncut path is still assumed — cost if wrong: one field to extend later.
Ruling F11 (U5-3): every perimeter choice item that would show fewer than 3 choices when asked at 3 or 4 is typed (G13 minChoices: 3 path), rectangle, fence and trim alike; at n = 2 unchanged — why: the user's point is no 50% guesses on these items; trim had the same 2-choice shape — cost: fewer perimeter choice items.
Task I1: review (Opus) — spec ✅, Approved; fairPick equivalence confirmed by reading (rules {} path byte-identical; Data wrapper same filter, floor, score order).
Task I1: minor (deferred → I2): fairPick(balance?, rules) positional — move balance into FairPickRules; fairChoices hook tests written after the refactor (snapshot proof covers behaviour); median is an entry, so in a fresh run it is mastered and its spot-check fires only when mean is mastered first (rechecks) — say so in current-design; the bound now lives in tests/helpers/bounds.ts (plan/design name bounds/* — fix at I3).
Task I1: complete (commits 1b4a447..33cf2be, review clean)
Task U5a (U5-1, U5-2): implementer dispatched (Opus)
Task U5a: BASE 78e04a7. implementer DONE_WITH_CONCERNS (e6d7710). Suite 3575 / 6; typecheck clean. Knows-everything: seed 17 278, mean 275.85, max 292, min 264, not yet 1.19%; bound stays 312. Concerns: sqrt was already asked in knows-everything runs (first at Q29) — U5-1 changes the result only where pythagorean is mastered and sqrt never asked (seed 15: exp-evaluate not yet, sqrt now untested, not assumed); U5-2 also bites Stage 1–4 (8 skills with ≥ 2 same-strand prerequisites; seed 6: rounding not asked after compare-order ended not yet), no Stage 1–4 test broke.
Ruling F12: U5-2 stays general (every strand), not scoped to Stage 5 — why: the user asked for "the same as the other strands' step-down rule", i.e. one rule for all strands; a skill is not asked while a prerequisite it builds on ended not yet — cost if wrong: Stage 1–4 pilot students with a not-yet prerequisite are no longer asked the skill above it (shorter run, that skill untested); scoping it to Stage 5 is a one-line change. Flag to the user before merge (changes live Stage 1–4 question order; existing backups' statuses are unchanged).
Task U5a: review dispatched (Opus)
Task U5a: review (Opus) — spec ✅, Approved; no deadlock (a skill held above a not-yet prerequisite returns null without `blocked`, so the strand finishes, R15/R8 hold); teacher view shows it in the not-yet zone (prereqsMet false).
Task U5a: minor (deferred → I2): a reopened (R17) skill above a resolved not-yet prerequisite is never re-asked, and a diagTested unresolved skill whose prerequisite later turns not yet stays unresolved — comment the intent in navigate.ts; engine.geometry.test `blocked` recursion over-specifies U5-2; "knows-everything asks sqrt" test was never RED (sqrt was already asked; the recheck-built test drives U5-1); cutEdge keys on the intermediate skill's calculator flag — one doc line.
Task U5a: complete (commits 78e04a7..e6d7710, review clean)
Task U5b (U5-3): implementer dispatched (Opus)
Task U5b: BASE 2a1c5d9. implementer DONE (bba5a6b): rectangle, fence, baseboard, trim pass minChoices 3 — at n = 3/4 all four went from 58–88% typed + rest 2-choice to 100% typed; n = 2 unchanged. Suite 3577 / 6; typecheck clean. Knows-everything unchanged (seed 17 278, mean 275.85, max 292, min 264, 1.19%). Battery "every template keeps some choice items" now measures these four at n = 2 (comment cites U5-3). Perimeter formats unchanged (visual, word, spotMistake). At n = 3/4 perimeter's only choice items are spot-the-mistake.
Task U5b: review dispatched (Opus)
Task U5b: review (Opus) — spec ✅, Approved; n = 2 items byte-identical (all rng draws precede the minChoices check); battery check kept for every other template, stricter for the four.
Task U5b: minor (deferred → I2): geometry.test n = 2 share check duplicates the battery's; the G9 minor (fence share ≈ 12.5% vs 10% floor) still holds at n = 2 — resolved for n = 3/4 only. Intended: at n = 3/4 perimeter's only choice items are spot-the-mistake.
Task U5b: complete (commits 2a1c5d9..bba5a6b, review clean)
Task U5c (U5-4 screen fit): implementer dispatched (Opus)
Task U5c: BASE 04cfc77. implementer DONE_WITH_CONCERNS (c3adbeb): calculator a bottom panel sharing one dock (45vh) with the sheet, side by side (sheet left, calculator right; dock up to 72rem with the calculator); calculator laid out display-beside-keys, 4 × 5 keys; scroll to top on a new item and on reload; tower one fixed height (wraps sideways). Out of brief: 10 px less above the prompt (3-line probability pie 655 → 645); thermometer capped at 62vh (580 → 403 px max). At xl text only prompt/entry/Done/panel positions are guaranteed; some pictures run below 650 at scroll top. Vitest 3585 / 6; typecheck clean; Playwright 32 (29 + 3 new in fit.spec.ts). Controller eye check of the shots: both panels and the full-tower pie read well.
Task U5c: review dispatched (Opus)
Task U5c: review (Opus) — spec ✅; Important: thermometer cap 62vh shrinks tick labels (~14 px at every text size, ticks ~7 px apart) and undoes large/xl text. Fix round 1 dispatched (resume implementer).
Task U5c: minor (deferred → I2): panel-dock gap shows the page between the two panels (a stray label letter at xl); calc-keys height comes only from 45vh, no floor on short viewports; at xl with both panels the sheet body shows ~1 formula line (note for the user); calculator layout changed shape (Clear top right; √ x² π a right column) — tell the user.
Task U5c: fix round 1 commit 1a7365f — thermometer cap back to 29rem (text sizes scale it again); fit.spec: a thermometer need only fit the screen on its own at normal text (bottom reached by scrolling), the other 11 kinds fit with their prompt at scroll top; new guard: tallest thermometer (40 ticks) labels 25/30/35 px vs body 20/24/28, ticks 10/12/14 px at normal/large/xl.
Ruling F13: legibility beats fit for the thermometer (a Stage 3/4 picture): the tallest (40 ticks, 566 px at normal text) does not fit under its prompt at 650 and is reached by scrolling — why: shrinking it breaks the 8 px tick minimum and undoes large text; a shorter drawing would crowd the ticks — cost if wrong: the user's "every picture type fits" holds for 11 of 12 kinds; a fix is a horizontal thermometer or fewer ticks (a template change). Tell the user.
Task U5c: re-review dispatched (Sonnet)
Task U5c: fix round 1/5 (1 addressed, 0 open — thermometer legibility; commits c3adbeb..1a7365f). Re-review (Sonnet) clean.
Task U5c: minor (deferred → I2): no comment on .thermometer saying why it is not vh-capped; fit.spec asserts nothing about a thermometer's bottom at scroll top; label check uses the CTM scale × 20 (a font-size change in Visual.tsx would not be noticed).
Task U5c: complete (commits 04cfc77..1a7365f, review clean after fix round 1)
Task M (I1 Step 4, final measure + fold): implementer dispatched (Sonnet)
Task M (I1 Step 4): complete (2a90891). FINAL knows-everything (5% slips, seeds 1–20, run seed 7): seed 17 278; mean 275.85; max 292; min 264; not yet 17 of 1432 tested units (1.19%). Per seed 1–20: 287, 270, 278, 278, 272, 264, 292, 275, 275, 283, 276, 272, 273, 277, 267, 277, 278, 272, 273, 278. KNOWS_EVERYTHING_BOUND 312 (max + 20), in tests/helpers/bounds.ts; per-part allowance files gone. Before Stage 5: max 231 (mean 223.15); Data alone 265; Geometry alone 263.
Task I2: final whole-branch review dispatched (Opus), base 26526aa
