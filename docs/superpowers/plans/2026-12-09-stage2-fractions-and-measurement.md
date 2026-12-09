# Stage 2 — Fractions + Measurement — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The diagnostic continues from whole numbers into a Fractions strand (11 skills) and a Measurement strand (9 skills: time, money, units, rulers and gauges), with fraction, money and time answer entry, and a real Stage 1 student's data keeps working.

**Architecture:** Same layers as Stage 1. New strands are data (skill map + templates). The domain gains three answer kinds (`fraction`, `money`, `time`), two error types, a set of new `VisualSpec` kinds, per-skill cross-strand gating and several entry points per strand in the engine walk, and an optional per-skill baseline on the profile. The UI gains three answer inputs and the matching SVG pictures. Fractions is complete and deployable at the checkpoint after Task 9; Measurement follows.

**Tech Stack:** unchanged — TypeScript 5, Vite 6, Preact 10, Vitest, fast-check, `idb`, `vite-plugin-pwa`, `vite-plugin-singlefile`, Playwright (system Chrome).

**Spec:** `docs/superpowers/specs/2026-12-09-stage2-fractions-and-measurement-design.md` (Stage 2), on top of `docs/superpowers/specs/2026-12-08-ged-math-diagnostic-design.md` (whole app). Executors read both.

## Global Constraints

- Everything in `docs/superpowers/handoff/global-constraints.md` (Stage 1) still binds, including the student-screen rules, adult contexts, ≤ 40-word prompts and the mastery rule (p ≥ 0.90, ≥ 4 questions, ≥ 2 formats).
- Block colours: Fractions `#1D9E75`, Measurement `#D85A30`; block text ≥ 4.5:1 on solid and faded, normal and high contrast.
- Strand order: 1 Number sense, 2 Whole-number operations, 3 Fractions, 4 Measurement.
- Calculator off for every Stage 2 skill. No size ladders in Stage 2.
- No decimal answers except money. Metric conversions stay whole numbers; between-unit readings use fractions.
- Fraction answers graded by value. Equal but unsimplified (or improper where mixed is usual) = correct with `Response.note = 'unsimplified'`, except Simplify items (`mustSimplify`) and Mixed ↔ improper items (`form`), where it is wrong with error `concept`.
- Clock answers have no am/pm; questions never hinge on it.
- Backups stay `schema: 1`; every change is additive. A Stage 1 backup must import and give identical Stage 1 statuses.
- Determinism: `nextItem(state, seed)` stays pure; same state + seed = same item.
- Atomicity: every profile change caused by an answer (pending, queue, `baselineAt`, `skillBaselineAt`) is written by the one `Repo.commitAnswer` call.
- Commands: Bash tool, or `npx.cmd` in PowerShell (`npx.ps1` is blocked). Typecheck `npm run typecheck`; tests `npx vitest run <path>`.
- Commit per task with `git -c user.email=claude@local -c user.name=Claude commit`, message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **App updates while a Stage 1 question is on screen** → after reload the same Stage 1 item (same numbers) is shown and answering it records normally; the new strands start only after it. (Test in Task 8.)
2. **Odd fraction entries** — `6/8` for 3/4, `1 2/4` for 1½, whole `1` for 4/4, `0/5` for 0, denominator `0`, empty numerator → value-equal ones are correct with the note; `x/0` and half-filled entries cannot be submitted and are never correct. (Tests in Task 1 and Task 9.)
3. **Money typed loosely** — `5`, `5.0`, `$5.00`, `.75`, `5.5` (= $5.50) are read as intended; `5.505` and `5..5` are not accepted. (Test in Task 1.)
4. **Impossible times** — clock `12:60`, `13:00`, `0:30`; duration `1 h 75 min` → not correct; the duration case is classified `unitConversion`. (Tests in Task 1 and Task 12.)
5. **Read aloud** — fractions, mixed numbers, money and times are spoken as words ("three fourths", "one and a half", "five dollars and fifty cents", "two forty-five"), never "3 slash 4" or "5 point 5 0". (Test in Task 3 and Task 10.)

---

## File Structure

