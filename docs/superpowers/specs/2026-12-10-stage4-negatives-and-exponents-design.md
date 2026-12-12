# Stage 4 — Negative Numbers, Exponents and Roots — Design

Date: 2026-12-10
Status: built (2026-12-11; approved 2026-12-10)
Parent designs: `docs/superpowers/specs/2026-12-08-ged-math-diagnostic-design.md` (whole app), `docs/superpowers/specs/2026-12-09-stage2-fractions-and-measurement-design.md` (Stage 2) and `docs/superpowers/specs/2026-12-10-stage3-decimals-and-percent-design.md` (Stage 3). `docs/superpowers/current-design.md` says what holds now. Everything there still holds unless changed here. All rulings in `docs/superpowers/decisions.md` (1-R…, 2-R…, 3-P…, 3-S…, U-…) bind. New rulings in this stage are numbered T1, T2…, recorded in the Stage 4 ledger (`docs/superpowers/handoff/stage4-sdd-ledger.md`) during the build and copied into `decisions.md` at the end, as Stage 3 did.

## 1. Intent and why

Stages 1–3 (Number sense, Whole-number operations, Fractions, Measurement, Decimals, Ratios and percent) are live at math-check-in.netlify.app, and a teacher and student pilot is running. Stage 4 adds **Negative numbers** and **Exponents and roots**.

These two strands are the groundwork for the GED-heavy strands still to come. Geometry needs squares and square roots for the Pythagorean theorem. Algebra needs signed numbers everywhere: equations, slope, graphing. Building them now means Stage 5 (Geometry, Data) and the last stage (Algebra) can link to measured skills instead of guessing.

**Scope decided by the user (2026-12-10):** Negative numbers + Exponents and roots, chosen over Geometry + Data and statistics. Signed decimals (including money below zero) are in, for adding and subtracting only.

## 2. Goals

1. Two new data-driven strands: Negative numbers (7 skills) and Exponents and roots (5 skills).
2. Every measurable skill has templates in ≥ 3 formats, adult contexts, diagnostic distractors, and automated answer-key tests.
3. A student can type a negative answer: a "−" key on the whole-number pad and on the shared number pad (decimal and money). Grading tells −5 from 5 exactly; no floats.
4. A new error type, **sign error**, so the teacher can see "right size, wrong sign" apart from other mistakes.
5. Powers, roots and scientific notation are shown as real superscripts and read aloud in words.
6. Negative numbers is finished and deployable on its own halfway through the plan (checkpoint), before Exponents and roots starts. The checkpoint ships the Negatives strand, the signed pads and the sign error type.

## 3. Non-goals

- Geometry, data and statistics, algebra.
- Signed fractions as typed answers. A negative fraction appears only inside a multiple-choice item, if at all.
- Signed decimals outside adding and subtracting (no −2.5 × 4 typed).
- Exponent rules (xᵃ · xᵇ), zero and negative exponents outside scientific notation, cube roots, fractional exponents: Algebra.
- Size ladders for signed operations. The difficulty is the sign, not digit count, and digit count is already measured by the whole-number ladders.
- Calculator. Off for every Stage 4 skill: each one tests the skill a calculator would do.
- Teacher-mode changes beyond what the new strands, the sign key and the new error type need.

## 4. Anti-goals

- **Breaking the pilot.** Stage 1, 2 and 3 data (IndexedDB, and any exported backup) loads and behaves exactly as before. No status changes; this stage changes no mastery rule.
- **Losing determinism.** `nextItem(state, seed)` stays pure; same state + seed gives the same item.
- **Breaking atomic `Repo.commitAnswer`.**
- **A pad that gives the answer away.** The "−" key shows on every typed item in the Negatives strand, whether the answer is negative or not. It never appears only when the answer is negative.
- **Reading "−" wrong.** "−5" is read "negative five". "8 − 3" is read "eight minus three". "5 − (−3)" is read "five minus negative three". Never "dash", "hyphen" or "minus minus".
- **Marking a right answer wrong because of its form:** "-5" typed with a hyphen, "−5" with the true minus sign, "−0" for 0, "−$42.50" and "−42.50" on a money item, "4500000" and "4,500,000".
- **School-flavoured or childish contexts.** In: temperatures, a bank balance or overdraft, owing and paying back money, elevation above and below sea level, floors above and below ground in a parking garage, profit and loss, yards gained and lost, room and floor areas, tile counts, computer storage, distances to the sun, the size of a cell or a virus, population figures. Out: test scores, class grades, candy, toys, video-game points.

