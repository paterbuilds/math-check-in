# Stage 4 — Negative Numbers, Exponents and Roots — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The diagnostic continues into a Negative numbers strand (7 skills) and an Exponents and roots strand (5 skills). Students type negative answers with a "−" key, and the teacher sees a new "Sign error" type. Powers, roots and absolute value show as real math and are read aloud in words. Stage 1–3 data keeps working with identical statuses.

**Architecture:** Same layers as Stages 1–3. The new strands are data: a skill map plus templates. The domain gains:
- a signed-decimal layer (`signedDec.ts`) on top of the unchanged, non-negative `Dec`;
- an optional `negative` flag on `decimal` and `money` answers, negative `number` values, and `Item.signed`;
- a `sign` error type;
- a `thermometer` picture, a zero label on number lines, and a tile-square picture.

The two pads gain a "−" key on `signed` items only. Negatives is complete and deployable at the checkpoint after Task 7; Exponents and roots follows.

**Tech Stack:** unchanged — TypeScript 5, Vite 6, Preact 10, Vitest, fast-check, `idb`, `vite-plugin-pwa`, `vite-plugin-singlefile`, Playwright (system Chrome).

**Spec:** `docs/superpowers/specs/2026-12-10-stage4-negatives-and-exponents-design.md` (Stage 4), on top of the Stage 3, Stage 2 and parent designs. `docs/superpowers/current-design.md` says what holds now. Executors read the Stage 4 design and `current-design.md` first. Every ruling in `docs/superpowers/decisions.md` binds; new rulings are numbered T1, T2… in the Stage 4 ledger. Follow `.claude/skills/add-ged-questions/SKILL.md` for every template task.

## Global Constraints

- Everything in `CLAUDE.md` and `docs/superpowers/handoff/global-constraints.md` binds. That includes the student-screen rules, adult contexts, prompts of ≤ 40 words, sentence case, no exclamation marks, and the mastery rule (p ≥ 0.90, ≥ 4 questions, ≥ 2 formats of correct answers). "Not yet" needs ≥ 2 misses (U-1210c). No mastery rule changes in this stage.
- Strand ids, order and entries:
  - `negatives`: order 7, entries `['neg-add']`;
  - `exponents`: order 8, entries `['exp-evaluate']`.
  - Colours are the builder's pick: distinct from the six in use (`#378ADD`, `#7F77DD`, `#1D9E75`, `#D85A30`, `#C9A227`, `#D4537E`) and passing the existing contrast test (4.5:1 solid and faded, normal and high contrast).
- Calculator off for every Stage 4 skill. No size ladders.
- No Stage 1–3 skill gains a Stage 4 prerequisite. Strand-level prerequisites stay acyclic.
- `Dec` stays non-negative; `dec`, `fromBig` and `decSub` keep throwing on negatives. Signed arithmetic lives in `src/domain/signedDec.ts`, exact on BigInt. Never compare or compute an answer key as a JS float.
- Items without `signed` parse, grade, canonicalise, render and classify exactly as today.
- Canonical text on `signed` items: ASCII `-` first: `"-5"`, `"-1.25"`, `"-42.50"` (money, no `$`). Display and `answerText` use the true minus `−` (U+2212).
- Ranges: `neg-add`/`neg-subtract` integers |n| ≤ 99; `neg-mul-div` factors ≤ 12, whole quotients; `neg-dec-add-sub` ≤ 2 places, |n| < 1,000, money to the cent; every Negatives operation item has a negative number in the question or the answer. Scientific notation exponents 3–8 and −1 to −5, mantissa places + |exponent| ≤ 6; every value ≤ 999,999,999.
- Backups stay `schema: 1`; every change is additive. `tests/fixtures/stage1-backup.json`, `stage2-backup.json` and the new `stage3-backup.json` are never regenerated, and each imports with identical statuses and baseline figures.
- Determinism: `nextItem(state, seed)` stays pure. Atomicity: every profile change caused by an answer is written by the one `Repo.commitAnswer` call.
- Commands: Bash tool, or `npx.cmd` in PowerShell. Typecheck `npm run typecheck`; tests `npx vitest run <path>`.
- Commit per task with `git -c user.email=claude@local -c user.name=Claude commit`, message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Work on the branch `plan/stage4-negatives-and-exponents`, never master. Never push, merge or deploy without the user's yes.

## Review Focus

