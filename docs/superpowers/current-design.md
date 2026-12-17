# Math check-in — current design

What is true now, in one place. The dated specs in `specs/` hold the reasoning; where they disagree with this page, this page is newer.
Ids like 2-R15 point to `decisions.md`. As of 2026-12-16: Stages 1–4 live (Stage 4 merged to master and deployed 2026-12-11). Stage 5 (Geometry, Data and statistics) built on `plan/stage5-geometry-and-data`, not merged or deployed; what this page says about Stage 5 holds on that branch.

## What it is

An offline math diagnostic for unschooled 18–21-year-old special-ed students preparing for the GED. Each student uses it alone on their own Chromebook, over several short sessions. The teacher reads the profile to see what the student can do and where each strand starts to break. (Parent spec §1–§5.)

## Rules that never bend

- Fully offline after install. No student data leaves the device except a teacher export. No analytics.
- One student per device (U-1208a). Teacher mode behind a 4-digit PIN; the PIN is casual protection, data is not encrypted at rest.
- The student screen never shows right/wrong, timers, percentages, confidence, "not yet" lists or grade levels.
- "I don't know this yet" is strong non-mastery evidence and is never shown as wrong.
- Adult contexts only; prompts of 40 words or fewer; sentence case; no exclamation marks.
- Backups stay `schema: 1`; changes are additive. The Stage 1, 2, 3 and 4 fixtures are never regenerated, and each imports with identical statuses.
- `nextItem(state, seed)` is pure. One `Repo.commitAnswer` call writes every change an answer causes (1-R24).

## Strands

| Order | Strand | Skills | Status | Spec |
|---|---|---|---|---|
| 1 | Number sense | 6 (read-numbers is a teacher check, 1-R1) | live | parent §7 |
| 2 | Whole-number operations | facts, multi-digit with size ladders, long division, order of operations | live | parent §7 |
| 3 | Fractions | 11 | live | Stage 2 §7.1 |
| 4 | Measurement | 9 | live | Stage 2 §7.2 |
| 5 | Decimals | 7 | live (Stage 3) | Stage 3 §7.1 |
| 6 | Ratios and percent | 9 | live (Stage 3) | Stage 3 §7.2 |
| 7 | Negative numbers | 7 | live (Stage 4) | Stage 4 §7.1 |
| 8 | Exponents and roots | 5 | live (Stage 4) | Stage 4 §7.2 |
| 9 | Geometry | 9: perimeter, rectangle area, triangle and parallelogram area, combined shapes, circumference, circle area, volume of a box, use the formula sheet, Pythagorean theorem | built (Stage 5), not deployed | Stage 5 §7.2 |
| 10 | Data and statistics | 8: read a table, bar graph, line graph, pie chart; mode and range; median; mean; probability of one event | built (Stage 5), not deployed | Stage 5 §7.1 |
| — | Algebra | — | Stage 6 (named in Stage 5 §1; not designed) | parent §7 |

The staging in parent spec §10b is superseded (U-1209a, U-1210a; Stage 4 scope chosen by the user 2026-12-10, Stage 4 §1; Stage 5 scope chosen 2026-12-11, Stage 5 §1). Calculator off for every Stage 4 skill; no size ladders in any stage after Stage 1. Geometry and Data have no prerequisites on each other; nothing in Stages 1–4 has a Stage 5 prerequisite.

## Mastery model

Values live in `src/domain/model/config.ts`.