## 5. Constraints

- Everything in the parent designs' constraints and `CLAUDE.md`.
- Backups stay `schema: 1`. Every change is additive: new union members, new optional fields, new skill ids, and a wider range of values in existing fields (§11).
- The Stage 1 and Stage 2 fixtures are never regenerated, and their statuses stay identical.
- A **Stage 3 backup fixture** is generated from master `6b44bc0`, before any source change, and committed. It is never regenerated (§11).
- Commands: Bash tool, or `npx.cmd` in PowerShell.

## 6. Approaches (decided)

| Question | Options | Decision |
|---|---|---|
| Strand pair | (a) Negative numbers + Exponents and roots; (b) Geometry + Data and statistics, which the GED weights heavily | **(a)**, by the user. Smaller, needs only one new input, and unblocks the Pythagorean theorem (Geometry) and Algebra. (b) would get more GED weight live sooner, but the Pythagorean theorem would wait or pull square roots in early |
| Signed decimals | (a) whole numbers only, signed decimals left to Algebra; (b) signed decimals in adding and subtracting; (c) signed decimals everywhere | **(b)**, by the user. Money below zero is the most adult context there is |
| Where signed decimals live | (a) inside `neg-add` and `neg-subtract`; (b) their own skill above them | **(b)**, my call. A student who adds −3 + 8 easily but loses track of −$42.50 + $60 shows the break at its own block, and the integer sign skills do not wait on Decimals |
| Entering a negative | (1) a "−" key typed first, like on paper; (2) a "+/−" toggle key; (3) negatives only as choices | **(1)**, my call. It matches how the student writes it. A toggle is a calculator habit these students may not have. (3) cannot measure the skill |
| Scientific notation entry | (1) standard form typed, scientific form picked from choices; (2) a new two-box entry for "a × 10ⁿ" | **(1)**, my call. No new input; the pick-from-choices items still catch the common errors (§10) |
| Delivery | one plan with a deploy checkpoint after Negatives, as in Stages 2 and 3 | **Negatives first, checkpoint, then Exponents and roots.** Scientific notation of small numbers needs negative exponents, so Negatives goes first |

## 7. Skill map

Ids are kebab-case. "Builds on" lists prerequisites; cross-strand ones in *italics*. Calculator off for all.

### 7.1 Negative numbers (strand id `negatives`, order 7, entry `['neg-add']`)

| id | Name | Builds on | Formats |
|---|---|---|---|
| `neg-meaning` | What a negative number means (below zero, owing, below sea level; read and place on a number line or thermometer) | *number-line* | visual, symbolic, word |
| `neg-compare` | Compare and order negative numbers (−7 < −2; colder, deeper, owes more) | neg-meaning, *compare-order* | visual, symbolic, word |
| `abs-value` | Absolute value and distance (\|−8\| = 8; how far apart −5° and 12° are) | neg-meaning | visual, symbolic, word |
| `neg-add` | Add with negative numbers (−3 + 8, −6 + (−4); a temperature rises, a balance goes below zero) | neg-meaning, *add-multidigit*, *sub-multidigit* | symbolic, word, spotMistake |
| `neg-subtract` | Subtract with negative numbers (5 − (−3), −2 − 7; the change from −4° to 9°) | neg-add | symbolic, word, spotMistake |
| `neg-dec-add-sub` | Add and subtract signed decimals and money (−$42.50 + $60.00, −1.5 − 2.25) | neg-subtract, *dec-add-sub* | symbolic, word, spotMistake |
| `neg-mul-div` | Multiply and divide with negative numbers (sign rules; −6 × 4, −36 ÷ −9; a loss shared equally) | neg-meaning, *mul-facts*, *div-facts* | symbolic, word, spotMistake |