1. **Minus versus negative in read-aloud.**
   - "8 − 3" → "eight minus three"; "−5" → "negative five"; "5 − (−3)" → "five minus negative three"; "−3 + 8" → "negative three plus eight"; "−$42.50" → "negative forty-two dollars and fifty cents".
   - Every Stage 1–3 template's `speak` output is unchanged over 200 seeds (order-of-operations already renders "−" as the operator).

   (Tests in Task 3.)
2. **Loose signed typing.**
   - On a signed item: `-5`, `−5`, `−0`, `-$42.50`, `−42.5` are read as intended.
   - `$−5`, `5−`, `−−5`, `+5`, `−` alone and `- 5` with an inner space are refused.
   - On an unsigned item, `-5` is refused exactly as today.

   (Tests in Task 2.)
3. **The pad hint.** On a Negatives item whose answer is positive, the "−" key is shown; on any item outside Negatives (including decimal and money items) it is not. Pressing "−" twice leaves no sign. A physical `-` key does what the on-screen key does.

   (Tests in Task 7.)
4. **Stage 3 classification unchanged.** Every Stage 3 typed-answer test and the tagged-distractor property pass unchanged after the signed branch lands; a typed "-1.5" on an unsigned decimal item is unparsable and classifies `lostTrack` as today.

   (Tests in Tasks 2 and 6.)
5. **Superscripts at every setting.** "3⁴", "10⁻⁴" and "√49" render readably at extra-large text, in the dyslexia font and in high contrast, and a power inside a choice button or a worked line renders the same as in a prompt.

   (Tests in Tasks 3 and 11.)

---

## File Structure

```
src/domain/
  types.ts                 + StrandId 'negatives' | 'exponents', ErrorType 'sign', Answer negative flags,
                             Item.signed, Item.signedOperands, Item.expOperands, VisualSpec thermometer / tileSquare
  signedDec.ts     (new)   SDec = { neg: boolean; d: Dec }: add, sub, mul, div, cmp, negate, parse, text
  answers.ts               signed parsing and grading on signed items only; answerText with "−"
  speakMath.ts             negative / minus rule, powers, roots, absolute value
  skillmap/negatives.ts  (new)  7 skills
  skillmap/exponents.ts  (new)  5 skills
  skillmap/strands.ts      two strands
  items/negativeCommon.ts (new) signed choice builder, tagged signed distractors
  items/negatives.ts      (new) non-word templates, 7 skills
  items/negativeWords.ts  (new) ≥ 3 stories per Negatives skill
  items/exponents.ts      (new) exp-meaning, exp-evaluate, sqrt, exp-order-of-ops
  items/sciNotation.ts    (new) sci-notation
  items/exponentWords.ts  (new) ≥ 3 stories per Exponents skill
  items/index.ts           registerNegatives(), registerExponents()
  errors/classify.ts       + sign, signed and exponent branches
  engine/engine.ts         SPOT_CHECK_PRIORITY + 'neg-meaning', 'exp-meaning'
src/ui/student/
  NumberPad.tsx, AnswerInputs.tsx   "−" key on signed items; maxPlaces 6
  MathText.tsx             superscripts, roots, bars
  Visual.tsx, theme.css    numberLine zero label, thermometer, tileSquare
src/ui/teacher/view.ts     ERROR_LABEL.sign = 'Sign error'
tests/fixtures/makeStage3Fixture.gen.test.ts, stage3-backup.json (new)
```

---

## Part A — Negative numbers

### Task 1: Stage 3 backup fixture and baseline figures (no source change)

**Files:**
- Create: `tests/fixtures/makeStage3Fixture.gen.test.ts`, `tests/fixtures/stage3-backup.json`
- Ledger: the sdd workspace ledger (3-P1), plus `docs/superpowers/handoff/stage4-sdd-ledger.md` as its committed copy.

**Interfaces:**
- Produces: `stage3-backup.json` = `{ backup: ExportFile, expectedStatuses: Record<unitKey, SkillStatus>, expectedBaselinePct: Record<unitKey, number | undefined>, now: number }`

