# SDD ledger — plan: docs/superpowers/plans/2026-12-09-stage2-fractions-and-measurement.md
Spec: docs/superpowers/specs/2026-12-09-stage2-fractions-and-measurement-design.md (+ parent 2026-12-08 design)
Branch: plan/stage2-fractions-and-measurement (worktree .superpowers/worktrees/stage2-plan). Plan base: 26a7ed6.
Models: Opus for Tasks 7, 8, 9, 13 implementers and final review; Sonnet for other implementers and task reviewers.

## Pre-flight scan
| Tasks | Shared file/interface | Finding |
|---|---|---|
| 1 self | fixture generator vs unchanged src | OK: Step 1 runs and commits before any src change |
| 1↔2 | StrandId widened in 1; STRANDS gains fractions in 2, measurement in 10 | OK: struggleBoundary built from STRANDS in 1, so no literal record breaks |
| 1↔6,9,12 | ErrorType widened; ERROR_LABEL updated in 1 | OK |
| 1↔9,13 | answerText, parseFraction/Money/Time | OK |
| 2 self | entrySkillId → entrySkillIds; navigate.ts:60, tests/domain/skillmap.test.ts:48-49 | OK: both listed for change |
| 2↔7 | openUnit entry lists (2) then gating (7) | OK |
| 3↔4,5 | registerFractions location: T3 says fractionCommon produces it, T4 says "modify fractionCommon (register)" | Import cycle (fractionCommon ← fractionBasics) → Ruling R1 |
| 3↔10 | speakMath times/money built in 3, tested more in 10 | OK |
| 6↔9 | unsimplifiedCount, note | OK |
| 7↔8 | skillDone exported in 7, used in 8 | OK |
| 1↔7,8 | fixture expectedStatuses / expectedBaselinePct | OK |
| 10↔11 | measurement entry skills units-customary, read-scale-gauge have templates only from 11 | OK: no deploy in between |
| 4,5,11,12 self | answer-key tests vs templates | consistent |
| 13 self | e2e + offline | OK |

Ruling R1: registerFractions() and registerMeasurement() live in src/domain/items/index.ts (like registerWholeOps), registering the template arrays exported by fractionBasics/fractionOps/fractionWords (and time/money/units/instruments/measurementWords). fractionCommon holds only shared helpers. Task 4/5/10–12 modify index.ts instead of fractionCommon.ts — avoids an import cycle — cost if wrong: trivial move.
Ruling R2: Stage 1 rulings R1–R31 (docs/superpowers/handoff/sdd-ledger.md and code comments) still bind — spec continuity — cost: none.