Ranges (builder may tighten): integers with magnitude ≤ 99 in `neg-add` and `neg-subtract`; facts range (factors ≤ 12, quotients whole) in `neg-mul-div`; signed decimals with ≤ 2 places and magnitude < 1,000 in `neg-dec-add-sub`, money to the cent. Every operation item mixes signs: no item where every number and the answer are positive.

### 7.2 Exponents and roots (strand id `exponents`, order 8, entry `['exp-evaluate']`)

| id | Name | Builds on | Formats |
|---|---|---|---|
| `exp-meaning` | What a power means (3⁴ = 3 × 3 × 3 × 3, not 3 × 4; base and exponent) | *mul-facts* | visual (square or cube of tiles), symbolic, spotMistake |
| `exp-evaluate` | Work out powers (squares to 15², cubes to 5³ and 10³, powers of 2 to 2¹⁰, powers of 10 to 10⁶; area of a square room) | exp-meaning, *mul-multidigit* | symbolic, word, spotMistake |
| `sqrt` | Square roots (perfect squares to 225, plus 400, 900, 2,500, 10,000; "√50 is between 7 and 8") | exp-evaluate | visual (square of tiles), symbolic, word |
| `exp-order-of-ops` | Order of operations with powers (2 + 3² = 11, not 25; (2 + 3)² = 25) | exp-evaluate, *order-of-ops* | symbolic, word, spotMistake |
| `sci-notation` | Scientific notation (large: 4.5 × 10⁶ = 4,500,000; small: 3.2 × 10⁻⁴ = 0.00032; which is larger) | exp-evaluate, *dec-multiply*, *neg-meaning* | symbolic, word, spotMistake |

Scientific notation items: standard → scientific is multiple choice; scientific → standard is typed (number pad for large, decimal pad for small); comparing two numbers in scientific notation is multiple choice. Exponents 3–8 for large numbers (so every value stays ≤ 999,999,999, which `toWords` already reads), −1 to −5 for small, with the mantissa's places plus the exponent's size ≤ 6 (3.2 × 10⁻⁵ = 0.000032 is the smallest shape). Every answer stays a safe integer or a decimal with ≤ 6 places.

`exp-order-of-ops` keeps every step a non-negative whole number, as `order-of-ops` does today.

### 7.3 Engine and skill-graph impacts

- **Strand order** becomes 1 Number sense, 2 Whole-number ops, 3 Fractions, 4 Measurement, 5 Decimals, 6 Ratios and percent, 7 Negative numbers, 8 Exponents and roots. The interleave rule is unchanged.
- **Cross-strand edges.** Negatives depends on Number sense, Whole ops and Decimals. Exponents depends on Whole ops, Decimals and Negatives. Nothing in Stages 1–3 gains a Stage 4 prerequisite, so the strand graph stays acyclic and no Stage 1–3 skill changes zone. The existing acyclicity test is extended.
- **Gating** (2-R8, 2-R15, 3-S7, U-1210e) applies unchanged. For the pilot, Stages 1–3 are already resolved, so Negatives opens at once and Exponents opens at once except `sci-notation`, which waits for `neg-meaning`. For a fresh student, `neg-dec-add-sub` waits for `dec-add-sub`, and `sci-notation` waits for `dec-multiply` and `neg-meaning`.
- **One entry per strand.** Each strand is a single cluster: `neg-mul-div`, `neg-compare` and `abs-value` are reached by stepping down from `neg-add` or by the final sweep, as `dec-compare` and `dec-round` are today. The builder checks in the simulated runs that the sweep reaches them without waiting long, and adds an entry if it does not (ruling, recorded in the ledger).
- **Spot-checks.** `SPOT_CHECK_PRIORITY` gains `neg-meaning` (assumed below a mastered `neg-add`) and `exp-meaning` (3⁴ ≠ 12, assumed below a mastered `exp-evaluate`).
- **Simulated-student bounds.** The knows-everything run (181 questions at Stage 3) will grow by roughly 12 skills' worth. The plan measures before and after; if the ≤ 220 bound breaks, it is raised to the measured figure plus margin, and the figures go in the ledger. The "not yet" rate bound (≤ 2% of tested units, none on fewer than 2 misses) is unchanged.
- **Levels.** The per-strand level scale (parent §9.7) covers the two new strands the same way it covers Stage 3's.

