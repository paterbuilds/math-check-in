# Stage 3 — Decimals, Ratios and Percent — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The diagnostic continues into a Decimals strand (7 skills) and a Ratios and percent strand (9 skills), with exact decimal and percent answers on one shared number pad. A "not yet" now needs two misses, and spot-checks fire in every strand. The pilot student's Stage 1–2 data keeps working.

**Architecture:** Same layers as Stages 1–2. The new strands are data: a skill map plus templates. The domain gains:
- exact decimal arithmetic on scaled integers (`decimals.ts`);
- a `decimal` answer kind;
- four `VisualSpec` kinds;
- a `misses` count in `SkillEvidence`, used by `classify`.

The money pad becomes a shared `NumberPad`. Decimals is complete and deployable at the checkpoint after Task 8; Ratios and percent follows.

**Tech Stack:** unchanged — TypeScript 5, Vite 6, Preact 10, Vitest, fast-check, `idb`, `vite-plugin-pwa`, `vite-plugin-singlefile`, Playwright (system Chrome).

**Spec:** `docs/superpowers/specs/2026-12-10-stage3-decimals-and-percent-design.md` (Stage 3), on top of `2026-12-09-stage2-fractions-and-measurement-design.md` and `2026-12-08-ged-math-diagnostic-design.md`. Executors read all three. Rulings: `docs/superpowers/handoff/sdd-ledger.md` (Stage 1) and `docs/superpowers/handoff/stage2-sdd-ledger.md` (Stage 2, R1–R21) still bind. Follow the project skill `.claude/skills/add-ged-questions/SKILL.md` for every template task.

## Global Constraints

- Everything in `CLAUDE.md` and `docs/superpowers/handoff/global-constraints.md` binds. That includes the student-screen rules, adult contexts, prompts of ≤ 40 words, and the mastery rule (p ≥ 0.90, ≥ 4 questions, ≥ 2 formats of correct answers).
- Strand ids, order and colours:
  - `decimals`: order 5, `#C9A227`, entries `['dec-add-sub']`;
  - `ratiosPercent`: order 6, `#D4537E`, entries `['proportion', 'pct-of-number']`.
- Calculator on only for `pct-applications` and `pct-change`; off for every other Stage 3 skill. No size ladders.
- Decimal answers have ≤ 3 places; percent answers ≤ 2 places; money is to the cent. No repeating decimal is ever a typed answer.
- Decimal values are never compared or computed as JS floats in grading or answer keys. Use `decimals.ts` on scaled integers.
- "Not yet" = p ≤ 0.25 AND ≥ 3 questions AND ≥ 2 misses (wrong or "I don't know"). `CONFIG.notYetMinMisses = 2`.
- No Stage 1 or Stage 2 skill gains a Stage 3 prerequisite. `money-count` is a prerequisite of `dec-add-sub`, not the other way round.
- Backups stay `schema: 1`; every change is additive. `tests/fixtures/stage1-backup.json` and the new `tests/fixtures/stage2-backup.json` are never regenerated.
- Determinism: `nextItem(state, seed)` stays pure. Atomicity: every profile change caused by an answer is written by the one `Repo.commitAnswer` call.
- Commands: Bash tool, or `npx.cmd` in PowerShell. Typecheck `npm run typecheck`; tests `npx vitest run <path>`.
- Commit per task with `git -c user.email=claude@local -c user.name=Claude commit`, message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Work on a branch, never master. Never push or deploy without the user's yes.

## Review Focus

1. **Pilot upgrade.**
   - A Stage 2 profile with a one-miss "not yet" comes back as "not sure yet", and the walk asks that skill again.
   - Every other Stage 1–2 status and start-of-year figure is unchanged.
   - A pending Stage 2 item is shown unchanged.

   (Tests in Task 3.)
2. **Loose decimal typing.**
   - `.5`, `5.`, `0.50`, `007.5` and `1,250.75` are read as intended.
   - `5.5.5`, `.`, `''`, `-2.5`, `1.2345678` and `2,50` are refused.
   - On a percent item, `12.5` and `12.5%` are the same answer.

   (Tests in Task 4.)