- [ ] **Step 1:** Write `makeStage3Fixture.gen.test.ts` by copying `makeStage2Fixture.gen.test.ts`: it does nothing unless `MAKE_FIXTURE=3`, and `writeOnce` refuses to overwrite. The simulated student knows Stages 1–2 as in the Stage 2 fixture, knows `dec-meaning`, `dec-add-sub` and `pct-meaning`, and fails `pct-find`. It runs until the diagnostic completes, then leaves a pending item. The fixture must contain a mastered decimal skill, a not-yet ratio or percent skill, at least one typed `decimal` response, at least one typed percent response, a `skillBaselineAt` record and a pending item. If a seed lacks one of these, try the next seed (1–200) and record the seed used.
- [ ] **Step 2: Run** `MAKE_FIXTURE=3 npx vitest run tests/fixtures/makeStage3Fixture.gen.test.ts` (Bash), on master `6b44bc0` source with no change. Check that every item in Step 1 is present.
- [ ] **Step 3: Measure today's figures** with a throwaway script (not committed), using the knows-everything simulated student in `tests/domain/engine.test.ts` (5% slips) over seeds 1–20. Record in the ledger: question count for the seed-2 run (expected 181), tested units, "not yet" units, "not yet" on one miss, mean and max question count.
- [ ] **Step 4: Commit** the generator and fixture alone: `test: stage 3 backup fixture for compatibility checks`.

### Task 2: Signed values, signed answers and the sign error type

**Files:**
- Create: `src/domain/signedDec.ts`
- Modify: `src/domain/types.ts`, `src/domain/answers.ts`, `src/ui/teacher/view.ts`, `src/storage/exportImport.ts` (only if a validator rejects the new values)
- Test: `tests/domain/signedDec.test.ts` (new), `tests/domain/answers.test.ts`, `tests/storage/exportImport.test.ts`, `tests/domain/errors.test.ts`

**Interfaces:**
- Produces:
  - `types.ts`:
    - `StrandId` gains `'negatives' | 'exponents'`;
    - `ErrorType` and `ERROR_TYPES` gain `'sign'`;
    - `Answer`: `decimal` and `money` gain `negative?: true`; `number.value` may be negative;
    - `Item.signed?: true`;
    - `Item.signedOperands?: { a: SDec; b: SDec; op: Op }` and `Item.expOperands?: { base: number; exp: number } | { mantissa: Dec; exp: number }`;
    - `VisualSpec` gains `{ kind: 'thermometer'; unit: 'F' | 'C'; min: number; max: number; step: number; labelEvery: number; value: number }` and `{ kind: 'tileSquare'; side: number; cube?: true }`.
  - `signedDec.ts`:
    - `interface SDec { neg: boolean; d: Dec }` (zero is always `neg: false`);
    - `sdec(value: string): SDec` (test and template helper, e.g. `sdec('-42.5')`);
    - `sAdd`, `sSub`, `sMul`: `(a: SDec, b: SDec) => SDec`; `sDiv(a, b, maxPlaces): SDec | null`;
    - `sNeg(a): SDec`, `sCmp(a, b): -1 | 0 | 1`, `sEq(a, b): boolean`;
    - `sText(a): string` (canonical, ASCII `-`: `"-1.25"`), `sLabel(a): string` (display, `−`, thousands commas);
    - `sMoneyLabel(a): string` (`"−$42.50"`).
  - `answers.ts`:
    - `normalizeNumber`, `parseMoney` and `parseDecimal` are **not changed** (unsigned items parse exactly as today);
    - new signed parsers used only for `signed` items: `parseSignedNumber(raw): number | null`, `parseSignedMoney(raw): { cents: number; neg: boolean } | null`, `parseSignedDecimal(raw): SDec | null`. Each strips one leading `-` or `−` (no space after it), then calls the unsigned parser on the rest; a sign anywhere else, `+`, or `$` before the sign is refused; `−0` reads as 0 with `neg: false`;
    - `isCorrect` grades signed `number`, `decimal` and `money` answers exactly; on items without `signed`, behaviour is unchanged.
    - `signedEntry(kind: 'number' | 'decimal' | 'money', typed: string): string | null`: the canonical text (`"-5"`, `"-1.25"`, `"-42.50"`) or null.
    - `answerText` shows `−5`, `−1.25`, `−$42.50`.
  - `ERROR_LABEL.sign = 'Sign error'`.

