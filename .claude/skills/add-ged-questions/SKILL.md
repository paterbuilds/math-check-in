---
name: add-ged-questions
description: Use when adding or changing a question template, a skill, or a whole new strand (e.g. Stage 3 decimals, percents, algebra, geometry, data) in the GED math diagnostic.
---

# Adding questions, skills or a strand

Most review fixes in Stages 1–2 came from skipping one of these steps. Work through all of them.

## 1. Skill map (`src/domain/skillmap/`)
- Add skills to the strand's file (pattern: `measurement.ts`): `id`, `strand`, `name`, `prereqs`, `formats`, `calculator`.
- Every measurable skill needs ≥ 2 formats it can actually reach, including when speech is unavailable (Ruling R5). Teacher-check-only skills set `teacherCheckOnly: true`, `formats: []`, and are never a prereq.
- New strand: widen `StrandId` in `src/domain/types.ts`, add to `STRANDS` in `strands.ts` (order matters), give it a block colour that passes 4.5:1 solid and faded, normal and high contrast.
- Cross-strand prereqs only make a skill wait (spec §7.3, Rulings R8/R15). Keep strand-level prereqs acyclic — there is a test; extend it.

## 2. Templates (`src/domain/items/`)
- Implement `ItemTemplate` (`generator.ts`): `make(rng, { choices })` and an independent `solve(item)`. `make` must be deterministic for a given rng.
- Export a `*_TEMPLATES` array and register it in `items/index.ts` (a `registerX()` called from `registerAllTemplates`). Never register from a shared helper file — import cycle (Stage 2 Ruling R1).
- Reuse helpers instead of copying: `buildChoices`, `lineChoices`, `formatNumber` (`distractors.ts`), `typedMade` / `choiceMade` / `speakText` (`wholeOpsCommon.ts`), fraction helpers in `fractions.ts` / `fractionCommon.ts`. Reviews repeatedly flagged duplicated gcd/top/buildChoices copies.

## 3. Wrong answers
- Every distractor carries the `ErrorType` it diagnoses. Prefer an existing type; if you add one, update `ErrorType` and `ERROR_TYPES` (`types.ts` — compile check), `ERROR_LABEL` (`src/ui/teacher/view.ts`), and the typed-answer classifier (`src/domain/errors/classify.ts`). A missed list once made the teacher's error breakdown render empty.
- Distractors must be distinct from each other and from the answer. Never pass inputs that make a distractor divide by zero.
- Spot-the-mistake: every worked line is a tappable choice, whatever the choice-count setting (user decision, Q1). No repeated lines.
- Only honest choices: if a question has 3 real answers, show 3 even at the 4-choice setting (R3).

## 4. Answers and speech
- Typed answers go through `src/domain/answers.ts`. Fractions graded by value; unsimplified = correct with `note: 'unsimplified'`, except `mustSimplify` and `form` items. Money and time have their own parsers — add cases for loose input.
- Read-aloud text must speak words, not symbols: use `speakMath` / `speakFrac`. Never "slash", "point five zero", "open parenthesis".
- Keep a word or × between a whole count and a fraction, or speakMath reads it as a mixed number.

## 5. Tests (TDD)
- Answer-key test: for every template × choice count 2–4 × many seeds, `solve(item)` matches the marked answer and the item validates.
- Property tests for distractor distinctness, prompt ≤ 40 words, all spot-the-mistake lines present as choices.
- If knows-everything/knows-nothing simulated-student tests change question counts, record the new number in the ledger.
- A stage 1 backup must still import with identical statuses.

## 6. Before review
Run the review-sample-questions skill and fix what it finds. Then full suite + `npm run typecheck`.