3. **Float traps in answer keys.**
   - 0.1 + 0.2 = 0.3, 1.1 × 1.1 = 1.21, 4.35 × 100 = 435 and 0.3 ÷ 0.1 = 3 are all keyed and graded exactly.
   - A property test compares every decimal template's key with BigInt arithmetic.

   (Tests in Tasks 4 and 6.)
4. **Percent vs decimal confusion.**
   - On a "write 12.5% as a decimal" item, `12.5` is wrong and classified `placeValue`.
   - On a percent-answer item, `0.125` is wrong and classified `placeValue`.

   (Tests in Tasks 7 and 11.)
5. **Read-aloud collisions.**
   - The ratio `3 : 2` is never spoken as a clock time.
   - `$3.49` keeps the money reading, `7:45` keeps the clock reading, `2.5 cups` reads "two point five cups", and `15%` reads "fifteen percent".

   (Tests in Task 4 and Task 9.)

---

## File Structure

```
src/domain/
  types.ts                 + Dec, Answer 'decimal', StrandId 'decimals' | 'ratiosPercent', VisualSpec grid100/decimalLine/ratioTable/percentBar, Item.decOperands
  decimals.ts      (new)   exact decimal arithmetic on scaled integers
  answers.ts               + parseDecimal, decimal grading, answerText
  speakMath.ts             + decimals, percents, ratios
  model/config.ts          + notYetMinMisses
  model/bkt.ts             SkillEvidence.misses; classify uses it
  math.ts          (new)   shared gcd, lcm, sum (Task 2)
  skillmap/decimals.ts      (new)  7 skills
  skillmap/ratiosPercent.ts (new)  9 skills
  skillmap/strands.ts      two strands
  items/decimalCommon.ts   (new)  decimal choice builder, decimal distractors (tagged)
  items/decimalBasics.ts   (new)  dec-meaning, dec-compare, dec-round, dec-frac-convert
  items/decimalOps.ts      (new)  dec-add-sub, dec-multiply, dec-divide
  items/decimalWords.ts    (new)  ≥ 3 stories per decimal skill
  items/ratios.ts          (new)  ratio-meaning, unit-rate, proportion
  items/percent.ts         (new)  pct-meaning, pct-convert, pct-of-number, pct-find, pct-applications, pct-change
  items/ratioPercentWords.ts (new) ≥ 3 stories per Part B skill
  items/index.ts           registerDecimals(), registerRatiosPercent()
  errors/classify.ts       + decimal, percent, ratio branches
  engine/engine.ts         SPOT_CHECK_PRIORITY
src/ui/student/
  NumberPad.tsx    (new, replaces MoneyPad.tsx)   shared $ / % / plain pad
  Calculator.tsx   (new, moved out of Question.tsx) + pure calcStep
  AnswerInputs.tsx, Visual.tsx, theme.css
tests/fixtures/makeStage2Fixture.gen.test.ts, stage2-backup.json (new)
```

---

## Part A — Decimals

### Task 1: Stage 2 backup fixture and the false-"not yet" baseline (no source change)

**Files:**
- Create: `tests/fixtures/makeStage2Fixture.gen.test.ts`, `tests/fixtures/stage2-backup.json`
- Ledger: record measurements in the Stage 3 ledger, `.superpowers/sdd/stage3/progress.md`.

**Interfaces:**
- Produces: `stage2-backup.json` = `{ backup: ExportFile, expectedStatuses: Record<unitKey, SkillStatus>, expectedBaselinePct: Record<unitKey, number | undefined>, oneMissNotYet: string[], now: number }`

- [ ] **Step 1:** Write `makeStage2Fixture.gen.test.ts`. Copy the pattern of `makeStage1Fixture.gen.test.ts` exactly: it does nothing unless `MAKE_FIXTURE=2`, and `writeOnce` refuses to overwrite. The simulated student:
  - knows Number sense and whole ops as in the Stage 1 fixture;
  - knows `frac-meaning`, `frac-equivalent` and `frac-add-sub-like`, and fails `frac-add-sub-unlike`;
  - knows the money and time skills, and fails `units-customary`.

  It answers via `nextStep`/`recordResponse`/`withBaseline`/`withSkillBaselines` until the diagnostic completes, then gives 2 spot-check answers and leaves a pending Stage 2 item from `advance`.