- [ ] **Step 1: Failing tests**
  - `signedDec`: `sAdd(sdec('-0.1'), sdec('-0.2'))` equals `sdec('-0.3')`; `sSub(sdec('5'), sdec('-3'))` equals `sdec('8')`; `sMul(sdec('-6'), sdec('4'))` equals `sdec('-24')`; `sDiv(sdec('-36'), sdec('-9'), 0)` equals `sdec('4')`; `sNeg(sdec('0'))` has `neg: false`; property over random signed values: every op agrees with BigInt rational arithmetic.
  - Review Focus #2, `test.each` on a `signed` number item: `['-5', -5]`, `['−5', -5]`, `['−0', 0]`, `['$−5', null]`, `['5−', null]`, `['−−5', null]`, `['+5', null]`, `['−', null]`, `['- 5', null]`. On a signed money item: `['-$42.50', -4250]`, `['−42.5', -4250]`, `['−$0.00', 0]`. On a signed decimal item: `['-1.50', '-1.5']`.
  - Unsigned items: `parseDecimal('-2.5')` and `parseMoney('-5')` stay null; `isCorrect` on an unsigned `number`, `decimal` or `money` item gives the same result as on master for a table of inputs including `'-5'`; every existing `answers.test.ts` case unchanged.
  - Grading: `-5` correct and `5` wrong for answer −5; `−17.50` correct for money −1750; `0` and `−0` both correct for 0.
  - `signedEntry('money', '−42.5')` → `'-42.50'`; `answerText` of −4250 cents → `'−$42.50'`.
  - Import: a backup with a `sign` error and a negative money answer validates; Stage 1, 2 and 3 fixtures import with identical statuses and baseline figures.
  - Review Focus #4 guard: a typed `'-1.5'` on an unsigned Stage 3 decimal item classifies `lostTrack`; every existing `errors.test.ts` case unchanged.
- [ ] **Step 2: Run** `npx vitest run tests/domain/signedDec.test.ts tests/domain/answers.test.ts tests/storage/exportImport.test.ts tests/domain/errors.test.ts` — FAIL.
- [ ] **Step 3: Implement.** Keep every exhaustive `switch` compiling; `Visual.tsx` may render the two new kinds as nothing until Tasks 7 and 11.
- [ ] **Step 4: Run** the full suite and typecheck — PASS.
- [ ] **Step 5: Commit** `feat: signed values, signed answers and the sign error type`

### Task 3: Math text and read-aloud for signs, powers, roots and absolute value

**Files:**
- Modify: `src/domain/speakMath.ts`, `src/ui/student/MathText.tsx`, `src/ui/theme.css`
- Test: `tests/domain/speakMath.test.ts`, `tests/ui/student.test.tsx`

**Interfaces:**
- Produces:
  - Text encoding (my call, T-plan): prompts, choices and worked lines write powers with Unicode superscripts (`3⁴`, `10⁻⁴`), roots as `√49`, absolute value as `|−8|`, negatives with `−` (U+2212). Templates never write `^`.
  - `MathText` wraps each superscript run in `<sup class="math-sup">` with normal digits inside (so the dyslexia font, which may lack superscript glyphs, draws them), and leaves the text content unchanged for screen readers via an `aria-label` from `speakMath`.
  - `speakMath`:
    - sign rule: `−` or `-` is "negative" at the start of the text, after an operator (`+ − × ÷ =`), after `(`, `|` or a word; otherwise "minus". Hyphens inside words ("forty-two", "half-gallon") are untouched;
    - "−$42.50" → "negative forty-two dollars and fifty cents"; "−5°" → "negative five degrees";
    - "3²" → "three squared", "5³" → "five cubed", "2⁵" → "two to the fifth power", "10⁻⁴" → "ten to the negative fourth power", "4.5 × 10⁶" → "four point five times ten to the sixth power";
    - "√49" → "the square root of forty-nine";
    - "|−8|" → "the absolute value of negative eight".

- [ ] **Step 1: Failing tests**
  - Review Focus #1 cases above, plus the power, root and absolute-value cases.
  - Every Stage 1–3 template's `speak` output over 200 seeds equals the output before this task. Before touching `speakMath`, add a generator `tests/fixtures/makeSpeakSnapshot.gen.test.ts` (runs only with `MAKE_FIXTURE=speak`, refuses to overwrite) that writes `tests/fixtures/speak-stage3.json` (`{ [templateIndex-seed]: speak }`); commit it with this task. The test compares against that file.
  - No Stage 4 `speak` text contains `−`, `^`, `√`, `|`, a superscript character, or a `-` other than a hyphen between letters.
  - `MathText` renders `3⁴` as `3<sup>4</sup>` and `10⁻⁴` as `10<sup>−4</sup>`; a choice button and a worked line use `MathText` too.
- [ ] **Step 2: Run** `npx vitest run tests/domain/speakMath.test.ts tests/ui/student.test.tsx` — FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** the full suite and typecheck — PASS.
- [ ] **Step 5: Commit** `feat: read and show negatives, powers, roots and absolute value`