```
src/domain/
  types.ts                   + Frac, new Answer kinds, Response.note, new VisualSpec kinds, ErrorType/StrandId widened, Item.fracOperands
  answers.ts                 + parseFraction/parseMoney/parseTime, fraction/money/time checks, answerNote, answerText
  fractions.ts       (new)   exact fraction arithmetic on integers: value, equal, simplify, add, sub, mul, div, toMixed, toImproper
  speakMath.ts       (new)   words for fractions, mixed numbers, money, times inside prompt text
  skillmap/
    strands.ts               entrySkillIds[], two new strands
    fractions.ts     (new)   11 skills
    measurement.ts   (new)   9 skills
  items/
    fractionCommon.ts (new)  fraction choice builder, fraction distractors tagged with ErrorType
    fractionBasics.ts (new)  meaning, of-amount, equivalent, simplify, compare
    fractionOps.ts   (new)   like, mixed-improper, unlike, mixed add/sub, multiply, divide
    fractionWords.ts (new)   ≥ 3 adult word stories per fraction skill
    time.ts          (new)   time-read, time-elapsed
    money.ts         (new)   money-count, money-change
    units.ts         (new)   units-choose, units-customary, units-metric
    instruments.ts   (new)   read-ruler, read-scale-gauge
    measurementWords.ts (new) ≥ 3 adult word stories per measurement skill
    index.ts                 registerFractions(), registerMeasurement() added to registerAllTemplates
  errors/classify.ts         + fraction, money, time branches
  engine/navigate.ts         entry lists, cross-strand gating
  engine/engine.ts           SPOT_CHECK_PRIORITY extended
  profile/derive.ts          struggleBoundary over all strands
  profile/ladders.ts         + unsimplifiedCount
src/storage/
  db.ts                      Profile.skillBaselineAt?
  exportImport.ts            accept note, skillBaselineAt, new error types
src/ui/
  student/AnswerInputs.tsx   dispatch to the new pads
  student/FractionPad.tsx (new), MoneyPad.tsx (new), TimeEntry.tsx (new)
  student/MathText.tsx (new) renders "3/4" and "1 3/4" in prompts as stacked fractions
  student/Visual.tsx         + fraction, clock, ruler, gauge, measuring cup, money pictures
  student/session.ts         + withSkillBaselines
  teacher/view.ts            baselineEvidence per skill, ERROR_LABEL additions
  teacher/Preview.tsx        correct answer via answerText
  teacher/SkillDetail.tsx    "Answers not simplified: N"
tests/fixtures/stage1-backup.json (new)   generated from master before any change
```

---

## Part A — Fractions

### Task 1: Stage 1 backup fixture, shared types, fraction arithmetic, new answer kinds

**Files:**
- Create: `tests/fixtures/makeStage1Fixture.gen.test.ts`, `tests/fixtures/stage1-backup.json`, `src/domain/fractions.ts`
- Modify: `src/domain/types.ts`, `src/domain/answers.ts`
- Test: `tests/domain/fractions.test.ts`, `tests/domain/answers.test.ts`

**Interfaces:**
- Produces:
  - `interface Frac { whole: number; num: number; den: number }` (non-negative; `den ≥ 1`; a whole number is `{whole: n, num: 0, den: 1}`)
  - `Answer` gains `| { kind: 'fraction'; value: Frac; mustSimplify?: true; form?: 'mixed' | 'improper' } | { kind: 'money'; cents: number } | { kind: 'time'; hours: number; minutes: number; mode: 'clock' | 'duration' }`
  - `Response.note?: 'unsimplified'`
  - `ErrorType` gains `'wholeNumberThinking' | 'unitConversion'`; `StrandId` gains `'fractions' | 'measurement'`
  - `Item.fracOperands?: { a: Frac; b: Frac; op: Op }`
  - `VisualSpec` gains: `{ kind: 'fractionBar'; parts: number; shaded: number; bars?: number }`, `{ kind: 'fractionCircle'; parts: number; shaded: number; circles?: number }`, `{ kind: 'fractionLine'; max: 1 | 2 | 3; parts: number; mark: number }` (mark = tick index from 0), `{ kind: 'clock'; hours: number; minutes: number }`, `{ kind: 'ruler'; unit: 'in' | 'cm'; units: number; ticksPerUnit: 2 | 4 | 8 | 10; mark: number }`, `{ kind: 'gauge'; label: string; min: number; max: number; step: number; labelEvery: number; value: number; unit: string }`, `{ kind: 'measuringCup'; cups: number; ticksPerCup: 2 | 3 | 4; level: number }`, `{ kind: 'money'; bills: number[]; coins: number[] }` (values in cents)
  - `fractions.ts`: `fracValueEq(a: Frac, b: Frac): boolean` (cross-multiplication on integers), `toImproper(f): Frac` (whole 0), `toMixed(f): Frac`, `simplify(f): Frac` (lowest terms, keeps mixed/improper shape), `isSimplest(f): boolean`, `addF/subF/mulF/divF(a, b): Frac` (results simplified, mixed when > 1), `fracText(f): string` (`"3/4"`, `"1 3/4"`, `"2"`)
  - `answers.ts`: `parseFraction(raw): Frac | null` (accepts `"3/4"`, `"1 3/4"`, `"2"`; rejects den 0, negatives, other characters), `parseMoney(raw): number | null` (cents), `parseTime(raw, mode): { hours: number; minutes: number } | null` (clock `"h:mm"`, 1–12 and 0–59; duration `"Hh Mm"`, minutes 0–59), `answerNote(item, given): 'unsimplified' | undefined`, `answerText(item): string` (the correct answer as the student would write it, used by Preview)
  - `isCorrect` handles the three new kinds per Global Constraints.

