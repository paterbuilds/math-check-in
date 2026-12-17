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
Stacked board first, because it is already built: sessions 1 and 2 are done (subtraction, multiplying by one and two digits, decimals add, subtract and multiply, making change). Session 3 is done too (the division board: `div-long`, `dec-divide`). Next is session 4, the lines board. Then one new board per session, as the rollout plan lists them. One strand per session keeps reviews small.

## Done check
Focused tests, then `npm test`, `npm run typecheck` and `npm run build`. The Learn button shows on the new skill and still shows on the earlier ones. Do not deploy (see checkpoint-and-deploy).