### Task 4: Negative numbers skill map

**Files:**
- Create: `src/domain/skillmap/negatives.ts`
- Modify: `src/domain/skillmap/{strands,index}.ts`, `src/domain/engine/engine.ts`
- Test: `tests/domain/skillmap.test.ts`, `tests/domain/engine.test.ts`

**Interfaces:**
- Produces:
  - `NEGATIVE_SKILLS: Skill[]`: ids, names, prerequisites and formats exactly as spec §7.1, `calculator: false`;
  - the `negatives` strand (order 7, entries `['neg-add']`, colour per Global Constraints);
  - `SPOT_CHECK_PRIORITY` appends `'neg-meaning'`.

- [ ] **Step 1: Failing tests** — table-driven match with spec §7.1; strand-level prerequisites acyclic (extend the existing test); no Stage 1–3 skill has a Stage 4 prerequisite; `neg-dec-add-sub` lists `dec-add-sub`; the new colour passes the contrast test. Gating: for a fresh student, no `neg-dec-add-sub` item before `dec-add-sub` is resolved (S4 rule: mastered, assumed or done). Add a TEMP filter in `engine.test.ts` `ALL_UNITS` for the Negatives skills, removed in Task 5 (as Stage 3 did).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** Until Task 5 lands, Negatives skills have no templates. Do not deploy in between.
- [ ] **Step 4: Run** the full suite and typecheck — PASS. **Step 5: Commit** `feat: negative numbers skill map`

### Task 5: Negative-number templates (non-word formats)

**Files:**
- Create: `src/domain/items/{negativeCommon,negatives}.ts`
- Modify: `src/domain/items/index.ts` (`registerNegatives()`, called from `registerAllTemplates`; 2-R1)
- Test: `tests/domain/items/negatives.test.ts` (new), `tests/domain/engine.test.ts`

**Interfaces:**
- Consumes: `signedDec.ts`, `signedEntry`, `buildChoices`/`lineChoices` patterns, `typedMade`/`choiceMade`, `speakMath`.
- Produces:
  - `sChoiceId(v: SDec): string` = `` `s${neg ? 'm' : 'p'}${units}-${places}` `` (normalised);
  - `buildSignedChoices(rng, correct: SDec, wrongs: { value: SDec; error: ErrorType }[], n: ChoiceCount): Choice[]` (drops wrongs equal to the answer, dedupes by value);
  - tagged distractor builders:
    - `flippedSign(answer)` → `sign`;
    - `addedMagnitudes(a, b)` (−3 + 8 → −11 or 11) → `concept`;
    - `ignoredDoubleNegative(a, b)` (5 − (−3) → 2) → `concept`;
    - `digitsCompare(a, b)` (−7 > −2) → `wholeNumberThinking`;
    - `factSlip(a, b)` (−7 × 8 → −54) → `fact`;
  - every typed Negatives item sets `signed: true` and `signedOperands` when it has an operation; templates for every non-word format of the 7 skills.

Template notes:
- `neg-meaning`: visual `numberLine` with `min < 0 < max` or `thermometer` → typed signed number; symbolic "which number is 6 less than 0" as choices.
- `neg-compare`: visual `numberLine` with two marks; include pairs where the digits mislead (−7 vs −2) and a negative vs a positive.
- `abs-value`: visual distance between two marks on a line; typed answers are non-negative but still `signed` (the key shows).
- `neg-add`, `neg-subtract`, `neg-mul-div`, `neg-dec-add-sub`: include every sign combination across seeds. At least one in four `neg-add`/`neg-subtract` items has a positive answer.
- Spot-the-mistake: every worked line is a choice (U-1209c).

