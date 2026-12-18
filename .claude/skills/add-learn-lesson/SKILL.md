---
name: add-learn-lesson
description: Use when adding or changing a Learn lesson for a skill in the math check-in: the Learn button whose whiteboard writes out a worked example one step at a time.
---

# Adding a Learn lesson

Learn teaches the gap the check-in found. A lesson is plain data built from the numbers, so it works offline, costs nothing to run and every step can be tested. The first one (multi-digit addition, `add-multidigit`) is the pattern to copy.

## Where things are
- Model: `src/domain/learn/types.ts` (`Lesson`, `LessonStep`, `Mark`).
- Step writers: one file per skill in `src/domain/learn/` (pattern: `addition.ts`).
- Registry: `EXAMPLES` in `src/domain/learn/index.ts`. A skill listed there gets the Learn button; nothing else to wire.
- Screen: `src/ui/learn/Learn.tsx` (steps, buttons, read aloud) and `Whiteboard.tsx` (the stacked board). Styles: `.learn*` and `.wb-*` in `src/ui/theme.css`.
- Tests: `tests/domain/learn/`, `tests/ui/learn.test.tsx`.

## What the stacked board can write
- A digit: `{ row, col, text }`. Rows are `carry` (small, above the top number), `top`, `bottom`, `sum`.
- A cross-out: `{ row, col, text: '', strike: true }` draws a line through what is already at that row and col. The new digit goes in the `carry` row of the same col.
- A second `carry` mark in the same col is written in front of the first (a small 2 becomes 12). Use it when a digit that was already crossed out changes again; the stacked board has no second small row (only a `partials` board does).
- A decimal point: `{ row, col, text: '.' }` is a dot after the digit in `col`, taking no column. Set `Lesson.decimals`; then the step text and board label are read through `speakMath`. `decimalLesson(a, b, op, skillId)` (strings, so "4.50" and "$20.00" keep their 0s) serves `dec-add-sub` and `money-change`.
- Partial-product rows: `Lesson.partials` adds `carry2` (the second row's carries, above `carry`), `sumCarry` (carries made adding the rows), `part1`, `part2`, a `+` and a second line. `partialSteps(a, b, words)` in `multiplication.ts` writes both rows and the adding for a two-digit `b` (ones digit not 0); `dec-multiply` reuses it.
- Column writers take options: `addColumns(da, db, { places, after, carryRow, plain })` and `subtractColumns(top, bottom, answerLen, places, units, after)`. `after(col)` inserts a step once a column is done (the answer's point); `plain` names no places ("Next column").
- Small digits lean left for `+` and `×` (carries) and sit centred above the digit for `−`. The sign also sets what the screen reader says (`SIGN_WORDS` in `Whiteboard.tsx`): add a new sign there.
- Shared helpers (`PLACES`, `digits`, `placeList`) are exported from `addition.ts`. `subtractionLesson(a, b, skillId)` serves two skills; pass the skill id when one writer does.

## The division board
- A lesson with `board: 'division'` is a `DivisionLesson` (`types.ts`), drawn by `src/ui/learn/DivisionBoard.tsx`; `Learn.tsx` picks the board by `lesson.board`. `lessonFor` returns `AnyLesson`; `Lesson` is still the stacked one. A new board kind follows the same shape: its own lesson type with a `board` name, added to `AnyLesson`, its own component, one more branch in `Learn.tsx`.
- Rows are `divisor` (left of the bracket, its own cols), `quotient` (above), `dividend`, then working rows numbered 1, 2, 3… going down. `sub: true` on a number's digits makes the board draw the minus sign and the line under it. `text: '.'` is a point after the digit in col; with `strike` it is a line through a point that has moved, and `to` (the col of the digit the point now follows) draws an arrow hopping there.
- The board is as tall as the lesson's last working row from step 1, and is never drawn taller than 470 px.
- Writers in `division.ts`: `divisionLesson(a, b)` (`div-long`) and `decimalDivisionLesson(a, b)` (`dec-divide`, strings) share `divideSteps`. Method is standard bring-down (Michael, 2026-12-17). Both refuse numbers that leave a remainder, because the questions always divide evenly; a decimal keeps going by writing 0s after the dividend. Dividing by 10, 100 or 1000 (moving the point) is not taught yet.

## The lines board
- A lesson with `board: 'lines'` is a `LinesLesson` (`types.ts`), drawn by `src/ui/learn/LinesBoard.tsx`. A step is `{ say, line?, under?, note?, hops? }`. `line` is the line this step writes, as `Span[]`; a step with no `line` only talks.
- The board is HTML text, not SVG: lines wrap, follow the text size, and need no measuring. It draws "=" in front of every line after the first, in a column of its own, so do not put "=" in the spans. `note: true` is a side line that is not equal to the line above ("6 × 7 = 42"): no "=" is drawn, and the writer puts its own "=" in the spans.
- A `Span` is `{ text, sup?, fresh? }`. The writer owns the spacing: a space is a span of its own. `row('3', '×', { text: '3', fresh: true })` in `lines.ts` builds a line with a space between parts, so part n is span 2n. `sup` is a power ('4', or '-4' for a negative one). `fresh` is the number just worked out: bold and coloured.
- `under: [first, last]` counts spans of the line above (the last step before this one that wrote a `line`) and underlines them. Underlines stay on the board.
- `lineText(spans)` gives a line as plain text with superscript characters; tests read answers off the board with it. Every `say` and the board's label go through `speakMath` for every lines lesson (`Learn.tsx`), so write signs and powers as symbols ("−42", "3²") and they are read as words.
- `hops` (in place of `line`) is a row of digits with the point moving: `{ digits, from, to, zeros? }`, `from` and `to` counting the digits left of the point. It is a small SVG inside the board, 56 units to 1 em so its digits match the text.
- The board is as tall as the whole lesson from step 1 (1.7 em a line), so the step text does not move.
- Writers: `orderLesson(toks, skillId)` in `order.ts` (`order-of-ops`, `exp-order-of-ops`; it steps with `nextOpIndex` and `applyAt` from `src/domain/items/orderOfOps.ts`, and names no acronym: Michael, 2026-12-17), `expMeaningLesson` and `expEvaluateLesson` in `powers.ts`, `negMulDivLesson` in `negatives.ts`, `fromScientificLesson` and `toScientificLesson` in `sci.ts` (hops, never "multiply by 1,000,000").
- **Fractions:** a `Span` with `num` and `den` (strings) is a fraction, drawn as a number over a number; `text` is then the whole number in front ('' for none), so a mixed number is one span. Build one with `frac(3, 4)`, `frac(3, 4, { text: '2' })`, `frac('2 × 5', '3 × 5')`, `frac(5, 8, { fresh: true })` from `lines.ts`. `spanText` writes "3/4" and "2 3/4", which `speakMath` reads as "three fourths" and "two and three fourths"; a top or bottom that is a piece of working is written "2 × 5 over 3 × 5". A line holding a fraction is a tall line (3 em). `fresh` marks the whole fraction; `under` has not been tried on a fraction.
- Never put a whole number, a space and then a fraction in a `say` or a line unless it is a mixed number: `speakMath` reads "5 3/5" as "five and three fifths".
- **Bar pictures:** a step's `bars: FracBar[]` is drawn above the lines, one bar under the other, and takes the place of the last picture. A `FracBar` is `{ parts, shaded, striped?, crossed?, cells?, over?, label?, narrow? }`: the first `shaded` parts are solid, the next `striped` are striped (being added), the last `crossed` of the shaded ones have a cross (being taken away). `parts: 1` is an uncut bar. `cells` are numbers written in the parts (a count, or what each part is worth; long ones are written smaller), `over` is what the whole bar stands for, `label` a fraction span beside it. `narrow` bars sit side by side (the wholes of a mixed number; 3 bars of 5 parts at most). Keep a bar to 12 parts. The board reserves room for the tallest picture from step 1.
- A lesson may open with a picture and write its first line later; the board's label then reads that line as working. A lesson with no fraction and no bars is drawn exactly as before.
- Fraction writers and the methods Michael chose (2026-12-17); test helpers are in `tests/domain/learn/fracHelpers.ts` (`says`, `lines`, `lastBars`, `lastFrac`, `lastFresh`, `lastLine`, `worth`, `shortSteps`):
  - `fracMeaningLesson(n, d)` in `fracMeaning.ts`: count all the parts (bottom), count the shaded ones (top), write the fraction. It also exports `counted` and `checkParts`.
  - `fracOfAmountLesson(n, d, total)` in `fracAmount.ts`: divide by the bottom, then multiply by the top, on a bar that stands for the amount.
  - `fracEquivalentLesson(n, d, newDen)` in `fracEquivalent.ts` ("3/4 = ?/12"): what the bottom was multiplied by, the same to the top; two bars when the new bottom is 12 or less.
  - `fracSimplifyLesson(n, d, by?)` in `fracSimplify.ts`: small steps by the smallest common factor; `by: [biggest]` is the one-step method. It exports `gcd`.
  - `compareBarsLesson`, `compareCommonLesson`, `compareCrossLesson` in `fracCompare.ts` (fractions as `[top, bottom]`): all three are registered, bars first, cross-multiplying last. The common denominator is the bigger bottom when it is a multiple of the other, otherwise the two multiplied.
  - `fracLikeLesson(n1, n2, d, op)` in `fracAddSub.ts`: tops only, bottom stays; then a mixed number if over one whole, then simplest form.
  - `toImproperLesson(w, n, d, picture?)` and `toMixedLesson(t, d, picture?)` in `fracMixed.ts`: multiply and add; divide with what is left over. The first example each way has the picture.
  - Fraction operations (session 8, more than one method each, Michael 2026-12-17). Shared pieces: `tidySteps(r, d, title)` in `fracAddSub.ts` (1 whole, mixed number, simplest form, closing sentence); `commonBottom`, `findSay` and `changeStep` in `fracUnlike.ts` (find the common bottom number and rewrite a fraction as a side line); `mixedThenSimplest(r, d, title)` in `fracMixedOps.ts` (an improper answer divided into wholes, then simplest form); `productSteps`, `overOne` and the `Factor` type (a `Pair` or a whole number) in `fracMultiply.ts`.
  - `fracUnlikeLesson(a, op, b, method)` in `fracUnlike.ts`: `'lcd'` counts by the bigger bottom number (a long count says "and so on up to"), `'multiply'` multiplies the two; bars when the common bottom is 12 or less.
  - `mixedAddSubLesson(a, op, b, method)` in `fracMixedOps.ts` (`Mixed` is `[whole, top, bottom]`): `'apart'` works on wholes and fractions apart, a sum over 1 adds a whole, a small first fraction takes 1 whole (a bar picture for 2 wholes or fewer: 4 narrow bars wrap onto a second row); `'improper'` changes both first (same bottoms only).
  - `fracMultiplyLesson(a, b, method)`: `'multiply'` then simplify, a whole number written over 1 first; `'cancel'` divides a top and the other bottom first.
  - `fitLesson(k, d)` in `fracDivide.ts` (k ÷ 1/d as how many parts fit, 3 wholes of 5 parts at most) and `fracDivideLesson(a, b)`: "flip the second fraction and multiply", the check-in questions' own words, not "keep, change, flip".
  - `decFrac.ts`: `decToFracLesson('0.75')` (the last digit's place, then simplest form in one step), `fracToDecByTenLesson(n, d)` (make the bottom 10, 100 or 1000) and `fracToDecDivideLesson(n, d)` (bring down 0s as side lines, ending within 3 places). These draw no bars, so they check the fraction themselves: `checkParts` refuses bottoms over 12.
- **Ratios and percents** (session 9, no board change; Michael 2026-12-17: every method that suits, easiest first). Amounts are whole hundredths (`money`, `num`, `show`, `pctDec` in `amounts.ts`), so nothing is rounded; a writer refuses numbers that do not come out exactly. Most working is side lines (`note`), because a ratio or a percent is not equal to the line above. Tests: `tests/domain/learn/ratio.test.ts` and `pct*.test.ts`.
  - `ratio.ts`: `ratioPartsLesson(a, b, mix)` (a bar, solid and striped parts, then each as a fraction of the whole), `equalRatioLesson(a, b, c)` (`a : b = ? : c`, multiply or divide), `ratioTableLesson(a, b, ks, blank, names)` (the times number from the first column).
  - `rate.ts`: `unitRateLesson(total, n, kind)` (`beef`, `pay`, `miles`: divide, then check by multiplying) and `betterBuyLesson(item, unit, a, b)`.
  - `proportion.ts`: `proportionLesson(a, b, c, method)`: `'times'`, `'one'` (how many go with 1), `'cross'` (also for decimal answers).
  - `pctMeaning.ts`: `pctGridLesson(k)` is a chart-board lesson (the hundred grid) registered for this skill: the examples of one skill may use different boards. Also `pctBarLesson` and `pctMoneyLesson` (8% tax is 8 cents on every dollar).
  - `pctConvert.ts`: percent to decimal and back as point hops (`pctToDecHops`, `decToPctHops`, reused by `pct-find`), percent to fraction, and fraction to percent by making the bottom 100.
  - `pctOf.ts`: `pctOfLesson(p, whole, isMoney, method)`: `'tens'` builds from 10% (5% as half of it, 1% as 10% ÷ 10), or from 1% under 10%; `'decimal'` multiplies.
  - `pctFind.ts`: `findPctLesson` (`'divide'` then hops, or `'hundred'`) and `findWholeLesson` (`'back'` to 10% or 1%, or `'divide'` by the decimal).
  - `pctApps.ts`: `appLesson('discount' | 'tax' | 'interest', …)` in two steps (find it, then take it away or add it; tips are named in the tax example) and `saleOneStepLesson` (pay 100% − p%). `pctChange.ts`: `changePctLesson` (the change ÷ the starting amount) and `newAmountLesson`.
  - Keep side lines short: "25% of $48.00 = 0.25 × $48.00 = $12.00" wraps on the board, so write "0.25 × $48.00 = $12.00" and say the rest. `speakMath` does not read "<": write "is less than".
- Another session may be editing `index.ts` or this file at the same time. Stage only your own lines (`git hash-object -w` of HEAD's file plus your edit, then `git update-index --cacheinfo`), never `git add` a shared file whole. `index.ts` is stored with CRLF: Git Bash `sed -i` turns the whole file to LF, so edit it as bytes (Python `open(p, 'rb')`, keep `\r\n`) and hash it with `git hash-object -w --no-filters`; check `git diff --cached --stat` shows only your lines.
- Screenshots: the Playwright script waits for `.whiteboard`; the lines board has that class too.

## The number line board
- A lesson with `board: 'numberline'` is a `NumberLineLesson` (`types.ts`), drawn by `src/ui/learn/NumberLineBoard.tsx` (SVG, 640 units wide). The lesson gives the line: `min`, `max`, `tick` (gap between marks), `labelEvery` (every nth mark from `min` is longer and numbered) and `decimals` (places the labels are written with; leave out for whole numbers). Keep a line to about 20 marks. 0 gets a taller tick and a bold label when the line has negatives.
- A step is `{ say, points?, hops?, mark?, bracket?, note?, stack? }`. Points and hops add up over the steps; `mark`, `bracket`, `note` and `stack` each show the latest one.
  - `points: [{ at, label?, answer? }]`. A later point at the same `at` replaces the earlier one (put a bare dot first, give it its number later). `answer` is the number the lesson was looking for: larger, ringed and coloured.
  - `hops: [{ from, to, label? }]`: an arrow over the line. `unitHops(from, to, size)` in `numberline.ts` makes one numbered hop a mark.
  - `mark: { at, label }` is a dashed upright with a word over it (the halfway mark). `bracket: { from, to, label }` is under the line (a distance). `note` is one line of text above the line.
  - `stack: { rows, box?, caption? }` is numbers lined up cell by cell above the line (`rows` are `Span[]`, one character a cell; a `fresh` cell is a written-in 0, bold and underlined). `box` is the cell column being compared.
- The board decides the layout from the whole lesson: a lesson with any hops writes point numbers under the line, otherwise above it; its height covers everything the lesson will draw, from step 1. Two point numbers closer than about 3 marks on a 20-mark line overlap, so pick examples that keep them apart.
- `num(v, dp?)` in `numberline.ts` writes every number: a real minus sign, commas in thousands, fixed places when `dp` is given. Every `say` and the board's label go through `speakMath` (`Learn.tsx`); in a note, "<" is read as "is less than". Write a negative second number in parentheses, "5 − (−3)", as the questions do.
- Test helpers are in `tests/domain/learn/lineHelpers.ts` (`says`, `answerPoint`, `lastNote`, `shortSteps`). Do not export helpers from a test file: importing it runs its tests again.
- Writers and the methods Michael chose (2026-12-17):
  - `readPointLesson` in `numberline.ts` (`number-line`): labels, the two the point is between, what a small mark is worth, hop.
  - `orderOnLineLesson(nums, line, skillId)` in `lineCompare.ts` (`compare-order`, `neg-compare`): two or three whole numbers; with negatives it adds the "7 is more than 3, but −7 is less than −3" step.
  - `roundLesson(n, e)` in `lineRound.ts` (`rounding`, `dec-round`; `e` is the power of ten): the round numbers either side, the halfway mark, which side, then the digit rule as the shortcut. Exactly halfway rounds up.
  - `decCompareLesson(a, b, line)` in `lineDecCompare.ts` (`dec-compare`, strings): line up at the point, write 0s, compare place by place from the left, then check on the line.
  - `negMeaningLesson(context, n)` in `lineMeaning.ts` and `absLesson(n)` in `lineAbs.ts`.
  - `negAddLesson`, `negSubLesson`, `negDecLesson` in `lineSigned.ts` share `signedLesson` and `moveSteps`: whole numbers up to 10 apart are counted hops; anything else is a jump with its size on it, split at 0 when it crosses 0. Subtracting a negative is rewritten as adding its opposite before any hop. `lineFor` picks the line and always shows 0.

## The chart board
- A lesson with `board: 'chart'` is a `ChartLesson` (`types.ts`), drawn by `src/ui/learn/ChartBoard.tsx` (SVG, 640 units wide). It draws one of three pictures: a place value chart when the lesson has `columns`, a hundred grid when any step has `grid`, otherwise the steps' `dots`.
- A step is `{ say, digits?, groups?, box?, words?, dots?, grid?, note? }`. Digits and words add up over the steps; `dots`, `grid` and `note` each show the latest one; `box` shows on its own step only (repeat it on every step that needs it, so the last step has none).
  - Chart: `columns` are the headings left to right (cols count from the left, from 0), `groups` the headings over them ("Thousands"), shown from the first step with `groups: true`. `point` puts the decimal point in front of that column. `digits: [{ col, text, zero? }]`; `zero` is a 0 written in to hold a place (underlined as well as coloured). `words: [{ cols, text }]` go under their group, each group on a row of its own so long words never collide.
  - Dots: `dots: { blocks, arrow? }` is the whole picture at that step (the board works out what is new by comparing with the picture before). A `DotBlock` is `{ cols, cells, frame?, outline?, caption?, rowEnds?, rowNumbers?, counts?, split? }`. Cells are `dot` (first number), `ring` (second number), `gap` (dashed place a counter left) or `cross` (taken away), so shape tells them apart. `frame` is a ten frame (cols 5), `outline` a box round a group, `rowEnds` the count at the end of each row (the last is bold and underlined), `counts` a number under each counter of a one-row block, `split` a gap after that many columns. `arrow: { from, to, label }` hops between two blocks.
  - `grid: n` shades n of 100 small squares, a column at a time.
- The layout comes from the whole lesson (most blocks, tallest block, every word row and note), so nothing moves between steps. A caption wider than its block pushes the blocks apart. Keep a block to 9 counters a row and a chart to 9 columns.
- Every `say` and the board's label go through `speakMath` (`Learn.tsx`).
- Test helpers are in `tests/domain/learn/chartHelpers.ts` (`says`, `chartDigits`, `lastNote`, `lastDots`, `tally`, `shortSteps`).
- Writers and methods. Michael said (2026-12-17) that where two or more methods suit a skill, show them all: each example of a skill may use a different method, the easiest first. `dec-meaning` has four examples for that reason.
  - `chart.ts`: `readNumberLesson(n)` (`read-numbers`: groups of three, read each like a small number, then its name), plus the shared `groupsOf`, `chartFor`, `spokenNumber`, `PLACES`, `rep`, `count`.
  - `chartWrite.ts`: `writeNumberLesson(n)` (`type-spoken-numbers`: each group name ends a group; every group after the first gets 3 digits, 0s for what is not heard).
  - `chartValue.ts`: `placeValueLesson(n, place)` (`place-value`: the digit's column, then a 0 for each column to its right; the digit must be written once and not be 0).
  - `chartDecimal.ts`: `decMeaningLesson(whole, part, places)` (the last word names the column the last digit sits in) and `decGridLesson(hundredths)` (full columns are tenths).
  - `dotsAdd.ts`: `countOnLesson` (adding 1 to 4) and `makeTenLesson` (sums of 11 and up); both start from the bigger number.
  - `dotsSub.ts`: `takeAwayLesson` (10 or fewer), `throughTenLesson` (11 to 18), `thinkAdditionLesson`.
  - `dotsMul.ts`: `equalGroupsLesson(r, c)` (5 groups at most, the count so far under each), `arrayLesson(r, c)` (a step a row, so keep registered examples to 6 rows) and `breakApartLesson(r, c)` (rows split into 5 and the rest). `mul-facts` has four examples.
  - `dotsDiv.ts`: `shareLesson(total, groups)` (6 groups at most) and `rowsDivisionLesson(total, size)` (rows of the divisor until the total, then count the rows).
- `tests/ui/learn.test.tsx` uses `read-table` as its skill with no lesson yet; change it when session 12 gives that skill one.

## Second methods for the early skills (2026-12-17)
Sessions 1 to 5 were built before the "show every method that suits" ruling. Michael had ten of those skills given a second method. The first method's examples stay first; the new ones are registered after them. Tests: `countUp.test.ts`, `secondMethods.test.ts`, `secondMethods2.test.ts`, `tests/ui/learnOpenLine.test.tsx`.
- **Open number line:** `open: true` on a `NumberLineLesson` draws no marks or numbers of its own and spreads the places the steps use evenly, in order, not to scale (a jump of 2 beside a jump of 500). `min` and `max` are then only the two ends.
- `countUp.ts`: `countUpLesson(a, b, skillId)` (`sub-multidigit`, `sub-across-zeros`) and `changeCountUpLesson(paid, price)` (`money-change`, strings): jump to the next ten, hundred, thousand (10 cents, dollar) while that does not pass the top number, then one jump to it; add the jumps. Needs at least two jumps.
- `takeOne.ts`: `takeOneLesson(a, b)` (`sub-across-zeros`, lines): 1 off both numbers, so 700 − 438 is 699 − 437 with no borrowing. The top number must end in 00.
- `breakApart.ts`: `breakApartMultiplyLesson(a, b)` (`mul-multidigit`, one-digit `b`: 40 × 8 + 6 × 8) and `placesAddLesson(a, b)` (`add-multidigit`: each place on a side line, biggest first, then the totals; same number of digits).
- `partialQuotients.ts`: `partialQuotientsLesson(a, b)` (`div-long`, lines): chunks by place, biggest first, two side lines a chunk; two or three chunks, no remainder.
- `zeroPairs.ts`: `zeroPairsLesson(a, b)` (`neg-add`, chart dots): dots are positive, rings negative, the bigger group is the top row and pairs are crossed out. `signRule.ts`: `signRuleAddLesson(a, b)` for numbers too big to hop.
- `placeCompare.ts`: `placeCompareLesson(a, b, line)` (`compare-order`): more digits is larger, or else place by place from the left in a stack, then the line as a check.
- `decimalMultiplyLesson(a, b, 'estimate')`: places the point by rounding both numbers and multiplying (both must be 1 or more).
- `equalHops.ts`: `negTimesHopsLesson(a, b)` (`neg-mul-div`: −4 × 5 as 5 hops of −4 from 0) and `skipCountDivisionLesson(total, size)` (`div-facts`).

## The figure + lines board (session 10, 2026-12-17)
- A lesson with `board: 'figure'` is a `FigureLesson` (`types.ts`): the steps are lines-board steps (`FigureStep` extends `LinesStep`) plus `figure?: VisualSpec`, the question's own picture. `src/ui/learn/FigureBoard.tsx` draws the newest figure up to the step with `Visual` from `src/ui/student/Visual.tsx`, exactly as the question draws it (no copy, no refactor), beside the `LinesBoard`. Every line feature (fractions, `note`, `fresh`, `under`, bars) works as on the lines board, and every `say` is read through `speakMath`.
- A later `figure` takes the place of the last one (the end clock of a shift). A clock or dial sits beside the lines (`.wb-figure`, 14rem; a gauge 20rem); a ruler or money is wide and sits above them (`.wb-figure-wide`). A lesson with no figure is just lines (the unit conversions).
- `Visual`'s pictures cannot be marked up (no highlight on a hand or a tick), so the steps point at them in words: "the short hand is past the 4".
- Most working here is side lines (`note: true`): "Hour: 4", "$26.00 + $0.50 = $26.50". Keep a line under about 22 characters, or it wraps beside a clock on a Chromebook. Write cents as dollars ("$0.25"): `speakMath` reads "25¢" as "twenty-five¢".
- Test helpers are in `tests/domain/learn/figHelpers.ts` (`says`, `lines`, `lastFresh`, `shortSteps`); the board's UI test is `tests/ui/learnFigure.test.tsx`.
- Writers and methods (Michael, 2026-12-17: every method that suits, easiest first):
  - `clockRead.ts`: `readClockLesson(h, m, words?)` (`time-read`): the hour from the short hand (the number it has passed), the minutes by 5s and on by ones, the time with a colon; `words` adds "60 − 45 = 15, quarter to 3" (after half past only).
  - `elapsed.ts` (times are minutes of the day): `elapsedEndLesson(start, d, 'count' | 'apart')` (whole hours one at a time, then the minutes to the next hour; or hours and minutes added apart, 60 minutes traded for an hour, 12 taken away past noon, a morning start only) and `elapsedBetweenLesson(start, end, 'count' | 'subtract')` (jumps to the next hour, whole hours, minutes left; or end − start with 12 added to an afternoon hour and an hour traded for 60 minutes). Clock times use `clockText`, `dayTimeText` and `durationText` from `items/time.ts`: "in the morning", never a.m.
  - `moneyCount.ts`: `moneyCountLesson(bills, coins, 'count' | 'group', words?)` (`money-count`, cents): count on from the biggest, or group the same coins and multiply; `words` opens with the question in words and still draws the money.
  - `unitChoose.ts`: `chooseUnitLesson({ thing, choices, right, reason, question?, figure? })` (`units-choose`): what is measured (cross out other kinds), then each unit's size against something familiar (`UNIT_FACTS`; add a unit there before using it), then the given `reason`.
  - `convert.ts`: `convertLesson(n, from, to, 'fact' | 'proportion')` (`units-customary`, `units-metric`, plural unit names from `CUSTOMARY` and `METRIC` in `items/units.ts`, whole amounts only): the fact, then × for a smaller unit or ÷ for a bigger one (metric by writing or taking off 0s; what is left over becomes a fraction, then simplest form); or the fact and the question as a proportion, cross-multiply, divide.
  - `ruler.ts`: `rulerLesson(thing, units, ticksPerUnit, mark, unit?)` (`read-ruler`): the last whole inch, one space as 1/4 or 1/8 inch, the spaces past it, simplified, then together; a cm ruler is 10 mm a centimeter plus the spaces.
  - `gauge.ts`: `gaugeLesson(spec)` (`read-scale-gauge`, a Thermometer, Kitchen scale or Gas gauge spec): the numbers either side of the needle, the gap ÷ the spaces, then count on; a gas gauge counts spaces of the whole tank from E. The measuring cup has no lesson yet.
- **Geometry** (session 11, 2026-12-18, no board change). The figure is built with `shapeVisual`, `solidVisual` and `sideLabel` from `items/geometry/geoCommon.ts`, the same helpers the questions use, so a figure can carry `notToScale` exactly as the question does (test it with `toMatchObject`). `num(n)` in `areaRect.ts` writes every measure (commas, no float noise); `roundStep(exact, places, shown)` in `circles.ts` says a rounding half up with the digit that decides it. Pass the question text in; the writer adds `roundAsk` where the question would. Tests: `perimeter`, `areaRect`, `areaTriangle`, `areaComposite`, `circles`, `volumeBox`, `formulaSheet`, `pythagorean` `.test.ts`.
  - `perimeter.ts`: `rectPerimeterLesson(question, l, w, u, 'add' | 'double')` (all four sides one at a time; or 2 × l + 2 × w), `trianglePerimeterLesson`, `missingSideLesson(P, known, u)` (take off 2 × the known side, halve the rest).
  - `areaRect.ts`: `gridAreaLesson(cols, rows, u)` (count a row, count the rows, multiply) and `rectAreaLesson(question, l, w, u)` (a square when l = w).
  - `areaTriangle.ts`: `triAreaLesson(question, b, h, u, 'half' | 'halfFirst', slant?)` (b × h ÷ 2; or 1/2 × b × h halving an even base first; a slant side is named and left out) and `parallelogramAreaLesson(b, h, slant, u)`.
  - `areaComposite.ts`: `lShapeLesson(lead, {a…f}, missing, u, 'split' | 'subtract')` (the side with no number first: a, c from e; b, d from f; then a top and bottom piece, or the big rectangle less the corner), `houseLesson(building, w, h, roof)`, `holeLesson(names, l, w, a, b, u)`.
  - `circles.ts`: `circleLesson('circumference' | 'area', question, 'radius' | 'diameter', x, u, places, '3.14' | 'key')`: double a radius or halve a diameter first; area says "not r × 2". `'key'` shows the calculator's digits and refuses numbers where π and 3.14 round apart.
  - `volumeBox.ts`: `cubesLesson(cols, rows, layers, u)` and `boxVolumeLesson(question, l, w, h, u, 'base' | 'lwh')`.
  - `formulaSheet.ts`: `cylinderVolumeLesson` (3.14 only: the π key rounds apart on most cylinders), `trapezoidLesson`, `boxSurfaceLesson(…, 'faces' | 'formula')`. Cone, pyramid and sphere have no lesson yet.
  - `pythagorean.ts`: `pythagoreanLesson(question, given, u)`, `given` as `{ up, across }` (long side) or `{ long, up | across }` (a short side); a root that is not whole is rounded to the tenth.

## Steps
1. **Pick one method.** The one a teacher would write on a board for this skill. If two methods are common (borrowing vs counting up, long division vs partial quotients), ask Michael which one before writing anything.
2. **Check the board fits.** The stacked board has four rows (carry, top, bottom, sum) and right-aligned columns. It fits column addition, subtraction, and multiplying by one digit. Anything else (long division, fractions, number lines, order of operations) needs its own board: add a `board` kind to `Lesson`, a new component beside `Whiteboard`, and a UI test. Do not bend the stacked board to fit.
3. **Write a step writer, not a script.** A pure function `xLesson(a, b): Lesson` that builds every step from the numbers. Never hand-type the steps for one example.
4. **Write each step like a teacher talking.**
   - Step 1 sets the problem up. The last step says the whole result as a sentence and writes nothing.
   - One small action per step: one column, one move.
   - Name the place ("the tens"), say the arithmetic, say what to write: "Now the tens. The carried 1 plus 7 plus 5 is 13. Write 3 and carry the 1 to the hundreds."
   - `say` is 40 words at most, sentence case, plain words, no exclamation marks, no praise, no grade levels.
   - `marks` holds only what this step writes. Set `focusCol` to the column being worked on.
   - Colour is never the only cue (carried digits are also small and above the top number).
5. **Register three examples**, easiest first, in `EXAMPLES`. The first must show the hard part of the skill (a carry, a borrow). Include the edge cases the writer handles (carry out of the last column, numbers of different lengths). Use adult-sized numbers; do not reuse a question template's numbers.
6. **Read aloud.** `say` goes to `speak()` as written. If it holds a fraction, a sign or a power, pass it through `speakMath` so it is never read as "slash" or "point five zero".

## Tests (TDD, write them first)
- The exact `say` text of every step for one example.
- Each edge case the writer handles.
- A fast-check property over many inputs: the answer row read off the board equals the answer worked out independently; top and bottom rows equal the inputs; every `say` is 40 words or fewer with no "!"; every mark is inside `cols`.
- Update the `lessonFor` test's list of skills that have a lesson.
- New board kind only: a UI test like `tests/ui/learn.test.tsx`.

## Look at it
Tests do not show a crooked board. Render `<Learn skillId="…">` on a scratch page under `vite`, open it with Playwright (`channel: 'chrome'`), and screenshot step 2 and the last step in normal and high contrast. Delete the scratch files afterwards.

What worked: a root-level `scratch-learn.html` + `scratch-learn.tsx` (import the two Atkinson font css files and `src/ui/theme.css`, render `<Learn>` with `{ readAloud: 'off', reducedMotion: true }`, add `contrast-high` to `body` from a query parameter), served by the `math-check-in-fresh` preview (port 5174). In Playwright click "Next step" to reach a step; on the last step that button is gone. To make one contact sheet, write an HTML file next to the PNGs and open it by file URL (`setContent` will not load local images).

Over Remote Control the preview server does not get its approval. Then use one node script, run from the repo root, that starts vite itself (`createServer` from `vite`, a spare port, `server.listen()`), opens the scratch page with `chromium.launch({ channel: 'chrome' })` from `playwright`, takes the screenshots and closes both. Session 3 did this; its script may still be in the sessions' shared notes folder as `learn-shots.mjs` (arguments are `skill` or `skill:example`; `ALL=1` shoots every step, `COLS=8` sets the sheet's columns).

`npm test` takes about 3 minutes. The Negatives property tests (`tests/domain/errors.test.ts`, `tests/domain/items/negatives.test.ts`) can time out at 5 s when the machine is busy with something else (a dev server, Playwright); rerun those files alone before treating it as a real failure.

## Rules that bind
- Learn opens from the teacher's skill page and (ruling 2026-12-16, built in rollout session S, 2026-12-18) from the student's My progress screen, on Can do and Learning now blocks whose skill is in `LESSON_SKILLS` (`src/ui/student/Progress.tsx`; Learn's `backLabel` reads "Back to my progress" there). A new lesson needs no wiring for either. Never on the question screen during a check-in: that screen never shows right or wrong.
- Nothing in Learn is saved or scored. No network. No profile or backup changes.
- It follows the student's reduced motion, contrast, text size and read-aloud settings.

## Order for the remaining skills
Stacked board first, because it is already built: sessions 1 and 2 are done (subtraction, multiplying by one and two digits, decimals add, subtract and multiply, making change). Session 3 is done too (the division board: `div-long`, `dec-divide`). Session 4 is done as well (the lines board: `order-of-ops`, `exp-order-of-ops`, `exp-meaning`, `exp-evaluate`, `neg-mul-div`, `sci-notation`). Session 5 is done (the number line board, 11 skills from `number-line` to `neg-dec-add-sub`). Session 6 is done (the chart board: `read-numbers`, `type-spoken-numbers`, `place-value`, `dec-meaning` and the four facts skills). Session 7 is done (fractions and bar pictures on the lines board: `frac-meaning`, `frac-of-amount`, `frac-equivalent`, `frac-simplify`, `frac-compare`, `frac-add-sub-like`, `frac-mixed-improper`). Session 8 is done (fraction operations on the lines board: `frac-add-sub-unlike`, `frac-add-sub-mixed`, `frac-multiply`, `frac-divide`, `dec-frac-convert`). Session 9 is done (ratios and percents on the lines board: `ratio-meaning`, `unit-rate`, `proportion`, `pct-meaning`, `pct-convert`, `pct-of-number`, `pct-find`, `pct-applications`, `pct-change`). Session 10 is done (the figure + lines board: `time-read`, `time-elapsed`, `money-count`, `units-choose`, `units-customary`, `units-metric`, `read-ruler`, `read-scale-gauge`). Session 11 is done (geometry on the figure + lines board: `perimeter`, `area-rect`, `area-triangle`, `area-composite`, `circumference`, `circle-area`, `volume-box`, `formula-sheet`, `pythagorean`). Next is session 12, with the question's graph or table. Then one new board per session, as the rollout plan lists them. One strand per session keeps reviews small.

## Done check
Focused tests, then `npm test`, `npm run typecheck` and `npm run build`. The Learn button shows on the new skill and still shows on the earlier ones. Do not deploy (see checkpoint-and-deploy).
