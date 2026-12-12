# Stage 5 — Geometry, Data and Statistics — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The diagnostic gains a Data and statistics strand (8 skills) and a Geometry strand (9 skills). It draws tables, graphs, shapes and solids, and offers a GED formula sheet and a calculator with √, x² and π. The teacher sees two new error types: "Wrong formula or measure" and "Misread the picture or table". Stage 1–4 data keeps working with identical statuses.

**Architecture:** Same layers as Stages 1–4. The work runs in three phases:
- **Foundation** (Tasks F1–F4, the controller session) splits every shared file so the two strands own separate files.
- **Data** (Tasks D1–D6) and **Geometry** (Tasks G1–G9) then run in parallel in two sessions, each in its own worktree and branch.
- **Integration** (Tasks I1–I3, back in the controller session) merges them, measures the combined engine, reviews the whole branch and stops at the user checkpoint.

**Tech Stack:** unchanged. TypeScript 5, Vite 6, Preact 10, Vitest, fast-check, `idb`, `vite-plugin-pwa`, `vite-plugin-singlefile`, Playwright (system Chrome).

**Spec:** `docs/superpowers/specs/2026-12-11-stage5-geometry-and-data-design.md` (Stage 5). It sits on top of the Stage 4, 3 and 2 designs and the parent design. `docs/superpowers/current-design.md` says what holds now. Executors read the Stage 5 design and `current-design.md` first. Every ruling in `docs/superpowers/decisions.md` binds, including the cue-battery rulings 4-T7, 4-T8, 4-T10 and 4-T12. New rulings are numbered F1… (foundation and integration), D1… (Data) and G1… (Geometry), each in its part's ledger. Follow `.claude/skills/add-ged-questions/SKILL.md` for every template task.

## Global Constraints

- Everything in `CLAUDE.md` and `docs/superpowers/handoff/global-constraints.md` binds:
  - the student-screen rules;
  - adult contexts;
  - prompts of ≤ 40 words, sentence case, no exclamation marks;
  - the mastery rule (p ≥ 0.90, ≥ 4 questions, ≥ 2 formats of correct answers);
  - "Not yet" needs ≥ 2 misses (U-1210c).

  No mastery rule changes.
- Strand ids, order and entries: `geometry` is order 9 with entries `['area-triangle', 'circle-area', 'pythagorean']`; `data` is order 10 with entries `['read-bar-graph', 'median']`. Each part may change its own entries with a ruling, in its own skill file (Task F2).
- Colours: distinct from the eight in use (`#378ADD`, `#7F77DD`, `#1D9E75`, `#D85A30`, `#C9A227`, `#D4537E`, `#3CB4C8`, `#8FAA3C`), and passing the existing contrast test.
- Calculator on for exactly `mean`, `area-composite`, `circumference`, `circle-area`, `volume-box`, `formula-sheet` and `pythagorean`. `formulaSheet: true` is set on every Geometry skill and on no other.
- Geometry and Data have no prerequisites on each other. No Stage 1–4 skill gains a Stage 5 prerequisite.
- Ranges (design §7):
  - **Calculator-off geometry:** whole numbers ≤ 3 digits; triangle base × height even.
  - **Calculator-on geometry:** at most 1 decimal place in given lengths; whole radii ≤ 20 or 1-place decimals; Pythagorean legs ≤ 30.
  - **Data:** exact answers only. Means have ≤ 2 places; 3–8 values, each ≤ 4 digits or money to the cent.
- Rounded answers (design §8.4):
  - Only items involving π, or a non-whole square root, ask for a rounding.
  - The key is the exact value rounded half-up, worked out exactly on BigInt or `Dec`, never as a float compare.
  - With π, the key uses both π = 3.14 and `Math.PI`. Since `Math.PI` is not exact, round it from a 15-digit decimal constant.
  - Unrounded entries are refused.
- The student never types a unit; the prompt names it.
- Backups stay `schema: 1`; every change is additive. `stage1-`, `stage2-` and `stage3-backup.json` and the new `stage4-backup.json` are never regenerated, and each imports with identical statuses and baseline figures.
- Determinism: `nextItem(state, seed)` stays pure. Atomicity: one `Repo.commitAnswer` per answer.
- **File ownership after the foundation** (design §13.1): a part edits only its own files. The shared files are `types.ts`, `strands.ts`, `skillmap/index.ts`, `items/index.ts`, `classify.ts`, `Visual.tsx`, `config.ts`, `engine.test.ts`, `skillmap.test.ts`, `exportImport.ts`, `tests/helpers/*` except the part's own bound file, `decisions.md`, `current-design.md` and the other part's files. A change to any of them stops the task: message the controller session. Only the Geometry part edits `theme.css`, and only for the calculator grid and the formula-sheet panel.
- Commands: Bash tool, or `npx.cmd` in PowerShell. Typecheck `npm run typecheck`; tests `npx vitest run <path>`.
- Commit per task with `git -c user.email=claude@local -c user.name=Claude commit`, message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. **Each part's ledger is committed in the same commit as each task, or right after it**, so a fresh session can resume from the branch alone. Never push, merge to master or deploy without the user's yes.

## Review Focus

1. **A bar or point between gridlines.**
   - A bar ending on a half step (a scale of 10, bar at 35) must be drawn exactly there and be readable.
   - The key is 35, and 30 or 40 are tagged `misread` choices.
   - A bar is never drawn at a value the scale cannot show (D1 test: every bar value is a multiple of step / 2; D2 test: the key equals the drawn value).
2. **The π key versus 3.14.**
   - A student who presses π and rounds as asked is right.
   - So is one who uses 3.14.
   - One who types the unrounded value is graded wrong and classified `unknown`, never `formula`.
   - G2 tests every case, including an x.x5 boundary where the two values round differently.
