# Stage 2 — Fractions and Measurement — Design

Date: 2026-12-09
Status: built
Superseded parts: see docs/superpowers/current-design.md
Parent design: `docs/superpowers/specs/2026-12-08-ged-math-diagnostic-design.md` (everything there still holds unless changed here)

## 1. Intent and why

Stage 1 (core app, Number sense, Whole-number operations) is live and about to be piloted by one teacher and one adult GED student for about a week. Stage 2 extends the diagnostic upward into **Fractions** and everyday **Measurement** (time, money, units, reading instruments), so the teacher can find where a student's struggles start beyond whole numbers, in the same calm, adult-context style.

**Change from the parent design's staging (decided by the user, 2026-12-09):** Stage 2 is Fractions + Measurement, not Fractions + Decimals + Ratios. Decimals, Ratios and percent move to Stage 3 with the rest. Money stays inside Measurement, with dollars-and-cents handled by its own skills; when the Decimals strand arrives, the money skills gain it as a prerequisite.

## 2. Goals

1. Two new strands, data-driven like Stage 1: Fractions (`#1D9E75`) and Measurement (`#D85A30`).
2. Every measurable skill has templates in ≥ 3 formats, adult contexts, diagnostic distractors, and automated answer-key tests.
3. New answer inputs where multiple choice would hide the skill: fraction entry, money entry, time entry.
4. Fraction answers are graded by **value**; an equal but unsimplified answer is **correct, but noted** (see §6).
5. Two new error types so the teacher sees *how* fraction and measurement work fails.
6. Fractions is finished and deployable on its own halfway through the plan (checkpoint), before Measurement starts.

## 3. Non-goals

- Decimals, Ratios and percent, and the other Stage 3 strands.
- Size ladders for these strands (no skill here gets worse with digit count in the way multi-digit operations do).
- Calculator use: off for every Stage 2 skill (each tests the arithmetic itself).
- Changing the BKT model, mastery rule, session rules, or teacher-mode screens beyond what new strands and answer kinds require.

## 4. Anti-goals

- **Breaking the pilot.** A real student's Stage 1 data (in IndexedDB, and any exported backup) must load and behave the same for Stage 1 skills after the upgrade. A question pending when the app updates is still shown with the same numbers.
- **Losing determinism.** The same state and seed must still give the same item.
- **Breaking atomic `Repo.commitAnswer`** (response + pending update in one transaction).
- **Childish or school-flavoured contexts.** Pizza-slice-for-kids fractions are out; recipes, shifts, pay, lumber, fabric, gas, medicine doses (non-clinical), bus times are in.
- **Marking a right answer wrong** because of its form: 2/4 for 1/2 (outside Simplify), 1 1/2 vs 3/2, "$5" vs "$5.00", "2:05" vs "2:5".

## 5. Constraints

- Everything in the parent design §5 and the Stage 1 global constraints.
- Export/import: Stage 1 backups (schema 1) import into the Stage 2 app unchanged. Stage 2 keeps `schema: 1` because every change is additive (new optional fields, new union members, new skill ids). A Stage 2 backup opened in a Stage 1 app is refused as "not a backup" (unknown skill ids) — acceptable, since devices auto-update.
- The user's PowerShell blocks `npx.ps1`: commands in the plan use `npx.cmd` or Bash.

## 6. Approaches (decided)

| Approach | Trade-off | Decision |
|---|---|---|
| **1. New answer kinds** `fraction`, `money`, `time` beside the existing ones, each with its own checker and input component; a new optional `Response.note` | More UI, but grades by value and can tell whole-number thinking from a typo; old data untouched because the kinds and field are new | **Chosen** |
| 2. Squeeze into existing kinds (fractions as exact strings, time/money as multiple choice) | Least UI; cannot accept 2/4 for 1/2, so breaks "correct, but noted" | Rejected |
| 3. General typed-expression box with a math parser | Flexible; heavy for students with fine-motor or reading needs, harder to trust answer keys | Rejected |

Delivery: one plan, **Fractions first with a deploy checkpoint**, then Measurement (which depends on Fractions for rulers and gauges).