- [ ] **Step 2: Force at least one one-miss "not yet".** Search seeds 1–200 for a run in which some unit is "not yet" with exactly one wrong or "I don't know" answer. Use the first such seed. List those units in `oneMissNotYet`. If none exists in 200 seeds, write `[]` and say so in the ledger.
- [ ] **Step 3: Run** `MAKE_FIXTURE=2 npx vitest run tests/fixtures/makeStage2Fixture.gen.test.ts` (Bash). Check that the JSON has a `skillBaselineAt` record, a pending item, and statuses for all four strands.
- [ ] **Step 4: Measure today's false "not yet" rate.** Write a throwaway script (not committed) that uses the knows-everything simulated student in `tests/domain/engine.test.ts` (5% slips) over seeds 1–20. Record in the ledger:
  - the count of tested units;
  - the count of "not yet" units;
  - how many of those rest on one miss.
- [ ] **Step 5: Commit** the generator and fixture alone: `test: stage 2 backup fixture for compatibility checks`.

### Task 2: Shared helpers (behaviour-preserving)

**Files:**
- Create: `src/domain/math.ts`
- Modify: `src/domain/items/{fractionBasics,fractionCommon,fractionOps,fractionWords,instruments,measurementWords,money}.ts`, `src/domain/fractions.ts`
- Test: `tests/domain/math.test.ts`; every existing test stays green unchanged.

**Interfaces:**
- Produces: `gcd(a: number, b: number): number`, `lcm(a: number, b: number): number`, `sum(xs: number[]): number` in `src/domain/math.ts`.

- [ ] **Step 1: Failing test** — `gcd(12, 18) === 6`, `gcd(7, 0) === 7`, `lcm(4, 6) === 12`, `sum([]) === 0`, `sum([1, 2, 3]) === 6`.
- [ ] **Step 2: Run** `npx vitest run tests/domain/math.test.ts` — FAIL.
- [ ] **Step 3: Implement.** Replace the local copies of `gcd` and `lcm` in the listed files, `sum` in `money.ts`, and `sumOf` in `measurementWords.ts` with imports. Do not change any template's output.
- [ ] **Step 4: Run** the full suite and typecheck — PASS with the same test count. Item determinism tests prove the output is unchanged.
- [ ] **Step 5: Commit** `refactor: shared gcd, lcm and sum helpers`

### Task 3: "Not yet" needs two misses; spot-checks that fire

**Files:**
- Modify: `src/domain/model/{config,bkt}.ts`, `src/domain/engine/engine.ts`
- Test: `tests/domain/bkt.test.ts`, `tests/domain/engine.test.ts`, `tests/storage/exportImport.test.ts`

**Interfaces:**
- Produces:
  - `SkillEvidence` gains `misses: number`: the count of folded responses that are wrong or "I don't know", not decay-weighted;
  - `CONFIG.notYetMinMisses = 2`;
  - `classify` returns `'notYet'` only when `p ≤ notYetP && n ≥ notYetMinQ && misses ≥ notYetMinMisses`;
  - `SPOT_CHECK_PRIORITY = ['sub-across-zeros', 'place-value', 'add-multidigit', 'frac-meaning', 'money-count']`.

- [ ] **Step 1: Failing tests**

```ts
test('one miss then two right on 3-choice items is not sure yet, not not yet', …)   // build responses '-++' with 3 choices; also '+-+', '++-'
test('three misses is not yet', …)  // classify(foldEvidence(0.3, ['-','-','-']), false) === 'notYet'
test('IDK counts as a miss', …)
test('misses counts wrong and IDK only', …)
test('Stage 1 fixture: identical Stage 1 statuses and baseline figures', …)   // existing test, must stay green unchanged
test('Stage 2 fixture: every unit keeps its status except oneMissNotYet units, which become unsure', …)
test('Stage 2 fixture: baseline figures unchanged', …)
test('Stage 2 fixture: a one-miss unit is offered again by the walk', …)       // skip with a note if oneMissNotYet is []
test('Stage 2 fixture: pending item shown unchanged after import', …)
test('knows-everything, 20 seeds: no notYet with < 2 misses; notYet share of tested units ≤ 2%', …)
test('knows-everything: frac-meaning and money-count are spot-checked when assumed', …)
```

