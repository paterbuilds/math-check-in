# Stage 5 — Geometry, Data and Statistics — Design

Date: 2026-12-11
Status: built (2026-12-16) on `plan/stage5-geometry-and-data`; not merged or deployed. See current-design.md for what changed in the build.
Parent designs: `docs/superpowers/specs/2026-12-08-ged-math-diagnostic-design.md` (whole app) and the Stage 2, 3 and 4 designs. `docs/superpowers/current-design.md` says what holds now. Everything there still holds unless changed here. All rulings in `docs/superpowers/decisions.md` (1-R…, 2-R…, 3-P…, 3-S…, 4-P…, 4-T…, U-…) bind. That includes the Stage 4 cue-battery rulings 4-T7, 4-T8, 4-T10 and 4-T12. New rulings in this stage are numbered per part, as listed below. They go in that part's ledger during the build and are copied into `decisions.md` (prefix `5-`) at integration.
- F1, F2… for the foundation and integration;
- D1, D2… for Data;
- G1, G2… for Geometry.

## 1. Intent and why

Stages 1–4 are live at math-check-in.netlify.app: Number sense, Whole-number operations, Fractions, Measurement, Decimals, Ratios and percent, Negative numbers, and Exponents and roots. A teacher and student pilot is running. Stage 5 adds the two strands the GED weights heavily and the app does not yet measure: **Geometry** and **Data and statistics**. Algebra follows as Stage 6, the last stage.

The teacher needs to see whether a student can handle GED-style geometry and data questions. Just as important, when a student struggles, the teacher needs to see why:
- they don't know the formula;
- they can't do the arithmetic;
- they can't read the picture, graph or table.

The skill map, the error types (§10) and the formula sheet and calculator (§8) are all built to separate those three causes.

**Decided by the user (2026-12-11):**
- Match the real GED. A formula sheet is available on Geometry items. The on-screen calculator gains √, x² and π keys, and is on only where the GED allows one and the skill is setting up the problem.
- The skill lists in §7.
- Build both strands **at the same time in two parallel sessions**. A shared foundation comes first, and integration and one deploy checkpoint come at the end (§13).

## 2. Goals

1. Two new data-driven strands: Data and statistics (8 skills) and Geometry (9 skills).
2. Every measurable skill has templates in ≥ 3 formats, adult contexts, diagnostic distractors and automated answer-key tests.
3. New pictures, all SVG in `currentColor`, readable at every text size and in high contrast:
   - tables;
   - bar, line and pie graphs, and dot plots;
   - flat shapes with labelled sides, and circles;
   - solids (box, cylinder, cone, pyramid, sphere).
4. A **Formula sheet** button on Geometry items, showing the geometry part of the real GED formula sheet.
5. A calculator with **√, x² and π**, on for the skills in §7 only.
6. Two new error types, **`formula`** and **`misread`** (§10), so the teacher can tell "wrong formula" and "misread the picture" apart from arithmetic slips.
7. Parallel delivery (§13): the two strands never edit the same file after the foundation.

## 3. Non-goals

- Algebra: Stage 6. That includes the coordinate plane, slope, graphing lines and the formula sheet's algebra lines.
- Angles, scale drawings and maps, similar figures, transformations.
- Probability of two or more events, expected value, counting principles.
- Finding a missing value from a known mean ("what must the fifth bill be?"). That is algebra.
- Converting square or cubic units (square feet to square yards).
- Surface area of a cone, pyramid or sphere. The `formula-sheet` skill covers surface area of a box and a cylinder only (§7.2).
- Size ladders.
- A scientific or graphing calculator. The calculator gains three keys and stays left to right as keyed (§8.3).
- Teacher-mode changes beyond what the new strands, pictures, error types and the formula sheet need.

## 4. Anti-goals

