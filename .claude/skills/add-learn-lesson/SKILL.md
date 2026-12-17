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
- **Session 7, the fraction token:** add fields to `Span` (say `num` and `den`, each a string) and teach three places about them: `spanText` in `lines.ts` (write "3/4" so `speakMath` reads "three fourths"), `drawSpan` in `LinesBoard.tsx` (an inline-flex column: number, a border for the bar, number), and `LINE_EM` (a line holding a fraction is taller, so the board's height sum must count it, as it does for `hops`). Nothing else assumes a span is plain text. `under` and `fresh` then work on fractions with no change.
- Sessions 8 and 9 need no board change: build lines with `row`, use `note` for side working, and copy the tests in `tests/domain/learn/order.test.ts` (its `lines` and `unders` helpers).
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

Over Remote Control the preview server does not get its approval. Then use one node script, run from the repo root, that starts vite itself (`createServer` from `vite`, a spare port, `server.listen()`), opens the scratch page with `chromium.launch({ channel: 'chrome' })` from `playwright`, takes the screenshots and closes both. Session 3 did this; its script may still be in the sessions' shared notes folder as `learn-shots.mjs`.

`npm test` takes about 3 minutes. The Negatives property tests (`tests/domain/errors.test.ts`, `tests/domain/items/negatives.test.ts`) can time out at 5 s when the machine is busy with something else (a dev server, Playwright); rerun those files alone before treating it as a real failure.

## Rules that bind
- Learn opens from the teacher's skill page and (ruling 2026-12-16, built in rollout session S) from the student's My progress screen, on Can do and Learning now blocks. Never on the question screen during a check-in: that screen never shows right or wrong.
- Nothing in Learn is saved or scored. No network. No profile or backup changes.
- It follows the student's reduced motion, contrast, text size and read-aloud settings.

## Order for the remaining skills
Stacked board first, because it is already built: sessions 1 and 2 are done (subtraction, multiplying by one and two digits, decimals add, subtract and multiply, making change). Session 3 is done too (the division board: `div-long`, `dec-divide`). Session 4 is done as well (the lines board: `order-of-ops`, `exp-order-of-ops`, `exp-meaning`, `exp-evaluate`, `neg-mul-div`, `sci-notation`). Session 5 is done (the number line board, 11 skills from `number-line` to `neg-dec-add-sub`). Next is session 6, the chart. Then one new board per session, as the rollout plan lists them. One strand per session keeps reviews small.

## Done check
Focused tests, then `npm test`, `npm run typecheck` and `npm run build`. The Learn button shows on the new skill and still shows on the earlier ones. Do not deploy (see checkpoint-and-deploy).