## 7. Skill map

Ids are kebab-case. "Builds on" lists prerequisites; cross-strand ones in *italics*.

### 7.1 Fractions (strand order 3, entry `frac-equivalent`)

| id | Name | Builds on | Formats |
|---|---|---|---|
| `frac-meaning` | What a fraction means | *compare-order*, *div-facts* | visual (shaded bar/circle → pick or enter fraction; point on a number line), symbolic, word |
| `frac-of-amount` | Fraction of an amount ("⅓ of 24 hours") | frac-meaning, *div-facts*, *mul-facts* | visual, symbolic, word |
| `frac-equivalent` | Equivalent fractions | frac-meaning, *mul-facts* | visual, symbolic (missing numerator/denominator), word |
| `frac-simplify` | Simplify fractions | frac-equivalent, *div-facts* | symbolic, word, spotMistake |
| `frac-compare` | Compare fractions | frac-equivalent | visual, symbolic, word |
| `frac-add-sub-like` | Add/subtract, same denominator | frac-meaning, *add-facts*, *sub-facts* | visual, symbolic, word |
| `frac-mixed-improper` | Mixed numbers ↔ improper fractions | frac-meaning, *mul-facts*, *div-facts* | visual, symbolic, word |
| `frac-add-sub-unlike` | Add/subtract, different denominators | frac-add-sub-like, frac-equivalent | symbolic, word, spotMistake |
| `frac-add-sub-mixed` | Add/subtract mixed numbers (incl. regrouping a whole) | frac-add-sub-unlike, frac-mixed-improper | symbolic, word, spotMistake |
| `frac-multiply` | Multiply fractions (incl. by a whole number) | frac-simplify, *mul-facts* | visual, symbolic, word |
| `frac-divide` | Divide fractions ("how many ¾-cup servings in 6 cups") | frac-multiply | symbolic, word, spotMistake |

### 7.2 Measurement (strand order 4, entry `time-elapsed`)

| id | Name | Builds on | Formats |
|---|---|---|---|
| `time-read` | Tell time (analog and digital) | *number-line* | visual (analog clock → enter time), symbolic (digital ↔ words "quarter to 4"), word |
| `time-elapsed` | Elapsed time | time-read, *add-multidigit*, *sub-multidigit* | visual (two clocks), symbolic, word (shift length, bus/train) |
| `money-count` | Count money | *add-multidigit*, *place-value* | visual (bills and coins → enter total), symbolic, word |
| `money-change` | Make change | money-count, *sub-across-zeros* | visual, word, spotMistake |
| `units-choose` | Pick a sensible unit | *compare-order* | visual, symbolic, word (all multiple choice) |
| `units-customary` | Customary conversions (in/ft/yd, oz/lb, cup/pt/qt/gal, min/hr/day) | units-choose, *mul-facts*, *div-facts* | symbolic, word, spotMistake |
| `units-metric` | Metric conversions (mm/cm/m/km, g/kg, mL/L; ×/÷ 10, 100, 1000) | units-choose, *place-value* | symbolic, word, spotMistake |
| `read-ruler` | Read a ruler (inches to ⅛, cm/mm) | frac-meaning, frac-simplify, *number-line* | visual, word, spotMistake |
| `read-scale-gauge` | Read scales and gauges (kitchen scale, thermometer, gas gauge, measuring cup) | frac-meaning, *number-line* | visual, word, symbolic |

Calculator: off for all 20 skills. Teacher checks: none new.

### 7.3 Engine impacts