- [ ] **Step 2: Run** `npx vitest run tests/domain/bkt.test.ts tests/domain/engine.test.ts tests/storage/exportImport.test.ts` — FAIL.
- [ ] **Step 3: Implement.** Seeded tests in `engine.test.ts` that chose seed 2 to dodge the false "not yet" (line 54) may keep their seed. Re-measure the knows-everything question count and record it in the ledger.
- [ ] **Step 4: Run** the full suite and typecheck — PASS. Record the after figures beside Task 1's before figures in the ledger.
- [ ] **Step 5: Commit** `feat: not yet needs two misses; spot-check skills that can be assumed`

### Task 4: Decimal arithmetic, the decimal answer kind, read-aloud

**Files:**
- Create: `src/domain/decimals.ts`
- Modify: `src/domain/types.ts`, `src/domain/answers.ts`, `src/domain/speakMath.ts`, `src/storage/exportImport.ts` (if answer kinds are validated there)
- Test: `tests/domain/decimals.test.ts`, `tests/domain/answers.test.ts`, `tests/domain/speakMath.test.ts`

**Interfaces:**
- Produces:
  - `interface Dec { units: number; places: number }`. The value is `units / 10^places`; `units` is a non-negative safe integer and `places` is 0–6.
  - `Answer` gains `| { kind: 'decimal'; units: number; places: number; percent?: true }`.
  - `Item.decOperands?: { a: Dec; b: Dec; op: Op }`.
  - `VisualSpec` gains:
    - `{ kind: 'grid100'; shaded: number; grids?: number }`;
    - `{ kind: 'decimalLine'; min: Dec; max: Dec; ticks: number; mark: number }` (`mark` is the tick index from 0);
    - `{ kind: 'ratioTable'; rows: [{ label: string; values: (number | null)[] }, { label: string; values: (number | null)[] }] }`;
    - `{ kind: 'percentBar'; parts: 2 | 4 | 5 | 10; shaded: number; total: number; money: boolean }`.
  - `StrandId` gains `'decimals' | 'ratiosPercent'`.
  - `decimals.ts`:
    - `dec(units, places): Dec`;
    - `decNorm(d): Dec` (strips trailing zeros);
    - `decEq(a, b): boolean`;
    - `decCmp(a, b): -1 | 0 | 1`;
    - `decAdd`, `decSub` (throws if negative), `decMul`: each `(a, b) => Dec`;
    - `decDiv(a, b, maxPlaces): Dec | null` (null when the result does not terminate within `maxPlaces`);
    - `decShift(d, powerOfTen: number): Dec`;
    - `decToFrac(d): Frac` (simplified, mixed when ≥ 1);
    - `fracToDec(f, maxPlaces): Dec | null`;
    - `decText(d): string` (canonical: `"0.375"`, `"3"`, `"1250.75"`, no commas);
    - `decLabel(d): string` (with thousands commas, for prompts and choices).
  - `answers.ts`:
    - `parseDecimal(raw: string, percent?: boolean): Dec | null`. It accepts digits, at most one point, commas only in correct thousands groups, ≤ 6 places, and a trailing `%` when `percent`. Leading zeros are allowed.
    - `isCorrect` grades `decimal` by `decEq`.
    - `answerText` returns `"0.375"` or `"12.5%"`.
  - `speakMath`:
    - `0.375` → "zero point three seven five";
    - `2.5` → "two point five";
    - `1,250.75` → "one thousand two hundred fifty point seven five";
    - `15%` → "fifteen percent", `12.5%` → "twelve point five percent";
    - ` : ` between numbers (spaced) → " to ".

    Money (`$d.cc`), clock (`h:mm`) and fraction readings are unchanged and take precedence.

