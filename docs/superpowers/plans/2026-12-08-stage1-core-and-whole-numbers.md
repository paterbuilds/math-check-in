# Stage 1 — Core App + Number Sense + Whole-Number Operations — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working, installable offline Chromebook app: a student can take the diagnostic for the Number sense and Whole-number operations strands on their own, and the teacher can see the profile (zones, fact grid, size ladders, error types, notes, teacher checks), set accessibility settings, queue rechecks, preview and flag questions, and export/import.

**Architecture:** Pure TypeScript domain layer (skill graph, item generators, BKT model, adaptive engine, profile derivations) with no DOM and full unit tests; an IndexedDB storage layer storing an append-only response log plus derived state; a Preact UI with a student mode and a PIN-gated teacher mode. Skill map and question templates are data modules so later stages only add data.

**Tech Stack:** TypeScript 5, Vite 6, Preact 10, Vitest, fast-check (property tests), `idb`, `vite-plugin-pwa`, `vite-plugin-singlefile` (fallback build), Playwright (smoke tests). Fonts bundled locally: Atkinson Hyperlegible (default), OpenDyslexic (dyslexia option).

**Spec:** `docs/superpowers/specs/2026-12-08-ged-math-diagnostic-design.md`

## Global Constraints

- Runs in Chrome on a Chromebook; fully offline after install. No network request may carry student data. No analytics.
- One student profile per device. Student mode by default; teacher mode behind a 4-digit PIN.
- Mastered = probability ≥ 0.90 AND ≥ 4 questions AND ≥ 2 distinct formats. Not yet = probability ≤ 0.25 after ≥ 3 questions. Otherwise Not sure yet. Skill question cap ≈ 8. All in `src/domain/model/config.ts`.
- Fact fluency default threshold 3 seconds, multiplied by the per-student multiplier setting.
- Default session: 20 minutes or 25 questions, whichever first. Export reminder after 14 days.
- Student screen never shows: right/wrong feedback, timers, percentages, confidence, Not yet lists, grade levels.
- Word problems use adult contexts (money, jobs, shopping, bills, cooking, transportation). No mascots, no childish praise.
- "I don't know this yet" = strong non-mastery evidence, never shown as wrong.
- A failed recheck never auto-demotes a Mastered skill; it sets a "slipped — review" flag.
- UI copy: sentence case, plain words, no exclamation marks on system copy.
- Block colors: Number sense `#378ADD`, Whole-number operations `#7F77DD` (later: Fractions `#1D9E75`, Measurement `#D85A30`); text on blocks must meet 4.5:1 contrast in normal and high-contrast modes.

## Review Focus