- **Strand order** becomes 1 Number sense, 2 Whole-number ops, 3 Fractions, 4 Measurement; interleave stays (switch after 4 in a row when another strand has open work).
- **Per-skill gating (my call, after builder review):** a skill is not served in the diagnostic until every prerequisite it has **in another strand** is resolved (mastered, not yet, capped not-sure, or assumed). "Resolved" includes not yet, so weak whole-number results never block a strand; they only make it wait until they're known. A strand is "open" when it has a servable unit. Without this, a brand-new student would get fraction questions before their multiplication and division facts were checked. For the pilot student, Stage 1 is already resolved, so the new strands open immediately.
- **Several entry points (my call, after builder review):** `Strand.entrySkillId` becomes `entrySkillIds: string[]`, walked in order. Fractions: `['frac-equivalent']`. Measurement: `['time-elapsed', 'money-change', 'units-customary', 'read-scale-gauge']`: one per cluster (time, money, units, instruments), so each everyday area is probed even for a student weak at whole numbers. With one entry, the walk from `time-elapsed` reaches only `time-read`, and the final sweep skips skills with non-mastered cross-strand prerequisites, so money and rulers would silently stay untested. From each entry the existing walk applies: up when mastered, down when not. Stage 1 strands keep a one-element list.
- **Spot-check priority** gains `frac-equivalent` and `money-change` after the Stage 1 ones (most-missed basics).
- **Struggle boundary, levels, zones:** generalise the hard-coded `{numberSense, wholeOps}` record to all strands.

## 8. Answers

### 8.1 New answer kinds

- `{ kind: 'fraction'; whole: number; num: number; den: number; mustSimplify?: boolean; form?: 'mixed' | 'improper' }`
  - Correct when the given value equals the answer's value (cross-multiplication on integers, no floats).
  - `mustSimplify` (Simplify items only): unsimplified is wrong (error `concept`).
  - `form` (Mixed ↔ improper items only): the asked form is required; the other form of the same value is wrong (`concept`).
  - Otherwise an equal value that is not in lowest terms, or improper where mixed would be usual, is **correct** with `Response.note = 'unsimplified'`.
- `{ kind: 'money'; cents: number }` — accepts `5`, `5.00`, `$5`, `5.0`, `.75`, `0.75`; rejects 3+ decimal places. `5.5` = $5.50.
- `{ kind: 'time'; hours: number; minutes: number; mode: 'clock' | 'duration' }` — `clock`: 1–12 hours, minutes 0–59, no am/pm (context makes it unambiguous; questions never hinge on am/pm). `duration`: hours ≥ 0, minutes 0–59; "1 h 90 min" is wrong (`unitConversion`).
- **No decimal answers in Stage 2 (my call, after builder review).** Every non-money answer is a whole number, a fraction or mixed number, a time, or a choice. Metric items stay in whole numbers (3 km = 3,000 m; 4,000 mL = 4 L; never 2.5 m). Customary and gauge readings that fall between whole units use fractions (1½ ft, 2¼ cups); thermometers and scales in grams read to whole units. Money uses the money pad. Decimals arrive with their strand in Stage 3.
- Given strings are stored in `Response.given` in a canonical text form: `"1 3/4"`, `"3/4"`, `"12.50"`, `"2:45"`, `"1h 30m"`.

### 8.2 Inputs (student screen)

- **Fraction pad:** an optional whole-number box and a numerator box over a denominator box, filled from the same big on-screen digit keys; a "Next box" key moves between boxes; tapping a box selects it. Mixed-number box shown only for items whose answer may be mixed.
- **Money pad:** the number pad with a `.` key and a fixed `$` in front.
- **Time entry:** clock mode `__ : __`; duration mode `__ hours __ minutes`.
- Units: existing multiple choice.
- Same rules as Stage 1: one response per tap (double-tap safe), inputs disabled on submit, read-aloud text for every item.

### 8.3 New pictures (`VisualSpec` kinds)

`fractionBar`, `fractionCircle` (shaded parts), `fractionLine` (number line 0–1 or 0–2 with tick marks in equal parts and an arrow), `clock` (analog, hour + minute hands), `ruler` (inches with ⅛ ticks or cm with mm ticks, an arrow or object edge), `gauge` (dial: thermometer, scale, gas gauge with labelled ticks and a needle), `measuringCup` (fill level with fractional marks), `money` (bills and coins as labelled shapes). All SVG, readable in high-contrast mode, with an `aria-label` that does not give away the answer.

## 9. Error types

Add to `ErrorType`:
- `wholeNumberThinking` — treats numerator and denominator as separate whole numbers: adds denominators (1/2 + 1/3 = 2/5), "⅛ > ¼ because 8 > 4", multiplies only numerators, inverts the wrong fraction when dividing.
- `unitConversion` — wrong factor (100 min in an hour, 10 in in a foot), multiplies instead of divides, minutes ≥ 60 left unconverted.