- [ ] **Step 1: Failing tests** — `decAdd(0.1, 0.2)` equals `0.3`; `decMul(1.1, 1.1)` equals `1.21`; `decShift(4.35, 2)` equals `435`; `decDiv(0.3, 0.1, 3)` equals `3`; `decDiv(1, 3, 3)` is `null`; property over random Decs: every op agrees with BigInt rational arithmetic. `test.each` over `parseDecimal`: `['.5',5/10]`, `['5.',5]`, `['0.50',0.5]`, `['007.5',7.5]`, `['1,250.75',1250.75]`, `['5.5.5',null]`, `['.',null]`, `['',null]`, `['-2.5',null]`, `['1.2345678',null]`, `['2,50',null]`, `['12.5%',null]` without percent, `['12.5%',12.5]` with percent. Grading: `0.30` correct for 0.3; `3.50` correct for 3.5. `speakMath` cases above, plus "unchanged" cases: `"$3.49"`, `"7:45"`, `"3/4 cup"`, and Stage 1 text with no decimals equals `speakText`. Every Stage 1–2 answer-kind test stays unchanged.
- [ ] **Step 2: Run** `npx vitest run tests/domain/decimals.test.ts tests/domain/answers.test.ts tests/domain/speakMath.test.ts` — FAIL.
- [ ] **Step 3: Implement.** Keep `ERROR_LABEL` and every exhaustive `switch` compiling. `Visual.tsx` may render the four new kinds as nothing until Tasks 8 and 12.
- [ ] **Step 4: Run** the full suite and typecheck — PASS.
- [ ] **Step 5: Commit** `feat: exact decimal arithmetic, decimal answers and decimal read-aloud`

### Task 5: Decimals skill map

**Files:**
- Create: `src/domain/skillmap/decimals.ts`
- Modify: `src/domain/skillmap/{strands,index}.ts`, `src/domain/engine/engine.ts`
- Test: `tests/domain/skillmap.test.ts`, `tests/domain/engine.test.ts`

**Interfaces:**
- Produces:
  - `DECIMAL_SKILLS: Skill[]`: ids, names, prerequisites and formats exactly as spec §7.1, with `calculator: false`;
  - the `decimals` strand;
  - `SPOT_CHECK_PRIORITY` appends `'dec-meaning'`.

- [ ] **Step 1: Failing tests** — decimal skills match spec §7.1 (table-driven); strand-level prerequisites stay acyclic (extend the existing test); no Stage 1–2 skill has a Stage 3 prerequisite; `dec-add-sub` lists `money-count`; for a fresh student, no `dec-add-sub` item appears before `money-count`, `add-multidigit` and `sub-multidigit` are resolved (gating property over the whole run). After Task 6 lands, a knows-everything run spot-checks `dec-meaning` when assumed; add that test in Task 6.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** Until Task 6 lands, decimal skills have no templates and resolve as untested. Do not deploy in between, as in Stage 2 Task 2.
- [ ] **Step 4: Run** the full suite and typecheck — PASS. **Step 5: Commit** `feat: decimals skill map`

### Task 6: Decimal templates (non-word formats)

**Files:**
- Create: `src/domain/items/{decimalCommon,decimalBasics,decimalOps}.ts`
- Modify: `src/domain/items/index.ts` (`registerDecimals()`, called from `registerAllTemplates`; Stage 2 R1)
- Test: `tests/domain/items/decimals.test.ts`

**Interfaces:**
- Consumes: `decimals.ts`, `buildChoices` pattern, `lineChoices`, `typedMade`/`choiceMade`, `speakMath`.
- Produces:
  - `decChoiceId(d: Dec): string` = `` `d${units}-${places}` `` (normalised);
  - `buildDecChoices(rng, correct: Dec, wrongs: { value: Dec; error: ErrorType }[], n: ChoiceCount): Choice[]`, which drops wrongs equal in value to the answer and dedupes by value;
  - tagged distractor builders:
    - `misalignedSum(a, b)` (point lined up by the right-hand digit) → `placeValue`;
    - `placesWrong(product)` (point placed by the longer factor only) → `placeValue`;
    - `shiftWrong(d, k)` (off by one power of ten) → `placeValue`;
    - `longerIsLarger(a, b)` → `wholeNumberThinking`;
    - `ignorePoint(a, b, op)` → `wholeNumberThinking`;
  - templates for every non-word format of the seven decimal skills.

Template notes:
- `dec-meaning`: visual `grid100` → typed decimal; symbolic digits ↔ words as choices; the words item's `speak` must not read the answer (spec §8.3).
- `dec-compare`: visual `decimalLine`; include equal-value pairs (0.5 vs 0.50) and longer-is-smaller pairs (0.5 vs 0.45).
- `dec-round`: includes to-the-cent.
- `dec-add-sub`: includes whole − decimal (5 − 1.25) and different lengths (12.4 + 3.75).
- `dec-multiply`: includes × 10/100/1000.
- `dec-divide`: results terminate within 3 places.
- `dec-frac-convert`: denominators 2, 4, 5, 8, 10, 20, 25, 100 for typed answers; thirds only as choices labelled "about 0.33".