3. **Read-aloud gives away the picture.**
   - No read-a-graph or read-a-table item's `speak` contains a value printed on the picture.
   - No shape item's aria-label contains a number.
   - D2 and G1 each add a property test over their templates and visuals.
4. **Small screen, both panels.**
   - With the calculator and the formula sheet both open on a 1366 × 650 Chromebook viewport, the answer entry and Done stay reachable by scrolling.
   - Each panel closes with Escape and its button.
   - G3 adds an e2e check.
5. **Median of an even count, mean in money.**
   - "Median of 4, 7, 9, 12" types 8 on the decimal pad.
   - "Median of 3, 4, 6, 9" types 5.
   - "Median of 3, 4, 5, 8" types 4.5.
   - A mean of money amounts types to the cent.
   - The pad is the decimal or money pad whenever the answer could have places, so the pad never tells the student "this one is whole" (D4 test).

---

## File Structure

```
src/domain/
  types.ts                 + StrandId 'geometry' | 'data'; ErrorType 'formula' | 'misread'; Skill.formulaSheet;
                             Item.geoOperands / dataOperands; decimal answer alsoAccept; 9 VisualSpec kinds (F2/F3)
  skillmap/geometry.ts (F2 empty → G4..G8)   GEOMETRY_SKILLS, GEOMETRY_ENTRIES
  skillmap/data.ts     (F2 empty → D2..D5)   DATA_SKILLS, DATA_ENTRIES
  skillmap/strands.ts      two strands, entries read from the two files
  items/geometry/index.ts  registerGeometry()  (F2 stub; G owns the folder)
  items/data/index.ts      registerData()      (F2 stub; D owns the folder)
  errors/classify.ts       dispatch: classifyGeometry / classifyData before the generic rules (F2)
  errors/geometry.ts, errors/data.ts   (F2 stubs returning null)
  answers.ts               alsoAccept grading (G2)
  speakMath.ts             units, π (G2)
src/ui/student/
  Visual.tsx               dispatch to visuals/geometry.tsx and visuals/data.tsx (F3)
  visuals/data.tsx, data.css           (F3 stub → D1)
  visuals/geometry.tsx, geometry.css   (F3 stub → G1)
  Calculator.tsx           √, x², π (G2)
  FormulaSheet.tsx (new)   the panel (G3); Question.tsx button (G3)
src/ui/teacher/view.ts     ERROR_LABEL formula, misread (F2); SkillDetail.tsx unsimplified for fraction answers (F2)
src/storage/exportImport.ts  accepts alsoAccept (F2)
tests/helpers/simStudent.ts      (F4) simStudent, run, ALL_UNITS
tests/helpers/bounds/{base,data,geometry}.ts (F4)
tests/helpers/pictureCues.ts     (F3)
tests/fixtures/makeStage4Fixture.gen.test.ts, stage4-backup.json, speak-stage4.hashes.json (F1)
docs/superpowers/handoff/stage5-sdd-ledger.md, stage5-data-ledger.md, stage5-geometry-ledger.md
```

---

## Part F — Foundation (controller session, branch `plan/stage5-geometry-and-data` from master)

### Task F1: Stage 4 backup fixture, Stage 4 speak hashes, baseline figures (no source change)

**Files:**
- Create: `tests/fixtures/makeStage4Fixture.gen.test.ts`, `tests/fixtures/stage4-backup.json`, `tests/fixtures/speak-stage4.hashes.json`
- Modify: `tests/fixtures/makeSpeakSnapshot.gen.test.ts` (so it can also write a Stage 4 hash file)
- Create: `docs/superpowers/handoff/stage5-sdd-ledger.md`

**Interfaces:**
- Produces: `stage4-backup.json` with the same shape as `stage3-backup.json`: `{ backup, expectedStatuses, expectedBaselinePct, now }`.
- Produces: `speak-stage4.hashes.json`, mapping template id → SHA-256 of its 200 seeds' `speak` joined by "\n", for the Negatives and Exponents templates (4-T1 format).

- [ ] **Step 1:** Write `makeStage4Fixture.gen.test.ts` by copying `makeStage3Fixture.gen.test.ts`. It does nothing unless `MAKE_FIXTURE=4`, and refuses to overwrite.
  - The student knows Stages 1–3 as in the Stage 3 fixture, plus `neg-meaning`, `neg-add` and `exp-meaning`, and fails `sci-notation`.
  - The fixture must contain a mastered Negatives or Exponents skill, a not-yet one, a typed signed answer (`given` starting "-"), a typed scientific-notation answer, a response with `error: 'sign'`, a `skillBaselineAt` record and a pending item.
  - Try seeds 1–200; record the seed used.
- [ ] **Step 2: Run** `MAKE_FIXTURE=4 npx vitest run tests/fixtures/makeStage4Fixture.gen.test.ts` on master `108ee9b` source, unchanged. Check each item from Step 1.
- [ ] **Step 3:** Extend the speak-snapshot generator to write `speak-stage4.hashes.json` for `negatives` and `exponents` templates. Run it.
- [ ] **Step 4: Write the failing-then-passing guard tests.**
  - The existing import test is extended to `stage4-backup.json`, with identical `expectedStatuses` and `expectedBaselinePct`.
  - The existing speak-hash test is extended to the Stage 4 hash file. Each failure names the changed template.
- [ ] **Step 5: Measure** the knows-everything figures (5% slips, seeds 1–20, run seed 7). Record seed 17's count (expect 228), mean, max and min, and the not-yet rate in `stage5-sdd-ledger.md`.
- [ ] **Step 6: Commit** the generator, the fixtures, the tests and the ledger: `test: stage 4 backup fixture and speak hashes`.