- [ ] **Step 1: Failing tests** — for every Negatives template × choice counts 2–4 × 500 seeds: `isCorrect(item, solve(item))`; every wrong choice is wrong and distinct; the answer key agrees with a BigInt recomputation from `signedOperands`; every operation item has a negative in its numbers or answer; ranges as Global Constraints; every typed item has `signed: true`; `neg-compare` produces a misleading-digits pair within 200 seeds; `neg-subtract` produces a subtract-a-negative item within 200 seeds; positive answers appear in `neg-add` within 100 seeds; each skill has a template per declared non-word format; spot-the-mistake choices equal the worked lines. Remove the Task 4 TEMP filter. Gating test from Task 4 becomes meaningful. A knows-everything run spot-checks `neg-meaning` when assumed. Record the knows-everything and 20-seed figures in the ledger; if the ≤ 220 bound breaks, raise it to the measured maximum + 20 and record why. Spec §7.3 one-entry check: in the 20-seed knows-nothing-about-negatives run (knows Stages 1–3, fails `neg-add`), `neg-compare`, `abs-value` and `neg-mul-div` are each asked; record the question number of each one's first item. If any is never asked, add it as a second entry and record a T ruling.
- [ ] **Step 2: Run** `npx vitest run tests/domain/items/negatives.test.ts` — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: negative-number questions`

### Task 6: Negative-number word problems and sign classification

**Files:**
- Create: `src/domain/items/negativeWords.ts`
- Modify: `src/domain/items/index.ts`, `src/domain/errors/classify.ts`
- Test: `tests/domain/items/wordProblems.test.ts`, `tests/domain/errors.test.ts`

**Interfaces:**
- Produces:
  - `NEGATIVE_WORD_TEMPLATES`, ≥ 3 distinct stories per Negatives skill. Contexts per spec §4: temperatures, bank balance and overdraft, owing and paying back, elevation and sea level, parking-garage floors, profit and loss, yards gained and lost.
  - `classifyError` for `signed` items, in this order:
    1. unparsable or empty → `lostTrack`;
    2. equals one of the item's own tagged wrongs (3-S8 order) → that tag;
    3. exact negation of the answer, answer ≠ 0 → `sign`;
    4. same sign as the answer and its size is a one-off fact slip of `signedOperands` → `fact`;
    5. otherwise the existing number/decimal/money branches, run on the magnitude only when the sign is right; else `unknown`.

- [ ] **Step 1: Failing tests** — the word-problem suite (banned words, ≤ 40 words, 500-seed answer key, ≥ 3 stories) covers Negatives. Classifier cases:
  - `−3 − 5`, given `'8'` → `sign`; `−6 × 4`, given `'24'` → `sign`; `|−8|` item, given `'-8'` → `sign`;
  - `−3 + 8`, given `'-11'` → `concept`; `5 − (−3)`, given `'2'` → `concept`;
  - `−7 × 8`, given `'-54'` → `fact`; given `'54'` → not `sign` (spec §10 compound slip);
  - `−$42.50 + $60.00`, given `'-17.50'` → `sign`;
  - every tagged Negatives distractor, typed as text, classifies to its own tag (property, 300 seeds);
  - Review Focus #4: every existing `errors.test.ts` case unchanged.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: negative-number word problems and sign classification`

### Task 7: The "−" key, number-line zero and thermometer pictures

**Files:**
- Modify: `src/ui/student/{AnswerInputs,NumberPad,Visual}.tsx`, `src/ui/theme.css`
- Test: `tests/ui/student.test.tsx`, `tests/ui/teacher.test.tsx` (its `answer()` helper must type negatives), `tests/e2e/student.spec.ts`

**Interfaces:**
- Consumes: `Item.signed`, `signedEntry`.
- Produces:
  - `WholeNumberPad` and `NumberPad` take `signed?: boolean`. When set they show a "−" key (accessible name "Negative sign"). The key adds a leading `−` when there is none and removes it when there is one. The text filter on `WholeNumberPad` lets a sign through only as the first character, and only when `signed`. On submit, signed items send `signedEntry(...)`.
  - The display shows the sign before `$` ("−$42.50").
  - `numberLine`: when `min < 0 < max`, label 0 as well as the ends, with `−` on negative labels. Existing lines are unchanged.
  - `thermometer`: vertical SVG, `currentColor`, `aria-label` "Thermometer" with the unit, never the reading (2-R19).

- [ ] **Step 1: Failing tests**
  - Review Focus #3: on a signed item with a positive answer, the "−" key is present; on a decimal, money and whole-number item outside Negatives it is absent. "−", "−" leaves an empty sign; "−", "5", "−" leaves "5"; physical `-` key toggles the sign; "5" then "−" gives "−5" (sign always first).
  - Every existing pad test passes unchanged.
  - Double-tap Done records one response on a signed item.
  - A signed money item submits `"-42.50"` for "−", "4", "2", ".", "5".
  - `numberLine` −10 to 10 shows labels "−10", "0", "10"; 0 to 10 shows only the ends, as before.
  - `thermometer` renders in high contrast with no hard-coded colours, and its `aria-label` has no digits.
  - e2e: answer a negative whole-number item and a negative money item with the "−" key; answer a positive Negatives item without it; a decimal item outside Negatives has no "−" key; reload mid-question → same item.