Spot-the-mistake: every worked line is a choice (Q1).

- [ ] **Step 1: Failing tests** — for every decimal template × choice count 2–4 × 500 seeds: `isCorrect(item, solve(item))`, every wrong choice is wrong, and `speak` has no digit-point-digit sequence spoken as symbols (no `.` between digits in `speak`); answer key agrees with a BigInt recomputation from the prompt's numbers (`decOperands`); typed decimal answers have ≤ 3 places; `dec-compare` produces a longer-is-smaller pair within 200 seeds; `dec-add-sub` produces a whole − decimal item within 200 seeds; every decimal skill has templates for each declared non-word format; spot-the-mistake choices equal the worked lines; a knows-everything run spot-checks `dec-meaning` when assumed.
- [ ] **Step 2: Run** `npx vitest run tests/domain/items/decimals.test.ts` — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: decimal questions`

### Task 7: Decimal word problems and decimal error classification

**Files:**
- Create: `src/domain/items/decimalWords.ts`
- Modify: `src/domain/items/index.ts`, `src/domain/errors/classify.ts`
- Test: `tests/domain/items/wordProblems.test.ts`, `tests/domain/errors.test.ts`

**Interfaces:**
- Produces:
  - `DECIMAL_WORD_TEMPLATES`, with ≥ 3 distinct stories per decimal skill. Contexts: gas by the gallon, deli weights, pay at an hourly rate, receipts, fabric by the yard, running totals.
  - `classifyError` for `decimal` answers, in this order:
    1. unparsable or empty → `lostTrack`;
    2. equals a `placeValue` builder result for the item's `decOperands`, or off from the answer by an exact power of ten → `placeValue`;
    3. equals `ignorePoint` → `wholeNumberThinking`;
    4. equals the result of another operation → `concept`;
    5. otherwise `unknown`.

- [ ] **Step 1: Failing tests** — the word-problem suite (banned words, ≤ 40 words, 500-seed answer key, ≥ 3 stories) covers decimals. Classifier cases:
  - `classifyError(add(2.5, 1.25), '1.5')` → `placeValue`;
  - `classifyError(mul(0.3, 0.2), '0.6')` → `placeValue`;
  - `classifyError(mul(4.35, 100), '43.5')` → `placeValue`;
  - `classifyError(sub(5, 1.25), '4.25')` → `regrouping`. This is the Stage 1 smaller-from-larger slip on the scaled integers 500 − 125: reuse `subtractSmallerFromLarger`.
  - Review Focus #4: on "write 12.5% as a decimal", `'12.5'` → `placeValue`.
  - Every tagged decimal distractor, typed as text, classifies to its own tag (property, 300 seeds).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: decimal word problems and decimal error classification`

### Task 8: Shared number pad, decimal pictures, calculator fixes

**Files:**
- Create: `src/ui/student/NumberPad.tsx`, `src/ui/student/Calculator.tsx`
- Delete: `src/ui/student/MoneyPad.tsx` (its exports move to `NumberPad.tsx`; keep `moneyEntry`)
- Modify: `src/ui/student/{AnswerInputs,Visual,Question}.tsx`, `src/ui/theme.css`
- Test: `tests/ui/student.test.tsx`, `tests/ui/calculator.test.ts` (new), `tests/e2e/student.spec.ts`

**Interfaces:**
- Consumes: `parseMoney`, `parseDecimal`, `decText`.
- Produces:
  - `<NumberPad sign?: { text: '$' | '%'; side: 'before' | 'after' }; maxPlaces: 2 | 3; entry: (typed: string) => string | null; disabled; onAnswer />`. Its behaviour, labels, keyboard handling and double-tap safety are the money pad's today.
  - `decimalEntry(typed): string | null` and `percentEntry(typed): string | null` (canonical `"0.5"`, `"12.5%"`).
  - `AnswerInputs` dispatch:
    - money → `$` before, 2 places;
    - decimal → no sign, 3 places;
    - decimal with `percent` → `%` after, 2 places.
  - `calcStep(s: CalcState, key: string): CalcState` (pure) in `Calculator.tsx`.
  - Pictures `grid100` and `decimalLine` as SVG with `currentColor` and `aria-label`s that do not give the answer.