### Task F2: Shared types, strands, error types, empty-strand tolerance

**Files:**
- Modify: `src/domain/types.ts`, `src/domain/skillmap/strands.ts`, `src/domain/skillmap/index.ts`, `src/domain/items/index.ts`, `src/domain/errors/classify.ts`, `src/ui/teacher/view.ts`, `src/ui/teacher/SkillDetail.tsx`, `src/ui/teacher/Preview.tsx`, `src/storage/exportImport.ts`, plus any level or strand-list code that assumes a strand has skills
- Create: `src/domain/skillmap/geometry.ts`, `src/domain/skillmap/data.ts`, `src/domain/items/geometry/index.ts`, `src/domain/items/data/index.ts`, `src/domain/errors/geometry.ts`, `src/domain/errors/data.ts`
- Test: `tests/domain/skillmap.test.ts`, `tests/domain/errors.test.ts`, `tests/storage/*` (import), `tests/ui/preview.test.tsx`, `tests/ui/teacher.test.tsx`

**Interfaces (Produces, used by every later task):**
```ts
// types.ts
export type StrandId = … | 'geometry' | 'data'
export type ErrorType = … | 'formula' | 'misread'          // ERROR_TYPES order: …, 'sign', 'formula', 'misread', 'unknown'
interface Skill { …; formulaSheet?: true }
// Answer 'decimal' gains: alsoAccept?: Dec[]              (another exact value graded correct; additive)
interface Item {
  …
  /** Geometry items: the figure, what is asked and its dimensions (numbers as given). Vocabulary owned by errors/geometry.ts. */
  geoOperands?: { figure: string; ask: string; dims: Record<string, number> }
  /** Data items: what is asked and the values it reads (table cells, bar values, the list). Vocabulary owned by errors/data.ts. */
  dataOperands?: { ask: string; values: number[]; labels?: string[] }
}
// skillmap/geometry.ts and data.ts
export const GEOMETRY_SKILLS: Skill[] = []; export const GEOMETRY_ENTRIES: string[] = []
export const DATA_SKILLS: Skill[] = [];     export const DATA_ENTRIES: string[] = []
// items/geometry/index.ts, items/data/index.ts
export function registerGeometry(): void   // registers nothing yet; registerAllTemplates calls it
export function registerData(): void
// errors/geometry.ts, errors/data.ts
export function classifyGeometry(item: Item, given: string): ErrorType | null   // null = not mine / no match
export function classifyData(item: Item, given: string): ErrorType | null
```
- `classifyError` calls `classifyGeometry` when `item.geoOperands` is set, and `classifyData` when `item.dataOperands` is set. Either runs after the item's own tagged choices and before the generic rules; a non-null result wins.
- `ERROR_LABEL.formula = 'Wrong formula or measure'`; `ERROR_LABEL.misread = 'Misread the picture or table'`.

- [ ] **Step 1: Write failing tests:**
  - `STRANDS` has 10 strands, with geometry at order 9 and data at order 10. Their colours are new and pass the contrast test.
  - `skillmap.test.ts` reads Stage 5 entries from `GEOMETRY_ENTRIES` and `DATA_ENTRIES` (each entry exists in its strand once the list is non-empty).
  - The acyclicity test covers 10 strands.
  - `ERROR_LABEL` has `formula` and `misread`.
  - An import with a response whose `error` is `'formula'`, and an item answer with `alsoAccept`, is accepted.
  - The Preview opens with geometry and data skill lists empty, without crashing, and hides strands with no measurable skills.
  - `SkillDetail` shows the unsimplified count for a non-Fractions skill whose responses carry the note.
- [ ] **Step 2: Run them**: `npx vitest run tests/domain/skillmap.test.ts tests/domain/errors.test.ts tests/ui/preview.test.tsx tests/ui/teacher.test.tsx tests/storage`. FAIL as expected.
- [ ] **Step 3: Implement** the interfaces above.
  - `strands.ts` imports `GEOMETRY_ENTRIES` and `DATA_ENTRIES`.
  - `Preview.tsx` and any strand list, level or "where struggles start" code skip a strand with no measurable skills.
  - `SkillDetail.tsx`'s Fractions-only condition becomes "the skill has responses with the unsimplified note".
- [ ] **Step 4: Run** the full suite and typecheck. All Stage 1–4 tests and all four fixtures pass unchanged.
- [ ] **Step 5: Commit** with the ledger: `feat: stage 5 strands, error types and shared types`.

### Task F3: Picture types, renderer split, picture cue helper

**Files:**
- Modify: `src/domain/types.ts`, `src/ui/student/Visual.tsx`
- Create: `src/ui/student/visuals/data.tsx`, `src/ui/student/visuals/data.css`, `src/ui/student/visuals/geometry.tsx`, `src/ui/student/visuals/geometry.css`, `tests/helpers/pictureCues.ts`, `tests/helpers/pictureCues.test.ts`

