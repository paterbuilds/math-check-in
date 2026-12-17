# Rulings index

One row per ruling, so an id means one thing. Ids are prefixed by stage: `1-` Stage 1, `2-` Stage 2, `3-` Stage 3, `4-` Stage 4, `5-` Stage 5, `U-` a decision by the user.
Code comments and ledgers keep their bare numbers (R13, S7). Use this table to tell which stage a bare number belongs to.

As of 2026-12-10: Stage 3 complete (39ac184) and merged to master, ledger through S12. As of 2026-12-11: Stage 4 merged to master and deployed, ledger through T13. As of 2026-12-16: Stage 5 built on `plan/stage5-geometry-and-data`, not merged or deployed; ledgers through P4 and F13 (foundation and integration), D24 (Data) and G31 (Geometry). Add later rulings at the bottom of their section.
Sources: `handoff/sdd-ledger.md` (Stage 1), `handoff/stage2-sdd-ledger.md` (Stage 2), `handoff/stage3-sdd-ledger.md` (Stage 3), `handoff/stage4-sdd-ledger.md` (Stage 4), `handoff/stage5-sdd-ledger.md` (Stage 5 foundation and integration: P, F and the user decisions U5-1..U5-4), `handoff/stage5-data-ledger.md` (Stage 5 Data: D), `handoff/stage5-geometry-ledger.md` (Stage 5 Geometry: G), and code comments. Stage 5 ledgers keep the part letter: 5-F7 is Ruling F7 in `stage5-sdd-ledger.md`.

## User decisions

| Id | Decision | Status |
|---|---|---|
| U-1208a | One student per Chromebook; export/import is backup only | active |
| U-1208b | Ship in stages; teacher preview mode with question flags | active |
| U-1209a | Stage 2 is Fractions + Measurement (not Fractions + Decimals + Ratios) | active |
| U-1209b | Per-skill start-of-year baseline (`skillBaselineAt`) | active |
| U-1209c | Spot-the-mistake: every worked line is a choice, whatever the choice-count setting | active; supersedes 2-R6 |
| U-1210a | Stage 3 is Decimals + Ratios and percent only; five strands move to later stages | active |
| U-1210b | One shared number pad for money, decimal and percent | active |
| U-1210c | "Not yet" needs at least 2 misses | active; answers 2-R9 |
| U-1210d | `money-count` is a prerequisite of `dec-add-sub` (money does not need Decimals) | active; reverses Stage 2 spec §1 |
| U-1210e | Merge the money-spotcheck branch (`b7243d3`): the sweep defers same-strand prerequisites of a gated entry | active; supersedes 3-S2 |
| U-1212a | Formula sheet shows the official GED sheet's full geometry part (confirmed 2026-12-12, "Keep full sheet") | active; confirms 5-F5 |
| U-1216a | `pythagorean` no longer makes `sqrt` assumed; `sqrt` is asked itself (no assumed edge where the calculator has the key) (2026-12-16, U5-1) | active; carried out by 5-F10 |
| U-1216b | `formula-sheet` waits on `circle-area` (not asked while `circle-area` is not yet), the same as the other strands' step-down rule (2026-12-16, U5-2) | active; supersedes 5-G25; built for every strand (5-F12), the Stage 1–4 effect awaits the user's sign-off |
| U-1216c | Perimeter rectangle and fence items become typed answers instead of 2 choices (2026-12-16, U5-3) | active; carried out by 5-F11 |
| U-1216d | Screen fit: the calculator opens as a bottom panel like the formula sheet; each new question (and a reload) scrolls to the top; the header progress tower is capped so pictures fit 1366 × 650 (2026-12-16, U5-4) | active; thermometer exception 5-F13 |

## Stage 1

1-R1 to 1-R7 are in the Stage 1 ledger. 1-R8 and later were made after the build moved to Claude Code and exist only as code comments. Where no text was found, the row says so.