- **Breaking the pilot.** Stage 1–4 data, in IndexedDB and in any exported backup, loads and behaves exactly as before. No status changes; no mastery rule changes.
- **Losing determinism** (`nextItem(state, seed)` stays pure), or **breaking atomic `Repo.commitAnswer`**.
- **Guessable choice items.** No single-rule guess may beat chance by more than 15 points (4-T7). The rules include rank, middle, odd one out, cluster, round number and farthest. Graph items add their own risk: the key must not be the tallest bar, the only labelled value, or the value printed nearest the question. Where no fair choice set exists, the item is typed.
- **A picture that gives the answer.** Aria-labels stay generic (2-R19): "Bar graph", "Rectangle with labelled sides". The read-aloud never reads a value the student is meant to read off the picture. A read-a-graph item reads its prompt, not its bars.
- **Colour as the only cue.** Bars, pie slices and lines are told apart by label and pattern, never by colour alone, so high-contrast mode and colour-blind students lose nothing.
- **A formula sheet that gives away what the GED expects students to know.** Only the formulas the real sheet prints are on it. Rectangle, triangle and circle area, circumference, perimeter, mean, median, mode, range and probability stay off it.
- **School-flavoured or childish contexts.**
  - In: rooms and floors, paint, carpet, fencing a yard, a garden bed, pizza sizes, a ladder against a wall, a TV screen's diagonal, a wheelchair ramp, a moving box, a fish tank, a water heater, a paint can, pay stubs, hours worked, monthly bills, rent, gas prices, sales by month, store inventory, a weekly schedule, raffle tickets, a deck of cards, a parking lot.
  - Out: test scores, class grades, candy, toys, video games, playground equipment.

## 5. Constraints

- Everything in the parent designs' constraints and `CLAUDE.md`.
- Backups stay `schema: 1`. Every change is additive: new union members, new optional fields, new skill ids (§11).
- The Stage 1, 2 and 3 fixtures are never regenerated, and their statuses stay identical.
- A **Stage 4 backup fixture** is generated from master `108ee9b`, before any source change, and committed. It is never regenerated (§11).
- Geometry and Data have **no prerequisites on each other**. This keeps the parallel build independent and the strand graph acyclic.
- Commands: Bash tool, or `npx.cmd` in PowerShell.

## 6. Approaches (decided)

| Question | Options | Decision |
|---|---|---|
| Formula sheet and calculator | (1) match the GED: the sheet on Geometry items, a calculator with √/x²/π on where the GED allows it; (2) neither, formulas printed in prompts; (3) the sheet, with the four-function calculator kept | **(1)**, by the user. It separates "doesn't know the formula" from "can't do the arithmetic", and it is what students face on test day |
| Order of the strands | Data first, Geometry first, or both at once | **Both at once in parallel sessions**, by the user. There is a shared foundation first and integration at the end (§13). One deploy at the end, not one per strand |
| How the parallel parts avoid collisions | (a) each part edits shared files and conflicts are resolved at merge; (b) the foundation splits every shared file into per-strand files the parts own | **(b)**, my call. Merges become mechanical, and a part blocked by a usage limit never leaves the other half-merged |
| Answers that use π or √ | (a) "Use 3.14 for π", one exact answer; (b) the answer rounded as the prompt asks, accepting both π = 3.14 and the π key | **(b)**, my call (§8.4). A student who presses π on the calculator is not wrong |
| How a student shows the unit | (a) type the unit; (b) the prompt names the unit, the student types the number | **(b)**, my call. Unit errors show up as `unitConversion` through choices and tagged typed wrongs, without a new input |
| New error types | (a) reuse `concept`; (b) add `formula` and `misread` | **(b)**, my call. They map to the teacher's three causes (§1) |

## 7. Skill map

Ids are kebab-case. "Builds on" lists prerequisites; cross-strand ones are in *italics*. Calc = calculator on. Sheet = Formula sheet button shown.

### 7.1 Data and statistics (strand id `data`, order 10, entries `['read-bar-graph', 'median']`)

| id | Name | Builds on | Formats | Calc |
|---|---|---|---|---|
| `read-table` | Read a table (find a value, compare rows, a total of two cells) | *compare-order*, *add-multidigit* | visual, word, spotMistake | off |
| `read-bar-graph` | Read a bar graph (scales counting by 1s, 2s, 5s, 10s, 50s, 100s; a bar between gridlines; the difference between two bars) | read-table, *number-line* | visual, word, spotMistake | off |
| `read-line-graph` | Read a line graph (a value, the change between two points, the biggest rise or drop, the trend) | read-bar-graph, *sub-multidigit* | visual, word, spotMistake | off |
| `read-pie-chart` | Read a pie chart (the largest share, a percent of a total, the amount in a slice) | read-table, *pct-of-number* | visual, word, spotMistake | off |
| `mode-range` | Mode and range | *compare-order*, *sub-multidigit* | visual (dot plot), symbolic, word | off |
| `median` | Median (odd and even counts; the list must be put in order first) | mode-range, *dec-add-sub* | visual (dot plot), symbolic, word, spotMistake | off |
| `mean` | Mean (average) | median, *add-multidigit*, *dec-divide* | symbolic, word, spotMistake | on |
| `probability` | Probability of one event, as a fraction, decimal or percent | read-table, *frac-simplify*, *pct-convert* | visual, symbolic, word | off |