- [ ] **Step 1: Generate the Stage 1 fixture on unchanged code.** Before touching `src/`, write `tests/fixtures/makeStage1Fixture.gen.test.ts`, a Vitest file that does nothing unless `MAKE_FIXTURE=1` (no TS runner is installed; this reuses Vitest). A simulated student (knows Number sense and whole ops through `mul-multidigit#2x2`, fails `div-long`) answers via `nextStep`/`recordResponse`/`withBaseline` until the Stage 1 diagnostic completes, plus 2 spot-check answers, one note tagged `mul-facts`, and a pending item from `advance`. It writes `{ backup: ExportFile, expectedStatuses: Record<unitKey, SkillStatus>, expectedBaselinePct: Record<unitKey, number | undefined>, now }` to `tests/fixtures/stage1-backup.json` (`expectedBaselinePct` from `pctOf(baselineEvidence(…))`). Run once with `MAKE_FIXTURE=1 npx vitest run tests/fixtures/makeStage1Fixture.gen.test.ts` (Bash tool). Commit the generator and fixture alone: `test: stage 1 backup fixture for compatibility checks`. The fixture is never regenerated after this step.
- [ ] **Step 2: Write failing tests**

```ts
// fractions.test.ts
test('6/8 equals 3/4 and 1 2/4 equals 3/2', () => {
  expect(fracValueEq(f(0,6,8), f(0,3,4))).toBe(true); expect(fracValueEq(f(1,2,4), f(0,3,2))).toBe(true)
})
test('simplify keeps shape', () => { expect(simplify(f(0,6,8))).toEqual(f(0,3,4)); expect(simplify(f(1,2,4))).toEqual(f(1,1,2)) })
test('addF(1/2, 1/3) = 5/6; subF(2 1/4, 3/4) = 1 1/2; divF(6, 3/4) = 8', …)
test('arithmetic agrees with exact rationals over random fractions', () => fc.assert(…)) // compare n/d via BigInt cross-multiplication
// answers.test.ts
test.each([['3/4',f(0,3,4)],['1 3/4',f(1,3,4)],['2',f(2,0,1)],[' 3 / 4 ',f(0,3,4)],['3/0',null],['-1/2',null],['1/',null],['a/b',null]])
  ('parseFraction(%s)', (raw, out) => expect(parseFraction(raw)).toEqual(out))
test('fraction answer: equal value correct with note; simplest correct without', () => {
  const it = fracItem(f(0,3,4)); expect(isCorrect(it,'6/8')).toBe(true); expect(answerNote(it,'6/8')).toBe('unsimplified')
  expect(answerNote(it,'3/4')).toBeUndefined(); expect(isCorrect(it,'1')).toBe(false)
})
test('4/4 for 1 is correct and noted; 0/5 for 0 is correct', …)
test('mustSimplify: 6/8 wrong, 3/4 right', …)
test('form mixed: 7/4 wrong, 1 3/4 right; form improper: 1 3/4 wrong, 7/4 right', …)
test.each([['5',500],['5.0',500],['$5.00',500],['.75',75],['0.75',75],['5.5',550],['1,250.00',125000],['5.505',null],['5..5',null],['',null]])
  ('parseMoney(%s)', (raw, out) => expect(parseMoney(raw)).toBe(out))
test.each([['2:45','clock',{hours:2,minutes:45}],['12:00','clock',{hours:12,minutes:0}],['2:5','clock',null],['12:60','clock',null],['13:00','clock',null],['0:30','clock',null],
  ['1h 30m','duration',{hours:1,minutes:30}],['0h 45m','duration',{hours:0,minutes:45}],['1h 75m','duration',null]])
  ('parseTime(%s, %s)', (raw, mode, out) => expect(parseTime(raw, mode)).toEqual(out))
test('Stage 1 answer kinds behave exactly as before', …) // re-run the existing number/digits cases unchanged
test('answerText: fraction "1 3/4", money "$12.50", clock "2:45", duration "1 hour 30 minutes"', …)
```
- [ ] **Step 3: Run** `npx.cmd vitest run tests/domain/fractions.test.ts tests/domain/answers.test.ts` — FAIL.
- [ ] **Step 4: Implement** types, `fractions.ts`, answer parsing and checks. `ERROR_LABEL` in `src/ui/teacher/view.ts` must compile: add `wholeNumberThinking: 'Whole-number thinking'`, `unitConversion: 'Unit conversion'`. `struggleBoundary`'s literal record must compile: build it from `STRANDS` now (`Object.fromEntries(STRANDS.map(s => [s.id, null]))`).
- [ ] **Step 5: Run** `npx.cmd vitest run` (full) and `npm run typecheck` — PASS.
- [ ] **Step 6: Commit** `feat: fraction arithmetic and fraction, money and time answer kinds`

### Task 2: Fractions skill map, strand entry lists, colour

