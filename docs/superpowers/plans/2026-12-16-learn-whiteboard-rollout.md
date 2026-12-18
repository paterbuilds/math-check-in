# Learn whiteboard rollout: all 80 skills

Goal: every skill in `src/domain/skillmap/` has a Learn lesson. Done so far: `add-multidigit` (1 of 80).

Each session below is **one new chat**, on branch `learn-whiteboard`, using the `add-learn-lesson` skill. A session ends with: full suite, typecheck, build, screenshots shown, one commit per skill, push. No merge, no deploy.

The cost driver is the **board**, not the skill. Six boards cover everything. A session that builds a new board builds it for its first skill, then reuses it.

## Boards

| Board | Shows | Status |
|---|---|---|
| Stacked | Right-aligned columns, carry row | Built. Session 1 added cross-out, session 2 a decimal point and partial-product rows (both done) |
| Division | Long-division bracket, working going down | Built in session 3 (done), with decimal points and crossed-out points |
| Lines | One line of working per step, with a fraction token (number over number) | New, session 4. The big one: 40 skills use it |
| Number line | Ticks, labels, a point, hops | New, session 5 |
| Chart | Place-value chart; dot groups and arrays for facts | New, session 6 |
| Figure + lines | The question's own picture (shape, graph, clock, ruler) beside lines of working | New, session 10, reused in 11 and 12 |

## Sessions