- `median` builds on `mode-range` because both need the list in order. `mean` builds on `median` so the walk steps down from the average to the simpler measures; the arithmetic it needs comes from the cross-strand prerequisites.
- `median` with an even count needs the mean of two numbers, which may end in .5 (hence *dec-add-sub*).
- `probability` answers: a choice of fraction, decimal or percent forms, or a typed fraction on the fraction pad. Unsimplified fractions are correct with the note (2-R5), unless the item says "in simplest form".
- `mean` uses realistic numbers with the calculator on: 3–8 values, each ≤ 4 digits or money to the cent, with an exact mean of ≤ 2 decimal places. There is no rounding in Data.
- Entries: two clusters, the graphs (`read-bar-graph`) and the measures (`median`). `read-pie-chart` and `probability` are reached by stepping down to `read-table` and then up, or by the final sweep. The builder measures this in simulated runs, as 4-T2 did, and adds an entry with a ruling if the sweep reaches them late.

### 7.2 Geometry (strand id `geometry`, order 9, entries `['area-triangle', 'circle-area', 'pythagorean']`)

| id | Name | Builds on | Formats | Calc | Sheet |
|---|---|---|---|---|---|
| `perimeter` | Perimeter (add the sides; a missing side; fencing, trim, baseboard) | *add-multidigit*, *mul-facts* | visual, word, spotMistake | off | yes |
| `area-rect` | Area of rectangles and squares (count unit squares; length × width) | perimeter, *mul-multidigit* | visual, symbolic, word | off | yes |
| `area-triangle` | Area of triangles and parallelograms (½ × base × height; the height is not the slanted side) | area-rect, *div-facts* | visual, word, spotMistake | off | yes |
| `area-composite` | Area of combined shapes (an L-shaped room; a rectangle with a triangle on top; a yard minus a patio) | area-triangle | visual, word, spotMistake | on | yes |
| `circumference` | Circumference (radius and diameter; π × d, 2 × π × r) | *dec-multiply* | visual, symbolic, word | on | yes |
| `circle-area` | Area of a circle (π × r²; a pizza, a round table, a sprinkler) | circumference, *exp-evaluate* | visual, word, spotMistake | on | yes |
| `volume-box` | Volume of a box (count cubes; length × width × height; a moving box, a fish tank) | area-rect | visual, symbolic, word | on | yes |
| `formula-sheet` | Use the formula sheet (volume of a cylinder, cone, pyramid and sphere; area of a trapezoid; surface area of a box and a cylinder) | volume-box, circle-area | visual, word, spotMistake | on | yes |
| `pythagorean` | Pythagorean theorem (find the long side or a short side; a ladder, a TV diagonal, a ramp, walking across a lot) | area-rect, *sqrt* | visual, symbolic, word | on | yes |

- `perimeter` is a prerequisite of `area-rect` because they are taught together and confused with each other. The diagnostic needs to see perimeter solid before it reads an area miss as an area problem.
- `area-triangle` includes the parallelogram (on the real sheet) because the trap is the same: using the slanted side instead of the height. `area-composite` includes trapezoids drawn as a rectangle plus triangles; the trapezoid formula itself belongs to `formula-sheet`.
- Calculator off for `perimeter`, `area-rect` and `area-triangle`. These are the first geometry skills a student learns, and on the GED they are mental or paper work. Whole numbers ≤ 3 digits. Triangle base × height is even.
- Calculator on for the rest, with realistic numbers. Sides may have one decimal place (12.5 ft). Circles and solids use whole radii ≤ 20 or one-place decimals. Pythagorean items use whole legs ≤ 30, with a mix of whole triples (3-4-5, 5-12-13, 8-15-17, 7-24-25 and their multiples) and non-triples whose answer is rounded to the nearest tenth.
- `formula-sheet` items never print the formula in the prompt. The student opens the sheet. Items name the shape in words and show it in a picture.
- Entries: three clusters. They are the polygon chain (`area-triangle`, which steps down to `area-rect` and `perimeter`), circles (`circle-area`) and `pythagorean`. `area-composite`, `volume-box` and `formula-sheet` are reached by moving up. The builder confirms in simulated runs, as for Data.