**Files:**
- Create: `src/domain/skillmap/fractions.ts`
- Modify: `src/domain/skillmap/{strands,index}.ts`, `src/domain/engine/navigate.ts` (read `entrySkillIds`), `src/domain/profile/derive.ts`
- Test: `tests/domain/skillmap.test.ts`, `tests/domain/profile.test.ts`, `tests/ui/student.test.tsx` (existing contrast test covers the new colour automatically)

**Interfaces:**
- Consumes: Task 1 types
- Produces:
  - `Strand` = `{ id: StrandId; name: string; color: string; order: number; entrySkillIds: string[] }` (Stage 1 strands: `['place-value']`, `['mul-facts']`)
  - `STRANDS` adds `{ id: 'fractions', name: 'Fractions', color: '#1D9E75', order: 3, entrySkillIds: ['frac-equivalent'] }`
  - `FRACTION_SKILLS: Skill[]` — the 11 skills, ids, names, prerequisites and formats exactly as spec §7.1; `calculator: false`

- [ ] **Step 1: Write failing tests** — `test('fraction skills match spec §7.1: ids, prereqs, formats')` (table-driven from the spec table); `test('every strand entry skill exists in its strand')` (rewritten for `entrySkillIds`); `test('ancestors of frac-divide include mul-facts and div-facts')`; `test('struggleBoundary has a key for every strand')`; existing `≥3 formats` and graph-builds tests stay green.
- [ ] **Step 2: Run** `npx.cmd vitest run tests/domain/skillmap.test.ts tests/domain/profile.test.ts` — FAIL.
- [ ] **Step 3: Implement.** In `openUnit`, walk `entrySkillIds` in order (first open unit wins) before the existing final sweep; Stage 1 behaviour is unchanged because each Stage 1 list has one entry. Fraction skills have no templates yet, so `allowedFormats` is empty and they resolve immediately as `untested` — acceptable until Tasks 3–5 land (do not deploy before the checkpoint).
- [ ] **Step 4: Run** full suite + typecheck — PASS.
- [ ] **Step 5: Commit** `feat: fractions skill map and strand entry lists`

### Task 3: Fraction pictures data, read-aloud words, basic fraction templates

**Files:**
- Create: `src/domain/speakMath.ts`, `src/domain/items/fractionCommon.ts`, `src/domain/items/fractionBasics.ts`
- Modify: `src/domain/items/index.ts`
- Test: `tests/domain/speakMath.test.ts`, `tests/domain/items/fractions.test.ts`

**Interfaces:**
- Consumes: `Frac`, `fractions.ts`, `ItemTemplate`, `speakText` (`items/wholeOpsCommon.ts`)
- Produces:
  - `speakFrac(f: Frac): string` — `"one half"`, `"three fourths"`, `"five twelfths"`, `"one and three eighths"`, `"two"`
  - `speakMath(text: string): string` — replaces `w n/d` and `n/d` tokens with `speakFrac`, `$d.cc` with `"d dollars and cc cents"` (dropping a zero part), `h:mm` with spoken clock time (`"two forty-five"`, `"two o'clock"`, `"two oh five"`), then applies `speakText`
  - `fracChoiceId(f: Frac): string` = `` `f${whole}-${num}-${den}` ``
  - `buildFracChoices(rng, correct: Frac, wrongs: { value: Frac; error: ErrorType }[], n: ChoiceCount): Choice[]` — drops wrongs **equal in value** to the correct one, dedupes by value, fills with near misses tagged `'unknown'`, labels with `fracText`, shuffles
  - distractor builders, each returning `{ value: Frac; error: ErrorType }`: `addAcross(a, b)` (n1+n2 over d1+d2 → `wholeNumberThinking`), `biggerDenBigger(a, b)` (picks larger denominator as larger → `wholeNumberThinking`), `numOnlyScaled(f, k)` (equivalent with only numerator scaled → `wholeNumberThinking`), `flipWrong(a, b)` (inverts the dividend instead of the divisor → `concept`), `numOnlyTimesWhole(f, k)` (whole × fraction multiplies numerator and denominator → `wholeNumberThinking`)
  - `registerFractions(): void` — registers every fraction template (this task: `frac-meaning`, `frac-of-amount`, `frac-equivalent`, `frac-simplify`, `frac-compare` in all their non-word formats); `registerAllTemplates` calls it

Template notes: `frac-meaning` visual uses `fractionBar`/`fractionCircle`/`fractionLine` (answer typed as a fraction or picked); denominators 2, 3, 4, 5, 6, 8, 10, 12. `frac-equivalent` symbolic asks a missing numerator or denominator (typed `number`). `frac-simplify` items use `mustSimplify`; its spot-the-mistake shows a worked simplification with one wrong division line (reuse `VisualSpec.worked` and `line{N}` choice ids). `frac-compare` choices are the two fractions plus "They are equal".