- Update: Bayesian Knowledge Tracing. Prior 0.30 (+0.25 when assumed), slip 0.08, typed guess 0.02, choice guess 1/n capped at 0.5 (1-R6), evidence half-life 120 days.
- **Mastered:** p ≥ 0.90 AND ≥ 4 questions AND ≥ 2 formats of correct answers. Once mastered, later answers never demote it (1-R16); a failed recheck sets "slipped — review".
- **Not yet:** p ≤ 0.25 AND ≥ 3 questions AND ≥ 2 misses (U-1210c, Stage 3 §9).
- **Not sure yet:** anything else, including a skill that hits the 8-question cap.
- **Assumed, not checked:** below a mastered skill and never asked. Never shown as mastered. Exception (U-1216a, 5-F10): a calculator-on skill does not make a prerequisite assumed when the calculator has a key for it (`Skill.calculatorKey`, set only on `sqrt`): a mastered `pythagorean` does not make `sqrt` assumed, so `sqrt` is asked itself. A skill reached below by another path is still assumed.
- Size ladders: whole-number multi-digit skills only. Decimals have none (Stage 3 §3, narrowing parent §7.1).
- Fact fluency: per fact, 3 seconds × the student's multiplier (1-R20).

## How the next question is chosen

- Each strand has one or more entry skills, walked in order. Fractions: `frac-equivalent`. Measurement: `time-elapsed`, `money-change`, `units-customary`, `read-scale-gauge`. Decimals: `dec-add-sub`. Ratios and percent: `proportion`, `pct-of-number`. Negative numbers: `neg-add` only (4-T2). Exponents and roots: `exp-evaluate` only (4-T6). Geometry: `area-triangle`, `circle-area`, `pythagorean`. Data and statistics: `read-bar-graph`, `median` (`probability` is not an entry, 5-D18). Stage 1 entries are in the skill map data.
- Mastered → move up. Not yet → step down to prerequisites. A final sweep picks up skills the walk could not reach.
- **No walking past a not-yet** (U-1216b, 5-F12): in every strand, neither the walk nor the sweep asks a skill while a same-strand prerequisite it builds on ended not yet, even when another of its prerequisites is mastered. So `formula-sheet` is not asked while `circle-area` is not yet. This also changes Stage 1–4 question order for a student with a not-yet prerequisite (the skill above it goes untested); the user's sign-off on that is open. Such a skill shows on the teacher side as Not yet, and the strand still finishes.
- **Gating:** a skill is not served until its other-strand prerequisites are resolved (mastered, not yet, capped, or assumed). A prerequisite also counts when its strand is finished (2-R8, 2-R15). A skill also waits for the cross-strand prerequisites of every same-strand skill below it (3-S7). The sweep defers same-strand prerequisites of a gated entry (U-1210e).
- Interleave: switch strand after 4 questions in a row when another strand has open work.
- **Spot-checks** go only to assumed skills: `sub-across-zeros`, `place-value`, `add-multidigit`, `frac-meaning`, `money-count`, `dec-meaning`, `pct-convert`, `neg-meaning`, `exp-meaning`, `perimeter` and `median` (Stage 3 §7.4, Stage 4 §7.3, Stage 5 §7.3; the list is `SPOT_CHECK_PRIORITY` in `engine/engine.ts`). `perimeter` is checked when it is assumed below a mastered `area-rect`. `median` is a Data entry, so a fresh run usually asks it directly; it is spot-checked only when it is assumed below a mastered `mean`. A missed spot-check reopens the skill (1-R17).
- Session: 20 minutes or 25 questions, whichever comes first. A pending question survives reloads and app updates unchanged.

## Answers