### 7.3 Engine and skill-graph impacts

- **Strand order** becomes 1 Number sense, 2 Whole-number ops, 3 Fractions, 4 Measurement, 5 Decimals, 6 Ratios and percent, 7 Negative numbers, 8 Exponents and roots, 9 Geometry, 10 Data and statistics. The interleave rule is unchanged.
- **Cross-strand edges:**
  - Geometry depends on Whole ops, Decimals and Exponents.
  - Data depends on Number sense, Whole ops, Fractions, Decimals and Ratios and percent.
  - Nothing in Stages 1–4 gains a Stage 5 prerequisite.
  - Geometry and Data do not depend on each other.
  - The acyclicity test is extended.
- **Gating** (2-R8, 2-R15, 3-S7, U-1210e) applies unchanged. For the pilot, Stages 1–4 are resolved, so both strands open at once.
- **Spot-checks.** `SPOT_CHECK_PRIORITY` gains two skills, each assumed below a mastered skill:
  - `perimeter`, below a mastered `area-rect`, because perimeter and area are often confused;
  - `median`, below a mastered `mean`, because students often forget to put the list in order or mishandle an even count.
- **Simulated-student bounds.** The knows-everything run (20 seeds at Stage 4: mean ≈ 223, max 231, bound ≤ 245) grows by about 17 skills' worth. Each part measures its own strand's increase. The foundation splits the bound into per-strand allowances (§13.1), so each part edits only its own allowance. Integration measures the combined run and sets the final bound to the measured max plus 20, the Stage 4 rule. The "not yet" bound (≤ 2% of tested units, none on fewer than 2 misses) is unchanged.
- **Levels.** The per-strand level scale covers the two new strands the same way.

## 8. Formula sheet, calculator and answers

### 8.1 Formula sheet

- `Skill` gains an optional `formulaSheet?: true`. Every Geometry skill sets it.
- The student screen shows a **Formula sheet** button next to Calculator on those items. It opens a panel, the same way the calculator opens, that lists the geometry part of the real GED Mathematical Reasoning formula sheet:
  - area of a parallelogram and a trapezoid;
  - surface area and volume of a rectangular or right prism, a cylinder, a pyramid, a cone and a sphere;
  - the Pythagorean theorem;
  - the line "π ≈ 3.14".
- The builder checks the wording and symbols against the official GED Testing Service sheet and records the source in the ledger. The algebra lines (slope, quadratic formula, simple interest and so on) are added in Stage 6.
- The panel uses `MathText` for the formulas (superscripts, fractions). It is readable at every text size and in high contrast. Each formula has a speaker button that reads it in words ("volume equals one third times pi times r squared times h").
- Opening the sheet is not recorded and does not affect grading. Nothing on the teacher side changes, except that preview mode shows the button too.

### 8.2 Calculator

- New keys: **√** (square root of the shown number), **x²** (square the shown number) and **π** (enter 3.14159265…; the display shows as many places as fit, as today).
- √ and x² act on the shown value at once, as on the TI-30XS's one-touch keys. They don't wait for "=".
- √ of a negative shows a message ("Can't take the root of a negative") in the same message slot as divide by 0 (3-S10).
- Everything else is unchanged: left to right as keyed, a 12-character display, double-tap safety, the keyboard and accessibility.
- `Calculator.tsx` is the only calculator file changed, and only by the Geometry part. Data's `mean` uses the calculator with its new keys present, but needs none of them.

### 8.3 Calculator per skill

On: `mean`, `area-composite`, `circumference`, `circle-area`, `volume-box`, `formula-sheet`, `pythagorean`. Off: every other Stage 5 skill. Earlier stages are unchanged.