- [ ] **Step 1: Failing tests**
  - Every existing money-pad test passes unchanged against `NumberPad` (same roles, labels and canonical output).
  - Decimal pad: refuses a 4th place and a second point; `.5` then Done submits `"0.5"`.
  - Percent pad: shows `%` after; `12.5` submits `"12.5%"`.
  - Double-tap Done records one response (decimal and percent).
  - `calcStep`:
    - `1 . 2 . 3` shows `1.23`;
    - `2 + 3 × 4 =` shows `20` (left to right, like a basic calculator);
    - `0.1 + 0.2 =` shows `0.3`;
    - `5 ÷ 0 =` shows `Can't divide by 0`, and the next digit starts fresh;
    - display never exceeds 12 characters.
  - New pictures render in high-contrast mode with no hard-coded colours.
  - e2e: answer a decimal item on the pad; a money item works as before; reload mid-question → same item.
- [ ] **Step 2: Run** `npx vitest run tests/ui` and `npx.cmd playwright test tests/e2e/student.spec.ts` — FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: shared number pad, decimal pictures, calculator fixes`

### Checkpoint — Decimals ready

- [ ] Run the review-sample-questions skill over the seven decimal skills and fix what it finds.
- [ ] Full verification: `npx vitest run && npm run typecheck && npm run build && npm run build:single && npx playwright test`. All must pass.
- [ ] Teacher preview pass in the built app: every decimal skill and format renders and reads aloud, and its correct answer is accepted.
- [ ] Import `tests/fixtures/stage2-backup.json` in the built app. Check that the one-miss units show "not sure yet" and that everything else matches.
- [ ] **Ask the user** whether to deploy Decimals now (checkpoint-and-deploy skill). Do not deploy without that answer. The deploy ships the §9 rule and the spot-check list (spec Goal 6).

---

## Part B — Ratios and percent

### Task 9: Ratios and percent skill map; ratio templates

**Files:**
- Create: `src/domain/skillmap/ratiosPercent.ts`, `src/domain/items/ratios.ts`
- Modify: `src/domain/skillmap/{strands,index}.ts`, `src/domain/items/index.ts` (`registerRatiosPercent()`)
- Test: `tests/domain/skillmap.test.ts`, `tests/domain/items/ratiosPercent.test.ts` (new), `tests/domain/speakMath.test.ts`

**Interfaces:**
- Produces:
  - `RATIO_PERCENT_SKILLS: Skill[]`: exactly spec §7.2, with `calculator: true` only on `pct-applications` and `pct-change`;
  - the `ratiosPercent` strand with entries `['proportion', 'pct-of-number']`;
  - templates (non-word) for `ratio-meaning`, `unit-rate` and `proportion`;
  - tagged builders:
    - `invertedRatio` → `concept`;
    - `additiveProportion` (2:3 = 4:5) → `concept`;
    - `wrongUnitRate` (÷ the wrong way) → `concept`.

Template notes:
- Ratios are written "3 to 2" or "3 : 2" with spaces.
- `ratio-meaning` visual uses `ratioTable` with one `null` cell.
- `unit-rate` answers are money (to the cent) or decimals. "Better buy" items are choices between two labelled items.
- `proportion` answers are whole numbers or decimals with ≤ 2 places.

- [ ] **Step 1: Failing tests** — skill map matches spec §7.2; the strand graph stays acyclic; no Ratios/percent item appears before its Decimals prerequisites are resolved (gating property); answer key over 500 seeds per template; the two entry skills exist; Review Focus #5: no ratio item's `speak` reads its ratio as a clock time (`speakMath('3 : 2')` → "3 to 2"; the `speak` text never contains "o'clock" or "oh").
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: ratios and percent skill map; ratio questions`

### Task 10: Percent templates

**Files:**
- Create: `src/domain/items/percent.ts`
- Modify: `src/domain/items/index.ts`, `src/domain/engine/engine.ts`
- Test: `tests/domain/items/ratiosPercent.test.ts`, `tests/domain/engine.test.ts`