| Id | Ruling | Status |
|---|---|---|
| 1-R1 | `teacherCheckOnly` on Skill; read-numbers is a teacher check with no formats | active |
| 1-R2 | `StudentSettings` type lives in `src/domain/types.ts` | active |
| 1-R3 | Fonts bundled from npm; Playwright uses the installed Chrome, never downloads browsers | active |
| 1-R4 | read-numbers is never a prerequisite; type-spoken-numbers gets a symbolic format | active |
| 1-R5 | type-spoken-numbers also gets a word format, so it can reach mastered without speech | active |
| 1-R6 | Mastery formats count correct answers only; guess capped at 0.5 | active |
| 1-R7 | writtenToSpoken does not read the digits; number line has 10 equal steps; spot-the-mistake choices are `line{N}` | active |
| 1-R8 to 1-R12 | No text found in code or ledger | unknown |
| 1-R13 | Speech formats are skipped when the device has no voices (`speechAvailable` setting) | active |
| 1-R14 | Fact skills: up to 12 tries to draw a fact not seen before | active |
| 1-R15 | No text found (the R15 in `navigate.ts` is 2-R15) | unknown |
| 1-R16 | Mastered latch: once a unit classifies as mastered at any point, later answers never demote it | active |
| 1-R17 | A wrong or "I don't know" spot-check answer reopens the skill in the walk; all-correct spot-checks leave it assumed, never mastered | active |
| 1-R18 | Zone precedence: manual move > mastered > teacher-placed Learning now > derived | active |
| 1-R19 | The latch judges each prefix of answers at its own last answer's time | active |
| 1-R20 | Fact fluency: last attempt wrong → not yet; last two correct and fast → fluent; otherwise slow | active |
| 1-R21 | No text found | unknown |
| 1-R22 | A successful backup download sets `lastExportAt` | active |
| 1-R23 | No text found | unknown |
| 1-R24 | `Repo.commitAnswer` saves the answer and the whole updated profile in one transaction | active |
| 1-R25 | Answer order uses sequence ids, so a clock that moved backwards cannot reorder answers; a pending speech item is replaced when voices are gone | active |
| 1-R26 | A finished recheck flags "slipped" or notes a move to Can do, from the raw (unlatched) status | active |
| 1-R27 | The start-of-year baseline is fixed by the answer that completes the diagnostic, once, and judged at that time | active |
| 1-R28 | The prior is worked out in one place (`priorFor`); corrupt notices are refused on import | active |
| 1-R29 | Mentioned with R30 (recheck history); no separate text found | unknown |
| 1-R30 | Every finished recheck is stored in `recheckHistory` | active |
| 1-R31 | Typed answers allow one leading `$` and one trailing period; leading zeros still count | active |
| 1-R32 | Answers within 400 ms of a question appearing are ignored (double-tap guard) | active |
| 1-R33 | A saved question whose template the teacher has flagged is replaced | active |

## Stage 2

| Id | Ruling | Status |
|---|---|---|
| 2-R1 | `registerFractions` / `registerMeasurement` live in `items/index.ts` (avoids an import cycle) | active |
| 2-R2 | Stage 1 rulings still bind | active |
| 2-R3 | `frac-compare` shows at most 3 choices (A, B, equal) | active |
| 2-R4 | Inverting the wrong fraction when dividing is tagged `wholeNumberThinking` | active |
| 2-R5 | On form items the asked form is required; unsimplified in the asked form is correct with the note | active |
| 2-R6 | 3-line worked items offer min(n, lines) choices | superseded by U-1209c |
| 2-R7 | Test helper answers items it cannot type with "I don't know" until the pads land | ended (pads landed) |
| 2-R8 | An other-strand prerequisite also counts as ready when its strand is finished | active; refined by 2-R15 |
| 2-R9 | ~13% false "not yet" on `frac-compare` left for after the pilot | superseded by U-1210c |
| 2-R10 | `withSkillBaselines` skips skills already resolved at `baselineAt` | active |
| 2-R11 | A Stage 1 skill that was assumed at baseline gets a per-skill baseline when it later resolves | active |
| 2-R12 | Whole-number box shown when the answer is ≥ 1 or mixed | superseded by 2-R13 |
| 2-R13 | Whole-number box always shown, except when an improper fraction is asked for | active |
| 2-R14 | Elapsed-time pictures show one clock, not two | active; changes Stage 2 spec §7.2 |
| 2-R15 | A strand is finished only with no open unit and no unit waiting on a cross-strand prerequisite | active; extended by 3-S7 |
| 2-R16 | When inverted conversion and power-of-ten slip give the same value, tag `unitConversion` | active |
| 2-R17 | Money classifier has a regrouping branch | active |
| 2-R18 | Time entry accepts minutes 60–99 so they are graded wrong and classified `unitConversion` | active |
| 2-R19 | Measurement pictures keep generic aria-labels (reading them out would give the answer) | active |
| 2-R20 | Fraction pad starts on the whole box when a mixed number is asked for | active |
| 2-R21 | Spot-checks for `money-change` and `frac-equivalent` kept though they rarely fire | superseded by Stage 3 spec §7.4 |