### 8.4 Answers

No new answer kind. Typed answers use:
- the whole-number pad (`number`);
- the shared number pad (`decimal`, `money`);
- the fraction pad (`fraction`, for probability).

The prompt names the unit ("How many square feet of carpet…"). The student never types a unit.

**Rounded answers.** An item whose answer involves π, or a non-whole square root, asks for a rounding ("Round to the nearest tenth" or "to the nearest whole number"). The answer key is the exact value rounded half-up at that place.
- When π is involved, the key is worked out twice, with π = 3.14 and with the π key's full π. Both are accepted if they differ.
- `decimal` answers gain an optional `alsoAccept?: Dec[]` for that second value. The field is additive; Stage 1–4 answers never set it.
- Grading accepts only those values. An unrounded entry is not accepted, because the item asked for a rounding. The classifier tags a correct-but-unrounded entry `unknown`. It is not counted as a concept error.
- Pad places stay at the kind's fixed limit (3), so the pad does not hint at the answer's length.

Exact answers: perimeter, rectangle and triangle area, volume of a box, whole Pythagorean triples, and everything in Data.

### 8.5 Read aloud

`speakMath` gains:
- square and cubic units: "ft²" → "square feet", "cm³" → "cubic centimetres";
- "π" → "pi";
- "½ × b × h" style formula text on the sheet;
- "r²" → "r squared", already covered by the Stage 4 power rules.

This is a Geometry-part change. The Data part uses `speakMath` as it is. If Data needs a read-aloud change, the Data session asks the controller rather than editing `speakMath`.

A test shows every Stage 1–4 template's `speak` output unchanged. The Stage 1–3 hash file (4-T1) is kept, and the foundation adds a Stage 4 hash file generated from master before any change.

### 8.6 Pictures (`VisualSpec`)

New kinds. The exact fields are the builder's, within these rules:

| Kind | Shows | Part |
|---|---|---|
| `dataTable` | A table with a header row, up to 6 rows × 5 columns, text or number cells; a highlighted cell never marks the answer | Data |
| `barGraph` | Vertical or horizontal bars, up to 7 categories, a labelled value axis with gridlines every `step`, bar ends that may fall between gridlines (on a half step), patterned fills | Data |
| `lineGraph` | Up to 12 points on labelled x categories (months, weeks), a value axis with gridlines, markers at each point, an optional second line with a different dash and marker | Data |
| `pieChart` | 2–6 slices with a label and percent (or a fraction) on or next to each slice; slices patterned | Data |
| `dotPlot` | A number line with stacked dots (Xs), up to 20 values | Data |
| `shape2d` | rectangle, square, triangle (with dashed height), right triangle (with the right-angle mark), parallelogram (dashed height), trapezoid, L-shape, rectangle-plus-triangle; each side or height labelled with a value or "?" | Geometry |
| `circle` | A circle with a radius or diameter drawn and labelled; an optional half or quarter circle | Geometry |
| `solid` | box, cylinder, cone, pyramid (square base), sphere; drawn in simple oblique view with hidden edges dashed; dimensions labelled | Geometry |

- Unit squares and unit cubes for counting area and volume reuse `array` and `tileSquare`, or extend `tileSquare` with a rectangular box. The builder chooses.
- Shapes are drawn roughly to scale. Each picture carries a small "not drawn to scale" caption when its proportions are distorted for readability.
- Every picture keeps the Chromebook height limit found in Stage 4 (Task 7 fix: ≤ ~450 px at normal text size).
- Rendering lives in per-strand files, `src/ui/student/visuals/data.tsx` and `src/ui/student/visuals/geometry.tsx` (§13.1).

## 9. Mastery model

No change.

## 10. Error types

Two new `ErrorType` members. Each is added to:
- `ErrorType` and `ERROR_TYPES`;
- `ERROR_LABEL`;
- the classifier.

The foundation does all of these, so neither part edits the shared lists. Existing backups contain neither value, so this is additive.
- **`formula`**, label "Wrong formula or measure": the arithmetic is right for a different formula or measure. Examples:
  - perimeter given for area, or area for perimeter;
  - the diameter used as the radius, or the radius as the diameter;
  - the ½ dropped in a triangle, or the ⅓ in a cone or pyramid;
  - the slanted side used as the height;
  - the area found when the volume was asked;
  - a² + b² given without the root, or the two legs added;
  - the median given when the mean was asked (or any measure mixed up with another).