| # | Board work | Skills | Count |
|---|---|---|---|
| 1 | Stacked + cross-out | `sub-multidigit`, `sub-across-zeros`, `mul-multidigit` (one-digit multiplier). **Done 2026-12-16** | 3 |
| 2 | Stacked + decimal point, partial-product rows | `mul-multidigit` (two-digit multiplier), `dec-add-sub`, `dec-multiply`, `money-change`. **Done 2026-12-17** | 3 new + 1 extended |
| 3 | Division (new) | `div-long`, `dec-divide`. **Done 2026-12-17** (standard bring-down; examples divide evenly) | 2 |
| 4 | Lines (new) | `order-of-ops`, `exp-meaning`, `exp-evaluate`, `exp-order-of-ops`, `sci-notation`, `neg-mul-div`. **Done 2026-12-17** (the board is text, not SVG; the fraction token is left for session 7) | 6 |
| 5 | Number line (new) | `number-line`, `compare-order`, `rounding`, `dec-compare`, `dec-round`, `neg-meaning`, `neg-compare`, `abs-value`, `neg-add`, `neg-subtract`, `neg-dec-add-sub`. **Done 2026-12-17** (rounding by the halfway mark, then the digit rule; subtracting a negative is rewritten as adding the opposite, then hops; decimals are lined up by place, then checked on the line) | 11 |
| 6 | Chart (new) | `read-numbers`, `type-spoken-numbers`, `place-value`, `dec-meaning`, `add-facts`, `sub-facts`, `mul-facts`, `div-facts`. **Done 2026-12-17** (more than one method where each suits a different fact: count on and make ten; take away, back through ten and think addition; equal groups, an array counted by rows and break apart; sharing out and rows of the divisor; a decimal on the chart and on a hundred grid) | 8 |
| 7 | Lines + fraction bar picture | `frac-meaning`, `frac-of-amount`, `frac-equivalent`, `frac-simplify`, `frac-compare`, `frac-add-sub-like`, `frac-mixed-improper`. **Done 2026-12-17** (a fraction is a kind of span and the bar picture sits above the lines; comparing is shown three ways: bars, a common denominator, cross-multiplying; simplest form in small steps and in one step; mixed numbers each way, with a picture first) | 7 |
| 8 | Lines (no new board) | `frac-add-sub-unlike`, `frac-add-sub-mixed`, `frac-multiply`, `frac-divide`, `dec-frac-convert`. **Done 2026-12-17** (more than one method each: the smallest common bottom number and multiplying the two; wholes and fractions apart and improper fractions first; multiply then simplify and divide first; a how-many-fit picture then flip and multiply; a decimal by place value, a fraction by making the bottom 10 or 100 and by dividing) | 5 |
| 9 | Lines (no new board) | `ratio-meaning`, `unit-rate`, `proportion`, `pct-meaning`, `pct-convert`, `pct-of-number`, `pct-find`, `pct-applications`, `pct-change`. **Done 2026-12-17** (every method that suits: a bar, equal ratios and a ratio table; times number, find one first and cross-multiplying; percent of a number built from 10% and 1% and as a decimal; the percent and the whole two ways each; discounts, tax and interest in two steps and a sale price in one) | 9 |
| 10 | Figure + lines (new) | `time-read`, `time-elapsed`, `money-count`, `units-choose`, `units-customary`, `units-metric`, `read-ruler`, `read-scale-gauge`. **Done 2026-12-17** (the question's own picture reused as it is; every method that suits: hours then minutes counted by 5s, and past and to; counting up and hours and minutes apart; counting on and grouping coins; what is measured, then size; the fact and a proportion; whole inches then spaces; the numbers either side, then one space) | 8 |
| 11 | Figure + lines | `perimeter`, `area-rect`, `area-triangle`, `area-composite`, `circumference`, `circle-area`, `volume-box`, `formula-sheet`, `pythagorean`. **Done 2026-12-18** (the question's own shape, circle, box or right triangle, reused as it is; every method that suits: adding all sides and 2 × length + 2 × width; counting squares and length × width; base × height ÷ 2 and halving first; splitting and subtracting; 3.14 and the π key; layers and length × width × height; the box's faces in pairs and the sheet's formula; squares, then the square root) | 9 |
| 12 | Figure + lines | `read-table`, `read-bar-graph`, `read-line-graph`, `read-pie-chart`, `mode-range`, `median`, `mean`, `probability`. **Done 2026-12-18** (the question's own table, graph, pie or dot plot; graphs, pies and dot plots sit above the lines; every method that suits: row then column, two cells added or taken away; a bar or point on a gridline or halfway, how many more by subtracting and by counting gridlines, the biggest drop step by step; the largest slice, a slice's amount from 10% and as a decimal, two slices added; mode from the tallest stack and from the list in order, range; median by crossing off ends, the middle two halved, counting to (n + 1) ÷ 2 on a list and a dot plot; mean by add and divide, to the cent, and by evening out; probability from a story, from a table with no total, and as a fraction, decimal and percent) | 8 |
| 13 | Figure + lines | `sqrt`, the one skill the plan missed. **Done 2026-12-18** (the question's tile square, counting one side; try round numbers, then get closer, in a story; 0s off in pairs for 2,500; between two whole numbers from the squares either side; every lesson ends with the check, never "press √") | 1 |

Total: 79 new + the 1 done = 80.

Order matters only here: 1 before 2 and 3; 4 before 7, 8, 9; 10 before 11 and 12. Sessions 5 and 6 can go any time.

Split a session in two if it runs long (5, 9 and 11 are the likely ones). Never join two.

## Keeping each session cheap

- **Start a new chat for every session.** Paste the prompt below; do not carry history across.
- **Method questions first, all in one message.** The session asks them before any code, then does not stop again until screenshots.
- **One step writer serves several skills** where the method is the same (the percent writers, the area formulas, the three graph readers). Write it once, register examples per skill.
- **Only the first skill on a new board gets the wording shown for sign-off.** The rest follow its pattern and are checked from the screenshots.
- **Screenshots: one contact sheet per session**, not four images per skill.
- **Fix the skill file when a session learns something**, so the next chat does not relearn it.

## Method choices to settle (asked at the start of the session shown)

| Session | Choice |
|---|---|
| 3 | Long division: standard bring-down, or partial quotients |
| 5 | Subtracting a negative: "add the opposite" rule, or hops on the line |
| 6 | Facts: which strategy per operation (count on, make ten, arrays, skip-count) |
| 7 | Compare fractions: common denominator, or cross-multiply |
| 8 | Unlike denominators: lowest common denominator, or multiply the two |
| 9 | Percent of a number: change to a decimal, or build from 10% and 1% |
| 10 | Unit conversions: multiply or divide by the fact, or set up a proportion. Settled 2026-12-17: both, the fact first |

## Not checked yet

- Checked in session 10 (2026-12-17): `Visual` in `src/ui/student/Visual.tsx` takes a plain `VisualSpec`, so Learn shows the clock, money, ruler and gauge exactly as the questions draw them. No refactor and no session 10b. Shapes and graphs go through the same `Visual`, so sessions 11 and 12 can reuse them the same way.
## Session S: Learn on the student's progress screen (decided 2026-12-16)

**Done 2026-12-18.** Ruling (Michael, 2026-12-16), recorded here as the rollout's ledger: the student opens Learn from My progress, on a Can do or Learning now block whose skill has a lesson; the button reads "Learn" (named "Learn <skill>" for screen readers) and Learn's back button reads "Back to my progress". Built in `src/ui/student/Progress.tsx` (Learn's new `backLabel` prop), tested in `tests/ui/progressLearn.test.tsx` and offline on the built app in `tests/e2e/offline.spec.ts`. Blocks snap in on the first view only, not again after coming back from Learn.

Michael's ruling: the student gets the Learn button on "My progress" (`src/ui/student/Progress.tsx`). It stays on the teacher's skill page too. Small session, own chat, any time after session 1.

- A block in "Learning now" or "Can do" whose skill has a lesson shows a Learn button. Blocks without a lesson show none, so the screen fills in as sessions land.
- That screen already lists only Can do and Learning now, so no Not yet skill is ever named. Learn itself shows a worked example only: nothing right or wrong, nothing saved or scored.
- Not on the question screen during a check-in.
- Back from Learn returns to My progress. Learn follows the student's read-aloud, contrast, text size and motion settings (already true).
- Tests: button shows only for skills in `LESSON_SKILLS`; opens Learn and returns; nothing written to the profile; Playwright check on the built app. Record the ruling in the ledger.

## Prompt for sessions 2 to 12

```
Use the add-learn-lesson project skill. Work on the learn-whiteboard branch.
Read docs/superpowers/plans/2026-12-16-learn-whiteboard-rollout.md, session N only.

Before code: ask me the method choices for this session in one message. If the
session builds a new board, show me the board design and the exact step wording
for one example of the first skill, and wait for my OK.

Then, per skill: TDD as the skill file says, three examples easiest first, one commit.
At the end: one contact sheet of screenshots (step 2 and last step, normal and
high contrast, every skill), full suite, typecheck, build, push.
Tick the session off in the plan file. Do not merge, do not deploy, do not start
the next session.
```

## Deploys

- 2026-12-18: sessions 1 to 11 deployed to math-check-in.netlify.app from branch `learn-whiteboard` at caf0cda, asset `assets/index-DhuAGPXh.js`. Live is ahead of master (97 commits): merge `learn-whiteboard` to master.
- 2026-12-18: session S (Learn on My progress) deployed from `learn-whiteboard` at f48139c, asset `assets/index-DfmBO-92.js`. Live is ahead of master (99 commits): merge `learn-whiteboard` to master.
- 2026-12-18: session S was merged to master at 2c292d8. Session 12 (data skills) was merged to master at d782daf and deployed from 7c83a32 (same code), asset `assets/index-YiapPJiH.js`. Live matches master.
- 2026-12-18: session 13 (square roots) was merged to master at 3b8af50 and deployed from 6bbe1b3 (same code), asset `assets/index-CEbwnCgS.js`. Live matches master.