| Kind | Entry | Grading |
|---|---|---|
| number / digits | whole-number pad | commas, spaces, one `$`, one trailing period ignored; leading zeros count on number-writing items (1-R31) |
| choice | big buttons; 2–4 choices by setting | spot-the-mistake: every worked line is a choice (U-1209c); `frac-compare` has at most 3 (2-R3) |
| fraction | fraction pad; whole box always shown except for improper form (2-R13) | by value; unsimplified is correct with a note, except Simplify and form items (2-R5) |
| money | shared number pad, `$` in front, 2 places | to the cent |
| time | hour and minute boxes; no am/pm | minutes 60–99 accepted and graded wrong (2-R18) |
| decimal / percent | shared number pad, 3 places / `%` after, 2 places | exact value on scaled integers, never floats (Stage 3 §8) |
| signed (any Negatives item: number, decimal or money) | the same pads plus a "−" key, shown on every Negatives item, even when the answer is positive; never outside Negatives. "−" pressed again removes the sign; a physical `-` does the same | exact, on BigInt (`signedDec.ts`). Accepts `-5`, `−5`, `−0`, `-$42.50`; refuses `$−5`, `5−`, `−−5`, `+5`. Stored as ASCII `"-5"`, `"-42.50"`; shown with the true minus "−". Items without `signed` grade exactly as before |
| scientific notation | whole-number pad for large numbers; decimal pad with 6 places for small ones (`padPlaces`) | exact value |
| rounded (Stage 5: π and non-whole √) | the shared number pad; the prompt asks "Round to the nearest tenth" or "… whole number" | the exact value rounded half-up, worked on BigInt. With π, the π-key rounding and the π = 3.14 rounding are both accepted (`alsoAccept`, 5-G7); a √ item has one key. An unrounded correct value, or one rounded a place too far, is refused and tagged `unknown` (5-G5, 5-G23). Choices are written with the places asked (5-G29) |

Units: the prompt names the unit ("How many square feet…"); the student types only the number. Geometry and Data answers that need no rounding are exact (perimeter, rectangle and triangle area, box volume, whole Pythagorean triples, everything in Data).

**Calculator:** on for exactly `pct-applications`, `pct-change` (Stage 3 §7.2), `mean`, `area-composite`, `circumference`, `circle-area`, `volume-box`, `formula-sheet` and `pythagorean` (Stage 5 §8.3); off everywhere else. It has √, x² and π keys (√ and x² act at once on the shown number; √ of a negative shows "Can't take the root of a negative"; 12-character display, 5-G6). It opens as a panel fixed over the bottom of the screen and shares one dock with the formula sheet: with both open they sit side by side, sheet on the left, calculator on the right, meeting with no gap (U-1216d). Its display sits beside the keys (5 columns × 4 rows, with Clear, √, x² and π in the right-hand column); keys keep a 1.2rem height floor and the calculator body scrolls on a short screen. Opening it never moves the question.

**Formula sheet:** a "Formula sheet" button beside Calculator on Geometry items only. The panel shows the official GED sheet's full geometry part as printed: area (square, rectangle, parallelogram, triangle, trapezoid, circle), perimeter (square, rectangle, triangle), circumference with π ≈ 3.14, surface area and volume (rectangular prism, right prism, cylinder, pyramid, cone, sphere, with the p and B note) and the Pythagorean theorem (5-F5, U-1212a; source and date in `src/domain/formulaSheet.ts`). Each line has its own read-aloud button. It does not move the question (5-G31), has a Close button and closes with Escape (one Escape closes one panel, 5-G9). Opening it is not recorded and does not affect grading. Because the basic formulas are on it, Geometry items test choosing and applying a formula, not recalling one; prompts never print the formula.

Powers, roots and absolute values ("3⁴", "10⁻⁴", "√49", "|−8|") are drawn as real superscripts with normal digits in prompts, choices and worked lines, and read in words ("three to the fourth power", "negative five", "five minus negative three").

Choice items (Stage 4 and 5): a cue battery (4-T7, 4-T8) checks every Stage 4 choice template at 2, 3 and 4 choices; no single-rule guess (rank, middle, odd one out, cluster, round number, perfect square or cube, the key's sign given the prompt's shape) beats chance by more than 15 points. Where no fair choice set exists the item is typed instead, so many Stage 4 items are typed by design: about 23 templates are always typed (the `ALWAYS_TYPED` list in `tests/domain/items/cueBatteryStage4.test.ts`), every Exponents word item is typed at 4 choices, and ± choice items show the key, its opposite and the concept slip. Stage 5 keeps its own Geometry and Data batteries, adding picture rules (tallest or largest, shortest or smallest, first or last, a value printed on the picture), answer-form rules and fraction-denominator rules; every judged group holds at least 150 items (5-D15). Every `pythagorean` item is typed (5-G27). Perimeter rectangle, fence, baseboard and trim items asked at 3 or 4 choices are typed rather than shown with 2 (U-1216c, 5-F11).