- [ ] **Step 2: Run** `npx vitest run tests/ui` and `npx.cmd playwright test tests/e2e/student.spec.ts` — FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: negative sign key, number-line zero and thermometer`

### Checkpoint — Negative numbers ready

- [ ] Run the review-sample-questions skill over the seven Negatives skills and fix what it finds.
- [ ] Full verification: `npx vitest run && npm run typecheck && npm run build && npm run build:single && npx playwright test`. All must pass.
- [ ] Teacher preview pass in the built app: every Negatives skill and format renders and reads aloud ("negative", never "minus" for a sign), and its correct answer is accepted; the thermometer and the zero-labelled number line render in normal and high contrast.
- [ ] Stage 1, 2 and 3 fixtures import with identical statuses (test suite) — note in the ledger that the built-app check relies on the test.
- [ ] **Ask the user** whether to deploy Negatives now (checkpoint-and-deploy skill). Do not deploy without that answer.

---

## Part B — Exponents and roots

### Task 8: Exponents skill map; power and root templates (non-word)

**Files:**
- Create: `src/domain/skillmap/exponents.ts`, `src/domain/items/exponents.ts`
- Modify: `src/domain/skillmap/{strands,index}.ts`, `src/domain/items/index.ts` (`registerExponents()`), `src/domain/engine/engine.ts`
- Test: `tests/domain/skillmap.test.ts`, `tests/domain/items/exponents.test.ts` (new), `tests/domain/engine.test.ts`

**Interfaces:**
- Produces:
  - `EXPONENT_SKILLS: Skill[]`: exactly spec §7.2, `calculator: false`; the `exponents` strand (order 8, entries `['exp-evaluate']`); `SPOT_CHECK_PRIORITY` appends `'exp-meaning'`.
  - Non-word templates for `exp-meaning`, `exp-evaluate`, `sqrt` and `exp-order-of-ops`, with `expOperands`.
  - Tagged builders:
    - `baseTimesExp(b, e)` (3⁴ → 12) → `concept`;
    - `swappedPower(b, e)` (3⁴ → 64) → `concept`;
    - `halvedRoot(n)` (√49 → 24.5) → `concept`;
    - `powerZeros(e)` (10⁴ → 1,000 or 100,000) → `placeValue`;
    - `powerFirstWrong` / `addFirstWrong` for `exp-order-of-ops` ((2 + 3)² → 13; 2 + 3² → 25) → `concept`.

Template notes:
- `exp-meaning`: visual `tileSquare` (side n, or `cube`) → choices ("3 × 3", "3 + 3", "3 × 2"); symbolic "which means 3⁴" with a `speak` that does not read the answer.
- `exp-evaluate`: squares to 15², cubes to 5³ and 10³, powers of 2 to 2¹⁰, powers of 10 to 10⁶.
- `sqrt`: perfect squares to 225 plus 400, 900, 2,500, 10,000; estimate items "√50 is between …" as choices of consecutive pairs.
- `exp-order-of-ops`: every step a non-negative whole number; reuse `order-of-ops` helpers (`evalExpr`, `firstFalseLine`, `speakLines`) by extending the token type with a power, not by copying.

- [ ] **Step 1: Failing tests** — skill map matches spec §7.2; acyclic; gating: no `sci-notation` item before `dec-multiply` and `neg-meaning` are resolved (test lands now, skipped TEMP until Task 9); answer key over 500 seeds per template × choice count; distractors distinct and wrong; ranges as above; `exp-order-of-ops` steps all whole and ≥ 0; spot-the-mistake choices equal worked lines; a knows-everything run spot-checks `exp-meaning` when assumed; TEMP filter on `ALL_UNITS` for `sci-notation` until Task 9.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: exponents skill map; power and root questions`

### Task 9: Scientific notation templates (non-word)

**Files:**
- Create: `src/domain/items/sciNotation.ts`
- Modify: `src/domain/items/index.ts`, `src/ui/student/{NumberPad,AnswerInputs}.tsx` (`maxPlaces` 6)
- Test: `tests/domain/items/exponents.test.ts`, `tests/ui/student.test.tsx`, `tests/domain/engine.test.ts`