- **`misread`**, label "Misread the picture or table":
  - the value of the wrong bar, row, column or point;
  - gridlines counted as units on a scale that counts by 5s, 10s or 50s;
  - a pie slice's percent read as its amount, or the other way round;
  - a side label used for the wrong side.

Existing types keep their meanings:
- `concept`: the median found without putting the list in order; probability given as favourable : unfavourable, or upside down (greater than 1); r² done as r × 2; the range given as the largest value.
- `unitConversion`: inches and feet mixed in one item.
- `fact`, `regrouping`, `placeValue` and `lostTrack`: arithmetic slips, mostly on calculator-off skills.
- `unknown`: as today, including a correct value left unrounded (§8.4).

**Classifier.**
- Geometry items carry an optional `geoOperands` (the shape and its dimensions). Data items carry an optional `dataOperands` (the values, or the table, graph or slice data the question reads).
- Typed wrongs are matched against the same tagged builders that make the item's wrong choices, as Stage 3 (3-S8) and Stage 4 do.
- Order: the item's own tagged wrongs first, then the generic rules.
- The classifier dispatches to per-strand files, `src/domain/errors/geometry.ts` and `src/domain/errors/data.ts` (§13.1).
- Every tagged distractor, typed as text, must classify to its own tag (property test).

## 11. Compatibility

- `StrandId`, `ErrorType` and `VisualSpec` gain members. `Skill` gains optional `formulaSheet`. `Item` gains optional `geoOperands` and `dataOperands`. The `decimal` answer gains optional `alsoAccept`. Stage 1–4 records contain none of these.
- Import validation accepts the new skill ids (automatic via `SKILLS`), the two new error types and `alsoAccept`. If a validator rejects them today, it is widened.
- **Stage 4 fixture (new):** before any source change, a generator like `makeStage3Fixture.gen.test.ts` runs on master `108ee9b`. A simulated student covering all eight strands writes `tests/fixtures/stage4-backup.json` with `expectedStatuses` and `expectedBaselinePct`. It includes:
  - a mastered and a not-yet Negatives or Exponents skill;
  - a typed signed answer;
  - a scientific-notation answer;
  - a `sign` error;
  - a `skillBaselineAt` record;
  - a pending item.

  It is committed alone and never regenerated.
- The Stage 1, 2, 3 and 4 fixtures each import with identical statuses and baseline figures.
- A pending Stage 1–4 item across the upgrade is shown as it is.
- Determinism: new templates use the seeded `Rng`. The determinism test is extended to the new strands.
- Accepted, not changed (as 4-T final review M3): an older app version refuses a Stage 5 backup with its existing message. There is no data loss.

## 12. Testing (as in Stage 4, plus)

- **Answer keys.** Property tests over ≥ 500 seeds for every template × choice count 2–4, including that every distractor is wrong and distinct.
- **Cue battery** (4-T7, 4-T8, 4-T12) over every Stage 5 choice template at 2, 3 and 4 choices. Each part keeps its own battery test file and `ALWAYS_TYPED` list. Graph items add four rules, each ≤ chance + 15:
  - the key is the tallest or largest;
  - the key is the shortest or smallest;
  - the key is the first or last category;
  - the key is a value printed on the picture.
- **Rounded answers.** π = 3.14 and π-key values both graded correct; the unrounded value refused; half-up rounding at .x5 boundaries checked against BigInt.
- **Calculator.** √, x² and π on a table of cases. √ of a negative shows the message. Chaining after √ uses the full value (the existing `exact` field). Existing calculator tests are unchanged.
- **Formula sheet.**
  - The button shows on every Geometry item and never on any other.
  - The listed formulas match the official sheet (a fixture of the expected text).
  - Every formula's read-aloud has no symbols.
- **speakMath.**
  - The new unit and π rules.
  - Every Stage 1–4 template's `speak` output is unchanged (hash files).
  - No `speak` text contains "²", "³", "π", "√" or "½".
  - No read-a-graph item's `speak` contains a value the student must read off the picture.