## Error types

`fact`, `regrouping`, `placeValue`, `lostTrack`, `concept`, `wholeNumberThinking`, `unitConversion`, `sign`, `unknown`. Stage 3 added none. Stage 4 adds **`sign`** ("Sign error"): only the exact negation of a non-zero answer (−3 − 5 typed 8). A compound slip (wrong sign and a wrong fact) is not `sign`: its own tagged wrong, else `fact`, else `unknown` (4-T4). Stage 5 adds **`formula`** ("Wrong formula or measure": the arithmetic is right for a different formula or measure, such as perimeter for area, the radius for the diameter, the ½ dropped, a² + b² without the root, the median for the mean) and **`misread`** ("Misread the picture or table": the wrong bar, row, point or side, gridlines counted as units). In Geometry, `misread` is only given on items with a picture. Every tagged distractor, typed as text, must classify to its own tag.

## Pictures

Stage 5 adds nine picture kinds (`VisualSpec`): `dataTable`, `barGraph`, `lineGraph`, `pieChart` and `dotPlot` (Data); `shape2d` (rectangle, square, triangle, right triangle, parallelogram, trapezoid, L-shape, house shape, rectangle with a hole), `circle`, `solid` (box, cylinder, cone, pyramid, sphere) and `unitGrid` (unit squares, and stacks of unit cubes) (Geometry). Aria-labels are generic with no numbers, and the read-aloud never reads a value the student must read off the picture. Bars, slices and lines are told apart by pattern or dash, not colour alone; data gridlines are drawn at 0.55 opacity, at least 3:1. Shapes are drawn roughly to scale, with a "Not drawn to scale" caption when they are not (5-G4). Pictures stay within about 450 px at normal text.

## Screen

Each new question, and a reload, starts scrolled to the top (U-1216d). The progress tower in the header is capped at one height all session, so it never pushes the question down. At 1366 × 650 and normal text size, every picture kind fits under its prompt at the top of the page, except the tallest thermometer, which is reached by scrolling: shrinking it would break its tick spacing and large text (5-F13).

## Teacher side

Stage 5 changed nothing on the teacher side beyond the new strands, pictures and error types; the "answers not simplified" count also shows on any skill that has such an answer (so `probability` too), and preview mode shows the Formula sheet button. Zones: Can do, Learning now (teacher-placed), Ready to start next, Not yet; precedence in 1-R18. Skill detail shows confidence now and at the start, formats, error mix, ladder rungs, fact grid and notes. Start-of-year figures use the per-skill baseline where one exists (U-1209b, 2-R10, 2-R11). Preview mode with question flags (U-1208b). Export and import with an optional password; reminder after 14 days.

## Simulated students

One `KNOWS_EVERYTHING_BOUND` = 312 in `tests/helpers/bounds.ts` (measured max + 20, 5-F7). Final Stage 5 figures (knows-everything student, 5% slips, student seeds 1–20, run seed 7): seed 17 asks 278 questions; mean 275.85; max 292; min 264; not yet on 17 of 1432 tested units (1.19%), bound ≤ 2%. Before Stage 5: mean 223.15, max 231.

## Where the specs are out of date