## 8. Answers

### 8.1 Signed values (no new answer kind)

The existing answer kinds take a sign:
- `{ kind: 'number'; value }`: `value` may be negative.
- `{ kind: 'decimal'; units; places; negative?: true }` and `{ kind: 'money'; cents; negative?: true }`: a new optional `negative` flag. `units` and `cents` stay non-negative.

**Why a flag and not signed `units` (my call):** the shared `Dec` helpers (`dec`, `fromBig`, `decSub`) deliberately throw on negative results, and the Stage 3 classifier relies on that to skip candidates that are not defined (`classify.ts` `tryPush`). Widening `Dec` would change Stage 3 classification. Instead `Dec` stays non-negative, and a small signed layer (e.g. `SDec = { neg: boolean; d: Dec }` with add, subtract, compare and negate, exact on BigInt) lives in its own module for Stage 4 code. A guard test shows Stage 3 typed answers classify exactly as before. No Stage 1–3 record has the flag, so nothing stored changes.

**Parsing.** `normalizeNumber`, `parseMoney` and `parseDecimal` all change, and each takes a sign only when the item is `signed` (§8.2), so unsigned items parse exactly as today:
- A sign is accepted only as the first character. Both `-` (hyphen-minus) and `−` (U+2212) count.
- Money: "−$5" and "−5" yes; "$−5" no, because that is not how the prompts write money below zero. (`normalizeNumber` today strips a leading `$` before it reads the sign, so on signed items it must reject "$−5" too.)
- "−0", "−0.0" and "−$0.00" equal 0.
- A sign anywhere else, two signs, or "+" makes the input invalid (the Done button stays off, as for other junk).
- Percent answers never take a sign in this stage.

**Canonical `Response.given`.** On `signed` items only: today's canonical form with an ASCII hyphen-minus in front: `"-5"` (number), `"-1.25"` (decimal, no trailing zeros), `"-42.50"` (money keeps its two-place form, no `$`). A true minus sign is stored as `-`. Items without `signed` send exactly what they send today: the whole-number pad still sends the raw trimmed text. `answerText` for preview shows the true minus sign: "−5", "−$42.50".

### 8.2 The "−" key (student screen)