1. **Chromebook lid closed / tab killed mid-session** → every answer is saved the moment it's given; reopening resumes on the same unanswered question with the same numbers. (Test in Task 9 and Task 10.)
2. **Typed answers with commas, spaces, or a trailing period** ("1,200", "1 200", "1200.") → treated as 1200; but leading zeros are kept for number-writing items ("04006" ≠ "4006"). (Test in Task 3.)
3. **No speech voices available** (voices load late, or none installed) → speaker button shows a quiet "Read aloud isn't available on this device" once, never crashes; spoken-to-typed items are skipped and the skill falls back to its other formats. (Test in Task 11.)
4. **Double-tap on an answer** → exactly one response recorded. (Test in Task 11.)
5. **Importing a bad file** (corrupted, wrong app, newer schema version, or a different student's profile) → plain-language refusal or an explicit "replace this student's data?" confirm; current data is never touched before validation passes. (Test in Task 10.)

---

## File Structure

```
src/
  domain/
    types.ts                 shared types (Skill, Strand, Item, Response, SkillState, Settings…)
    rng.ts                   seeded PRNG
    answers.ts               answer normalization and comparison
    skillmap/
      graph.ts               graph build/validate, prereqs, dependents, topo order
      strands.ts             strand metadata (id, name, color, order, entry skill)
      numberSense.ts         skills for strand 1 (data)
      wholeOps.ts            skills for strand 2 (data)
      index.ts               exports full stage-1 skill list
    items/
      generator.ts           ItemTemplate interface, registry, generateItem()
      numberSense.ts         templates for number sense
      facts.ts               fact templates (+,−,×,÷ 0–12)
      multidigit.ts          multi-digit add/sub/mul/div templates with size ladders
      orderOfOps.ts          order of operations templates
      wordProblems.ts        hand-written adult-context word problem templates
      distractors.ts         diagnostic wrong-answer builders tagged with ErrorType
    errors/classify.ts       classify a wrong typed answer into ErrorType
    model/
      config.ts              all tunable numbers
      bkt.ts                 BKT update, decay, classify state
    engine/
      engine.ts              adaptive selection: next item, up/down, cap, assumed, spot-checks, rechecks
    profile/
      derive.ts              zones, struggle boundary, levels, step-skipping flag
      facts.ts               fact grid derivation
      ladders.ts             ladder summary derivation
  storage/
    db.ts                    IndexedDB schema + repository
    exportImport.ts          export/import + validation + optional encryption
  ui/
    app.tsx                  routing between modes
    theme.css                block style, settings classes, fonts
    speech.ts                text-to-speech wrapper
    student/                 Setup, Question, AnswerInputs, SessionEnd, Progress
    teacher/                 Pin, Profile, SkillDetail, Notes, TeacherChecks, Settings, Recheck, Preview, Flags
    blocks/Block.tsx         the Scratch-style block component
public/fonts/                bundled font files
tests/                       mirrors src/ (Vitest) + e2e/ (Playwright)
```

---

### Task 1: Project scaffold, shared types, RNG, answer normalization

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/domain/types.ts`, `src/domain/rng.ts`, `src/domain/answers.ts`
- Test: `tests/domain/rng.test.ts`, `tests/domain/answers.test.ts`

**Interfaces:**
- Produces:
  - `type Format = 'visual' | 'symbolic' | 'word' | 'spotMistake' | 'spokenToTyped' | 'writtenToSpoken'`
  - `type ErrorType = 'fact' | 'regrouping' | 'placeValue' | 'lostTrack' | 'concept' | 'unknown'`
  - `type StrandId = 'numberSense' | 'wholeOps'` (union widened in later stages)
  - `interface Skill { id: string; strand: StrandId; name: string; prereqs: string[]; formats: Format[]; calculator: boolean; ladder?: LadderRung[]; factOp?: '+'|'-'|'×'|'÷' }`
  - `interface LadderRung { id: string; label: string; digitsA: number; digitsB: number }` (e.g. `{id:'3x2', label:'3-digit × 2-digit', digitsA:3, digitsB:2}`)
  - `interface Item { id: string; skillId: string; rungId?: string; factKey?: string; format: Format; prompt: string; speak: string; answer: Answer; choices?: Choice[]; visual?: VisualSpec; seed: number; templateId: string }`
  - `type Answer = { kind: 'number'; value: number; keepLeadingZeros?: false } | { kind: 'digits'; value: string } | { kind: 'choice'; choiceId: string }`
  - `interface Choice { id: string; label: string; error?: ErrorType }`
  - `type VisualSpec = { kind: 'baseTen'; hundreds: number; tens: number; ones: number } | { kind: 'numberLine'; min: number; max: number; marks: number[] } | { kind: 'worked'; lines: string[] }`
  - `interface Response { id: string; itemId: string; item: Item; given: string | null; idk: boolean; correct: boolean; error?: ErrorType; ms: number; at: number; sessionId: string; context: 'diagnostic' | 'recheck' | 'spotCheck' }`
  - `createRng(seed: number): { next(): number; int(min: number, max: number): number; pick<T>(xs: T[]): T; shuffle<T>(xs: T[]): T[] }` in `rng.ts`
  - `normalizeNumber(raw: string): number | null` and `isCorrect(item: Item, given: string): boolean` in `answers.ts`

- [ ] **Step 1: Scaffold** — `npm create vite@latest . -- --template preact-ts`, add `vitest`, `fast-check`, `idb`, `vite-plugin-pwa`, `vite-plugin-singlefile`, `@playwright/test`. `git init`, `.gitignore` with `node_modules`, `dist`.
- [ ] **Step 2: Write failing tests**

```ts
// rng.test.ts
test('same seed gives same sequence', () => {
  const a = createRng(42), b = createRng(42);
  expect([a.next(), a.next(), a.int(1, 9)]).toEqual([b.next(), b.next(), b.int(1, 9)]);
});
test('int stays in inclusive range', () => fc.assert(fc.property(fc.integer(), s => {
  const r = createRng(s); const v = r.int(3, 7); return v >= 3 && v <= 7 && Number.isInteger(v);
})));
// answers.test.ts
test.each([['1,200', 1200], ['1 200', 1200], ['1200.', 1200], [' 36 ', 36], ['-5', -5], ['abc', null], ['', null]])
  ('normalizeNumber(%s) = %s', (raw, out) => expect(normalizeNumber(raw)).toBe(out));
test('digits answers keep leading zeros', () => {
  const item = { answer: { kind: 'digits', value: '4006' } } as Item;
  expect(isCorrect(item, '4006')).toBe(true);
  expect(isCorrect(item, '04006')).toBe(false);
  expect(isCorrect(item, '4,006')).toBe(true);
});
```
- [ ] **Step 3: Run** `npx vitest run tests/domain` — expected FAIL (modules missing).
- [ ] **Step 4: Implement** types, `createRng` (mulberry32), `normalizeNumber` (strip commas, spaces, one trailing period; reject anything else), `isCorrect` (`digits`: strip commas/spaces only, compare strings).
- [ ] **Step 5: Run** `npx vitest run tests/domain` — PASS. `npx tsc --noEmit` — no errors.
- [ ] **Step 6: Commit** `git commit -m "feat: scaffold app, shared types, rng, answer normalization"`

### Task 2: Skill graph and stage-1 skill data

**Files:**
- Create: `src/domain/skillmap/{graph,strands,numberSense,wholeOps,index}.ts`
- Test: `tests/domain/skillmap.test.ts`

**Interfaces:**
- Consumes: `Skill`, `StrandId` (Task 1)
- Produces:
  - `interface Strand { id: StrandId; name: string; color: string; order: number; entrySkillId: string }`
  - `STRANDS: Strand[]`, `SKILLS: Skill[]` (from `index.ts`)
  - `buildGraph(skills: Skill[]): SkillGraph` where `SkillGraph = { get(id): Skill; prereqs(id): string[]; dependents(id): string[]; ancestors(id): string[]; topo(): string[]; byStrand(s: StrandId): string[] }` — throws `Error` naming the problem on unknown prereq id or cycle.

Skill content (data, ids are kebab-case): Number sense — `read-numbers` (teacher check only; no formats, see Task 12), `type-spoken-numbers`, `place-value`, `compare-order`, `rounding`, `number-line`. Whole-number ops — `add-facts`, `sub-facts`, `add-multidigit` (ladder 2+2, 3+3, 4+4, 5+5; regrouping inside), `sub-multidigit` (ladder 2−2, 3−3, 4−4, 5−5), `sub-across-zeros`, `mul-facts`, `mul-multidigit` (ladder 2×1, 2×2, 3×2, 3×3, 4×3, 5×4), `div-facts`, `div-long` (ladder 2÷1, 3÷1, 4÷1, 3÷2, 4÷2), `order-of-ops`. Prerequisites per spec §7 order; cross-strand: multi-digit operations require `place-value`. Entry skills: numberSense → `place-value`, wholeOps → `mul-facts`. Every non-teacher-check skill has ≥ 3 formats.

- [ ] **Step 1: Write failing tests** — `test('stage-1 graph builds with no cycles and no unknown prereqs', () => expect(() => buildGraph(SKILLS)).not.toThrow())`; `test('cycle is rejected', …)` with a 2-skill cycle expecting `/cycle/`; `test('every measurable skill has ≥3 formats', …)`; `test('mul-multidigit ladder runs 2x1 → 5x4 in order', …)` asserting the rung id array `['2x1','2x2','3x2','3x3','4x3','5x4']`; `test('ancestors of div-long include mul-facts and place-value', …)`; `test('entry skill of each strand exists in that strand', …)`.
- [ ] **Step 2: Run** `npx vitest run tests/domain/skillmap.test.ts` — FAIL.
- [ ] **Step 3: Implement** graph (Kahn topo sort for cycle detection) and the data files.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: skill graph and stage-1 skill map`

### Task 3: BKT model and skill state classification

**Files:**
- Create: `src/domain/model/{config,bkt}.ts`
- Test: `tests/domain/bkt.test.ts`

**Interfaces:**
- Consumes: `Response`, `Format` (Task 1)
- Produces:
  - `CONFIG = { pInitDefault: 0.3, pInitAssumedBoost: 0.25, slip: 0.08, guessTyped: 0.02, transit: 0, masteredP: 0.90, masteredMinQ: 4, masteredMinFormats: 2, notYetP: 0.25, notYetMinQ: 3, skillCap: 8, decayHalfLifeDays: 120, factFluentMs: 3000, sessionMinutes: 20, sessionMaxQuestions: 25, exportReminderDays: 14 }`
  - `guessFor(item: Item): number` — typed → `CONFIG.guessTyped`; choice → `1 / choices.length`
  - `updateP(p: number, r: Response): number` — standard BKT posterior; `idk` uses slip=0, guess=0 with observation "incorrect"
  - `interface SkillEvidence { p: number; n: number; formats: Format[]; lastAt: number }`
  - `foldEvidence(prior: number, responses: Response[], now: number): SkillEvidence` — older responses down-weighted: an observation of age d days is mixed with the prior by weight `0.5^(d/decayHalfLifeDays)`
  - `type SkillStatus = 'mastered' | 'notYet' | 'unsure' | 'assumed' | 'untested'`
  - `classify(e: SkillEvidence | undefined, assumed: boolean): SkillStatus`

- [ ] **Step 1: Write failing tests**
```ts
test('one lucky right answer on 4-choice MC is not mastery', () => {
  const e = foldEvidence(0.3, [mcResp(true, 'symbolic')], NOW); expect(classify(e, false)).toBe('unsure');
});
test('4 correct in one format is not mastery (needs 2 formats)', () => {
  const e = foldEvidence(0.3, Array(4).fill(typedResp(true, 'symbolic')), NOW); expect(classify(e,false)).not.toBe('mastered');
});
test('4 correct typed across 2 formats is mastery', () => { … expect(classify(e,false)).toBe('mastered'); });
test('3 IDK answers give notYet', () => { … expect(classify(e,false)).toBe('notYet'); });
test('IDK lowers p more than a wrong MC answer', () => { … expect(pIdk).toBeLessThan(pWrongMc); });
test('evidence 240 days old moves p less than evidence today', () => { … });
test('untested + assumed → assumed; untested → untested', () => { … });
test('p always stays within [0.001, 0.999]', () => fc.assert(…));
```
- [ ] **Step 2: Run** `npx vitest run tests/domain/bkt.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: BKT confidence model and state classification`

### Task 4: Item generator framework, distractors, number-sense templates

**Files:**
- Create: `src/domain/items/{generator,distractors,numberSense}.ts`
- Test: `tests/domain/items/numberSense.test.ts`, `tests/domain/items/framework.test.ts`

**Interfaces:**
- Consumes: `createRng`, `Item`, `Choice`, `ErrorType`, `isCorrect`, `SKILLS`
- Produces:
  - `interface ItemTemplate { id: string; skillId: string; format: Format; rungId?: string; make(rng: Rng, opts: { choices: 2 | 3 | 4 }): Omit<Item, 'id' | 'seed' | 'templateId'>; solve(item: Item): string }` — `solve` independently recomputes the correct answer string (used only by tests).
  - `registerTemplates(ts: ItemTemplate[]): void`, `templatesFor(skillId: string, rungId?: string): ItemTemplate[]`
  - `generateItem(skillId: string, opts: { seed: number; format?: Format; rungId?: string; choices: 2|3|4; exclude?: Set<string> }): Item` — `exclude` holds flagged template ids
  - `buildChoices(rng, correct: number, wrongs: { value: number; error: ErrorType }[], n: 2|3|4): Choice[]` — dedupes, drops wrongs equal to correct, fills from near-miss numbers tagged `'unknown'` if short, shuffles.

Number sense templates: `type-spoken-numbers` spoken-to-typed (`Answer.kind='digits'`, numbers chosen to include internal zeros e.g. 40,006; `speak` is the English words) and written-to-spoken (choices are spoken phrasings, played via speaker); `place-value` visual (base-ten), symbolic ("What is the value of the 7 in 4,732?"), word (cash drawer bills); `compare-order`, `rounding` (word: rounding a paycheck), `number-line`.

- [ ] **Step 1: Write failing tests** — framework: `test('buildChoices never contains the correct value twice and has exactly n choices', fc property)`; `test('generateItem is deterministic for a seed')`; `test('excluded templates are never used')`. Number sense: for every template, `fc.assert` over 500 seeds that `isCorrect(item, template.solve(item))` is true and every wrong choice is not correct; `test('spoken numbers render words correctly', () => expect(toWords(40006)).toBe('forty thousand six'))` with `toWords` exported from `numberSense.ts`; `test('every measurable number-sense skill has templates in ≥3 formats')`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: item framework, diagnostic distractors, number sense questions`

### Task 5: Whole-number operation templates (facts, multi-digit ladders, order of operations)

**Files:**
- Create: `src/domain/items/{facts,multidigit,orderOfOps}.ts`
- Test: `tests/domain/items/wholeOps.test.ts`

**Interfaces:**
- Consumes: Task 4 framework
- Produces: fact items carry `factKey` like `'7×8'` (operands 0–12; division keys as `'56÷8'`); ladder items carry `rungId` and generate operands with exactly the rung's digit counts; distractor generators:
  - `noCarry(a, b, op)` → `regrouping`; `shiftedPartial(a, b)` (multiplication partial product not shifted) → `placeValue`; `factSlip(a, b, op)` (one partial fact off by one row) → `fact`; `wrongOp(a, b)` → `concept`; `subtractSmallerFromLarger(a, b)` per column → `regrouping`.

Formats per skill: facts — symbolic, visual (arrays/groups), word; multi-digit — symbolic (typed, vertical layout), word, spot-mistake (`VisualSpec.worked` showing a worked problem with one wrong line; choices are the lines); `sub-across-zeros` always has a zero in the minuend's middle digits; `order-of-ops` — symbolic, word, spot-mistake.

- [ ] **Step 1: Write failing tests** — answer-key property over 1,000 seeds per template (`isCorrect(item, solve(item))`); `test('rung 3x2 operands have exactly 3 and 2 digits')` per rung; `test('noCarry(47, 38, "+") is 75')` (4+3=7, 7+8=15 → writes 5, drops carry); `test('shiftedPartial(23, 14) is 23*4 + 23*1 = 115')`; `test('every fact key 0..12 × 0..12 is reachable')`; `test('sub-across-zeros minuend always contains an internal 0')`; `test('division never has a remainder unless the template says so')`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: whole-number operation questions with size ladders and diagnostic distractors`

### Task 6: Adult-context word problems for stage-1 skills

**Files:**
- Create: `src/domain/items/wordProblems.ts`
- Test: `tests/domain/items/wordProblems.test.ts`

**Interfaces:**
- Consumes: Task 4 framework
- Produces: `WORD_TEMPLATES: ItemTemplate[]` registered at startup, ≥ 3 distinct story templates per measurable stage-1 skill (format `'word'`), each with numbers varied by seed inside realistic ranges (e.g., hourly pay $12–$22, shifts 4–10 hours, rent $650–$1,400).

Contexts: paychecks and hours, groceries and unit counts, bills and rent, cooking and batches, bus/train schedules, inventory at work, saving toward a purchase. No school, toys, or cartoon settings.

- [ ] **Step 1: Write failing tests** — answer-key property over 500 seeds; `test('no word problem mentions banned childish words')` against a list (`['candy','toy','cookie jar','teacher said','recess','sticker','puppy']`); `test('prompts are ≤ 40 words')` (reading load); `test('each measurable stage-1 skill has ≥3 word templates')`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Write templates.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: adult-context word problems for stage 1`

### Task 7: Typed-answer error classification

**Files:**
- Create: `src/domain/errors/classify.ts`
- Test: `tests/domain/errors.test.ts`

**Interfaces:**
- Consumes: `Item`, `ErrorType`, distractor functions (Task 5)
- Produces: `classifyError(item: Item, given: string): ErrorType` — for choice answers returns the chosen `Choice.error ?? 'unknown'`; for typed multi-digit answers checks in order: equals a regrouping-error result → `regrouping`; differs from correct by a digit shift / missing zero / extra zero → `placeValue`; equals the result of one partial with a fact off by ±1 row → `fact`; equals result of a different operation → `concept`; fewer digits than expected by ≥ 2 or empty → `lostTrack`; else `unknown`.

- [ ] **Step 1: Write failing tests** — `expect(classifyError(add(47,38), '75')).toBe('regrouping')`; `expect(classifyError(mul(23,14), '115')).toBe('placeValue')`; `expect(classifyError(mul(7,8)…, '54')).toBe('fact')`; `expect(classifyError(add(47,38), '9')).toBe('concept')` (47−38); `expect(classifyError(mul(4821,3076), '48')).toBe('lostTrack')`; `expect(classifyError(digitsItem('4006'), '406')).toBe('placeValue')`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: classify typed-answer error types`

### Task 8: Adaptive engine

**Files:**
- Create: `src/domain/engine/engine.ts`
- Test: `tests/domain/engine.test.ts`

**Interfaces:**
- Consumes: `buildGraph`, `STRANDS`, `foldEvidence`, `classify`, `generateItem`, `CONFIG`
- Produces:
  - `interface EngineState { responses: Response[]; queue: QueueEntry[]; flaggedTemplates: string[]; settings: StudentSettings; now: number }`
  - `type QueueEntry = { kind: 'recheck' | 'spotCheck'; skillId: string; rungId?: string; remaining: number }`
  - `skillUnit(skillId: string, rungId?: string): string` — key `'mul-multidigit#3x2'` for rungs, `'mul-facts@7×8'` never (facts aggregate into the skill for status; per-fact stats are Task 9)
  - `statuses(state: EngineState): Map<string, { status: SkillStatus; evidence?: SkillEvidence }>` keyed by unit
  - `nextItem(state: EngineState, seed: number): Item | null` — null when the diagnostic is complete and the queue is empty

Selection rules (spec §8.3): rechecks/spot-checks queue first; otherwise pick the strand (order 1,2 with interleave: switch strand after every 4 questions if the other has open work); within the strand, the open unit is the entry skill until resolved, then go up to dependents when mastered, or down to prereqs when notYet; a unit is resolved at mastered, notYet, or after `skillCap` questions. For ladder skills climb rungs bottom-up starting at the second rung; a notYet rung stops the climb. Formats rotate so no format repeats twice in a row for a unit and ≥ 2 formats are used before the 4th question. Skills below a mastered skill that were never tested are `assumed` and get prior `pInitDefault + pInitAssumedBoost`; after the diagnostic, enqueue `spotCheck` (2 questions) for each assumed skill in `SPOT_CHECK_PRIORITY = ['sub-across-zeros','place-value','add-multidigit']`. Facts: `mul-facts` selects fact keys not yet seen, weighted toward 6–12. `skip formats` that require speech when `settings.speechAvailable === false`.

- [ ] **Step 1: Write failing tests** using a simulated student (`simStudent(knows: Set<unit>, slip=0.05, guess per item)`): `test('student who knows everything finishes in ≤ 120 questions with all skills mastered or assumed')`; `test('student who can\'t multiply past 2x2: mul-multidigit#2x2 mastered, #3x2 notYet, #3x3 never asked')`; `test('student failing mul-facts is stepped down to add-facts and sub-facts')`; `test('no unit gets more than skillCap questions')`; `test('first 4 questions on a unit use ≥2 formats')`; `test('queued recheck items come before diagnostic items')`; `test('flagged template is never served')`; `test('with speechAvailable false, no spokenToTyped items')`; `test('nextItem is deterministic for the same state and seed')` (resume returns the same question).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: adaptive diagnostic engine`

### Task 9: Profile derivations — zones, struggle boundary, levels, fact grid, ladders, flags

**Files:**
- Create: `src/domain/profile/{derive,facts,ladders}.ts`
- Test: `tests/domain/profile.test.ts`

**Interfaces:**
- Consumes: `statuses`, `buildGraph`, `Response`, `CONFIG`
- Produces:
  - `type Zone = 'canDo' | 'learningNow' | 'readyNext' | 'notYet'`
  - `zones(st: Map<…>, learningNow: string[], manual: Record<string, Zone>): Record<string, Zone>` — rules exactly as spec §10a; manual moves override
  - `struggleBoundary(st, graph): Record<StrandId, string | null>` — lowest readyNext skill tested notYet
  - `strandLevel(st, graph, strand): { level: number; of: number }` — level = count of mastered/assumed skills along the strand's topo order before the first non-mastered, bucketed into 6 levels
  - `factGrid(responses: Response[], op: '+'|'-'|'×'|'÷', multiplier: number): Record<string, 'fluent' | 'slow' | 'notYet' | 'untested'>` — fluent = last 2 attempts correct and median ms ≤ `factFluentMs*multiplier`
  - `ladderSummary(st, skillId): { solidThrough: string | null; breaksAt: string | null; text: string }` — text like `"Solid through 2-digit × 2-digit, breaks down at 3-digit × 2-digit"`
  - `errorMix(responses, skillId): Record<ErrorType, number>`
  - `stepSkippingFlag(responses): boolean` — true when ≥ 40% of wrong answers on rungs with digitsA ≥ 3 are `regrouping` or `lostTrack` AND the error rate on the lowest rung is < 25%
  - `applyRecheck(prev: SkillStatus, next: SkillStatus): { status: SkillStatus; slipped: boolean }` — mastered→anything-else returns `{ status: 'mastered', slipped: true }`

- [ ] **Step 1: Write failing tests** — one per rule in §10a; ladder text exact string above; `factGrid` cases (fast-correct → fluent, correct at 6s → slow, correct at 6s with multiplier 2.5 → fluent); `stepSkippingFlag` true/false cases; `applyRecheck('mastered','notYet')` → `{status:'mastered', slipped:true}`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: profile derivations`

### Task 10: Storage, export/import, backups

**Files:**
- Create: `src/storage/{db,exportImport}.ts`
- Test: `tests/storage/db.test.ts`, `tests/storage/exportImport.test.ts` (use `fake-indexeddb`)

**Interfaces:**
- Consumes: `Response`, `QueueEntry`, `Zone`
- Produces:
  - `interface StudentSettings { readAloud: 'off'|'button'|'auto'; textSize: 'normal'|'large'|'xl'; font: 'default'|'dyslexia'; contrast: 'normal'|'high'; choices: 2|3|4; sessionMinutes: number; breakEveryMinutes: number | null; fluencyMultiplier: number; reducedMotion: boolean; speechAvailable: boolean }`
  - `interface Note { id: string; at: number; text: string; skillIds: string[] }`
  - `interface TeacherCheck { id: string; label: string; checkedAt: number | null; custom: boolean }`
  - `interface Profile { schema: 1; studentId: string; name: string; createdAt: number; pinHash: string; settings: StudentSettings; learningNow: string[]; manualZones: Record<string, Zone>; slipped: string[]; notes: Note[]; teacherChecks: TeacherCheck[]; queue: QueueEntry[]; flags: Flag[]; baselineAt: number | null; lastExportAt: number | null; pending: { item: Item; sessionId: string } | null }`
  - `interface Flag { templateId: string; note: string; at: number; sampleItem: Item }`
  - `openDb(): Promise<Repo>`; `Repo = { getProfile(): Promise<Profile|null>; saveProfile(p): Promise<void>; addResponse(r: Response): Promise<void>; responses(): Promise<Response[]> }` — `addResponse` and clearing `pending` happen in one transaction
  - `exportData(repo, password?: string): Promise<Blob>`; `parseImport(file: Blob, password?: string): Promise<{ ok: true; data: ExportFile } | { ok: false; reason: string }>`; `applyImport(repo, data, mode: 'replace'): Promise<void>`
  - `needsBackupReminder(p: Profile, now: number): boolean`
  - On first open: call `navigator.storage.persist()`.

Encryption (optional password): WebCrypto PBKDF2 (250,000 iterations, SHA-256) → AES-GCM. PIN stored as salted SHA-256 hash (casual protection only).

- [ ] **Step 1: Write failing tests** — `test('response and pending-clear are atomic')` (simulate failure mid-transaction → both or neither); `test('pending item survives reopen')`; `test('export then import round-trips everything')`; `test('encrypted export needs the password; wrong password gives "That password doesn't match."')`; review focus #5: `test.each` of corrupted JSON, missing `schema`, `schema: 2`, non-app JSON → `ok:false` with plain reasons (`"This file isn't a backup from this app."`, `"This backup is from a newer version. Update the app first."`), and the existing profile is unchanged after each; `test('different studentId import returns ok with data.studentId so UI can confirm replace')`; `needsBackupReminder` at 13 vs 15 days.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: IndexedDB storage, export/import, backup reminder`

### Task 11: Student mode — setup, question screen, session end, progress view

**Files:**
- Create: `src/ui/app.tsx`, `src/ui/theme.css`, `src/ui/speech.ts`, `src/ui/blocks/Block.tsx`, `src/ui/student/{Setup,Question,AnswerInputs,SessionEnd,Progress}.tsx`, `public/fonts/*`
- Test: `tests/ui/student.test.tsx` (Vitest + @testing-library/preact), `tests/e2e/student.spec.ts` (Playwright)

**Interfaces:**
- Consumes: `openDb`, `nextItem`, `isCorrect`, `classifyError`, `statuses`, `zones`, `StudentSettings`
- Produces: `speak(text: string): Promise<'ok'|'unavailable'>`, `speechAvailable(): Promise<boolean>` (waits up to 2 s for `voiceschanged`); `<Block strand label status pct? dashed? faded?/>`

Screens: first-run Setup (teacher enters student name + sets 4-digit PIN, twice); Question (one item; strand block label; speaker; big choice buttons or on-screen number pad; "I don't know this yet"; "Stop for today"; after answering, a block snaps onto the corner tower and the next item shows — no correctness shown); calculator button only when `skill.calculator`; a calm break screen every `breakEveryMinutes` (when set) with a "Keep going" button; SessionEnd ("You built N blocks today", session dots, only mastered skills named); Progress (Can do + Learning now block columns; snap animation when a skill moved to Can do since last view, disabled by `reducedMotion`). Settings map to body classes (`text-large`, `font-dyslexia`, `contrast-high`, `reduced-motion`).

- [ ] **Step 1: Write failing tests** — `test('student screen never renders %, "wrong", "incorrect", or a timer')` (scan DOM text after answering right and wrong); review focus #4 `test('double-tap records one response')`; review focus #3 `test('when speech unavailable, speaker shows the unavailable message once and no crash')`; `test('IDK records idk:true and moves on')`; `test('session ends at 25 questions')`; `test('choices setting 2 renders 2 choices')`; `test('session end names only mastered skills')`; e2e review focus #1: answer 3 questions, reload page mid-question, same question text is shown and 3 responses exist.
- [ ] **Step 2: Run** `npx vitest run tests/ui && npx playwright test tests/e2e/student.spec.ts` — FAIL.
- [ ] **Step 3: Implement.** Answer handling: on tap, disable inputs immediately, write response (Task 10 atomic), then fetch next item and save it as `pending` before rendering.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: student mode`

### Task 12: Teacher mode — PIN, profile, skill detail, notes, teacher checks, settings, rechecks

**Files:**
- Create: `src/ui/teacher/{Pin,Profile,SkillDetail,Notes,TeacherChecks,Settings,Recheck}.tsx`
- Test: `tests/ui/teacher.test.tsx`, `tests/e2e/teacher.spec.ts`

**Interfaces:**
- Consumes: everything from Tasks 8–10
- Produces: none for later tasks besides `<TeacherShell>` nav that Task 13 adds a tab to.

Profile: header (name, Settings, Recheck a skill, Export, backup reminder banner when due); "Where struggles start" line per strand; level per strand; three columns of blocks (Can do with %, assumed flagged; Learning now + "Ready to start next" dashed; Not yet faded, clickable); drag or tap-to-move a Ready/any skill into Learning now; any manual move records `manualZones`; notices for auto-moves ("7s and 8s facts moved to Can do") and slipped skills ("slipped — review"). SkillDetail: confidence now vs baseline, question count by format, error mix bars, ladder summary text, fact grid (12×12 shaded: fluent / slow / not yet / untested) for fact skills, linked notes, prerequisite chain. Notes: add/edit/delete, tag skills. TeacherChecks: default four from spec §7.3 plus `read-numbers` ("Reads multi-digit numbers aloud correctly"), checkbox with date, add custom. Settings: all `StudentSettings` fields. Recheck: pick skills/rungs → enqueue `{kind:'recheck', remaining: 4}`; result applied via `applyRecheck`. Import: validation messages from Task 10; different student → confirm dialog "Replace this Chromebook's data with <name>'s backup?".

- [ ] **Step 1: Write failing tests** — `test('wrong PIN keeps teacher mode locked')`; `test('student mode cannot reach notes')` (no route renders notes without PIN session); `test('tapping a Ready skill moves it to Learning now and persists')`; `test('mastering recheck shows the moved notice')`; `test('failed recheck on a mastered skill shows slipped and keeps it in Can do')`; `test('note tagged to mul-facts appears in its skill detail')`; `test('fact grid shades 7×8 as slow when answered correctly in 6 s')`; e2e: export → clear storage → import → profile identical.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: teacher mode`

### Task 13: Teacher preview mode and question flags

**Files:**
- Create: `src/ui/teacher/{Preview,Flags}.tsx`
- Test: `tests/ui/preview.test.tsx`

**Interfaces:**
- Consumes: `generateItem`, `templatesFor`, `Profile.flags`, the student `<Question>` component in a `preview` prop mode

Preview: pick strand → skill → (rung) → format; shows the exact student Question component; answering shows the correct answer and the error type of the picked choice (teacher only); "New numbers" button; "Flag" opens a note box and saves a `Flag`. Flags list: template id, skill, note, sample item, Unflag, and "Export flags" (JSON download).

- [ ] **Step 1: Write failing tests** — `test('preview answers do not add responses')`; `test('flagging excludes that template from nextItem')`; `test('unflag restores it')`; `test('export flags downloads JSON containing the note and sample prompt')`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: teacher preview and question flags`

### Task 14: PWA, single-file fallback, Netlify, final verification

**Files:**
- Modify: `vite.config.ts`, `package.json`
- Create: `netlify.toml`, `public/manifest` icons, `tests/e2e/offline.spec.ts`, `README.md`

**Interfaces:** none new.

`npm run build` → PWA in `dist/` (precache all assets incl. fonts; manifest name "Math check-in", display standalone). `npm run build:single` → `dist-single/index.html` via `vite-plugin-singlefile`, no service worker. `netlify.toml` publishes `dist`. README: install on a Chromebook (open link → Install icon in address bar), the single-file fallback, backing up.

- [ ] **Step 1: Write failing e2e test** — `offline.spec.ts`: load app, wait for service worker, set context offline, reload → app loads and a question renders; also assert no request after load goes to any origin other than the app's own (review the network log).
- [ ] **Step 2: Run** `npm run build && npx playwright test tests/e2e/offline.spec.ts` — FAIL.
- [ ] **Step 3: Configure** PWA plugin, singlefile build script, Netlify file.
- [ ] **Step 4: Run** full suite: `npx vitest run && npm run build && npm run build:single && npx playwright test` — all PASS; open `dist-single/index.html` via `file://` in Playwright and confirm a question renders.
- [ ] **Step 5: Commit** `feat: installable offline PWA, single-file fallback, Netlify config`