**Interfaces (Produces):**
```ts
// VisualSpec gains (all numbers as shown; labels are display text):
| { kind: 'dataTable'; title?: string; columns: string[]; rows: string[][] }          // ≤ 6 rows × 5 columns incl. the label column
| { kind: 'barGraph'; title: string; valueLabel: string; categories: string[]; values: number[]; max: number; step: number; horizontal?: true }
| { kind: 'lineGraph'; title: string; valueLabel: string; categories: string[]; series: { label: string; values: number[] }[]; min: number; max: number; step: number }
| { kind: 'pieChart'; title: string; slices: { label: string; percent: number }[]; total?: { value: number; unit: string } }  // percents sum to 100
| { kind: 'dotPlot'; label: string; min: number; max: number; values: number[] }      // ≤ 20 values, whole numbers
| { kind: 'shape2d'; shape: Shape2d; labels: Partial<Record<Shape2dLabel, string>>; notToScale?: true }
| { kind: 'circle'; show: 'radius' | 'diameter'; label: string; part?: 'half' | 'quarter' }
| { kind: 'solid'; solid: 'box' | 'cylinder' | 'cone' | 'pyramid' | 'sphere'; labels: Partial<Record<'length' | 'width' | 'height' | 'radius' | 'diameter' | 'slant', string>>; notToScale?: true }
| { kind: 'unitGrid'; cols: number; rows: number; layers?: number }                  // unit squares, or unit cubes when layers
export type Shape2d = 'rectangle' | 'square' | 'triangle' | 'rightTriangle' | 'parallelogram' | 'trapezoid' | 'lShape' | 'houseShape'
export type Shape2dLabel = 'width' | 'height' | 'base' | 'side' | 'slant' | 'top' | 'bottom' | 'legA' | 'legB' | 'hyp' | 'a' | 'b' | 'c' | 'd' | 'e' | 'f'
// visuals/data.tsx and geometry.tsx
export function renderDataVisual(v: DataVisual): preact.JSX.Element      // F3: a placeholder <figure> with the generic aria-label
export function renderGeometryVisual(v: GeometryVisual): preact.JSX.Element
// pictureCues.ts
export function printedNumbers(v: VisualSpec): number[]                  // every number a student can read on the picture
export function graphValues(v: VisualSpec): { label: string; value: number }[] | null   // bars, slices (percent), points (all series), table numbers
export function pictureCueRates(items: Item[]): CueRates                 // tallest, shortest, first category, last category, printed value
```
- Label keys per shape:
  - rectangle and square: `width`, `height`;
  - triangle: `base`, `height`, optional `side`/`slant`;
  - rightTriangle: `legA`, `legB`, `hyp`;
  - parallelogram: `base`, `height`, `slant`;
  - trapezoid: `top`, `bottom`, `height`;
  - lShape: `a`…`f`, clockwise from the top edge;
  - houseShape (a rectangle with a triangle on top): `width`, `height`, plus `slant` for the roof's height.
- `pictureCueRates` uses the same averaging and `cueBound` as `cueBattery.ts`. It is exported so both parts' batteries call it on choice items whose visual has values.

- [ ] **Step 1: Write failing tests:**
  - `Visual` renders each new kind through the right file. A placeholder `figure` with role `img` and an aria-label carries no digits.
  - `printedNumbers` and `graphValues` work on hand-built specs of every kind.
  - `pictureCueRates` scores "key = tallest bar" at 100% on a hand-built set where it is, and at 1/n on a balanced set.
- [ ] **Step 2: Run** `npx vitest run tests/helpers/pictureCues.test.ts tests/ui/student.test.tsx`. FAIL as expected.
- [ ] **Step 3: Implement.** `Visual.tsx` keeps its existing cases and adds the dispatch only. The CSS files are imported by their `.tsx` and are empty apart from a comment.
- [ ] **Step 4: Run** the full suite and typecheck.
- [ ] **Step 5: Commit** with the ledger: `feat: stage 5 picture types and picture cue helper`.

### Task F4: Engine tests that survive new templates; per-part bounds; part ledgers

**Files:**
- Create: `tests/helpers/simStudent.ts`, `tests/helpers/bounds/base.ts`, `tests/helpers/bounds/data.ts`, `tests/helpers/bounds/geometry.ts`, `docs/superpowers/handoff/stage5-data-ledger.md`, `docs/superpowers/handoff/stage5-geometry-ledger.md`
- Modify: `tests/domain/engine.test.ts`

**Interfaces (Produces):**
```ts
// simStudent.ts (moved out of engine.test.ts, unchanged behaviour)
export function simStudent(knows: Set<string>, slip?: number, seed?: number): Student
export function run(student: Student, start?: EngineState, seed?: number, max?: number): Run
export function allUnits(): string[]          // every measurable unit of SKILLS at call time
export function emptyState(over?: Partial<EngineState>): EngineState
// bounds
export const BASE_BOUND = 245                  // base.ts
export const DATA_ALLOWANCE = 0                // data.ts — owned by the Data part
export const GEOMETRY_ALLOWANCE = 0            // geometry.ts — owned by the Geometry part
export const KNOWS_EVERYTHING_BOUND = BASE_BOUND + DATA_ALLOWANCE + GEOMETRY_ALLOWANCE   // base.ts
```
- [ ] **Step 1: Rewrite** the fixed-seed premise tests in `engine.test.ts`, so that a new template anywhere cannot break them:
  - "knows everything finishes with every unit mastered or assumed, spot-checks ran and stay assumed" runs with **slip 0**.
  - "asks ≤ bound questions" runs over seeds 1–20 with 5% slips, asserting the max ≤ `KNOWS_EVERYTHING_BOUND`.
  - The not-yet rate checks (≤ 2% of tested units, none on one miss) run over seeds 1–20.
  - Any other test that depends on seed 17 avoiding slips uses slip 0, or states its premise and searches seeds 1–50 for one that meets it.
  - Record in the ledger each test changed and why (4-T3, 4-T5 history: the seed was moved twice because of this).
- [ ] **Step 2: Run** `npx vitest run tests/domain/engine.test.ts`. PASS, with figures equal to Task F1's.
- [ ] **Step 3: Prove** robustness: temporarily register 5 throwaway templates for a new dummy skill in a scratch test (not committed). Run the engine tests: PASS. Remove it.
- [ ] **Step 4: Write the two part ledgers.** Each has a header (branch, base commit, the file-ownership list, how to resume: "read this ledger, then continue at the first task not marked complete") and the measurement baseline from F1.
- [ ] **Step 5: Full suite**, typecheck, both builds, Playwright. Record the figures.
- [ ] **Step 6: Commit** with the ledger: `test: stage 5 engine helpers, per-part bounds, part ledgers`. Record this commit as **BASE** in all three ledgers.