- The whole-number pad (`WholeNumberPad`, a free-text input with a key filter) and the shared `NumberPad` (key-driven) gain a "−" key when the item asks for it: a new optional `Item.signed?: true`. Every typed item in the Negatives strand sets it, and so does any other item whose answer could be negative. No item outside Negatives does in this stage.
- Pressing "−" when the entry is empty puts a minus sign first. Pressing it again when the entry is just "−" or starts with "−" removes the sign (my call: one key both adds and takes it away, so a mis-tap is easy to undo). It never inserts a sign mid-number. On the whole-number pad's text input, the filter lets a sign through only as the first character, and only on `signed` items.
- The sign shows before the money `$` ("−$42.50"), and the display reads "negative" to screen readers.
- Keyboard: the `-` key on a physical keyboard does the same as the on-screen key. Double-tap safety, focus handling and accessibility stay as they are today (Stage 2 Task 13, Stage 3 Task 8). Items without `signed` look and behave exactly as before; the existing pad tests stay green unchanged.
- `maxPlaces` stays fixed per kind (3 for decimals, 2 for money), except **scientific notation small-number items, which use 6** (fixed for the skill, not taken from the answer, so it still does not hint at the answer's length). `NumberPad`'s `maxPlaces: 2 | 3` type widens to include 6. Large scientific-notation answers (up to 9 digits) are typed on the whole-number pad, so `NumberPad`'s 6-digit whole-part limit is unchanged.

### 8.3 Powers and roots on screen

Prompts, choices and worked lines may contain powers ("3⁴", "10⁻⁴"), roots ("√49") and absolute-value bars ("|−8|"). They render as real superscripts that stay readable at every text size, in the dyslexia-friendly font and in high contrast. The builder chooses the text encoding (Unicode superscript characters or a markup `MathText` renders), checking that the bundled dyslexia font has the glyphs or falls back cleanly. Every power, root and sign must reach the student the same way on screen and aloud.

### 8.4 Read aloud

`speakMath` gains:
- negatives: "−5" → "negative five"; "−$42.50" → "negative forty-two dollars and fifty cents"; "−5°" → "negative five degrees". A "−" is a sign (read "negative") at the start of an expression, after an operator, after "(" or after a word; otherwise it is the subtraction operator (read "minus"). "5 − (−3)" → "five minus negative three". A test covers every Stage 1–3 template's `speak` output, unchanged except where intended.
- powers: "3²" → "three squared", "5³" → "five cubed", "2⁵" → "two to the fifth power", "10⁻⁴" → "ten to the negative fourth power"; "4.5 × 10⁶" → "four point five times ten to the sixth power".
- roots: "√49" → "the square root of forty-nine".
- absolute value: "|−8|" → "the absolute value of negative eight".

Items whose question is "what does this mean" (e.g. `exp-meaning` "Which means 3⁴?") use a hand-written `speak` that does not read the answer.

### 8.5 Pictures (`VisualSpec`)

- `numberLine` (existing): when `min < 0 < max`, zero is labelled too, and negative labels use the true minus sign. Existing lines (min ≥ 0) are unchanged.
- `thermometer` (new): a vertical scale in °F or °C with `min`, `max`, a labelled step, and a level. Readable in high contrast; `aria-label` does not give the reading (2-R19).
- Squares and cubes of tiles for `exp-meaning` and `sqrt`: the builder reuses `array` (rows = cols) or adds a `tileSquare` kind, with an `aria-label` that does not give the answer.

All SVG with `currentColor`, as today.

## 9. Mastery model

No change. Mastered, not yet (U-1210c: ≥ 2 misses), not sure yet and assumed work exactly as now.

## 10. Error types

One new `ErrorType`: **`sign`**, label "Sign error": the answer has the right size and the wrong sign. It is added to `ErrorType`, `ERROR_TYPES`, `ERROR_LABEL` and the typed-answer classifier, as `add-ged-questions` lists. Existing backups contain no `sign` value, so this is additive.

Meanings by skill:

- `sign`: **only** "right size, wrong sign": the typed value is the exact negation of the answer, and the answer is not 0. −3 − 5 → 8; −6 × 4 → 24; −36 ÷ −9 → −4; |−8| → −8; −$42.50 + $60 → −17.50. A compound slip (−7 × 8 → 54: wrong sign and a wrong fact) is not `sign`. It takes the item's own tagged wrong if it matches one, else `fact` when its size is a one-off fact slip, else `unknown` (my call: the teacher reads `sign` as a clean signal).
- `concept`: the magnitudes combined the wrong way (−3 + 8 → −11 or 11: added instead of finding the difference); 5 − (−3) → 2 (the double negative ignored); 3⁴ → 12 (base × exponent); 3⁴ → 64 (base and exponent swapped); √49 → 24.5 (halved); 3.2 × 10⁻⁴ read as 32,000 (the exponent's sign ignored; a scientific-notation distractor tagged on the item, not the generic `sign` rule); exponent applied before or after the wrong step in `exp-order-of-ops` ((2 + 3)² → 13, 2 + 3² → 25).
- `wholeNumberThinking`: comparing negatives by their digits ("−7 > −2 because 7 > 2"); ordering −10, −3, 2 as −3, −10, 2.
- `placeValue`: scientific notation with the wrong number of zeros or the point moved the wrong number of places (4.5 × 10⁶ → 450,000 or 45,000,000); 10⁴ → 1,000.
- `fact`: right method and sign, a times-table fact wrong (−7 × 8 → −54).
- `regrouping`, `lostTrack`, `unknown` as today.

The classifier gains a signed branch that compares the typed value with the item's operands (`Item` gains an optional `signedOperands?: { a: Dec; b: Dec; op: Op }` beside `decOperands`, or the builder reuses `decOperands` with signed units, whichever is cleaner) and an exponent branch. Order: the item's own tagged wrongs first (as 3-S8), then `sign` (exact negation of the answer, answer ≠ 0), then the generic rules. Every tagged distractor, typed as text, must classify to its own tag (property test, as in Stages 2–3).

## 11. Compatibility

- `StrandId`, `ErrorType` and `VisualSpec` gain members; `Item` gains optional `signed` and operand fields. A `number` answer's value may be negative; `decimal` and `money` answers gain an optional `negative` flag. Stage 1–3 records contain none of the new values.
- Import validation accepts the new skill ids (automatic via `SKILLS`), the `sign` error type and negative values in those three answer kinds. If any validator today rejects negative values or unknown error types, it is widened.
- **Stage 3 fixture (new):** before any source change, a generator like Stage 3's `makeStage2Fixture.gen.test.ts` runs on master `6b44bc0`. A simulated student covering all six strands writes `tests/fixtures/stage3-backup.json` with `expectedStatuses` and `expectedBaselinePct`. It includes a mastered decimal skill, a not-yet ratio or percent skill, a typed decimal answer, a typed percent answer, a `skillBaselineAt` record and a pending item. It is committed alone and never regenerated.
- Stage 1, 2 and 3 fixtures: each imports with identical statuses and baseline figures.
- A pending Stage 1–3 item across the upgrade is shown as-is.
- Determinism: new templates use the seeded `Rng`; the existing determinism test is extended to the new strands.

## 12. Testing (as in Stage 3, plus)

- Answer-key property tests over ≥ 500 seeds for every template × choice count 2–4, including that every distractor is wrong and distinct.
- Every operation item in Negatives has at least one negative number in the question or the answer.
- Parsing: "-5", "−5", "−0", "−$42.50", "-42.5" on money, "$−5" rejected, "5−", "−−5", "+5" rejected; signed decimals graded exactly (−0.1 + −0.2 = −0.3).
- Signed decimal helpers checked against BigInt by a property test.
- The pad: "−" shows on every typed Negatives item, including those with a positive answer; never on items without `signed`; adds and removes the sign; physical `-` key works; existing pad tests unchanged.
- speakMath: the sign/minus rule (§8.4) on a table of cases; every Stage 1–3 template's `speak` output unchanged over many seeds; no `speak` text contains "−", "^", "√", "|", superscript characters, or a "-" other than the hyphen inside number words ("forty-two").
- Classifier: `sign` for exact negation; each tag in §10 on hand-built items; every tagged distractor classifies to its own tag.
- Gating: no `neg-dec-add-sub` item before `dec-add-sub` is resolved; no `sci-notation` item before `dec-multiply` and `neg-meaning` are resolved.
- Spot-checks: a knows-everything run spot-checks `neg-meaning` and `exp-meaning` when they are assumed.
- Simulated students: knows-everything and 20-seed runs measured before and after each strand; figures in the ledger.
- Contrast test covers the two new strand colours automatically.
- Playwright: answer a negative whole-number item and a negative money item with the "−" key; a positive answer on a Negatives item (key shown, not used); a scientific-notation item; money and decimal items outside Negatives unchanged; reload mid-question → same item; offline still passes.

## 13. Calls I made (to confirm)

- Skill list, prerequisites and entries in §7 (12 skills), colours left to the builder (must pass 4.5:1 solid and faded, normal and high contrast, and be distinct from the six in use).
- Signed decimals as their own skill, `neg-dec-add-sub` (§6).
- A "−" key typed first, which also removes the sign; shown on every typed Negatives item (§8.2).
- Scientific notation without a new input (§6); 6 places on the pad for its small-number items.
- One new error type, `sign` (§10).
- Spot-checks for `neg-meaning` and `exp-meaning`.
- Calculator off everywhere.
- "−$5", not "$−5".
- A `negative` flag on decimal and money answers plus a separate signed-decimal layer, so the shared `Dec` stays non-negative (§8.1).
- `sign` means only an exact negation; compound slips fall to other tags (§10).
- Signed parsing and the canonical `-` text apply only to `signed` items; unsigned items are unchanged (§8.1).
- Scientific notation ranges: exponents 3–8 and −1 to −5, ≤ 6 decimal places (§7.2).
- Raise the knows-everything bound to the measured figure if needed.

## 14. Left to the builder

Template wording and contexts (adult, ≤ 40 words); distractor sets; exact number ranges within §7; the superscript encoding (§8.3); thermometer styling; whether tile squares reuse `array`; strand colours; how the classifier reads signed operands.