**Interfaces:**
- Produces:
  - non-word templates for `pct-meaning`, `pct-convert`, `pct-of-number`, `pct-find`, `pct-applications` and `pct-change`;
  - `SPOT_CHECK_PRIORITY` appends `'pct-convert'`;
  - tagged builders:
    - `percentAsAmount` (15% of 60 → 15) → `concept`;
    - `addedPercent` (→ 75) → `concept`;
    - `pointMoved` (25% → 2.5 or 0.025) → `placeValue`;
    - `wrongBase` (percent change on the new value) → `concept`;
    - `partWholeSwapped` → `concept`.

Template notes:
- Percent answers use `{ kind: 'decimal', percent: true }`.
- Answers in dollars use `money`.
- `pct-convert` mixes percent → decimal (decimal answer), decimal → percent (percent answer) and percent ↔ fraction (fraction answer, graded by value per Stage 2 rules).
- `pct-of-number` visual uses `percentBar`.
- `pct-applications` covers discount, sales tax, tip and simple interest (I = Prt, whole years).
- `pct-change` covers increase and decrease. Percents are whole numbers or end in .5.

- [ ] **Step 1: Failing tests** — answer key over 500 seeds per template × choice counts; percent answers have ≤ 2 places; money answers are whole cents; each of discount, tax, tip and interest appears within 300 seeds; increase and decrease both appear; a knows-everything run spot-checks `pct-convert` when assumed.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: percent questions`

### Task 11: Ratio and percent word problems, error classification

**Files:**
- Create: `src/domain/items/ratioPercentWords.ts`
- Modify: `src/domain/items/index.ts`, `src/domain/errors/classify.ts`
- Test: `tests/domain/items/wordProblems.test.ts`, `tests/domain/errors.test.ts`

**Interfaces:**
- Produces:
  - `RATIO_PERCENT_WORD_TEMPLATES`, with ≥ 3 stories per Part B skill. Contexts per spec §4: price per ounce, mpg, pay rates, tax, tips, discounts, loan or savings interest, recipe scaling, paint or concrete mixes, map and blueprint scale, a raise.
  - `classifyError` for percent and ratio items. It matches the Task 9–10 builders through `decOperands`; otherwise it follows the Task 7 order.

- [ ] **Step 1: Failing tests** — the word-problem suite covers Part B. Classifier cases:
  - 15% of 60 given `'15'` → `concept`, `'75'` → `concept`;
  - $40 → $50, percent increase given `'20%'` (base 50) → `concept`;
  - Review Focus #4: percent-answer item for 12.5%, given `'0.125'` → `placeValue`;
  - every tagged Part B distractor classifies to its tag (property, 300 seeds).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: ratio and percent word problems and error classification`

### Task 12: Ratio and percent pictures, calculator on, final verification

**Files:**
- Modify: `src/ui/student/Visual.tsx`, `src/ui/theme.css`, `tests/e2e/student.spec.ts`, `README.md` (skill list)
- Test: `tests/ui/student.test.tsx`, `tests/e2e/student.spec.ts`

**Interfaces:**
- Produces: `ratioTable` (an HTML table, with the blank cell shown as `?` and read as "blank") and `percentBar` (SVG), both using `currentColor` and with `aria-label`s that do not give the answer.

- [ ] **Step 1: Failing tests**
  - Both pictures render in high-contrast mode with no hard-coded colours.
  - The Calculator button shows on a `pct-applications` item and not on a `pct-of-number` item.
  - e2e: answer a percent item on the `%` pad; reload mid-question → same item; offline e2e still passes.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.**
- [ ] **Step 4:** Run the review-sample-questions skill over the nine Part B skills and fix what it finds. Then run the full verification: `npx vitest run && npm run typecheck && npm run build && npm run build:single && npx playwright test`. All must pass. Do a teacher preview pass over every Part B skill and format. If the teacher has shared the pilot student's real backup, import it locally (never commit it) and check that only one-miss "not yet" units changed.
- [ ] **Step 5: Commit** `feat: ratio and percent pictures; stage 3 complete`
- [ ] **Step 6: Ask the user** before merging to master or deploying.
