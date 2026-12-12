# Rulings index

One row per ruling, so an id means one thing. Ids are prefixed by stage: `1-` Stage 1, `2-` Stage 2, `3-` Stage 3, `4-` Stage 4, `U-` a decision by the user.
Code comments and ledgers keep their bare numbers (R13, S7). Use this table to tell which stage a bare number belongs to.

As of 2026-12-10: Stage 3 complete (39ac184) and merged to master, ledger through S12. As of 2026-12-11: Stage 4 built on `plan/stage4-negatives-and-exponents` (not yet merged), ledger through T8. Add later rulings at the bottom of their section.
Sources: `handoff/sdd-ledger.md` (Stage 1), `handoff/stage2-sdd-ledger.md` (Stage 2, on the Stage 3 branch), the Stage 3 ledger (`.superpowers/sdd/2026-12-10-stage3-decimals-and-percent/progress.md` in the Stage 3 worktree, not in git yet), the Stage 4 ledger (`.superpowers/sdd/2026-12-10-stage4-negatives-and-exponents/progress.md` in the Stage 4 worktree; to be copied to `handoff/stage4-sdd-ledger.md`, 4-P2), and code comments.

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
