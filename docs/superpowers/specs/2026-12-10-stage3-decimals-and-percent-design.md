# Stage 3 — Decimals, Ratios and Percent — Design

Date: 2026-12-10
Status: in progress
Superseded parts: see docs/superpowers/current-design.md
Parent designs: `docs/superpowers/specs/2026-12-08-ged-math-diagnostic-design.md` (whole app) and `docs/superpowers/specs/2026-12-09-stage2-fractions-and-measurement-design.md` (Stage 2). Everything there still holds unless changed here. Stage 1 rulings (`docs/superpowers/handoff/sdd-ledger.md`, plus rulings cited in code comments up to R31) and Stage 2 rulings R1–R21 (`docs/superpowers/handoff/stage2-sdd-ledger.md`, copied into the repo on this branch from the Stage 2 session's notes) still bind. When this design cites R8–R21, it means the Stage 2 numbers.

## 1. Intent and why

Stages 1 and 2 (Number sense, Whole-number operations, Fractions, Measurement) are live at math-check-in.netlify.app, and one pilot student is using the app. Stage 3 carries the diagnostic into **Decimals** and **Ratios and percent**. On the GED these two strands sit under most everyday problems: prices, unit price, discounts, tax, tips, interest and percent change. Percent depends on decimals, so they come together.

Stage 3 also fixes two problems the Stage 2 build found:
- spot-checks for Fractions and Measurement never fire (R21);
- a student who knows a skill can be marked "not yet" after a single slip (R9).

**Staging change (decided by the user, 2026-12-10):** Stage 3 is Decimals + Ratios and percent only. Negative numbers, Exponents and roots, Geometry, Data and statistics, and Algebra move to later stages.

## 2. Goals

1. Two new data-driven strands: Decimals (7 skills) and Ratios and percent (9 skills).
2. Every measurable skill has templates in ≥ 3 formats, adult contexts, diagnostic distractors, and automated answer-key tests.
3. One shared number pad for money, decimal and percent answers. Decimal and percent answers are graded by exact value: 0.5 = .5 = 0.50.
4. "Not yet" needs at least two answers that are not right (§9). One slip can no longer decide it.
5. Spot-checks that actually fire in every strand (§8.3).
6. Decimals is finished and deployable on its own halfway through the plan (checkpoint), before Ratios and percent starts. **The checkpoint ships** the Decimals strand, the shared pad, the §9 "not yet" rule, the calculator fixes, and the spot-check list without `pct-convert`; `pct-convert` joins the list in Part B. The §9 rule goes out early because it corrects false "not yet" results the pilot may already have (my call).

## 3. Non-goals

- Negative numbers, exponents, geometry, data, algebra.
- Size ladders for decimal operations. A decimal slip comes from where the point goes, not from digit count, and digit count is already measured by the whole-number ladders. (This narrows parent design §7.1.)
- Repeating decimals as typed answers. 1/3 → 0.333… appears only as a multiple-choice item ("about 0.33").
- Scientific notation (Exponents strand).
- Teacher-mode changes beyond what the new strands and answer kind need.

## 4. Anti-goals

- **Breaking the pilot.** The pilot student's Stage 1 and Stage 2 data (IndexedDB, and any exported backup) must load and behave as before, with one intended exception: a "not yet" that rested on a single answer that was not right becomes "not sure yet" (§9). A question pending when the app updates is shown unchanged.
- **Losing determinism.** The same state and seed still give the same item. `nextItem(state, seed)` stays pure.
- **Breaking atomic `Repo.commitAnswer`.**
- **Marking a right answer wrong because of its form:** `0.50` for 0.5, `.5`, `5` for 5.0, `$5` for $5.00, `12.5` typed on the % pad for 12.5%.
- **Floating-point grading.** A decimal answer is never compared as a JS float.
- **School-flavoured or childish contexts.** In: price per ounce, gas mileage, pay rates, sales tax, tips, discounts, interest on a loan or savings, recipe scaling, mixing paint or concrete, map and blueprint scale, a raise as a percent. Out: test scores, class grades, candy, toys.

## 5. Constraints

- Everything in the parent designs' constraints and `CLAUDE.md`.
- Backups stay `schema: 1`. Every change is additive: new optional fields, new union members, new skill ids.
- The Stage 1 fixture `tests/fixtures/stage1-backup.json` is never regenerated, and its Stage 1 statuses stay identical. (Checked: every "not yet" unit in it has ≥ 2 wrong answers, so the §9 rule does not change it.)
- A **Stage 2 backup fixture** is generated from master `31c4914`, before any source change, and committed. It is never regenerated (§11).
- Commands: Bash tool, or `npx.cmd` in PowerShell.

## 6. Approaches (decided)

| Question | Options | Decision |
|---|---|---|
| Scope | (a) Decimals + Ratios/percent; (b) also Negative numbers; (c) all seven remaining strands | **(a)**, by the user. Percent needs decimals; ~16 skills is the size of Stage 2; negatives are independent and can wait |
| Delivery | one plan with a deploy checkpoint after Decimals, as in Stage 2 | **Decimals first, checkpoint, then Ratios and percent** |
| Decimal and percent entry | (1) generalise the money pad into one shared pad with a prefix/suffix sign and a places limit, plus a new `decimal` answer kind; (2) a second, separate decimal pad | **(1)**, by the user. One familiar pad; money keeps its own answer kind and grading, so saved money answers are untouched |
| False "not yet" (R9) | (1) "not yet" needs ≥ 2 non-correct answers; (2) require 4 questions instead of 3; (3) retune slip/guess | **(1)**, by the user. (2) would change the Stage 1 fixture's 3-wrong long-division "not yet"; (3) shifts every score and start-of-year figure |
| Money and decimals link | (a) money skills need Decimals (Stage 2 §1 plan); (b) reverse: count money is a prerequisite of decimal add/subtract; (c) no link | **(b)**, by the user. Many adults handle dollars and cents before decimals. With (a), money would sit in "Not yet" for a student shaky on 0.35, including the pilot until Decimals is checked |

## 7. Skill map

Ids are kebab-case. "Builds on" lists prerequisites; cross-strand ones in *italics*. Calculator off unless marked.

### 7.1 Decimals (strand id `decimals`, order 5, colour `#C9A227`, entry `['dec-add-sub']`)

| id | Name | Builds on | Formats |
|---|---|---|---|
| `dec-meaning` | What a decimal means (tenths, hundredths, thousandths; digits ↔ words; 100-grid) | *place-value*, *frac-meaning* | visual, symbolic, word |
| `dec-compare` | Compare and order decimals (0.5 vs 0.45) | dec-meaning, *compare-order* | visual (decimal number line), symbolic, word |
| `dec-round` | Round decimals (to a whole, a tenth, a hundredth, the nearest cent) | dec-meaning, *rounding* | symbolic, word, spotMistake |
| `dec-add-sub` | Add and subtract decimals (incl. whole − decimal: 5 − 1.25) | dec-meaning, *add-multidigit*, *sub-multidigit*, *money-count* | symbolic, word, spotMistake |
| `dec-multiply` | Multiply decimals (by a whole, by a decimal, by 10/100/1000) | dec-meaning, *mul-multidigit* | symbolic, word, spotMistake |
| `dec-divide` | Divide decimals (decimal ÷ whole, ÷ a decimal, ÷ 10/100/1000) | dec-multiply, *div-long* | symbolic, word, spotMistake |
| `dec-frac-convert` | Fraction ↔ decimal (1/4 = 0.25, 3/8 = 0.375, 0.6 = 3/5) | dec-meaning, *frac-simplify* | visual, symbolic, word |

### 7.2 Ratios and percent (strand id `ratiosPercent`, order 6, colour `#D4537E`, entries `['proportion', 'pct-of-number']`)

| id | Name | Builds on | Formats |
|---|---|---|---|
| `ratio-meaning` | Ratios (part to part, part to whole, ratio tables) | *frac-equivalent* | visual (ratio table), symbolic, word |
| `unit-rate` | Rates and unit price (miles per gallon, price per ounce, better buy) | ratio-meaning, *dec-divide* | symbolic, word, spotMistake |
| `proportion` | Proportions (scale a recipe, map or blueprint scale) | ratio-meaning, *mul-multidigit*, *div-facts* | symbolic, word, spotMistake |
| `pct-meaning` | What a percent means (per hundred; 100-grid; 50% = half) | *dec-meaning* | visual, symbolic, word |
| `pct-convert` | Percent ↔ decimal ↔ fraction | pct-meaning, *dec-frac-convert* | symbolic, word, spotMistake |
| `pct-of-number` | Percent of a number (10% of $80, 15% of 60) | pct-convert, *dec-multiply* | visual (percent bar), symbolic, word |
| `pct-find` | Find the percent or the whole ("12 is what percent of 48", "$9 is 25% of what") | pct-of-number, *dec-divide* | symbolic, word, spotMistake |
| `pct-applications` | Discounts, sales tax, tips, simple interest | pct-of-number, *dec-add-sub* | word, symbolic, spotMistake — **calculator on** |
| `pct-change` | Percent increase and decrease (a raise, a price cut) | pct-find, *dec-add-sub* | word, symbolic, spotMistake — **calculator on** |

Calculator: on only for `pct-applications` and `pct-change`, where the real GED allows one and the skill is setting up the problem. Numbers there are still chosen so the work is possible without it. Teacher checks: none new.

### 7.3 Engine and skill-graph impacts

- **Strand order** becomes 1 Number sense, 2 Whole-number ops, 3 Fractions, 4 Measurement, 5 Decimals, 6 Ratios and percent. The interleave rule is unchanged.
- **Cross-strand edges.** Decimals depends on Number sense, Whole ops, Fractions and Measurement (`money-count`). Ratios and percent depends on Decimals, Fractions and Whole ops. Nothing in Stages 1–2 gains a Stage 3 prerequisite, so the strand graph stays acyclic and no Stage 1–2 skill changes zone. (Stage 2 §1's "money gains Decimals as a prerequisite" is reversed; see §6.)
- **Gating (Stage 2 §7.3, R8, R15)** applies unchanged: e.g. `dec-add-sub` is not served until `money-count`, `add-multidigit` and `sub-multidigit` are resolved. For the pilot, Stages 1–2 are already resolved, so Decimals opens at once.
- **Two entry points for Ratios and percent**, one per cluster (ratios, percent). As with Measurement, one entry would leave the other cluster reachable only through the final sweep.

### 7.4 Spot-checks (R21 fix)

Spot-checks go only to *assumed* skills. A strand's entry skill is always asked directly, so it is never assumed. That is why `frac-equivalent` and `money-change` never fired. New list:

`SPOT_CHECK_PRIORITY = ['sub-across-zeros', 'place-value', 'add-multidigit', 'frac-meaning', 'money-count', 'dec-meaning', 'pct-convert']`

`frac-meaning` sits below `frac-equivalent`, and `money-count` below `money-change`. `dec-meaning` sits below `dec-add-sub`. `pct-convert` (5% ≠ 0.5) sits below `pct-of-number`. Removing the two old ids loses no data, because no spot-check response for them can exist.

## 8. Answers

### 8.1 New answer kind

`{ kind: 'decimal'; units: number; places: number; percent?: true }`. The value is `units / 10^places`, and `units` is a non-negative safe integer. Example: 0.375 = `{ units: 375, places: 3 }`.

- **Parsing** (`parseDecimal(raw)`): accepts `0.5`, `.5`, `5`, `5.`, `0.50`, `1,250.75`, and on percent items a trailing `%`. It rejects a second point, a sign, letters, empty input, and more than 6 digits after the point. Leading zeros are allowed (`007.5` = 7.5).
- **Grading** is by exact value on integers: scale both sides to the same number of places and compare. No floats. Trailing zeros never matter.
- **Rounding items** (`dec-round`) are graded by value too: `3.50` for "round 3.46 to the nearest tenth" is correct. No note is recorded; trailing zeros are not an error.
- **Percent items:** the answer is the percent number (`{ units: 125, places: 1, percent: true }` for 12.5%), entered on the pad with a fixed `%`. Questions that change a percent into a decimal or a fraction use a plain decimal answer or a fraction answer instead.
- **Money stays `kind: 'money'`.** Unit price and percent-application answers in dollars use it. Unit price "to the nearest cent" follows the existing money rules.
- Canonical `Response.given`: the value with no trailing zeros and a leading `0` (`"0.5"`, `"12.5%"`, `"3"`).
- `answerText` for preview: `"0.375"`, `"12.5%"`.

### 8.2 The shared number pad (student screen)

`MoneyPad` becomes `NumberPad` with props `{ sign?: { text: '$' | '%'; side: 'before' | 'after' }; maxPlaces: number; parse: (typed) => canonical | null }`:
- money: `$` before, 2 places, `parseMoney`, as today;
- decimal: no sign, 3 places (every decimal answer has ≤ 3 places);
- percent: `%` after, 2 places (every percent answer has ≤ 2 places).

Its behaviour, keyboard handling, double-tap safety and accessibility stay exactly as the money pad's today (Stage 2 Task 13 and its fixes). Money items must look and behave the same as before, and the existing money-pad tests stay green unchanged.

**My call:** `maxPlaces` is fixed per item kind (3 for decimals, 2 for money and percent), not taken from the answer. A per-answer limit would tell the student how many digits the answer has.

### 8.3 Read aloud

`speakMath` gains decimals and percents. `0.375` → "zero point three seven five". `12.5%` → "twelve point five percent". `$3.49` keeps the money reading ("three dollars and forty-nine cents"). Ratios like `3:2` → "3 to 2".

Ratio text must not collide with clock times. Ratio prompts write "3 to 2" or "3 : 2" with spaces; clock times keep `h:mm`. The builder adds a test that no ratio item's `speak` reads a ratio as a time.

`dec-meaning` items that ask for the words of a decimal (digits → "three hundredths") use a hand-written `speak` that does not read the answer.

### 8.4 New pictures (`VisualSpec` kinds)

- `grid100`: a 10×10 grid with `shaded` cells. `grids?: number` for values > 1.
- `decimalLine`: a number line from `min` to `max` with `ticks` equal steps, labelled ends, and an arrow at a tick index. For example, 2.3–2.4 in hundredths.
- `ratioTable`: two labelled rows of numbers with one blank cell shown as `?`.
- `percentBar`: a bar labelled 0% to 100% under a bar labelled 0 to a total, with a shaded part.

All are SVG using `currentColor`, readable in high-contrast mode, with `aria-label`s that do not give the answer (R19).

## 9. Mastery rule change: "not yet" needs two misses (fixes R9)

Today "not yet" = p ≤ 0.25 after ≥ 3 questions. In simulated runs, about 13% of the time a student who knows `frac-compare` slips once early. Their right answers on 2–3-choice items count for little, and the skill lands on "not yet" after three questions.

New rule: **not yet = p ≤ 0.25 AND ≥ 3 questions AND ≥ 2 answers that were not right** (wrong or "I don't know").

- `SkillEvidence` gains `misses: number`: the count of wrong or "I don't know" responses folded, not decay-weighted. `CONFIG.notYetMinMisses = 2`.
- Everything that calls `classify` follows the rule automatically: the analysis (including the "was ever mastered" scan), rechecks and teacher views. "Mastered", "not sure yet" and "assumed" are unchanged. A capped skill (8 questions) stays "not sure yet" as today.
- **Effect on saved data:** statuses are worked out from responses, so a saved "not yet" with exactly one miss becomes "not sure yet". The walk then asks more questions on that skill, up to the cap. The Stage 1 fixture is unaffected (checked). The Stage 2 fixture test lists any unit that changes, and asserts that each one had exactly one miss.
- **Why ≥ 2 misses and not more questions:** a three-wrong "not yet" is still decided at three questions. The teacher's "don't decide too fast" applies in both directions.

## 10. Error types

No new `ErrorType`. Existing types gain decimal and percent meanings:

- `placeValue`: point misaligned when adding (2.5 + 1.25 → 1.50); wrong number of decimal places in a product (0.3 × 0.2 → 0.6); off by a power of ten (× 100 instead of × 10); 25% → 2.5 or 0.025.
- `wholeNumberThinking`: "longer is larger" (0.45 > 0.5) or "shorter is larger" when comparing; ignoring the point and working with whole numbers.
- `concept`: wrong operation; percent read as an amount (15% of 60 → 15, or → 75); percent change with the new value as the base; part and whole swapped in `pct-find`; a ratio inverted (part to part instead of part to whole); a proportion set up additively (2:3 = 4:5).
- `regrouping`, `fact`, `lostTrack`, `unknown` as today.

The typed-answer classifier gains a `decimal` branch matching these patterns against `Item.operands`. `operands` may hold decimals scaled to integers; the builder adds `decOperands?: { a: Dec; b: Dec; op: Op }` beside `fracOperands`, where `Dec = { units: number; places: number }`. Every tagged distractor, typed as text, must classify to its own tag (property test, as in Stage 2).

## 11. Compatibility

- `Answer`, `VisualSpec` and `StrandId` gain members; `SkillEvidence` gains `misses` (computed, never stored); `Item` gains optional `decOperands`. Stage 1–2 records contain none of the new values.
- Import validation accepts the new skill ids (automatic via `SKILLS`) and the `decimal` answer kind.
- **Stage 2 fixture (new):** before any source change, a generator like Stage 2's `makeStage1Fixture.gen.test.ts` runs on master `31c4914`. A simulated student covering all four strands writes `tests/fixtures/stage2-backup.json` with `expectedStatuses` and `expectedBaselinePct`. It includes:
  - a mastered fraction skill;
  - a not-yet measurement skill with ≥ 2 misses;
  - at least one "not yet" with exactly one miss, if the run produces one (so the §9 effect is exercised);
  - a `skillBaselineAt` record;
  - a pending item.

  It is committed alone and never regenerated.
- Stage 1 fixture: imports with identical Stage 1 statuses and baseline figures (unchanged test).
- Stage 2 fixture: imports. Every unit keeps its status except one-miss "not yet" units, which become "not sure yet". Baseline figures are unchanged, because §9 does not change p.
- A pending Stage 1 or 2 item across the upgrade is shown as-is.
- Determinism: new templates use the seeded `Rng`. Within a version, the same state + seed gives the same item; the existing test is extended to the new strands.

## 12. Testing (as in Stage 2, plus)

- Answer-key property tests over ≥ 500 seeds for every template × choice count 2–4, including that every distractor is wrong.
- Exact-value tests for `parseDecimal` and grading: `0.1 + 0.2` items graded right; `0.30` = `0.3`; `.5`; `1,250.75`; percent with and without a typed `%`.
- No answer key computed with float arithmetic: decimal helpers work on scaled integers, checked by a property test against BigInt.
- The §9 rule: unit tests on `classify`. Over 20 seeds of a simulated knows-everything student (5% slips): no "not yet" ever rests on fewer than 2 misses, and the share of tested units marked "not yet" is ≤ 2% overall. Two slips in three questions can still give "not yet" by design (about 0.7% per unit), so "never" is not the test. Before the change, the same run is measured and the before/after figures go in the ledger. The Stage 1 fixture is unchanged; the Stage 2 fixture changes only as §11 says.
- Spot-checks: a knows-everything run queues spot-checks for `frac-meaning`, `money-count`, `dec-meaning` and `pct-convert` when they are assumed.
- Gating: no `dec-add-sub` item before `money-count` is resolved; no Ratios/percent item before its Decimals prerequisites are resolved.
- **Calculator:** this is its first real use (no skill had `calculator: true` before). Tests for a second point, chained operations, divide by zero, and display rounding. Fix what they find.
- Contrast test covers the two new colours automatically.
- Playwright: answer a decimal item and a percent item on the shared pad; money item unchanged; reload mid-question → same item; offline still passes.

## 13. Calls I made (to confirm)

- Skill list and prerequisites in §7 (16 skills), entry points, colours.
- No size ladders for decimals.
- Calculator on only for `pct-applications` and `pct-change`.
- Spot-check list in §7.4.
- No new error types (§10).
- Fixed pad limits per kind (§8.2), not per answer.
- Rounding answers with trailing zeros are correct, with no note.
- A Stage 2 backup fixture, generated before any change.
- The §9 rule, spot-check fix and calculator fixes ship at the Decimals checkpoint (Goal 6).
- The §9 acceptance test is a rate bound, not "never" (§12).
- The Stage 2 ledger is copied into the repo (`docs/superpowers/handoff/stage2-sdd-ledger.md`), so builders can read R1–R21.
- A small first task that moves the duplicated helpers new code will reuse (`gcd`, `sum`, choice-building copies, from the Stage 2 ledger's deferred list) into shared modules, so Stage 3 code does not add more copies.

## 14. Left to the builder

Template wording and contexts (adult, ≤ 40 words); distractor sets; number ranges (terminating decimals, ≤ 3 places in decimal answers, money to the cent); picture styling; exact canonical text; how `NumberPad` is factored.