## Stage 3

| Id | Ruling | Status |
|---|---|---|
| 3-P1 | The ledger lives at the sdd workspace path, not the path in the plan | active |
| 3-P2 | Task 7 tests "12.5% as a decimal" on a hand-built item; Task 11 repeats it on real items | active |
| 3-P3 | Money-pad tests may change import paths only | active |
| 3-P4 | Earlier rulings bind; Stage 3 rulings are numbered S | active |
| 3-S1 | Stage 2 fixture has one spot-check answer so an item stays pending | active |
| 3-S2 | `money-count` is never assumed in a fresh run; tested on rechecks instead | superseded by U-1210e |
| 3-S3 | The pending-item test compares item and context, not `sessionId` | active |
| 3-S4 | The decimals gating test counts a gate as met when the prerequisite is mastered, assumed or done | active |
| 3-S5 | The `money-count` test asserts on the diagnostic phase only | active |
| 3-S6 | `mulFactsStudent` test workaround (does not know decimals) | superseded by 3-S7 |
| 3-S7 | Gating closes over same-strand prerequisites: a skill waits for the cross-strand prerequisites of every same-strand skill below it | active |
| 3-S8 | The decimal classifier checks the item's own tagged wrongs before the generic power-of-ten rule | active |
| 3-S9 | The private whole-number pad in `AnswerInputs.tsx` is renamed `WholeNumberPad` | active |
| 3-S10 | Calculator messages ("Can't divide by 0") show in place of the number and are exempt from the 12-character number cap | active |
| 3-S11 | Spot-checks are not subject to cross-strand gating; gating tests exclude spot-check items | active |
| 3-S12 | Percent coverage checks (discount, tax, tip, interest; increase and decrease) run on the non-word templates; word stories have their own suite | active |

## Stage 4

