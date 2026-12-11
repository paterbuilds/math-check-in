# SDD ledger — plan: docs/superpowers/plans/2026-12-10-stage3-decimals-and-percent.md
Spec: docs/superpowers/specs/2026-12-10-stage3-decimals-and-percent-design.md (+ Stage 2 and parent designs)
Branch: plan/stage3-decimals-and-percent (worktree .superpowers/worktrees/stage3-plan). Plan base: f16a52e. Baseline: vitest 1244 passed / 1 skipped; typecheck clean.
Models: Opus for implementers of Tasks 3, 4, 8, 12 and the final review; Sonnet for other implementers and task reviewers.
User chose subagent-driven (2026-12-10). Never push/merge/deploy without the user's yes. Checkpoint after Task 8: ask about deploy.

## Pre-flight scan
| Tasks | Shared file/interface | Finding |
|---|---|---|
| 1 self | fixture generator vs unchanged src | OK: commits before any src change |
| 1↔3 | stage2-backup.json oneMissNotYet, expectedStatuses | OK |
| 2 self | helper moves vs "output unchanged" | OK: determinism tests guard it |
| 3↔5,10 | SPOT_CHECK_PRIORITY grows in 3, 5, 10 | OK |
| 3 self | ledger path `.superpowers/sdd/stage3/progress.md` vs workspace script path | Ruling P1 |
| 4↔5,9 | StrandId widened in 4, STRANDS entries in 5/9 | OK if no Record<StrandId> literal breaks; implementer keeps compile green |
| 4↔6,7,10 | Dec, decimals.ts, decOperands, parseDecimal | OK |
| 4↔8,12 | VisualSpec kinds rendered later | OK: Visual renders nothing until 8/12 (no deploy between) |
| 5↔6 | dec-meaning spot-check test deferred to 6 | OK (stated in plan) |
| 6↔7 | decimal distractor builders consumed by classifier | OK |
| 7 self | Review Focus #4 "write 12.5% as a decimal" — pct-convert templates only exist from Task 10 | Ruling P2 |
| 8 self | delete MoneyPad.tsx vs "existing money-pad tests pass unchanged" | Ruling P3 |
| 8↔10,12 | NumberPad percent dispatch used by percent items | OK |
| 9↔10 | percent skills have no templates until 10 | OK: no deploy between |
| 9,10↔11 | ratio/percent builders consumed by classifier | OK |
| 6,7,9–11 self | answer-key tests vs templates | consistent |
| 12 self | e2e + offline + final verify | OK |

Ruling P1: the ledger lives at the sdd-workspace path (.superpowers/sdd/2026-12-10-stage3-decimals-and-percent/progress.md in the worktree), not the plan's `.superpowers/sdd/stage3/` — the skill's workspace script owns the path — cost: none.
Ruling P2: Task 7 tests the 12.5%→decimal case with a hand-built decimal item (answer 0.125, given '12.5'), classified placeValue by the "off by an exact power of ten" rule; Task 11 repeats it on real pct-convert items — cost: none.
Ruling P3: Task 8 may change import paths in existing money-pad tests (MoneyPad.tsx → NumberPad.tsx); assertions, roles, labels and canonical outputs stay unchanged — cost: none.
Ruling P4: Stage 1 rulings (sdd-ledger.md, code comments to R31) and Stage 2 R1–R21 (docs/superpowers/handoff/stage2-sdd-ledger.md) still bind; new rulings here are numbered S1, S2… to avoid clashes.

## Tasks
Task 1: BASE f16a52e; implementer dispatched (Sonnet)