Existing types reused: `fact` (a times-table slip while finding a common denominator), `concept` (wrong operation; wrong form when the form was asked), `placeValue` (money decimal misplaced: $1.5 for $0.15; metric off by a power of ten), `lostTrack`, `unknown`.

Teacher labels: "Whole-number thinking" and "Unit conversion". Skill detail also shows "Answers not simplified: N" for fraction skills (count of `note === 'unsimplified'`), separate from errors.

## 9a. Start-of-year baseline per skill (decided by the user, 2026-12-09)

Today the profile holds one `baselineAt`, set once when the whole diagnostic first completes; skill detail's "start of year" figure judges each skill on answers up to that time. The pilot student will have finished Stage 1 before Stage 2 ships, so every new skill would show no baseline.

- New optional profile field `skillBaselineAt?: Record<string, number>`: skill id → the time (the answering response's `at`) when that skill **first became resolved in the diagnostic** (every unit of a ladder skill resolved, or the plain skill's unit resolved). Set once per skill, in the same profile write as the answer (`Repo.commitAnswer`), so it is atomic.
- Skill detail's start-of-year figure for a skill = its answers up to `skillBaselineAt[id]`, judged at that time. If the skill has no entry, fall back to the global `baselineAt` exactly as today. Stage 1 skills of the pilot student therefore show the same figures as before.
- `baselineAt` keeps its meaning (first time the whole diagnostic completed) and is still set by `withBaseline`.
- Import validation accepts the field missing (Stage 1 backups) or a record of known skill ids to finite numbers.

## 10. Compatibility

- `Response.note` is optional; `Answer` and `VisualSpec` gain union members; `ErrorType`, `StrandId` widen. Stage 1 records contain none of the new values, so they validate and analyse exactly as before.
- Import validation: `validItem` already accepts any answer object; it must also accept the new skill ids (automatic via `SKILLS`) and optional `note`. A Stage 1 export fixture (generated from the current master build and committed as a test fixture) must import into the Stage 2 app and give identical Stage 1 statuses.
- Pending question across the upgrade: a pending Stage 1 item is shown as-is; the engine is not asked for a new one.
- Determinism: new templates use the same seeded `Rng`; `nextItem(state, seed)` stays pure. Adding strands changes *which* item comes next for a given state (strand order and gating), which is expected across versions; within a version, same state + seed = same item (existing test extended to the new strands).

## 11. Testing (as in Stage 1, plus)

- Answer-key property tests over ≥ 500 seeds for every template, including value-equality for fractions and that every distractor is wrong.
- Distractor error tags: each fraction/measurement distractor's tag is checked against the classifier on the equivalent typed answer.
- Simulated-student engine tests: a student who knows whole numbers but not unlike denominators is placed at `frac-add-sub-unlike`; for a fresh student, no item is served before its skill's other-strand prerequisites are resolved (e.g. no `frac-equivalent` before `mul-facts`, no `frac-meaning` before `div-facts` and `compare-order`).
- Stage 1 backup fixture round-trip test (§10).
- Contrast test for the two new strand colours in normal and high-contrast modes.
- Playwright: answer a fraction item via the fraction pad, a money item, and a time item; reload mid-question → same item.

## 12. Calls I made (to confirm)

- Skill list and prerequisites in §7 (20 skills).
- Strand entry points: `frac-equivalent`; Measurement one per cluster (§7.3).
- Per-skill gating on cross-strand prerequisites (§7.3).
- No decimal answers in Stage 2 (§8.1).
- No am/pm in clock answers.
- Calculator off everywhere in Stage 2.
- Spot-check additions: `frac-equivalent`, `money-change`.
- Unsimplified count shown in skill detail, not counted as an error.

## 13. Left to the builder

Template wording and story contexts (within the adult-context rules and ≤ 40-word prompts); distractor sets per template; visual styling inside the block style; exact canonical `given` strings; component structure for the new inputs.