## Tasks
Note: baseline in worktree at 26a7ed6: 770/771 passed once (failing test not captured); master checkout passes. Watch for a flaky test.
Task 1: minor (deferred): parseFraction/fractions cross-products can pass MAX_SAFE_INTEGER on very long entries (cap digits or BigInt) — fractions.ts:174, answers.ts:46
Task 1: minor (deferred): jsdom pragma no longer first line in student.test.tsx/teacher.test.tsx; mid-file imports answers.test.ts:426
Task 1: minor (deferred): struggleBoundary lacks keys for strands not yet in STRANDS (Tasks 2/10 add them)
Task 1: minor (deferred): parseTime duration rejects "1h30m" (no space) — decide and test (Task 13 TimeEntry submits canonical form, so low risk)
Task 1: minor (deferred): fixture generator got @ts-nocheck in the 2nd commit (fixture JSON unchanged)
Task 1: fix round 1/5 (1 addressed pending re-review — improper-shape note; commits 2662312..afa0443)
Task 1: complete (commits 26a7ed6..afa0443, review clean after fix round 1)
Carry: Task 2 added TEMP strand filters in tests/domain/engine.test.ts (ALL_UNITS) and tests/domain/items/wordProblems.test.ts (MEASURABLE) — Task 5 removes the word-problem one, Task 7 the engine one (for fractions); Task 10–12 for measurement.
Task 2: minor (deferred): no test of openUnit falling through to a 2nd entrySkillIds entry — carry to Task 10 (Measurement has 4 entries; add that test there)
Task 2: minor (deferred): Preview picker lists fraction skills with no templates until Task 3–4 (transient)
Task 2: complete (commits afa0443..60b0ee8, review clean)
Carry to Task 4: flipWrong(a,b) gives den 0 if dividend is 0 — never pass a zero dividend. Task 3 frac-compare: ≤3 choices (A, B, equal) by design.
Ruling R3: frac-compare shows at most 3 choices (A, B, "They are equal") even at the 4-choice setting — the question has only three honest answers; a 4th fraction would change the question — cost if wrong: add a third fraction later.
Task 3: minor (deferred): duplicated gcd/cmp (fractionBasics.ts:36-38) and top/topHeavy (fractionCommon.ts) — export from fractions.ts and reuse
Task 3: minor (deferred): speakMath.ts imports toWords/speakText from items/ (domain → item layer dependency)
Task 3: minor (deferred): speakMath reads "N n/d" as a mixed number — Tasks 4/5 must keep × or a word between a count and a fraction (carried)
Task 3: minor (deferred): flipWrong zero-dividend precondition (carried to Task 4)
Task 3: complete (commits 60b0ee8..f6a1718, review clean)
Ruling R4: flipWrong (inverting the dividend instead of the divisor) is tagged wholeNumberThinking, per spec §9 which lists 'inverts the wrong fraction when dividing' there (plan Task 3 said concept; spec binds) — Task 6 retags it and its classifier branch — cost if wrong: one tag.
Ruling R5: on `form` (Mixed ↔ improper) items, the asked form is required (other form = wrong, concept); an entry in the asked form but not in lowest terms (22/8 for 11/4) is correct with the 'unsimplified' note — spec §8.1 (binding) only requires the form; plan Global Constraints overstated it — cost if wrong: one condition in fractionVerdict.
Task 4: minor (deferred): leadFirst trims wrongs before dedupe (fractionOps.ts:282); DRY gcd/top/F/cmp/DENS across fraction files; prompt "the shaded part of the bar + 2/8" wording (fractionOps.ts:359)
Ruling R6: 3-line worked (spot-the-mistake) items offer min(n, lines) choices, same as R3 — every line is a choice; padding would add non-lines — cost if wrong: none, Stage 1 lineChoices already behaves this way.
Task 4: fix round 1/5 (2 addressed, 0 open — mixed shape grading, repeated worked line; commits d39db8f..8838303)
Task 4: complete (commits f6a1718..8838303, review clean after fix round 1)
Ruling R7: until the fraction pad lands (Task 9), the 'session ends at 25 questions' UI test helper answers any item it cannot type on the digit pad with 'I don't know this yet' (the test checks session length, not correctness); Task 9 switches it to the fraction pad — keeps the suite green between tasks — cost: none.
Carry to Task 9: tests/ui/student.test.tsx answer helper presses IDK for fraction/money/time (R7) — Task 9 switches fractions to the pad; Task 13 money/time.
Task 5: fix round 1/5 (1 Important + 9 polish addressed, 0 open — scoop story answer, wording/ranges; commits 4775a22..d58484e)
Task 5: complete (commits 8838303..d58484e, review clean after fix round 1)
Task 6: note — brief example add(1/4,1/6)→'5/11' was a plan error (not add-across); implementer used 2/5+3/6→5/11. Accepted.
Task 6: minor (deferred): no direct tests for the regrouping and mixed whole-number classifier branches; no test for R5 note on form items or no-note on mustSimplify correct answers
Task 6: minor (deferred): conceptWrongs runs before factWrongs and includes speculative variants (|a.num-b.num| over a.den) that can relabel fact slips as concept (e.g. 1/2+1/3 → 4/6)
Task 6: minor (deferred): no RED capture (implementation written before tests)
Task 6: complete (commits d58484e..0a08c49, review clean)
Task 7: knows-everything student = 96 questions incl. spot-checks (seed 2; 94–106 over 15 seeds); bound 220.
Ruling R8: crossStrandReady also treats an other-strand prerequisite as ready when its own strand has no open unit left (the diagnostic there is finished, so it can never resolve) — spec §7.3 intent "weak whole-number results never block a strand; they only make it wait until they're known"; without this a student weak at place value never gets frac-meaning/frac-of-amount (and later time-read) asked at all — cost if wrong: such skills get asked of students missing an untested prerequisite.
Ruling R9: the ~13% false notYet on frac-compare for a perfect simulated student (one slip in a 3-question run with 3-choice items) is the Stage 1 BKT stopping rule, not Task 7; no change in Stage 2 — raise with the user as a tuning point for after the pilot — cost if wrong: some students get frac-compare marked not yet early; rechecks can correct it.
Task 7: minor (deferred): R8 branch of the gating property test uses the engine's own openUnit (assert students 1–3 never need it); stray double blank line engine.test.ts:411
Carry to Task 10: add a skill-graph test that strand-level prerequisites stay acyclic (navigate.ts R8 guard would deadlock on a cycle); measurement adds cross-strand prereqs.
Task 7: complete (commits 0a08c49..73dd1c9, review clean)
Ruling R10: withSkillBaselines skips skills already resolved at an existing baselineAt (they keep using baselineAt) — spec §9a requires Stage 1 figures unchanged; the brief's literal rule would have stamped every Stage 1 skill at the first post-upgrade answer — cost: one extra analyze per answer while baselineAt is set.
Ruling R11: a Stage 1 skill that was assumed at baselineAt (no start-of-year figure) and is later reopened by a failed spot-check gets a per-skill baseline when it resolves — it had no figure before, so nothing shown changes for the worse; §9a's purpose is to give such skills a starting point — cost if wrong: one skill shows a figure where it showed none.
Task 8: minor (deferred): baselineEvidence with an entry counts all contexts up to it, without one (baselineAt null) only diagnostic — comment or align (view.ts:284-289)
Task 8: minor (deferred): withSkillBaselines runs registerAllTemplates + full analyze per answer, plus a second analyze while baselineAt is set — memoise (session.ts:241-249)
Task 8: minor (deferred): exportImport.test.ts:351-363 "leaves data untouched" asserts nothing (parseImport never writes)
Task 8: complete (commits 73dd1c9..bc46ea1, review clean)
Ruling R12: FractionPad shows the whole-number box when the answer value ≥ 1 or form === 'mixed', but never when form === 'improper' (the brief's rule offered a box the asked form forbids) — cost: none.
Ruling R13 (supersedes R12's value rule): the FractionPad always shows the whole-number box for fraction answers, except when form === 'improper' — showing it only when the answer is ≥ 1 leaks the answer's size; spec §8.2 "may be mixed" is per kind, and any fraction answer may be written mixed — cost: one extra (optional) box on proper-fraction items.
Task 9: minor (deferred): physical-keyboard extra untested and needs focus inside the pad (FractionPad.tsx:37-44); e2e waitForTimeout(450) fixed sleep (student.spec.ts:553,562); choice labels/worked lines show flat "3/4"
Task 9: minor (deferred, flag to user): pad starts on the top box; a student typing "1 3/4" left-to-right puts 1 in the top box (visible focus outline; recoverable). Option: start on whole box when form==='mixed', or label the whole box. Check in teacher preview.
Task 9: fix round 1/5 (2 addressed, 0 open — whole box leaks answer size, shared ERROR_TYPES; commits b289bdc..4ceb0a0)
Task 9: complete (commits bc46ea1..4ceb0a0, review clean after fix round 1)
Checkpoint (Fractions): vitest 1078 passed/1 skipped; typecheck clean; build + build:single OK; Playwright 6/6 (system Chrome). Output in checkpoint-verify.txt. Manual preview pass at 4180: stacked mixed numbers, pad with whole box, circle picture item all render correctly.
Checkpoint finding (carry to Task 10 dispatch): MathText's aria-label sits on a generic span, so the prompt heading's accessible name reads "512 feet" for 5 1/2 — screen readers say five hundred twelve. Fix: give the stacked fraction role="img" (+aria-label) or a visually-hidden spoken text with aria-hidden on the stacked digits. In-app Read aloud is unaffected (uses speakMath).
Checkpoint: waiting on user's deploy decision (plan: do not deploy without it).
Checkpoint: user said "Deploy". Deployed 4ceb0a0 (branch plan/stage2-fractions-measurement, NOT merged to master) to math-check-in.netlify.app via netlify deploy --prod --no-build --dir dist; live index asset matches local build (index-B3kX5eud.js); sw.js no-cache. Master still at 539c222 — live is ahead of master.
User decision (2026-12-09): spot-the-mistake items make EVERY worked line a tappable choice, regardless of the choice-count setting (seen live: pvSpot with 5 lines and 4 choices left Line 4 as boxless plain text — looks broken and rules a line out). Supersedes R6 for spotMistake. Queued as extra fix task "Q1" after Task 10 review, before Task 11: change every spotMistake generator (numberSense pvSpot, wholeOpsCommon lineChoices callers, fraction worked items, any measurement ones Task 10 adds) so choices = all lines; property test over all spotMistake templates × choice counts 2–4 × 200 seeds: choices.length === visual.lines.length and every line id present; UI test: no div.worked-line rendered for a spotMistake item.
Task 10: knows-everything student = 114 questions (was 96; bound 220).
Ruling R14: time-elapsed visual items show one clock (the start) with the end/duration in text, not spec §8's "two clocks" — the clock VisualSpec holds one clock; a second clock adds a picture kind for little diagnostic gain — cost if wrong: add a two-clock visual later.
Carry to Task 11: remove the TEMP filter on ALL_UNITS in tests/domain/engine.test.ts.
Task 10: minor (deferred): time.ts:495 near-miss distractors tagged concept (→ unknown or match comment); no placeValue money distractor; time.ts buildChoices copy + repeated sum/typedOrChoice (DRY)
Carry to Task 12: unitConversion/placeValue for typed time/money answers come only from the typed classifier — make sure Task 12 covers 60-vs-100 minute slips and $1.5-for-$0.15.
Task 10: complete (commits 4ceb0a0..573e69a, review clean)
Q1 BASE = 573e69a
Ruling R6: superseded for spotMistake by the user decision (every worked line is a choice) — implemented in Q1.
Q1: minor (deferred): money.ts:188 inline copy of lineChoices; orderOfOps make: rng => spotMade(rng) wrapper
Q1: complete (commits 573e69a..a9f5c67, review clean)
Task 11: knows-everything = 129 questions (bound 220). TEMP ALL_UNITS filter removed.
Carry to Task 13: draw ruler, gauge, measuringCup per types.ts conventions (gauge unit '' = unlabelled dial; 'tank' = gas gauge 0–1 labelled E, 1/2, F; measuringCup.level = tick count).
Ruling R15 (refines R8): a strand counts as "finished" for cross-strand readiness only when it has no open unit AND no unit held back by an unready cross-strand prerequisite — "no open unit" alone treated a blocked strand (fractions waiting on div-facts) as finished, letting read-scale-gauge be served before frac-meaning's facts were checked (spec §7.3) — cost if wrong: some measurement skills wait a little longer.
Ruling R16: when invertedConversion and powerOfTenOff give the same wrong value (mm↔cm multiples of 10), the unitConversion tag wins — the slip a student makes there is reversing the conversion — cost: placeValue slightly undercounted on those items.
Task 11: minor (deferred): engine.test.ts strandFinishedAt helper still uses pre-R15 check (fine for numberSense/wholeOps only); spec §11 minors from first review (DRY W/fracSolve/spoken lines)
Task 11: fix round 1/5 (5 addressed, 0 open — R15 gating hole, R16 tag, commas, speedometer, ×/÷ swap; commits 3cfdd8a..3957f46)
Task 11: complete (commits a9f5c67..3957f46, review clean after fix round 1)
Ruling R17: money classifier has a regrouping branch (after concept) beyond the brief — changeVisual already tags regrouping choices and the brief's own every-tagged-distractor property needs it — cost: none.
Task 12: minor (deferred, FIX IN FINAL WAVE — student-facing): "1 marks" grammar + screw length w 1–15 cm → 1–6 (measurementWords.ts:357-359); lumber in yards, IV bags 2–3 L, medicine cup > 30 mL, raw prices like $11.51 (round to .x9/.x5); metric skips wrongFactor (classify.ts:208); changeWrongs filter w.value !== change (money.ts:106); word-story check operands.a in PAID_WITH
Task 12: complete (commits 3957f46..f0a4dc6, review clean)
Task 13: stale checkpoint vite preview (port 4180, PID 7356, mine) stopped by controller; plain `npx playwright test` should start again.
Ruling R18: TimeEntry lets minutes 60–99 be submitted (both clock and duration modes); Done stays disabled only for empty/incomplete boxes or minutes ≥ 100 / hour out of range — spec §9 and Task 12's classifier diagnose "7:95" and "1h 65m" as unitConversion; blocking them makes that diagnosis dead code and forces the student to change a real answer — supersedes the brief's "Done disabled for 12:60" test (now: 12:60 is submitted, recorded wrong, classified unitConversion) — cost if wrong: a few accidental 60+ entries recorded as slips.
Ruling R19: measurement pictures keep generic aria-labels (a label that reads the clock/ruler/gauge gives the answer away) — screen-reader-only students can't do picture-reading items; teacher can skip or mark those skills via existing teacher checks — cost: those items aren't accessible without sight.
Task 13: minor (deferred): zero amount/duration submittable; keyboard paths untested on new pads; e2e waitForTimeout(450); 15 cm ruler density (cap units or widen)
Task 13: fix round 1 = R18 + 00 hint (ff57af1); fix round 2/5 (1 Important + 1 minor addressed — Enter/Space handlers, hint contrast; commit 3fac949)
Task 13: complete (commits f0a4dc6..3fac949, review clean after fix round 2)
Final review: needs fixes (1 Important wording/realism set; start-box decision; minors). Engine, storage, determinism, atomic save, Stage 1 compat and 4ceb0a0→head upgrade verified sound by probes.
Ruling R20: FractionPad starts on the whole-number box when the item's form === 'mixed', else on the top box — a student writing a requested mixed number types the whole part first; the prompt already asks for a mixed number so nothing leaks — cost if wrong: one extra tap on mixed items for students who start with the fraction.
Ruling R21: spot-check additions (money-change, frac-equivalent) stay as spec'd though they rarely fire; surfaced to the user as a spec tuning point — cost: no measurement/fraction spot-checks in practice.
Final fix wave BASE = 3fac949
Final fix wave: complete (commits 3fac949..31c4914, re-review clean; 1 minor parked: dead IV-bag guard in measurement.test.ts:493)
Deploy (2026-12-10): user said "Deploy now". Deployed master 31c4914 (Stage 2 merged; master matches live) to math-check-in.netlify.app; asset index-BAcU7r3X.js matches local dist; sw.js, registerSW.js, manifest.webmanifest no-cache. Verified before deploy on merged master: vitest 1244 passed/1 skipped, typecheck, build, build:single, Playwright 7/7.