### Foundation hand-off (controller)

Start two sessions (`start_session`, initiation "user_asked", context "fresh", `use_worktree: true`, source branch `plan/stage5-geometry-and-data` at BASE):
- **Stage 5 Data**: branch `plan/stage5-data`, Tasks D1–D6.
- **Stage 5 Geometry**: branch `plan/stage5-geometry`, Tasks G1–G9.

Each brief contains:
- the plan path and its own task range;
- "read the design, `current-design.md`, `decisions.md` and your ledger first";
- the file-ownership rule;
- "message the controller (this session's id) for any shared-file change; never edit one";
- "use subagent-driven development, Opus implementers and reviewers for template, classifier, picture and calculator tasks, Sonnet otherwise";
- "commit your ledger with every task";
- "stop when your last task is complete, do not merge".

A shared-file request from a part is made by the controller on `plan/stage5-geometry-and-data`, and both parts merge it in (`git merge plan/stage5-geometry-and-data`). The controller records each request as an F ruling.

---

## Part D — Data and statistics (session "Stage 5 Data", branch `plan/stage5-data`)

Every template task, D2–D5:
- adds its skill rows to `DATA_SKILLS` (spec §7.1 ids, names, prerequisites, formats, calculator), with all of a skill's formats covered in that task;
- adds its templates to `items/data/` and registers them in `registerData()`;
- tags every distractor and makes it classify to its own tag through `classifyData`;
- adds the templates to its cue battery file `tests/domain/items/cueBatteryData.test.ts`, which runs the generic battery and `pictureCueRates` at n = 2, 3, 4 and keeps its own `ALWAYS_TYPED` list;
- runs `engine.data.test.ts` and records the knows-everything figures in the Data ledger, raising `DATA_ALLOWANCE` to the measured max − `BASE_BOUND` + 20 if needed (never lower);
- writes answer-key property tests (≥ 500 seeds × n = 2–4, distractors wrong and distinct, prompt ≤ 40 words, `expectSpeakClean`).

### Task D1: Data pictures

**Files:** Modify `src/ui/student/visuals/data.tsx`, `data.css`. Test `tests/ui/visuals.data.test.tsx`.

- [ ] **Step 1: Failing tests**, for each of `dataTable`, `barGraph`, `lineGraph`, `pieChart` and `dotPlot`:
  - it renders all printed labels;
  - the aria-label has no digits;
  - the height stays ≤ 450 px at the normal text size and in high contrast (viewBox and CSS bound; the e2e check is in D6);
  - every bar, slice and series carries a distinct `pattern` or `stroke-dasharray`, never fill colour alone;
  - bar values are multiples of `step / 2` (a helper `assertDrawable(v)` used by the D2–D5 property tests);
  - pie slice labels sit on or next to their slice and percents sum to 100;
  - SVG uses `currentColor`.
- [ ] **Step 2: Run** `npx vitest run tests/ui/visuals.data.test.tsx`. FAIL.
- [ ] **Step 3: Implement** the renderers.
- [ ] **Step 4: Run.** PASS; full suite, typecheck.
- [ ] **Step 5: Commit** with the ledger.

### Task D2: `read-table` and `read-bar-graph`

**Files:** Create `src/domain/items/data/tables.ts`, `src/domain/items/data/barGraphs.ts`, `src/domain/items/data/dataCommon.ts` (tagged builders), `tests/domain/items/data.test.ts`, `tests/domain/items/cueBatteryData.test.ts`, `tests/domain/engine.data.test.ts`. Modify `skillmap/data.ts`, `items/data/index.ts`, `errors/data.ts`.

**Interfaces:**
- Produces: `dataCommon.ts` tagged builders reused by D3–D5:
  - `wrongCell(values, keyIndex): { value: number; error: 'misread' }[]`, a neighbouring row or column;
  - `gridlineSlip(value, step): { value: number; error: 'misread' }`, counting gridlines as units;
  - `differenceSlips(a, b)`, the sum instead of the difference (concept) and a wrong pair (misread).
- `dataOperands.ask` values: `'cell' | 'difference' | 'total' | 'largest' | 'smallest'`.

- [ ] **Step 1: Failing tests.**
  - Answer keys over 500 seeds × n = 2–4.
  - Every `read-bar-graph` item's key equals the drawn bar value(s).
  - Scales from {1, 2, 5, 10, 50, 100}.
  - ≥ 30% of bar items have a key off the gridlines (half step).
  - Spot-the-mistake: every worked line is a choice (U-1209c).
  - Formats visual, word and spotMistake per skill.
  - Review Focus #3: no `speak` contains a number printed on the picture unless that number is also printed in the prompt.
  - Classifier: each tag on hand-built items.
  - Cue battery at n = 2, 3, 4 within bound, including `pictureCueRates`.
  - `DATA_ENTRIES = ['read-bar-graph']`. `median` is added in D4.
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** focused, then the full suite and typecheck. Record the engine figures and allowance.
- [ ] **Step 5: Commit** with the ledger.

### Task D3: `read-line-graph` and `read-pie-chart`

**Files:** Create `items/data/lineGraphs.ts`, `items/data/pieCharts.ts`. Extend the D2 tests and battery.

- [ ] **Step 1: Failing tests.**
  - Answer keys.
  - Line items: a value, the change between two points (with the larger-minus-smaller and wrong-point slips tagged), the biggest rise or drop, and the trend as a choice. Trend choices pass the battery; if they cannot, they are typed or dropped with a D ruling.
  - Pie items: the largest share; the amount in a slice (percent × total, whole by construction); the slice's percent read as its amount (`misread`).
  - Pie totals and percents give whole amounts (no calculator).
  - Picture cue rules within bound; "largest share" items must not be answerable by "pick the largest slice label" (which is the skill), so they are exempt from the tallest rule only, by name, with a D ruling (as 4-T7 ORDER_IS_THE_SKILL).