| Id | Ruling | Status |
|---|---|---|
| 4-P1 | The "no symbol left in the read-aloud" check is a Task 3 helper, asserted over the Stage 4 templates by each template task (5, 6, 8, 9, 10); a Task 3 assertion over no templates would prove nothing | active |
| 4-P2 | The live ledger is the sdd workspace file (as 3-P1); it is copied to `handoff/stage4-sdd-ledger.md` and committed at the end, as Stage 3's was | active |
| 4-T1 | The Stage 1–3 speak snapshot is a per-template hash file (`tests/fixtures/speak-stage3.hashes.json`: template id → SHA-256 of its 200 seeds' read-aloud), converted from master output; a failure names the changed template. The 13.4 MB full-text file is not committed | active; changes plan Task 3 |
| 4-T2 | Negatives keeps the single entry `neg-add`. `neg-compare`, `abs-value` and `neg-mul-div` go unasked only when `neg-meaning` is itself not yet (the parent design's step-down); with `neg-meaning` solid all three are reached | active |
| 4-T3 | The knows-everything test's student seed moves 2 → 11 (seed 2 has a legitimate 2-miss not yet on `neg-compare`) | superseded by 4-T5 |
| 4-T4 | A compound slip (−7 × 8 typed 54: wrong sign and a wrong fact) classifies `fact`, per spec §10; the plan's "same sign as the answer" wording loses to the spec | active |
| 4-T5 | The knows-everything test's student seed moves 11 → 17 (seed 11 has a legitimate spot-check slip); same basis as 4-T3 | active |
| 4-T6 | Exponents keeps the single entry `exp-evaluate` (spec §7.2); if it is not yet, its dependants stay untested | active |
| 4-T7 | Every Stage 4 choice item is guarded by one generic cue battery (rank position, middle, isolation, cluster, trailing zeros, perfect square, odd exponent) at 2, 3 and 4 choices: every single-rule guess ≤ chance + 15 points. Amended (see the ledger, T7 fix round 3 and the T7 sweep): the battery also checks perfect cube or power, signs and sizes, expressions and lists; an item with no fair choice set is typed in the same format | active; extended by 4-T8, 4-T10, 4-T12 |
| 4-T8 | The battery gains a prompt-conditioned rule (the key's sign given the prompt's shape). ± choice items use {±key, ±concept} at 4 or 2 choices where the shape mixes sums and differences; shapes whose sign is fixed by the wording are typed or sign-balanced within the shape | active |
| 4-T9 | The typed-item guess rate (0.02) lets sign-only guessing count as strong evidence on signed typed items; changing the mastery model is out of scope, so the config is unchanged and the question is the user's | open: user decision |
| 4-T10 | × and ÷ choice items are sign-balanced as 4-T8 (a coin within the prompt's shape; a shape whose sign is fixed is typed, so every neg-mul-div story is typed) and every set holds −key: {key, −key}, or at 4 choices {±key, ±f} with f a times-table slip above or below the key by a coin; "What is a × b?" draws both numbers negative half the time (final review I1) | active |
| 4-T11 | A typed exp-meaning tile item asks either the missing factor ("7² = 7 × ?", answer the base) or "How many 7s are multiplied together to make 7²?" (answer the exponent), half and half, never with the base equal to the exponent, so copying a number shown is right at most half the time. Tags: the exponent and base × exponent concept, the value lostTrack (missing factor); 1 concept, the base and the value lostTrack (how many) (final review I2) | active |
| 4-T12 | The battery adds "farthest from the others" (the largest gap to its nearest neighbour, 3+ choices), as the fixed-width isolation rule is blind to small values; fairChoices and the exponent stories' singlesOut check it too (final review M1) | active |
| 4-T13 | Final re-review N1 parked: exp-order-of-ops.story.patio at 3 choices leaves "drop the outlier, guess between the close pair" at 49.9% against the 48.3% bound (the hard "farthest" filter makes the key almost never the outlier). Follow-up: type patio at 3 choices, or add "not the farthest" to the battery | parked: follow-up |

## Stage 5

Bare numbers in the Stage 5 ledgers keep their part letter: P and F in `handoff/stage5-sdd-ledger.md`, D in `handoff/stage5-data-ledger.md`, G in `handoff/stage5-geometry-ledger.md`.

| Id | Ruling | Status |
|---|---|---|
| 5-P1 | The live ledger is the tracked `handoff/stage5-sdd-ledger.md`, not the git-ignored workspace `progress.md`, so a fresh session can resume from the branch alone | active |
| 5-P2 | F1's import and speak-hash tests are regression guards on unchanged source; they pass at once, RED is not required | active |
| 5-P3 | `DataVisual` and `GeometryVisual` are defined in `types.ts` as `Extract`s of `VisualSpec` (data: table, bar, line, pie, dot plot; geometry: shape2d, circle, solid, unitGrid) | active |
| 5-P4 | The plan's calculator `press(s, key)` means the existing `calcStep(s, key)`; the new keys are '√', 'x²', 'π' | active |
| 5-F1 | The Stage 4 fixture student also knows `exp-evaluate` and `dec-multiply`, since `sci-notation` is never asked without its prerequisites | active |
| 5-F2 | Picture cue rules (`pictureCues`): axis tick labels count as printed numbers; a dot plot labels every whole number from min to max; table numbers are labelled by their row; a choice matches tallest, shortest, first or last by value or category name; dot plots have no first/last rule; pictures without values are skipped | active |
| 5-F3 | Shared types fixed in F3, since the parts cannot edit them later: pie `show: 'percent' \| 'fraction'`, the `rectangleWithHole` shape, documented trapezoid keys, `SHAPE2D_LABEL_KEYS`, bar/line length checks and a dot plot "tallest stack" rule | active |
| 5-F4 | The R8 and mul-facts engine-test students know no Stage 5 skill; their premises are about Stages 1–4 | active |
| 5-F5 | The formula-sheet panel shows the official GED sheet's full geometry part as printed (area, perimeter, circumference with π ≈ 3.14, surface area and volume, the Pythagorean theorem), without mean/median or GED branding. Design §4 wrongly assumed the basic formulas were left off. Cost: basic-formula items test applying a formula, not recalling it | active; confirmed by the user (U-1212a) |
| 5-F6 | The engine test's §7.3 Exponents students know no Stage 5 skill (as 5-F4), since a mastered `pythagorean` made `sqrt` assumed; whether it should was put to the user | active; the question was answered by U-1216a (5-F10) |
| 5-F7 | The per-part allowance checks retire in I1: the three bound files fold into one `KNOWS_EVERYTHING_BOUND`, set provisionally from the merged run and finally after U5-1..U5-4 | active (one bound, 312, in `tests/helpers/bounds.ts`) |
| 5-F8 | `data.spec.ts` also runs in the `built` Playwright project; `geometry.spec.ts` stays dev-only because it imports `/src` modules in the page. Cost: Geometry pictures are not exercised on the build | active; supersedes 5-D21 |
| 5-F9 | Integration tasks are composed by the controller (the plan's I-steps plus the ledger's to-dos and the U5 decisions) | active |
| 5-F10 | U5-1: "the prerequisite's operation has a calculator key" is skill-map data (optional `Skill.calculatorKey`, set only on `sqrt` → √), not an id in the engine. An edge from a calculator-on skill to such a prerequisite is cut; an ancestor reached through any uncut path is still assumed | active (U-1216a) |
| 5-F11 | U5-3: every perimeter choice item that would show fewer than 3 choices when asked at 3 or 4 is typed (rectangle, fence, baseboard and trim alike); at 2 choices unchanged. Cost: fewer perimeter choice items | active (U-1216c) |
| 5-F12 | U5-2 applies to every strand, not only Stage 5: a skill is not asked while a same-strand prerequisite it builds on ended not yet. Cost: Stage 1–4 students with a not-yet prerequisite are no longer asked the skill above it; scoping it to Stage 5 is a one-line change | active; open: user sign-off on the Stage 1–4 effect |
| 5-F13 | Legibility beats fit for the thermometer: the tallest (40 ticks) does not fit under its prompt at 1366 × 650 and is reached by scrolling. Cost: "every picture fits" holds for 11 of 12 kinds | active |
| 5-D1 | `assertDrawable` lives in `items/data/drawable.ts` and rejects pictures that cannot be drawn readably (bar and line values on half steps within the axis, dot plots ≤ 20, pies of 2–6 slices summing to 100, tables ≤ 6 × 5) | active; extended by 5-D2 |
| 5-D2 | Further drawing limits: a value axis a whole number of steps, at most 12; line graphs 2–12 points; dot plots spanning ≤ 20; fraction-pie denominators ≤ 20; pie slice labels ≤ 16 characters | active |
| 5-D3 | A pie total prints "Total: $2,400" for money, else "Total: 40 people" | active |
| 5-D4 | A table stays inside a figure with role img and the label "Table"; like every picture, its readings are not exposed to screen readers or read aloud | active |
| 5-D5 | The Data allowance kept 20 questions of headroom above the measured max | ended: per-part allowances folded into one bound at I1 (5-F7) |
| 5-D6 | `fairDataPick` kept a commented copy of `fairPick`'s loop until integration | superseded at I1: `fairPick` gained a `rules` hook and `fairDataPick` wraps it |
| 5-D7 | Data word items keep the picture and put the story in the question (40 words cannot hold a table) | active |
| 5-D8 | Bars sit between gridlines only on scales with a whole half step (2, 10, 50, 100); scales of 1s and 5s show whole steps | active |
| 5-D9 | "Which is largest/smallest" items leave out the one picture rule that is the skill (tallest for largest, shortest for smallest); every other rule applies | active; not a cover for the denominator cue (5-D19) |
| 5-D10 | Data spot-the-mistake items carry no picture; the prompt states the values or where bars end | active |
| 5-D11 | `differenceSlips`/`totalSlips` take the misreadings as arguments, `gridNeighbours` is added, and `fairDataPick` scores "not printed" as a guess rule | active |
| 5-D12 | Spot helpers move to `items/data/dataSpot.ts`; the data battery pools picture rates item by item | active |
| 5-D13 | Line and pie rulings: a change names its direction (no sign tag); the biggest rise or drop is answered as an amount; the trend is a three-word choice with its own battery rules; fraction pies allowed; "together" (two slices' share) reads design §7.1's "a percent of a total"; × 10 slips only when not above the pie's total | active |
| 5-D14 | Pie amount items show at most 3 choices (fair 4-choice sets about 1 in 100). Cost: more typed pie items | active |
| 5-D15 | Every battery group judged must hold at least 150 items (seeds raised per template, or the template capped at fewer choices), so a pass is not luck | active; ported to the Geometry battery in I2 |
| 5-D16 | Measures: the pad is fixed per template (mode-range number, median decimal, mean decimal or money); decimal-point and listed-value guess rules; the measure tag set; a dot plot's mode is exempt from the tallest-stack rule, a median never sits on the tallest stack | active |
| 5-D17 | `median.visual` shows at most 3 choices | active |
| 5-D18 | `probability` is not a Data entry: making it one moved its first question by less than one (it waits on `pct-convert`). Cost: one line in `data.ts` | active |
| 5-D19 | "Largest denominator" is a guess cue, judged by the battery: fraction choice sets must hold a wrong with a denominator at least the key's, else another form, else typed; pie choices are scored in the picture's units | active |
| 5-D20 | Probability: symbolic items are the bare statement; the tag set (odds, upside down, odds against, wrong count, decimal-point slips); one choice form per set, simplified, no percent choices on pies; word and symbolic items capped at 3 choices | active |
| 5-D21 | `data.spec.ts` runs in the dev Playwright project only | superseded by 5-F8 |
| 5-D22 | Sample-review fixes: the bills table holds utilities only (no rent); budget and paycheck pies fit their names and are not used for "largest part"; table cell items show at most 3 choices; the battery judges "not tallest stack" on dot plots | active; graph spot part amended by 5-D23 |
| 5-D23 | A graph spot item's misread line shows another halfway value (one gridline step off), so every line's number has the same shape; a property test holds line-feature guesses at chance + 15 | active |
| 5-D24 | The Data part runs no whole-branch review of its own; integration's final review (I2) covers both parts | active |
| 5-G1 | G2 may edit `errors/geometry.ts` for "correct value left unrounded → unknown" | active |
| 5-G2 | The controller fetches the official GED formula sheet and hands over a transcription; implementers never dispatch subagents | active |
| 5-G3 | The formula-sheet e2e moves from G3 to G9, once calculator-on Geometry skills exist | active |
| 5-G4 | The "roughly to scale" ranges live in `items/geometry/scale.ts` (`drawnToScale`); every template sets `notToScale` exactly when the picture is not drawn to scale | active |
| 5-G5 | A rounded item carries its rounding place in `geoOperands.dims.roundPlaces`; a correct value typed unrounded is tagged `unknown`, never `formula` | active; extended by 5-G23 |
| 5-G6 | The calculator keeps its 12-character display: 2 √ shows "1.4142135624"; the full value is kept for chaining | active |
| 5-G7 | `piKeys`: the key is the π-key rounding, `alsoAccept` the π = 3.14 rounding; worked exactly on BigInt | active; extended by 5-G24 |
| 5-G8 | Formula sheet sections are Area, Perimeter, Surface area and volume, and Pythagorean theorem; circumference is a Perimeter line, as on the sheet | active |
| 5-G9 | One Escape closes one panel: the focused one, else the most recently opened; both close when the question changes | active |
| 5-G10 | Items whose honest slips all fall on one side of the key are typed (perimeter triangle and missing side; the triangle half of trim); the Geometry tag list | active |
| 5-G11 | `drawnToScale` is false when a number the drawing needs is unreadable, and checks slanted sides and L-shape proportions | active; extended by 5-G14, 5-G26, 5-G28 |
| 5-G12 | Adding the two dimensions where the formula multiplies them is `formula`; 2s for s² and two sides added for a perimeter stay `concept` | active |
| 5-G13 | A yard-less-patio item asked at 3 or 4 choices shows at least 3 or is typed (`minChoices`); the patio is at most 40% of the yard | active; extended to perimeter by 5-F11 |
| 5-G14 | An L-shape's arm shares come from one function (`lShapeArms`) used by the renderer and `drawnToScale` | active |
| 5-G15 | The Geometry engine test no longer requires every skill reached in the slip run: a skill above a not-yet prerequisite must be untested; a no-slip check requires every Geometry skill mastered or assumed | active; its "blocked" rule redefined by 5-G25, now by U-1216b |
| 5-G16 | An L-shape's one derivable side is left unlabelled; "?" marks only the asked quantity | active |
| 5-G17 | `area-composite`'s trapezoid (rectangle plus triangles) stays a word item; the pictured trapezoid belongs to `formula-sheet` | active |
| 5-G18 | On a whole circle, r × 2 for r² was tagged `concept`; a half or quarter circle given as the whole is `formula` | tag part superseded by 5-G21 |
| 5-G19 | Circles add three honest wrongs: (π × r)² `concept`, 2πr² `formula`, and the diameter given for the circumference `formula`; a typed wrong with extra places is rounded before matching | active |
| 5-G20 | Half and quarter circles are word items with no picture | active |
| 5-G21 | On a whole circle, the area item's 2πr is `formula` (the circumference picked from the sheet); on part circles r × 2 for r² stays `concept` | active |
| 5-G22 | Circle-area spot-the-mistake items use π = 3.14 exactly and ask no rounding | active |
| 5-G23 | An entry rounded one place too far (more places than asked, but the exact value rounded at its own places) is also `unknown` | active |
| 5-G24 | Cone and sphere measures (÷ 3) are rounded exactly on BigInt (`piRationalRounded`); the rounded branch works for any π measure | active |
| 5-G25 | The Geometry engine test's "blocked" rule followed the walk moving up from any mastered prerequisite, so `formula-sheet` could be reached while `circle-area` ended not yet | superseded by U-1216b (5-F12) |
| 5-G26 | `drawnToScale` checks cone and pyramid slants and trapezoid legs against what the renderer draws | active |
| 5-G27 | Right-triangle wrongs are worked exactly, roots rounded to the tenth; every `pythagorean` template is always typed (mixed choice sets were guessed by their form). Cost: `pythagorean` has no choice items | active (amended in G8 fix round 1) |
| 5-G28 | One `rightTriangleAspect` sets a right triangle's shape for the renderer and `drawnToScale`; a labelled hypotenuse is checked. Cost: most ladders and ramps are captioned "Not drawn to scale" | active |
| 5-G29 | A rounded item's choices are written with exactly the places the prompt asks ("44.0" beside "31.4") | active |
| 5-G30 | Calculator-off Geometry items show no wrong choice above 999; the typed classifier keeps them. Cost: fewer perimeter choice items | active |
| 5-G31 | Opening the formula sheet never moves the question: a panel fixed over the bottom of the screen with a Close button and its own scrolling body; focus goes in on open and back to the button on close | active; extended to the calculator by U-1216d |