**Interfaces:**
- Produces:
  - Templates: standard → scientific (choices); scientific → standard (typed: `number` answer for large values on the whole-number pad, `decimal` answer for small values); compare two numbers in scientific notation (choices).
  - `Item.padPlaces?: 6` (or the builder's equivalent): small-number `sci-notation` items open `NumberPad` with `maxPlaces: 6`. `NumberPad`'s `maxPlaces` type becomes `2 | 3 | 6`.
  - Tagged builders: `exponentSignIgnored` (3.2 × 10⁻⁴ → 32,000) → `concept`; `pointMovedWrong` (4.5 × 10⁶ → 450,000 or 45,000,000) → `placeValue`; `notNormalised` (45 × 10⁵ offered as scientific form) → `concept`.

- [ ] **Step 1: Failing tests** — answer key over 500 seeds; ranges per Global Constraints (exponents 3–8 and −1 to −5, ≤ 6 places, ≤ 999,999,999); every choice in standard → scientific is written in scientific notation and exactly one is normalised and right; small-number items open the pad with 6 places, and the pad refuses a 7th; `speak` reads "four point five times ten to the sixth power". Remove the Task 8 TEMPs; the gating test runs. Record knows-everything and 20-seed figures in the ledger. One-entry check as in Task 5: with `exp-evaluate` failed, `sqrt`, `exp-order-of-ops` and `sci-notation` are still asked, or the missing one becomes a second entry (T ruling).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: scientific notation questions`

### Task 10: Exponent word problems and exponent classification

**Files:**
- Create: `src/domain/items/exponentWords.ts`
- Modify: `src/domain/items/index.ts`, `src/domain/errors/classify.ts`
- Test: `tests/domain/items/wordProblems.test.ts`, `tests/domain/errors.test.ts`

**Interfaces:**
- Produces:
  - `EXPONENT_WORD_TEMPLATES`, ≥ 3 stories per Exponents skill. Contexts per spec §4: room and floor areas, square tiles, a square garden or lot, storage boxes, computer storage, distances to the sun, the size of a cell or a virus, population figures.
  - `classifyError` exponent branch, matching typed answers against the Task 8–9 builders through `expOperands`, after the item's own tagged wrongs; otherwise the existing order.

- [ ] **Step 1: Failing tests** — the word-problem suite covers Exponents. Classifier cases: 3⁴ given `'12'` → `concept`, `'64'` → `concept`; √49 given `'24.5'` → `concept`; 10⁴ given `'1000'` → `placeValue`; 4.5 × 10⁶ given `'450000'` → `placeValue`; 3.2 × 10⁻⁴ given `'32000'` → `concept`; 2 + 3² given `'25'` → `concept`; every tagged Exponents distractor classifies to its own tag (property, 300 seeds).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; full suite and typecheck.
- [ ] **Step 5: Commit** `feat: exponent word problems and exponent classification`

### Task 11: Tile-square picture, final verification, docs

**Files:**
- Modify: `src/ui/student/Visual.tsx`, `src/ui/theme.css`, `tests/e2e/student.spec.ts`, `README.md` (skill list), `docs/superpowers/current-design.md`, `docs/superpowers/decisions.md` (copy the T rulings), `docs/superpowers/specs/2026-12-10-stage4-negatives-and-exponents-design.md` (Status: built)
- Test: `tests/ui/student.test.tsx`, `tests/e2e/student.spec.ts`

**Interfaces:**
- Produces: `tileSquare` as SVG (an n × n grid of tiles; `cube` draws a simple 3-D stack), `currentColor`, `aria-label` "Square made of tiles" / "Cube made of blocks", never the count.

- [ ] **Step 1: Failing tests**
  - `tileSquare` renders in high contrast with no hard-coded colours and its `aria-label` has no digits.
  - Review Focus #5: at extra-large text with the dyslexia font, a prompt with "10⁻⁴" and a choice with "3⁴" render `<sup>` content (unit test); e2e: a scientific-notation item answered on the pad; reload mid-question → same item; offline e2e still passes.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.**
- [ ] **Step 4:** Run the review-sample-questions skill over the five Exponents skills and fix what it finds. Then run the full verification: `npx vitest run && npm run typecheck && npm run build && npm run build:single && npx playwright test`. All must pass. Teacher preview pass over every Exponents skill and format at normal and extra-large text, in the dyslexia font and in high contrast.
- [ ] **Step 5:** Update `current-design.md` (strand table, answers table with the sign, error types with `sign`, spot-check list), copy the T rulings into `decisions.md`, set the Stage 4 design's Status to built. Commit `feat: tile-square picture; stage 4 complete`.
- [ ] **Step 6: Ask the user** before merging to master or deploying.