- [ ] **Steps 2–5:** run (FAIL); implement; run (PASS), full suite, typecheck, engine figures; commit with the ledger.

### Task D4: `mode-range`, `median`, `mean`

**Files:** Create `items/data/measures.ts`. Extend tests and battery.

- [ ] **Step 1: Failing tests.**
  - Answer keys.
  - Median: odd and even counts, unsorted lists in ≥ 70% of items. The even-count key may be x.5. The unsorted-middle slip is tagged `concept`; mean given for median, and the reverse, are tagged `formula`.
  - Mode: exactly one mode, or the item says "most often" with a unique answer.
  - Range: the largest value is tagged `concept`, and largest minus a wrong value `misread`.
  - Mean: 3–8 values, exact to ≤ 2 places, money to the cent, calculator on (skill flag). The sum without dividing is `formula`; dividing by n ± 1 is `concept`.
  - Review Focus #5: any measure whose answer could have places uses the decimal or money pad. Over 500 seeds, the pad kind for each template is fixed per template, never per answer.
  - Dot-plot visual items read their values off `dotPlot`.
  - `DATA_ENTRIES = ['read-bar-graph', 'median']`.
- [ ] **Steps 2–5:** as in D3.

### Task D5: `probability`

**Files:** Create `items/data/probability.ts`. Extend tests and battery.

- [ ] **Step 1: Failing tests.**
  - Answer keys.
  - The fraction pad answer is graded by value. Unsimplified is correct with the note (2-R5), unless the item says "in simplest form".
  - Choice forms: fraction, decimal and percent.
  - Odds (favourable : unfavourable) and the upside-down fraction are tagged `concept`; reading the wrong count from a table is `misread`.
  - Contexts: raffle tickets, a deck of cards, a bag of mixed bolts, a parking lot, socks in a drawer, a shift rota. No candy, marbles or games.
  - The visual format uses `dataTable` or `pieChart`.
  - Check in simulated runs that `probability` and `read-pie-chart` are reached; if the sweep reaches them later than Q150 in a knows-everything run, add `probability` to `DATA_ENTRIES` with a D ruling.
- [ ] **Steps 2–5:** as in D3.

### Task D6: Data verification, sample review, e2e

**Files:** Create `tests/e2e/data.spec.ts`. Update the Data ledger.

- [ ] **Step 1:** Run the `review-sample-questions` skill over every Data template and fix what it finds (new commit, own tests).
- [ ] **Step 2:** `tests/e2e/data.spec.ts` (dev, built and single-file, as the existing specs) covers:
  - a bar-graph item answered;
  - a probability item on the fraction pad;
  - a mean item with the calculator opened;
  - a 1366 × 650 viewport where every Data picture plus pad fits with Done reachable by scrolling;
  - reload mid-question, which gives the same item.
- [ ] **Step 3:** Full suite, typecheck, both builds, all Playwright specs. Record the counts and final engine figures in the ledger.
- [ ] **Step 4:** Commit with the ledger marked "Part D complete at <sha>". Do not merge. Report to the controller.

---

## Part G — Geometry (session "Stage 5 Geometry", branch `plan/stage5-geometry`)

Every template task, G4–G8, follows the same rules as Part D's template tasks, with these changes:
- `GEOMETRY_SKILLS` and `items/geometry/`;
- the `classifyGeometry` tags `formula`, `misread`, `concept`, `unitConversion` and the arithmetic types;
- the battery file `cueBatteryGeometry.test.ts`, applying `pictureCueRates`' printed-value rule to side labels;
- `engine.geometry.test.ts` and `GEOMETRY_ALLOWANCE`;
- `formulaSheet: true` on every skill.

### Task G1: Geometry pictures

**Files:** Modify `visuals/geometry.tsx`, `geometry.css`. Test `tests/ui/visuals.geometry.test.tsx`.

- [ ] **Step 1: Failing tests.** For every `Shape2d`, the circle (each `show` and `part`), every solid and `unitGrid` (squares and cubes):
  - every given label renders, at its side;
  - heights and dashed heights are drawn where the shape has them;
  - the right-angle mark is on `rightTriangle`;
  - hidden solid edges are dashed;
  - the aria-label has no digits ("Rectangle with labelled sides", "Cylinder");
  - the height is ≤ 450 px;
  - high contrast works;
  - `notToScale` shows the caption "Not drawn to scale";
  - `currentColor` is used.
- [ ] **Steps 2–5:** run (FAIL); implement; run (PASS), full suite, typecheck; commit with the ledger.

### Task G2: Calculator keys, rounded answers, read-aloud for units and π

**Files:**
- Modify: `src/ui/student/Calculator.tsx`, `src/domain/answers.ts`, `src/domain/speakMath.ts`, `src/ui/theme.css` (calculator grid)
- Create: `src/domain/items/geometry/round.ts`
- Test: `tests/ui/calculator.test.ts`, `tests/domain/answers.test.ts`, `tests/domain/speakMath.test.ts`, `tests/domain/items/geometryRound.test.ts`