| Spec text | What holds now |
|---|---|
| All three: "Status: draft for approval" (headers fixed 2026-12-10) | Stages 1–3 are built and live |
| Stage 4 §7.3 entries | one entry per strand: `neg-add` (4-T2), `exp-evaluate` (4-T6) |
| Stage 4 §8.5 "reuses `array` or adds a `tileSquare` kind" | `tileSquare`: a square of tiles or a 3-D stack of blocks, no numbers, aria-label "Square made of tiles" / "Cube made of blocks" |
| Stage 4 plan Task 3 full-text speak snapshot | per-template hash file (4-T1) |
| Parent §10b staging | U-1209a, U-1210a |
| Parent §8.2 "Not yet" rule; `handoff/global-constraints.md` | U-1210c (in force since Part A shipped) |
| Parent §7.1 size ladders for decimal operations | none (Stage 3 §3) |
| Parent §9.1 "Who's using this?" tiles | one student per device (U-1208a) |
| Stage 2 §1 "money gains Decimals as a prerequisite" | reversed (U-1210d) |
| Stage 2 §7.2 elapsed time "two clocks" | one clock (2-R14) |
| Stage 2 §7.3 spot-checks `frac-equivalent`, `money-change` | Stage 3 §7.4 list |
| Stage 2 §8.2 whole box "only for items whose answer may be mixed" | 2-R13 |
| Stage 5 header "Status: draft for approval" | built 2026-12-16 on `plan/stage5-geometry-and-data`, not merged or deployed |
| Stage 5 §4 anti-goal and §8.1: basic formulas (rectangle, triangle and circle area, circumference, perimeter) stay off the formula sheet | the sheet shows the official sheet's full geometry part, basic formulas included; that assumption was wrong (5-F5, U-1212a). Plan Task G3's "no rectangle, triangle or circle formula" test became "matches the official fixture" |
| Stage 5 plan Task G3 `SheetLine.section` union | adds 'Perimeter' (5-G8) |
| Stage 5 §8.1 "opens a panel, the same way the calculator opens" | the sheet and the calculator are both panels fixed over the bottom of the screen, in one dock; neither moves the question (5-G31, U-1216d) |
| Stage 5 plan Task G2 "one new row (√, x², π)" | the calculator shows its display beside 5 × 4 keys, with Clear, √, x² and π in the right-hand column (U-1216d) |
| Stage 5 plan Task G2 calculator tests "1.41421356237", "12.5663706144" | 12-character display: "1.4142135624", "12.566370614" (5-G6) |
| Stage 5 §8.5 "cubic centimetres" and plan Task G2 "square metres" | read aloud as "meters", as the prompts print it |
| Stage 5 §8.6 unit squares and cubes reuse `array` or `tileSquare` | a new `unitGrid` kind; `shape2d` "rectangle-plus-triangle" is `houseShape`, plus `rectangleWithHole` (5-F3) |
| Stage 5 §8.6 an optional half or quarter circle picture | word items only, no picture (5-G20) |
| Stage 5 §13.1 and §13.3 step 2: the spot-check list "in `config.ts`" | it lives in `engine/engine.ts` |
| Stage 5 §13.1 item 8 and plan Tasks F4 and I1: `tests/helpers/bounds/{base,data,geometry}.ts` | one `tests/helpers/bounds.ts` with `KNOWS_EVERYTHING_BOUND` = 312 (5-F7) |
| Stage 5 §7.1 "adds an entry … if the sweep reaches them late" (`probability`, `read-pie-chart`) | no entry added: they wait on cross-strand prerequisites, so an entry changed nothing (5-D18) |
| Stage 5 §7.2 / §7.3: `pythagorean` builds on `sqrt` (so a mastered `pythagorean` would make `sqrt` assumed) | the edge does not make `sqrt` assumed (U-1216a, 5-F10) |
| Geometry ledger 5-G25: the walk moves up from any mastered prerequisite (`formula-sheet` reached while `circle-area` is not yet) | no skill is asked while a same-strand prerequisite ended not yet, in every strand (U-1216b, 5-F12) |
| Geometry ledger (after 5-G30): perimeter rectangle, fence and trim choice items show 2 choices even at the 3 or 4 setting | typed (U-1216c, 5-F11) |

## Open questions

- No pilot success criteria are written down.
- Algebra (Stage 6) is not designed yet.
- 4-T9: the typed-item guess rate lets sign-only guessing count as strong evidence on signed typed items (user decision).
- 5-F12: the user's sign-off on U-1216b's effect on Stages 1–4 (a skill above a not-yet prerequisite is no longer asked in any strand).
- Merging Stage 5 to master and deploying it wait on the user's yes.
- District IT and install policy: still unknown (parent §5).