- **Pictures.**
  - Each kind renders at every text size and in high contrast within the height limit.
  - Aria-labels contain no numbers.
  - Bars, slices and lines carry a pattern or dash, not colour alone.
- **Classifier.**
  - Each tag in §10 on hand-built items.
  - Every tagged distractor classifies to its own tag.
- **Gating.** No Data or Geometry item before its cross-strand prerequisites are resolved.
- **Spot-checks.** A knows-everything run spot-checks `perimeter` and `median` when they are assumed.
- **Simulated students.** Knows-everything and 20-seed runs measured per part and again at integration; the figures go in the ledgers.
- **Contrast.** The contrast test covers the two new strand colours automatically.
- **Playwright.**
  - Read a bar-graph item and answer it.
  - A probability item on the fraction pad.
  - A mean item with the calculator.
  - A geometry item that opens the formula sheet.
  - A circle item answered with the π key and rounded.
  - A Pythagorean item using √.
  - Reload mid-question gives the same item; offline still passes.

## 13. Delivery: foundation, two parallel parts, integration

### 13.1 Foundation (one session, before the split)

On branch `plan/stage5-geometry-and-data`, from master, the foundation does the following:
1. Generates and commits the Stage 4 fixture (§11) and the Stage 4 speak hash file, before any source change.
2. Adds `geometry` and `data` to `StrandId` and `STRANDS`, with colours. The colours are distinct from the eight in use and pass the contrast test.
3. Adds empty skill files `skillmap/geometry.ts` and `skillmap/data.ts`, wired into `SKILLS`.
4. Adds empty template folders `items/geometry/` and `items/data/`, each with its own `index.ts` exporting a `register…()` that `items/index.ts` calls.
5. Adds the two error types to every shared list (§10), with the classifier dispatching to stub per-strand files.
6. Adds the new `VisualSpec` member types, with `Visual.tsx` dispatching to stub per-strand renderers.
7. Adds the optional fields `formulaSheet`, `geoOperands`, `dataOperands` and `alsoAccept` to the types.
8. Splits the knows-everything bound into a base plus per-strand allowance files (`tests/helpers/bounds/geometry.ts`, `…/data.ts`, each starting at 0).
9. Moves Stage 4's cue battery helpers where both parts can import them unchanged.
10. Writes both part ledgers, with the rule list below.
11. **Engine tests that survive new templates** (builder check Q1; Stage 4 final review M2). It moves `simStudent`, `run` and the seeds into `tests/helpers/simStudent.ts`. It rewrites the fixed-seed premise tests in `engine.test.ts` so they no longer depend on one lucky seed: a knows-everything premise runs with slip 0, and the rate checks run over 20 seeds. Each part then has its own `tests/domain/engine.<strand>.test.ts`. If a shared engine test still breaks on a part's branch, the part messages the controller, which fixes it on the base branch.
12. **Skills arrive with their templates; entries live with the strand** (builder check Q2):
    - Each strand file exports its entry list (`DATA_ENTRIES`, `GEOMETRY_ENTRIES`), and `strands.ts` reads it, so a part can change its own entries with a ruling without touching `strands.ts`.
    - `skillmap.test.ts` reads those exports instead of hard-coding the entries.
    - The skill rows themselves are added by each part in its first task, together with its first templates, as Stage 4 Task 4 did.
    - The foundation makes the app and tests tolerate a strand with no skills yet: `Preview.tsx` (it uses `MEASURABLE.find(...)!`), the strand list, levels and the skillmap tests. A Data branch never crashes on an empty Geometry strand, and the reverse.
13. **Styles split** (builder check Q3). Data styles go in `visuals/data.css`, imported by `visuals/data.tsx`. Geometry styles go in `visuals/geometry.css`. The Data part never edits `theme.css`. The Geometry part may edit `theme.css`, for the calculator grid and the formula-sheet panel.
14. **Picture cue rules, written once** (builder check Q4). The foundation fixes the fields of every new `VisualSpec` kind (§8.6). It then adds `tests/helpers/pictureCues.ts`, which lists a picture's printed values and, for graphs, its bar, slice and point values. That file feeds the four graph rules in §12 and a "key is a value printed on the picture" rule. Both parts' batteries apply all of them; Geometry applies the printed-value rule to side labels. Neither part edits the helper. A needed change goes to the controller.
15. **Small shared edits done up front** (builder check Q5):
    - `SkillDetail.tsx` shows the "answers not simplified" count for any skill with fraction answers, so it covers `probability`, not just the Fractions strand.
    - Import validation (`exportImport.ts`) accepts `alsoAccept` and the two new error types.