**Interfaces (Produces):**
```ts
// Calculator.tsx: press(s, key) accepts '√', 'x²', 'π'
// round.ts
export const PI_15: Dec                                            // 3.14159265358979 (15 significant digits)
export function roundHalfUp(d: Dec, places: 0 | 1 | 2): Dec        // exact
export function piKeys(exactWith: (pi: Dec) => Dec, places: 0 | 1 | 2): { key: Dec; alsoAccept?: Dec }   // 3.14 and PI_15; alsoAccept only when they differ
export function sqrtRounded(n: number, places: 0 | 1): Dec          // exact: the integer-digit method on BigInt, no float
```
- [ ] **Step 1: Failing tests.**
  - **Calculator:**
    - 49 √ → 7;
    - 2 √ shows "1.41421356237";
    - 2 √ x² = gives 2, using the `exact` field;
    - 5 x² → 25;
    - π × 2 x² = shows 12.5663706144;
    - −4 √ shows the message, in the 3-S10 slot;
    - √ right after an operator applies to the shown number;
    - every existing calculator test is unchanged.
  - **Answers:**
    - a decimal answer with `alsoAccept` grades both values correct and the unrounded entry wrong;
    - answers without the field grade exactly as before (the existing tests);
    - the classifier tags a correct-but-unrounded entry `unknown`. This lives in `classifyGeometry`, from `geoOperands`, so no shared-file change.
  - **Rounding:**
    - `roundHalfUp` against BigInt over 1000 random `Dec`s;
    - `piKeys` for r = 1…20 (area and circumference) at 0 and 1 places;
    - at least one tested case where 3.14 and π round differently (r = 7 area to the tenth: 153.86 → 153.9; π → 153.9 — search r and places for a differing case and pin it);
    - `sqrtRounded(52, 1)` → 7.2.
  - **speakMath:**
    - "ft²" → "square feet", "m²" → "square metres", "in³" → "cubic inches";
    - "π" → "pi";
    - "3.14" stays "three point one four";
    - every Stage 1–4 template's speak is unchanged (both hash files).
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Implement.**
  - The keys go on the calculator grid as one new row (√, x², π). The 12-character display limit and message slot are unchanged.
  - Grading: `decimal` answers compare the entry to the value, then to each `alsoAccept`, exactly.
- [ ] **Step 4: Run.** PASS; full suite, typecheck.
- [ ] **Step 5: Commit** with the ledger.

### Task G3: Formula sheet panel

**Files:** Create `src/ui/student/FormulaSheet.tsx`, `src/domain/formulaSheet.ts` (the content). Modify `src/ui/student/Question.tsx`, `src/ui/theme.css` (panel). Test `tests/ui/formulaSheet.test.tsx`; add to `tests/e2e/geometry.spec.ts` (created here).

**Interfaces (Produces):**
```ts
// formulaSheet.ts
export interface SheetLine { section: 'Area' | 'Surface area and volume' | 'Pythagorean theorem'; shape: string; text: string; speak: string }
export const GED_FORMULA_SHEET: SheetLine[]       // geometry part of the official sheet; source recorded in the Geometry ledger
```
- [ ] **Step 1:** Fetch the official GED Mathematical Reasoning formula sheet (GED Testing Service). Record the URL and the date in the ledger. Transcribe its geometry lines exactly:
  - parallelogram and trapezoid area;
  - prism, cylinder, pyramid, cone and sphere surface area and volume;
  - the Pythagorean theorem;
  - "π ≈ 3.14";
  - the variable notes (p = perimeter of base, B = area of base).

  No rectangle, triangle or circle formula.
- [ ] **Step 2: Failing tests.**
  - `GED_FORMULA_SHEET` matches a fixture of the transcribed text.
  - It contains no line for rectangle, triangle or circle area, or circumference.
  - Each `speak` passes `expectSpeakClean`.
  - The Formula sheet button shows on every item of a `formulaSheet` skill (hand-built skill until G4) and on no Stage 1–4 item.
  - Opening it records nothing and leaves `Response` unchanged.
  - It closes with Escape and its button.
  - Each line has a speaker button.
  - The e2e test checks Review Focus #4: both panels open at 1366 × 650, Done reachable.
- [ ] **Steps 3–5:** run (FAIL); implement (the panel opens like the calculator, uses `MathText`); run (PASS), full suite, typecheck; commit with the ledger.

### Task G4: `perimeter`, `area-rect`, `area-triangle`

**Files:** Create `items/geometry/geoCommon.ts` (tagged builders), `items/geometry/polygons.ts`, `tests/domain/items/geometry.test.ts`, `tests/domain/items/cueBatteryGeometry.test.ts`, `tests/domain/engine.geometry.test.ts`. Modify `skillmap/geometry.ts`, `items/geometry/index.ts`, `errors/geometry.ts`.

**Interfaces:**
- Produces: `geoCommon.ts` builders reused by G5–G8:
  - `perimeterForArea` / `areaForPerimeter` (`formula`);
  - `droppedHalf` (`formula`);
  - `slantForHeight` (`formula`);
  - `wrongSide` (`misread`);
  - `radiusDiameterSwap` (`formula`).
- `geoOperands.figure` is a `Shape2d` or a solid; `ask` is `'perimeter' | 'area' | 'missingSide' | 'volume' | 'surfaceArea' | 'circumference' | 'hyp' | 'leg'`.

- [ ] **Step 1: Failing tests.**
  - Answer keys.
  - Ranges (calculator off: whole numbers ≤ 3 digits, base × height even).
  - Formats per spec §7.2.
  - Unit squares counted with `unitGrid` on `area-rect` visual items.
  - Every visual or word item names the unit.
  - The triangle and parallelogram height is labelled separately from the slanted side.
  - Classifier tags.
  - Battery within bound.
  - `GEOMETRY_ENTRIES = ['area-triangle']`.
- [ ] **Steps 2–5:** as in D3.

### Task G5: `area-composite`, `volume-box`

**Files:** Create `items/geometry/composite.ts`, `items/geometry/volume.ts`. Extend tests and battery.