- [ ] **Step 1: Write failing tests** — `test.each` for `speakFrac` and `speakMath` (`"3/4 cup"` → `"three fourths cup"`, `"$5.50"` → `"five dollars and fifty cents"`, `"$5.00"` → `"five dollars"`, `"2:05"` → `"two oh five"`, Stage 1 text with no fractions unchanged vs `speakText`); `buildFracChoices` property: exactly n choices, no two equal in value, correct present once; `test('2/4 is never a wrong choice when 1/2 is correct')`; for every fraction template, 500 seeds: `isCorrect(item, template.solve(item))`, every wrong choice is wrong, `item.speak` contains no `/` and no digit followed by `/`; `test('generateItem is deterministic for a seed')` for one fraction template; picture specs are consistent (`shaded ≤ parts × bars`, `mark ≤ parts × max`).
- [ ] **Step 2: Run** `npx.cmd vitest run tests/domain/speakMath.test.ts tests/domain/items/fractions.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS; full suite + typecheck.
- [ ] **Step 5: Commit** `feat: fraction read-aloud, choice builder and basic fraction questions`

### Task 4: Fraction operation templates

**Files:**
- Create: `src/domain/items/fractionOps.ts`
- Modify: `src/domain/items/fractionCommon.ts` (register)
- Test: `tests/domain/items/fractions.test.ts`

**Interfaces:**
- Consumes: Task 3
- Produces: templates for `frac-add-sub-like`, `frac-mixed-improper`, `frac-add-sub-unlike`, `frac-add-sub-mixed`, `frac-multiply`, `frac-divide` in their non-word formats; typed items set `fracOperands`.

Ranges: denominators ≤ 12; unlike pairs include both "one denominator divides the other" (4 and 8) and "neither does" (4 and 6); `frac-add-sub-mixed` subtraction includes cases needing a whole regrouped (`3 1/4 − 1 3/4`); `frac-divide` includes whole ÷ fraction (`6 ÷ 3/4`). `frac-mixed-improper` items set `form`. No result is negative.

- [ ] **Step 1: Write failing tests** — answer key over 500 seeds per template; `test('unlike items cover both related and unrelated denominators within 200 seeds')`; `test('mixed subtraction includes a regrouping case within 200 seeds')`; `test('addAcross distractor appears in unlike-denominator choice items and is tagged wholeNumberThinking')`; `test('every fraction skill has templates for every declared non-word format')`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite + typecheck.
- [ ] **Step 5: Commit** `feat: fraction operation questions`

### Task 5: Fraction word problems

**Files:**
- Create: `src/domain/items/fractionWords.ts`
- Modify: `src/domain/items/index.ts`, `tests/domain/items/wordProblems.test.ts`
- Test: `tests/domain/items/wordProblems.test.ts`

**Interfaces:**
- Produces: `FRACTION_WORD_TEMPLATES: ItemTemplate[]`, ≥ 3 distinct stories per fraction skill, format `'word'`.

Contexts: recipes and scaling batches, shift hours, lumber and fabric lengths, paint, gas tank, pay (`⅓ of $240`), sharing costs among roommates, medicine schedules (non-clinical: "a ½ tablet twice a day"). No pizza-for-kids, school or toy settings.

- [ ] **Step 1: Write failing tests** — extend the existing banned-words, ≤ 40-word, answer-key (500 seeds) and "≥ 3 distinct stories" tests from "measurable stage-1 skill" to every measurable skill that has templates; new `test('fraction word answers are fractions or whole numbers, never decimals')`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Write templates.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: adult-context fraction word problems`

### Task 6: Fraction error classification and the unsimplified note

**Files:**
- Modify: `src/domain/errors/classify.ts`, `src/ui/student/session.ts` (`buildResponse` sets `note`), `src/domain/profile/ladders.ts`
- Test: `tests/domain/errors.test.ts`, `tests/domain/profile.test.ts`, `tests/ui/student.test.tsx`

**Interfaces:**
- Consumes: `fracOperands`, Task 3 distractor builders, `answerNote`
- Produces: `classifyError` for `fraction` answers — in order: unparsable or empty → `lostTrack`; equals `addAcross` (or numerators-and-denominators subtracted across) → `wholeNumberThinking`; wrong form or unsimplified where required → `concept`; equals the result of a different operation on the operands → `concept`; equals the correct result with one fact off by ±1 in a numerator or denominator product → `fact`; else `unknown`. `buildResponse` adds `note: 'unsimplified'` when `answerNote` says so (correct answers only). `unsimplifiedCount(responses, skillId): number`.

- [ ] **Step 1: Write failing tests** — `classifyError(add(1/2, 1/3), '2/5')` → `wholeNumberThinking`; simplify item (answer 3/4, `mustSimplify`) given `'6/8'` → `concept`; `classifyError(mixedFormItem(7/4), '7/4')` → `concept`; `classifyError(mul(2/3, 3/4), '17/12')` (added instead) → `concept`; `classifyError(add(1/4, 1/6), '5/11')` → `wholeNumberThinking`; every tagged fraction distractor, typed as text, classifies to its own tag (property over 300 seeds); `buildResponse(item 3/4, '6/8').note === 'unsimplified'` and `.correct === true`; `unsimplifiedCount` counts only correct noted answers of that skill.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite + typecheck.
- [ ] **Step 5: Commit** `feat: classify fraction errors and note unsimplified answers`