Task 1 measurements:
- Fixture seed used: 15 (first of seeds 1-200 with a one-miss "not yet": 15, 56, 60 qualify; 5, 10, 25, ... have a pending item but no one-miss). Only 1 spot-check answer is given (not 2), because after 2 the queue is empty and advance leaves no pending item; none of 200 seeds has both a one-miss and a pending item after 2 spot checks.
- oneMissNotYet = ["frac-compare"]
- Knows-everything student (5% slips, engine.test.ts simStudent logic, seeds 1-20, run() driver): tested units 626 total (31 per run; 34 in seeds 10 and 12), notYet units 5, notYet resting on one miss 1 (seed 9, frac-compare), mean question count 128.65.
- Script is throwaway, kept at C:/Users/leagu/AppData/Local/Temp/claude/s/725416764636/scratchpad/tmpMeasure.test.ts.
Ruling S1: Stage 2 fixture has 1 spot-check answer (not 2) so a spot-check item stays pending — no seed in 200 gives a one-miss notYet AND a pending item with 2 answers; pending item matters more (Review Focus #1) — cost: none.
Task 1: minor (deferred): generator one-iteration loop for the spot-check answer (makeStage2Fixture.gen.test.ts)
Task 1: complete (commits f16a52e..79af2cc, review clean)
Task 2: BASE 79af2cc; implementer dispatched (Sonnet)
Task 2: complete (commits 79af2cc..a582e65, review clean)
Task 3: BASE a582e65; implementer dispatched (Opus)

Task 3 measurements (same method and script as Task 1: knows-everything, 5% slips, seeds 1-20, run seed 7):
- Before (HEAD a582e65, re-run to confirm): tested 626, notYet 5, notYet on one miss 1 (seed 9, frac-compare), mean 128.65 questions.
- After: tested 626, notYet 4 (0.64%), notYet on one miss 0, mean 130.75 questions (+2.1: the unsure units get more questions; frac-meaning spot-checks add 2).
- engine.test.ts knows-everything run (student seed 2): 129 -> 131 questions; spot-checks add-multidigit x2 and frac-meaning x2 (was add-multidigit x2 only).
Ruling S2: in a fresh knows-everything run money-count is never assumed: money-change waits on its cross-strand prerequisites, so the final sweep asks money-count (prereqs add-multidigit and place-value solid) first and masters it. The spot-check test therefore checks money-count with money-change mastered first on rechecks (money-count then assumed and spot-checked) and asserts every assumed priority skill in the fresh run is spot-checked; navigation not changed — cost: money-count's spot-check fires only when money-change is mastered before the sweep reaches money-count (pilot's Stage 2 data: both mastered).
Ruling S3: the Stage 2 pending-item test also renders the app (tests/ui/student.test.tsx, like Stage 1's); when the app opens the pending sessionId is re-stamped, so item and context are compared, not sessionId — cost: none.
Task 3: minor (deferred): bkt.test 3-choice test.each passes under the old rule too (comment or drop its claim); 20-seed knows-everything test runtime untimed
Task 3: open question for user: money-count is never assumed in a fresh run (S2), so its spot-check rarely fires — R21 fix is real for frac-meaning only
Task 3: complete (commits a582e65..2ab27ec, review clean)
PAUSED 2026-12-10 at user request after Task 3. Next: Task 4 (Opus implementer). Resume: read this ledger, git log, then dispatch Task 4 with BASE 2ab27ec.
User decision (2026-12-10): keep money-count in SPOT_CHECK_PRIORITY even though it rarely fires for fresh students (S2). Closed.
RESUMED 2026-12-10. User reversed "keep money-count": a separate session (money-spotcheck, own branch from 2ab27ec) looks for a money skill that ends up assumed; merge decision later.
Task 4: BASE 2ab27ec; implementer dispatched (Opus)
User decision (2026-12-10): merge refs/heads/claude/money-spotcheck-5c59de (b7243d3, sweep defers same-strand prereqs of a gated entry) into this branch AFTER Task 4 completes review, before Task 5. Supersedes S2 (money-count now assumed + spot-checked in 20/20 fresh runs).
Task 4: minor (deferred): decToFrac uses float toMixed (huge units only); "$2.5" one-cent-digit reads "$2 point five" (templates must use $d.cc); [\d,]* swallows "3,4.5"; double blank line answers.ts:49
Carry to Task 8: AnswerInputs decimal falls through to whole-number pad (no . key) — replace before any deploy
Task 4: complete (commits 2ab27ec..72b9df0, review clean)
Merged money-spotcheck (b7243d3) into branch at bc22448; suite 1338 passed / 2 skipped, typecheck clean.
Task 5: BASE bc22448; implementer dispatched (Sonnet)
Carry to Task 6: remove TEMP filters (engine.test ALL_UNITS decimals; exportImport.test dec- keys); add dec-meaning spot-check test; gating test becomes meaningful only once templates exist.
Task 5: fix round 1/5 (1 addressed, 0 open — vacuous gating test now guarded + skipped TEMP; commits f9204ca..32c6b98)
Task 5: minor (deferred): SWM format constant name terse (decimals.ts:58)
Task 5: complete (commits bc22448..32c6b98, review clean after fix round 1)
Carry to Task 6: THREE TEMPs to remove — engine.test ALL_UNITS decimals filter; exportImport.test dec- key filter; skipped decimals gating test (un-skip).
Task 6: BASE 32c6b98; implementer dispatched (Opus)

Task 6 measurements (same method as Tasks 1/3: knows-everything, 5% slips, run seed 7; decimals now in ALL_UNITS):
- engine.test.ts knows-everything run (student seed 2): 131 -> 153 questions (bound ≤ 220 unchanged; still holds). Spot-checks now include dec-meaning x2 (assumed below the mastered entry dec-add-sub).
- 20 seeds: tested units 626 -> 778, notYet 4 -> 7 (0.90%, bound ≤ 2%), notYet on one miss 0, mean 130.75 -> 150.45 questions (max 163). The 7: dec-multiply x2, dec-add-sub, rounding x2, div-long#3x2, frac-compare — each on exactly 2 misses.
Ruling S4: the un-skipped decimals gating test counts a gate as met when the prerequisite is mastered, assumed or done (the engine's spec §7.3 `ready` rule), not skillDone alone — money-count is assumed below money-change (b7243d3) and an assumed skill is never "done" — cost: none.
Ruling S5: the 20-seed money-count test asserts "no diagnostic money-count question" on the diagnostic phase (diagnosticState); with decimals in the run, seeds 11 and 18 slip on a money-count spot-check, which correctly reopens it afterwards (R17) — cost: none.
Ruling S6: mulFactsStudent (engine.test) no longer knows the decimal units: a mastered dec-add-sub makes dec-meaning and, through it, frac-meaning (cross-strand prerequisite) assumed before the fraction walk steps down to it — cost: that test no longer covers a student who knows decimals; see Task 6 concern.
Task 6: concern for review/user: assumed status propagates across strands, so a student who masters dec-add-sub while the fraction walk is still waiting gets frac-meaning assumed (spot-checked, as it is on SPOT_CHECK_PRIORITY) instead of asked on the step-down from a not-yet frac-equivalent. Navigation not changed.
Ruling S7: gating closes over same-strand prerequisites — a skill also waits until the cross-strand prerequisites of every same-strand skill below it are ready (so dec-add-sub waits for frac-meaning via dec-meaning). Assumption from a mastered skill then never lands on an untested other-strand skill (S6 hole: frac-meaning assumed via dec-meaning before the Fractions walk tested it, hiding the struggle boundary) — spec §7.3 intent + parent §8.3 "find where struggles start" — cost if wrong: decimal/percent entries wait a little longer for fresh students; no saved status changes (navigation only).
Task 6 fix round 1 measurements (Ruling S7 in navigate.ts ready(); same method): knows-everything (student seed 2) 153 -> 157 questions (≤ 220 holds); 20 seeds: tested 803, notYet 8 (1.00%), on one miss 0, mean 155.95, max 165. S6 workaround undone (mulFactsStudent knows decimals again, original assertions pass).
Task 6: fix round 1/5 (2 addressed, 0 open — S7 gating closure + pin tests; honest about-labels; commits 9ec8c61..a90f007)
Task 6: minor (deferred): trailing zeros read aloud on worked lines/equal pairs ("twelve point four zero") — teacher to confirm at checkpoint; thirds items lost wholeNumberThinking tag
Task 6: complete (commits 32c6b98..a90f007, review clean after fix round 1)
Task 7: BASE a90f007; implementer dispatched (Opus — student-facing wording + classifier)
PAUSED 2026-12-10 18:50: Task 7 implementer stopped mid-task on the 5-hour usage limit (resets 21:10 CST). Its work is UNCOMMITTED in the worktree (classify.ts, decimal item files, decimalWords.ts new, 3 test files). Resume: SendMessage the Task 7 implementer to continue (it was re-applying the classifier edit), or dispatch a fresh one with brief + report path and tell it the uncommitted diff is its predecessor's. Do not discard the uncommitted changes.
Ruling S8: decimal classifier checks the item's own tagged builder wrongs (decOpWrongs) before the generic power-of-ten placeValue rule — with the brief's order ignorePoint on ×/÷ (off by a power of ten too) could never classify wholeNumberThinking, contradicting design §10 and the every-tagged-distractor property; the brief's listed cases still hold — cost: none.
Task 7: minor (deferred): no receipts context story (bank balance covers running totals); typed meaning/round/convert wrongs get only the generic power-of-ten rule; "three fourths pound" without "of a"
Task 7: fix round 1 dispatched (1 Important money ignorePoint as written + 4 student-facing minors)
Task 7: fix round 1/5 (5 addressed, 0 open — money ignorePoint as written, roundTrip, no 0 choice, remnants wording, pack prices; commits 44587bd..4c06771)
Task 7: minor (deferred): ignorePoint relies on callers passing operands as written (decimalOps passes decNorm) — silent contract, comment it
Task 7: complete (commits a90f007..4c06771, review clean after fix round 1)
Task 8: BASE 4c06771; implementer dispatched (Opus)
Ruling S9: AnswerInputs.tsx already has a private whole-number `NumberPad`; rename it `WholeNumberPad` (behaviour unchanged) so the new shared pad in NumberPad.tsx keeps the plan's name — cost: none.
Ruling S10: calculator messages ("Can't divide by 0") show in place of the number and are exempt from the 12-character number-display cap — the cap exists to keep long numbers from overflowing; the message is fixed copy — cost: none.
Carry to Task 12: percent pad e2e; calculator e2e on pct-applications; teacher.test answer() helper cannot type decimal answers.
Task 8: minor (deferred → Task 12, before calculator goes live): calculator chains on the rounded display (100÷3×3 = 99.999999999) — keep full-precision value
Task 8: minor (deferred): grid100 inner grid lines ~2.8:1 inside shaded cells in high contrast (thicker stroke or lower opacity); Clear key label lacks "Calculator" prefix; negative shows ASCII "-"
Task 8: complete (commits 4c06771..48607b3, review clean)
CHECKPOINT (Decimals) started.
CHECKPOINT (Decimals) verify at 71b0cf0: vitest 1495 passed / 2 skipped (prev checkpoint 1338 / 2 on master); typecheck OK; build + build:single OK; playwright 8 passed (incl. offline, single-file). Sample review 71b0cf0 (666 items, 5 fixed). Manual preview: grid100 (two grids, 1.53) and decimalLine (9.8–9.9, arrow 9.81, inner ticks unlabelled) render right in normal and high contrast; Decimals badge readable. Built-in pane cannot register service workers (pane limit; Playwright offline passes). Stage 2 fixture import covered by tests/storage/exportImport.test.ts, not re-checked by hand in the built app (pane has no file upload). Awaiting user yes/no on deploy — would put live ahead of master.
Checkpoint: user said "Yes, deploy". Deployed 71b0cf0 (branch plan/stage3-decimals-and-percent, NOT merged to master) to math-check-in.netlify.app via netlify deploy --prod --no-build --dir dist (deploy 6b1b500824a752d8694a1191); live index asset matches local build (index-BJEosAR9.js); sw.js, registerSW.js, manifest.webmanifest no-cache. Master at d095a96 — live is ahead of master.
Task 9: BASE 71b0cf0; implementer dispatched (Opus)
Carry to Task 11: typed proportion/ratio-table answers have no operands → additive/inverted typed answers classify unknown; Task 11 adds a proportion branch (e.g. optional ratioOperands on Item).
TEMP (Task 9→10): engine.test ALL_UNITS excludes pct- skills — remove in Task 10.
Task 9: review approved (spec ✅); fix round 1 dispatched for 2 minors (ratio-table realism, exact table answers)
Task 9: minor (deferred → Task 12): ratioTable aria-label must voice the table without the answer (R19); wrong-way unit rate shown as money is a fair concept trap — teacher sample check
Task 9: fix round 1/5 (2 addressed, 0 open — controller-checked diff; commits f353b0f..22536af)
Task 9: complete (commits 71b0cf0..22536af)
Task 10: BASE 22536af; implementer dispatched (Opus)
Ruling S11: spot-checks are not subject to cross-strand gating — they re-verify an already-assumed skill and are queued at sweep time; gating tests exclude spot-check items (as S5) — navigation unchanged — cost: a queued spot-check may run after its prerequisite reopens; harmless (evidence only).
Task 10: knows-everything 185 (bound 220); 20 seeds notYet 11/956 (1.15%), none on one miss; TEMP ALL_UNITS removed.
Carry to Task 11: percent items have no operands → typed-answer percent branch needed. Carry to Task 12: plain percentBar totals have no unit — teacher check.
Task 10: review spec ✅; fix round 1 dispatched (1 Important: whatItMeans 10% "1 out of every 10" correct choice graded wrong; 4 minors)
Task 10: fix round 1/5 (5 addressed, 0 open — controller-checked; commits bdddd88..415f57b)
Task 10: complete (commits 22536af..415f57b)
Task 11: BASE 415f57b; implementer dispatched (Opus)
Ruling S12: Task 10 coverage checks (each of discount/tax/tip/interest; increase and decrease) apply to the non-word templates; word stories are one context each and are covered by the word-problem suite — the coverage intent (every case is asked) still holds per format — cost: none.
Task 11: Item gains optional ratioPctOperands (additive; old items fall back). Knows-everything 185; notYet 9/959 (0.94%).
Task 11: review approved (spec ✅); fix round 1 dispatched for 5 student-facing minors (story choices, unit-rate divisors)
Task 11: fix round 1/5 (5 addressed, 0 open; commits 6ee36f3..55b8bce)
Task 11: minor (deferred): unit-rate items may fill with near-miss unknown choices ($17.99/$18.01) — existing filler pattern; teacher check
Task 11: complete (commits 415f57b..55b8bce)
Task 12: BASE 55b8bce; implementer dispatched (Opus)
Task 12 controller preview (built app, 26c040f): ratio table (rice 2:3, blank 10; blank sr-only "blank") right; Ratios and percent badge 4.80:1; percent bar 50% of 194 no answer shown; calculator on pct-applications, 17 keys all "Calculator …", 100÷3×3=100, 132.25×1.08=142.83.
Task 12: review approved (spec ✅); minors deferred: RatioTable has no accessible name; percent-bar labels small on narrow screens; "$0" vs "$150.00" style; calcShown replaces first "-" only
Task 12: complete (commits 55b8bce..26c040f)
FINAL REVIEW: dispatched over 31c4914..26c040f (Opus)
FINAL REVIEW: Ready to merge: Yes (0 critical, 0 important). Fix wave dispatched: pct-meaning deferred behind waiting entry closure; moneyLabel to decimals.ts; "of a pound"; RatioTable accessible name; blank line.
FINAL FIX WAVE: 39ac184 — knows-everything 181 (was 185); pct-meaning assumed (0 diagnostic Qs, was 4); notYet 8/939 (0.85%); 1743 passed / 2 skipped; typecheck, builds, playwright 9 OK. Leftover controller vite preview (PID 10316, from btpx7vuf7) stopped by controller. Follow-up: Stage 2 fraction/measurement stories still say "three fourths yard/gallon/inch".
FINAL FIX WAVE: scoped re-review dispatched (26c040f..39ac184)
FINAL FIX WAVE: re-review clean (5/5 addressed, no new breakage). Stage 3 complete at 39ac184; awaiting user decision on merge to master and deploy.
MERGE: user said "Merge and deploy" (2026-12-10).
Deploy (2026-12-10): user said "Merge and deploy". Merged plan/stage3-decimals-and-percent into master as 9f9864a (--no-ff). Verified on merged master: vitest 1743 passed / 2 skipped, typecheck, build, build:single, Playwright 9/9. Deployed master 9f9864a to math-check-in.netlify.app (deploy 6b1b79863a29a6717cce6960); live asset index-CXIhCcAQ.js matches local dist; sw.js, registerSW.js, manifest.webmanifest no-cache. Master matches live.
Deploy (2026-12-10): user said "Yes, deploy". Deployed master e01bbff (read-aloud "of a" fix) to math-check-in.netlify.app (deploy 6b1b7b4f924048a3af8b9957); live asset index-Cho0RG-w.js matches local dist; sw.js, registerSW.js, manifest.webmanifest no-cache. Master matches live.