- [ ] **Step 1: Failing tests.**
  - Answer keys.
  - L-shapes: every side labelled or derivable, with one missing side worked out from two others. The missing side used as a given is tagged `misread`.
  - Yard-minus-patio subtraction.
  - The house shape uses ½ × w × roof height.
  - Calculator on, one-place decimals allowed.
  - Volume: `unitGrid` cubes at the visual level; l × w × h; area given for volume is tagged `formula`.
- [ ] **Steps 2–5:** as in D3.

### Task G6: `circumference`, `circle-area`

**Files:** Create `items/geometry/circles.ts`. Extend tests and battery.

- [ ] **Step 1: Failing tests.**
  - Answer keys with `piKeys`.
  - Every item asks a rounding place, and its answer carries `alsoAccept` when 3.14 and π differ.
  - Radius and diameter swaps are tagged `formula`.
  - r × 2 for r² is tagged `concept`.
  - Area given for circumference, and the reverse, is tagged `formula`.
  - Half and quarter circles appear only in word items that say so.
  - `GEOMETRY_ENTRIES = ['area-triangle', 'circle-area']`.
- [ ] **Steps 2–5:** as in D3.

### Task G7: `formula-sheet`

**Files:** Create `items/geometry/sheetSolids.ts`. Extend tests and battery.

- [ ] **Step 1: Failing tests.**
  - Answer keys.
  - Shapes: cylinder, cone, pyramid and sphere volume; trapezoid area; box and cylinder surface area.
  - No prompt contains the formula (a test scans for "=", "×", "π" and "⅓" next to letters).
  - The ⅓ dropped is tagged `formula`; the area given for the volume is tagged `formula`.
  - π answers use `piKeys`.
  - Sphere and cone answers ask a rounding.
  - Pictures use `solid` or `shape2d` (trapezoid).
- [ ] **Steps 2–5:** as in D3.

### Task G8: `pythagorean`

**Files:** Create `items/geometry/pythagorean.ts`. Extend tests and battery.

- [ ] **Step 1: Failing tests.**
  - Answer keys: whole triples (3-4-5, 5-12-13, 8-15-17, 7-24-25 and multiples, legs ≤ 30), plus non-triples rounded to the tenth with `sqrtRounded`.
  - Both find-the-long-side and find-a-short-side.
  - a² + b² without the root, and a + b, are tagged `formula`; c² − a² for c² + a² is tagged `concept`.
  - Contexts: ladder, TV diagonal, ramp, a lot crossed on foot, a brace on a gate.
  - `GEOMETRY_ENTRIES = ['area-triangle', 'circle-area', 'pythagorean']`.
- [ ] **Steps 2–5:** as in D3.

### Task G9: Geometry verification, sample review, e2e

**Files:** Extend `tests/e2e/geometry.spec.ts`. Update the Geometry ledger.

- [ ] **Step 1:** Run the `review-sample-questions` skill over every Geometry template and fix what it finds.
- [ ] **Step 2:** The e2e covers:
  - a geometry item with the formula sheet opened;
  - a circle item answered with the π key and rounded;
  - a Pythagorean item using √;
  - pictures plus pad at 1366 × 650 with Done reachable;
  - reload mid-question.
- [ ] **Step 3:** Full suite, typecheck, both builds, all Playwright specs. Record the figures in the ledger.
- [ ] **Step 4:** Commit with the ledger marked "Part G complete at <sha>". Do not merge. Report to the controller.

---

## Part I — Integration (controller session)

### Task I1: Merge, spot-checks, combined measurement

**Files:** Modify `src/domain/engine/engine.ts` (`SPOT_CHECK_PRIORITY`), `tests/helpers/bounds/*`, `tests/domain/engine.test.ts`.

- [ ] **Step 1:** `git merge --no-ff plan/stage5-data`, then `git merge --no-ff plan/stage5-geometry`, into `plan/stage5-geometry-and-data`. Expect conflicts only in the ledgers; record any other conflict as an F ruling.
- [ ] **Step 2: Failing test.** A knows-everything run (slip 0) spot-checks `perimeter` and `median` when they are assumed.
- [ ] **Step 3:** Add `'perimeter'` and `'median'` to `SPOT_CHECK_PRIORITY`. Run: PASS.
- [ ] **Step 4: Measure** the combined knows-everything figures (20 seeds). Fold the three bound files into one `KNOWS_EVERYTHING_BOUND` = measured max + 20, and delete the per-part allowance files. Record the figures.
- [ ] **Step 5:** Full suite, typecheck, both builds, all Playwright specs. Commit with the ledger.

### Task I2: Final whole-branch review

- [ ] **Step 1:** Dispatch an Opus reviewer on `master..plan/stage5-geometry-and-data`. Its brief covers:
  - the design;
  - this plan's Review Focus;
  - the cue battery over all Stage 5 choice templates;
  - the four fixtures;
  - the file-ownership history;
  - consistency between the two parts (tag meanings, picture styling, prompt tone).
- [ ] **Step 2:** One fix wave for Critical and Important findings, then a scoped re-review. Park any remainder as an F ruling and tell the user (as 4-T13).

### Task I3: Docs and checkpoint

- [ ] **Step 1:** Copy the D, G and F rulings into `decisions.md` (prefix `5-`). Update `current-design.md`: strands, calculator, formula sheet, answers, error types, picture kinds, entries, spot-checks and the bound. Set the design's status to "built". Copy the three ledgers' final state into `docs/superpowers/handoff/`. Commit.
- [ ] **Step 2:** Run the `checkpoint-and-deploy` skill's checks: full suite, typecheck, both builds and Playwright, then a teacher preview of one item per new picture kind, checked by eye.
- [ ] **Step 3: Stop.** Ask the user: merge to master? deploy? Do neither without their yes.