### Task 7: Engine — cross-strand gating and spot-checks

**Files:**
- Modify: `src/domain/engine/{navigate,engine}.ts`
- Test: `tests/domain/engine.test.ts`

**Interfaces:**
- Consumes: `Analysis`, `GRAPH`, `STRANDS.entrySkillIds`
- Produces:
  - `skillDone(skillId: string, a: Analysis): boolean` (exported from `navigate.ts`; true when `navState` is `done`)
  - `crossStrandReady(skillId: string, a: Analysis): boolean` — every measurable prerequisite in **another** strand is mastered, assumed, or `skillDone`
  - `openUnit` never opens or walks into a skill that is not `crossStrandReady` (entry walk and final sweep)
  - `SPOT_CHECK_PRIORITY = ['sub-across-zeros', 'place-value', 'add-multidigit', 'frac-equivalent']` (`money-change` is appended in Task 10)

- [ ] **Step 1: Write failing tests** (simulated students as in Stage 1) — `test('fresh student: no frac-equivalent item before mul-facts is resolved, no frac-meaning item before div-facts and compare-order are resolved')` (property over the whole run: at each fraction item, its skill's other-strand prerequisites are already done); `test('student who knows whole numbers but not unlike denominators: frac-add-sub-like mastered, frac-add-sub-unlike notYet')`; `test('student failing mul-facts still reaches fractions once mul-facts is resolved notYet, starting at frac-equivalent and stepping down')`; `test('knows-everything student finishes in ≤ 220 questions with every measurable skill mastered or assumed')` (replaces the ≤ 120 bound; record the measured count in the ledger); `test('nextItem is deterministic for a state in the fractions strand')`; `test('a Stage 1-only response history gives the same Stage 1 statuses as before')` (load `tests/fixtures/stage1-backup.json`, compare `statuses()` restricted to Stage 1 units with `expectedStatuses`); `test('frac-equivalent assumed gets a spot-check after the diagnostic')`.
- [ ] **Step 2: Run** `npx.cmd vitest run tests/domain/engine.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS; full suite + typecheck.
- [ ] **Step 5: Commit** `feat: cross-strand gating and fraction spot-checks`

### Task 8: Per-skill baseline and Stage 1 backup compatibility

**Files:**
- Modify: `src/storage/db.ts`, `src/storage/exportImport.ts`, `src/ui/student/session.ts`, `src/ui/app.tsx` (call site at the `withBaseline` line), `src/ui/teacher/view.ts`
- Test: `tests/storage/exportImport.test.ts`, `tests/ui/student.test.tsx`, `tests/ui/teacher.test.tsx`

**Interfaces:**
- Consumes: `skillDone`, `analyze`, fixture
- Produces:
  - `Profile.skillBaselineAt?: Record<string, number>`
  - `withSkillBaselines(p: Profile, state: EngineState, r: Response): Profile` — for every measurable skill with ≥ 1 diagnostic response, not yet in the record, and now `skillDone`: set `skillBaselineAt[id] = r.at`. Called next to `withBaseline` so it rides in the same `commitAnswer`.
  - `baselineEvidence(p, responses, unitKey)` — when the unit's skill has a `skillBaselineAt` entry: answers up to it, judged at it; otherwise the existing `baselineAt` rule, unchanged.
  - Import accepts `skillBaselineAt` missing or a record of known skill ids → finite numbers; `Response.note` missing or `'unsimplified'`; `error` any `ErrorType`.

- [ ] **Step 1: Write failing tests** — `test('Stage 1 fixture parses, imports and round-trips unchanged')`; `test('after import of the Stage 1 fixture, Stage 1 baseline figures equal those computed by the fixture script')`; `test('first time frac-equivalent is resolved, skillBaselineAt records that answer time; later answers do not move it')`; `test('a skill resolved only by assumption gets no entry')`; `test('import rejects skillBaselineAt with an unknown skill id and leaves data untouched')`; Review Focus #1: `test('pending Stage 1 item from the fixture is shown after upgrade with the same prompt, and answering it commits once')`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite + typecheck.
- [ ] **Step 5: Commit** `feat: per-skill start-of-year baseline; stage 1 backups stay compatible`

### Task 9: Fraction UI — fraction pad, stacked fractions, fraction pictures, teacher views

**Files:**
- Create: `src/ui/student/FractionPad.tsx`, `src/ui/student/MathText.tsx`
- Modify: `src/ui/student/{AnswerInputs,Visual,Question}.tsx`, `src/ui/theme.css`, `src/ui/teacher/{Preview,SkillDetail}.tsx`
- Test: `tests/ui/student.test.tsx`, `tests/ui/teacher.test.tsx`, `tests/ui/preview.test.tsx`, `tests/e2e/student.spec.ts`

**Interfaces:**
- Consumes: `parseFraction`, `answerText`, `unsimplifiedCount`, `fracText`
- Produces: `<FractionPad mixed: boolean; disabled; onAnswer(given: string) />` — boxes: whole (only when `mixed`), numerator, denominator; big digit keys fill the selected box; "Next box" key; tapping a box selects it; Done enabled only when `parseFraction` of the assembled text is non-null; submits the canonical text (`"1 3/4"`, `"3/4"`). `mixed` = answer value ≥ 1 or `form === 'mixed'`. `<MathText text />` renders `n/d` and `w n/d` tokens as stacked fractions with an accessible label from `speakFrac`. Pictures: `fractionBar`, `fractionCircle`, `fractionLine` as SVG using `currentColor` (readable in high contrast), `aria-label` that doesn't reveal the answer ("A bar split into equal parts, some shaded").

- [ ] **Step 1: Write failing tests** — Review Focus #2: `test('Done stays disabled for 3/ and 3/0')`, `test('typing 6 next-box 8 submits "6/8" and records correct with note')`; `test('double-tap on Done records one response')`; `test('fraction prompt renders stacked, read-aloud says "three fourths"')`; `test('student screen never shows "not simplified"')`; `test('preview shows the correct answer as "1 3/4"')`; `test('skill detail shows "Answers not simplified: 2"')`; `test('error mix shows "Whole-number thinking"')`; e2e: answer a fraction-pad item, reload mid-question → same item.
- [ ] **Step 2: Run** `npx.cmd vitest run tests/ui && npx.cmd playwright test tests/e2e/student.spec.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: fraction answer pad, stacked fractions and fraction pictures`

### Checkpoint — Fractions ready

- [ ] Full verification: `npx.cmd vitest run && npm run typecheck && npm run build && npm run build:single && npx.cmd playwright test` — all PASS.
- [ ] Teacher preview pass: every fraction skill and format renders, reads aloud, and its correct answer is accepted (manual, in the built app).
- [ ] **Ask the user** whether to deploy Fractions now (Netlify, same as Stage 1) or continue to Part B first. Do not deploy without that answer.

---

## Part B — Measurement

### Task 10: Measurement skill map; time and money templates

**Files:**
- Create: `src/domain/skillmap/measurement.ts`, `src/domain/items/{time,money}.ts`
- Modify: `src/domain/skillmap/{strands,index}.ts`, `src/domain/items/index.ts`, `src/domain/engine/engine.ts`
- Test: `tests/domain/skillmap.test.ts`, `tests/domain/items/measurement.test.ts`

**Interfaces:**
- Consumes: Task 1 answer kinds and visuals, `speakMath`
- Produces:
  - `STRANDS` adds `{ id: 'measurement', name: 'Measurement', color: '#D85A30', order: 4, entrySkillIds: ['time-elapsed', 'money-change', 'units-customary', 'read-scale-gauge'] }`
  - `MEASUREMENT_SKILLS: Skill[]` exactly as spec §7.2; `calculator: false`
  - `SPOT_CHECK_PRIORITY` appends `'money-change'`
  - `registerMeasurement(): void` (this task: `time-read`, `time-elapsed`, `money-count`, `money-change`, non-word formats)

Template notes: `time-read` visual = `clock` → `time` answer (`mode: 'clock'`), minutes on multiples of 5 plus some exact minutes; symbolic = digital ↔ words ("quarter to 4" → `3:45`) as choices. `time-elapsed` answers are `duration` or a clock time ("Shift starts 7:45, lasts 8 h 30 min, ends?"), crossing the hour and crossing 12. `money-count` visual = `money` (bills 1, 5, 10, 20; coins 1, 5, 10, 25) → `money` answer. `money-change` from $5/$10/$20/$50/$100; spot-the-mistake shows a worked change count with one wrong line.

- [ ] **Step 1: Write failing tests** — skill map matches spec §7.2; four measurement entry skills exist; answer key over 500 seeds per template; `speak` never contains `:` between digits or `$` followed by digits and `.`; Review Focus #5 for times and money (`speakMath('7:45')` → `"seven forty-five"`); `test('elapsed items include crossing noon or midnight within 200 seeds')`; `test('money-count totals equal the sum of the pictured bills and coins')`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite + typecheck.
- [ ] **Step 5: Commit** `feat: measurement skill map; time and money questions`

### Task 11: Units and instrument templates

**Files:**
- Create: `src/domain/items/{units,instruments}.ts`
- Test: `tests/domain/items/measurement.test.ts`

**Interfaces:**
- Produces: templates for `units-choose`, `units-customary`, `units-metric`, `read-ruler`, `read-scale-gauge` (non-word formats), plus distractor builders tagged `unitConversion`: `hundredMinutes(…)`, `wrongFactor(…)` (12↔10↔16↔8), `invertedConversion(…)` (× instead of ÷); metric off by a power of ten → `placeValue`.

Ranges: customary factors 12 in/ft, 3 ft/yd, 16 oz/lb, 2 cup/pt, 2 pt/qt, 4 qt/gal, 60 min/hr, 24 hr/day; answers whole or fraction (`18 in = 1 1/2 ft`). Metric ×/÷ 10, 100, 1000 with whole answers only. Ruler: inches to ⅛ (answers simplified fractions or mixed numbers; unsimplified accepted with note) and cm to mm (whole mm or whole cm). Gauges: whole-unit readings on thermometers and gram scales; gas gauge and measuring cup in fractions (`3/4 tank`, `2 1/4 cups`).

- [ ] **Step 1: Write failing tests** — answer key over 500 seeds; `test('no metric answer is a decimal')`; `test('ruler mark is inside the drawn ruler and the answer equals mark / ticksPerUnit')`; `test('gauge value lies on a tick between min and max')`; `test('every unitConversion distractor differs from the correct answer')`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite + typecheck.
- [ ] **Step 5: Commit** `feat: unit conversion, ruler and gauge questions`

### Task 12: Measurement word problems and error classification

**Files:**
- Create: `src/domain/items/measurementWords.ts`
- Modify: `src/domain/errors/classify.ts`, `src/domain/items/index.ts`
- Test: `tests/domain/items/wordProblems.test.ts`, `tests/domain/errors.test.ts`

**Interfaces:**
- Produces: `MEASUREMENT_WORD_TEMPLATES` (≥ 3 per measurement skill: shift and bus times, paying and change at a store, recipes in cups and ounces, lumber in feet and inches, shipping weights, medicine in mL, gas); `classifyError` for `money` (off by ×10/×100 → `placeValue`; equals the price instead of the change → `concept`; else `unknown`) and `time` (minutes ≥ 60 or hour arithmetic done base 100 → `unitConversion`; start time + duration subtracted instead of added → `concept`; else `unknown`); unit-conversion typed answers matching a `unitConversion` builder → `unitConversion`.

- [ ] **Step 1: Write failing tests** — word-problem suite (banned words, ≤ 40 words, answer key, ≥ 3 stories) now covers measurement; `classifyError(elapsed 7:45→9:10, '1h 65m')` (910 − 745 done base 100) → `unitConversion`; `classifyError(clock 7:45 + 50 min, '7:95')` → `unitConversion` (minutes ≥ 60 are checked before parsing); `classifyError(change $20 − $13.45, '$0.655')` not parseable → `lostTrack`; `classifyError(change $20 − $13.45, '65.5')` → `placeValue`; `classifyError(convert 3 ft to in, '30')` → `unitConversion`; every tagged measurement distractor typed as text classifies to its tag (property, 300 seeds).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite + typecheck.
- [ ] **Step 5: Commit** `feat: measurement word problems and error classification`

### Task 13: Measurement UI, final verification

**Files:**
- Create: `src/ui/student/{MoneyPad,TimeEntry}.tsx`
- Modify: `src/ui/student/{AnswerInputs,Visual}.tsx`, `src/ui/theme.css`, `tests/e2e/student.spec.ts`, `README.md` (skill list)
- Test: `tests/ui/student.test.tsx`, `tests/e2e/student.spec.ts`

**Interfaces:**
- Produces: `<MoneyPad disabled onAnswer />` (fixed `$`, digits, one `.` key, at most 2 digits after it; Done when `parseMoney` is non-null; submits canonical `"12.50"`); `<TimeEntry mode: 'clock' | 'duration'; disabled; onAnswer />` (two boxes `__ : __` or `__ hours __ minutes`; Done when `parseTime` is non-null; submits `"2:45"` or `"1h 30m"`); pictures `clock`, `ruler`, `gauge`, `measuringCup`, `money` as SVG with `currentColor` and non-revealing `aria-label`s.

- [ ] **Step 1: Write failing tests** — `test('money pad refuses a third decimal digit and a second point')`; `test('time entry keeps Done disabled for 12:60')`; `test('double-tap on Done records one response')` for each new input; `test('every new picture renders in high-contrast mode with no hard-coded colours')` (no `fill="#…"` in the SVG); e2e: answer a money item and a time item; reload mid-question → same item; offline e2e still passes.
- [ ] **Step 2: Run** `npx.cmd vitest run tests/ui && npx.cmd playwright test` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Full verification** `npx.cmd vitest run && npm run typecheck && npm run build && npm run build:single && npx.cmd playwright test` — all PASS; teacher preview pass over every measurement skill and format; if the teacher has shared the pilot student's real backup, import it locally (never commit it) and confirm Stage 1 figures are unchanged.
- [ ] **Step 5: Commit** `feat: money and time entry, measurement pictures`
- [ ] **Step 6: Ask the user** before deploying.