After the foundation, each part owns its files:

| Data part owns | Geometry part owns |
|---|---|
| `skillmap/data.ts`, `items/data/**`, `errors/data.ts`, `visuals/data.tsx`, `visuals/data.css`, `tests/**/data*`, `tests/helpers/bounds/data.ts`, the Data ledger | `skillmap/geometry.ts`, `items/geometry/**`, `errors/geometry.ts`, `visuals/geometry.tsx`, `Calculator.tsx`, the formula sheet component, `speakMath.ts`, `answers.ts` (alsoAccept grading), `Question.tsx` (sheet button), `theme.css` (calculator and sheet panel only), the existing `calculator`, `speakMath` and `answers` test files, `tests/**/geometry*`, `tests/helpers/bounds/geometry.ts`, the Geometry ledger |

- **Shared files neither part edits:** `types.ts`, `strands.ts`, `items/index.ts`, `classify.ts`, `Visual.tsx`, `config.ts`, `engine.test.ts`, the docs, `decisions.md` and `current-design.md`.
- If a part needs a change there, it stops and messages the controller session, which makes the change on the base branch. Both parts then merge it in.
- Exceptions to the shared list (the spot-check list lives in `engine/engine.ts`, `SPOT_CHECK_PRIORITY`):
  - `config.ts`'s spot-check list is edited once, at integration;
  - the two parts' e2e specs are new files.

### 13.2 The parts

Each part runs in its own session and git worktree, on a branch from the foundation commit:
- `plan/stage5-data`;
- `plan/stage5-geometry`.

Each follows its own half of the plan, using subagent-driven development, with the Stage 4 review process:
- Opus implementers and reviewers for template, classifier and picture tasks; the user's memory says to pick models for fit, not cost;
- the cue battery on every choice template;
- a sample review (`review-sample-questions`) when its strand's templates are done.

**Its ledger is a tracked file committed with every task** (`docs/superpowers/handoff/stage5-data-ledger.md`, `…/stage5-geometry-ledger.md`). A session that hits the usage limit can then be resumed from the branch alone. A part ends with its strand complete and verified on its branch. It does not merge.

### 13.3 Integration (the controller session)

1. Merge `plan/stage5-data`, then `plan/stage5-geometry`, into the Stage 5 branch. Conflicts are expected only in the ledger index lines.
2. Add the two spot-checks to `config.ts`.
3. Re-measure the combined simulated students, set the final bound, and fold the allowance files back into one bound.
4. Run the whole-branch cue battery, the full suite, typecheck, both builds and Playwright.
5. Run the final whole-branch review (Opus).
6. Copy rulings into `decisions.md` and update `current-design.md`.
7. **Checkpoint: ask the user before merging to master and before deploying.**

## 14. Calls I made (to confirm)

- Prerequisites, entries and formats in §7, including `perimeter` → `area-rect`, `mode-range` → `median` → `mean`, and the parallelogram inside `area-triangle`.
- Calculator off for perimeter, rectangle and triangle area, all graph reading, median, mode, range and probability.
- Rounded π and √ answers accept both π = 3.14 and the π key; unrounded entries are not accepted (§8.4).
- Units named in the prompt, never typed.
- Two new error types, `formula` and `misread` (§10).
- Spot-checks for `perimeter` and `median`.
- Pictures in per-strand files; the file-ownership split in §13.1.
- One deploy, after integration.
- Surface area limited to a box and a cylinder; no sphere, cone or pyramid surface area.

## 15. Left to the builder

- Template wording and contexts (adult, ≤ 40 words).
- Distractor sets, and exact number ranges within §7.
- Picture field shapes and styling within §8.6.
- Strand colours.
- Whether unit squares and cubes reuse `array` and `tileSquare`.
- The calculator's message text.
- How the classifier reads `geoOperands` and `dataOperands`.
- Which items are typed rather than choice (driven by the cue battery).
