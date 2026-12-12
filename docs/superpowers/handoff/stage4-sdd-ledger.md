# SDD ledger — plan: docs/superpowers/plans/2026-12-10-stage4-negatives-and-exponents.md
Spec: docs/superpowers/specs/2026-12-10-stage4-negatives-and-exponents-design.md (+ current-design.md, Stage 3/2/parent designs, decisions.md)
Branch: plan/stage4-negatives-and-exponents (worktree .superpowers/worktrees/stage4-plan). Plan base: bf18d7a (src identical to master 6b44bc0). Baseline: vitest 2042 passed / 2 skipped; typecheck clean.
Models (by fit, user memory): Opus implementers for Tasks 2, 3, 5, 6, 7, 8, 9, 10, 11 and the final review; Sonnet implementers for Tasks 1, 4. Reviewers: Opus for Tasks 2, 3, 6, 7; Sonnet otherwise.
User approved design + plan and said "start build" (2026-12-10). Never push/merge/deploy without the user's yes. Checkpoint after Task 7: ask about deploy.

## Pre-flight scan
| Tasks | Shared file/interface | Finding |
|---|---|---|
| 1 self | fixture generator vs unchanged src | OK: base src = master 6b44bc0 |
| 1↔2 | stage3-backup.json consumed by import tests | OK |
| 2 self | "normalizeNumber/parseMoney/parseDecimal not changed" vs "unsigned isCorrect same as master for '-5'" | OK, consistent |
| 2↔3 | SDec / sLabel used by speak and MathText | OK |
| 2↔5,6,9,10 | signedOperands, expOperands, sign ErrorType | OK |
| 2↔7,11 | thermometer / tileSquare VisualSpec rendered later | OK: Visual renders nothing until 7/11 (no deploy between) |
| 3 self | "no Stage 4 speak text contains −, ^, √, |…" — no Stage 4 templates exist at Task 3 | Ruling P1 |
| 3 self | snapshot generator must run before speakMath edits in the same task | OK (stated) |
| 3↔7,11 | tests/ui/student.test.tsx touched by 3, 7, 9, 11 | OK: sequential |
| 4↔5 | TEMP ALL_UNITS filter added in 4, removed in 5 | OK |
| 5↔6 | tagged builders consumed by classifier | OK |
| 5,9 | knows-everything ≤ 220 bound may be raised | OK (plan rule) |
| 7↔9 | NumberPad signed prop (7) and maxPlaces 6 (9) | OK |
| 8↔9 | sci-notation TEMP + skipped gating test | OK |
| 8 self | exp-order-of-ops reuses orderOfOps helpers by extending token type | OK; must keep order-of-ops output identical (Task 3 speak snapshot + determinism tests guard it) |
| 1, 11 | ledger path: plan says workspace + docs/superpowers/handoff/stage4-sdd-ledger.md | Ruling P2 |

Ruling P1: the "no symbol in speak" property is added in Task 3 as a helper and asserted over Stage 4 templates in Tasks 5, 6, 8, 9 and 10 (each template task extends it) — a Task 3 assertion over zero templates would be vacuous — cost: none.
Ruling P2: the live ledger is this workspace file (3-P1); it is copied to docs/superpowers/handoff/stage4-sdd-ledger.md and committed at Task 11, as Stage 3's was — cost: none.

## Tasks
Task 1: BASE bf18d7a; implementer dispatched (Sonnet)

Task 1 measurements (knows-everything, 5% slips, run seed 7, student seeds 1-20; base bf18d7a = Stage 3 src):
- seed-2 run 181 questions; 47 tested units; 0 notYet. 20 seeds: mean 181.50, max 200 (seed 7), min 175; notYet 0-1 per run (9/20 runs have one); notYet on one miss 0.
- Fixture seed 2: mastered dec-add-sub, pct-meaning; notYet pct-of-number, pct-convert, dec-multiply, dec-round, dec-compare; typed decimal + percent responses; skillBaselineAt; pending item.
Task 1: implementer DONE (491dd44); review dispatched (Sonnet)
Task 1: minor (deferred): generator comment line 33 says "Stage 2 code" (should be Stage 3); pre-existing template typo "8 boxs" in a Stage 1-3 prompt (follow-up, not this stage's code)
Task 1: complete (commits bf18d7a..491dd44, review clean)
Task 2: BASE 491dd44; implementer dispatched (Opus)
Task 2: implementer DONE_WITH_CONCERNS (e446fee). Concerns informational: profile.test errorMix gains sign: 0 (as unitConversion did); exportImport needed no change. Implementer rulings (to review): "-$5" accepted on signed number items; a sign after the first char refused; signed decimal parser takes no percent; answerText minus from value sign; sNeg does not normalise.
Carry to Task 4: Stage 2 import test allows extra units only from decimals/ratiosPercent — widen to negatives/exponents when NEGATIVE_SKILLS land.
Task 2: review dispatched (Opus)
Task 2: minor (deferred): signedVerdict ignores percent (signed items never percent — comment/assert); sMul may exceed 6 places (≤ 4 in Stage 4 ranges); no test for zero money answer with negative flag; "-$5" on signed number untested; "-$ 42.50" accepted by consequence
Task 2: complete (commits 491dd44..e446fee, review clean)
Task 3: BASE e446fee; implementer dispatched (Opus)
Task 3: implementer DONE_WITH_CONCERNS (b31cdc1). Implementer rulings T3-a (snapshot keys templateId:seed, Stage 1-3 strands only), T3-b (sign = "negative" unless after a number-ender), T3-c (sr-only spoken text + aria-hidden drawing, MathText's existing pattern), T3-d (choices/worked lines use MathText fractions={false}), T3-e (⁰ "to the zero power"; °F/°C "degrees Fahrenheit/Celsius").
Carry to Tasks 5-10: Stage 4 speak text must come from speakMath, never speakText (speakText reads every "−" as "minus"; expectSpeakClean cannot catch it) — esp. Task 8 exp-order-of-ops. writtenToSpoken choice labels are spoken raw (Stage 1-3 only; don't use for Stage 4 symbols).
Controller concern: speak snapshot fixture is 13.4 MB — too heavy for the repo; address in Task 3 fix round regardless of review.
Task 3: review dispatched (Opus)
Task 3: review spec ❌ — Important: "5 − (−3)" read "five minus open parenthesis negative three close parenthesis" (test asserts it); must be "five minus negative three", keep (−2)² vs −2² distinct.
Task 3: minor (deferred): ASCII "-" between digits reads "minus" (ranges must use "to"/en dash — comment the SIGN regex); leading sign before "(", "|" or a letter reads "minus"; nested bars unsupported; SUPERSCRIPT_RUN exported /g regex; expectSpeakClean misses leftover "°" and sign-as-minus; snapshot covers choice count 4 only; snapshot failure prints first 5 diffs only; writtenToSpoken choice labels spoken raw
Ruling T1: speak-stage3.json is replaced by a per-template hash file (tests/fixtures/speak-stage3.hashes.json: templateId → SHA-256 of its 200 seeds' speak joined by "\n"), converted from the existing pre-change JSON so it still reflects master output; the test names every changed template; the full-text file is not committed — plan Task 3 said "{ [templateIndex-seed]: speak }", but 13.4 MB of fixture is too heavy for a repo whose fixtures are never regenerated — cost if wrong: a failure shows which template changed, not the exact text (regenerate locally to diff).
Task 3: fix round 1 dispatched (Important #1 + Ruling T1)
Task 3: fix round 1/5 (2 addressed, 0 open — "5 − (−3)" reading; Ruling T1 hash snapshot 36 KB; commits b31cdc1..0e7e34d)
Task 3: minor (deferred): "2 (−3)" with a space reads "two minus three"; "f(−3)" loses parens — templates must write × between a number and a parenthesised negative
Carry to Tasks 5,6,8-10: always write "×" before "(−n)"; never juxtapose.
Task 3: complete (commits e446fee..0e7e34d, review clean after fix round 1)
Task 4: BASE 0e7e34d; implementer dispatched (Sonnet)
Task 4: implementer stopped by 5-hour usage limit (nothing saved); resumed after reset.
Task 4: implementer DONE (d4c0b05). Colour #3CB4C8. Carry to Task 5: remove TEMP ALL_UNITS filter (engine.test) and un-skip neg-dec-add-sub gating test, both labelled "TEMP (Stage 4 Task 4→5)".
Task 4: review dispatched (Sonnet)
Task 4: minor (deferred): skillmap test excludes 'exponents' before it has skills (harmless)
Task 4: complete (commits 0e7e34d..d4c0b05, review clean)
Task 5: BASE d4c0b05; implementer dispatched (Opus)
Task 5: implementer DONE_WITH_CONCERNS (bb94006). TEMPs removed; gating test live.
Task 5 measurements: knows-everything seed-2 run 208 (Stage 3: 181), 1 notYet (neg-compare, 2 slips). 20 seeds: mean 208.75, max 225, min 193; notYet 1.5% of tested units, none on one miss. Bound ≤ 220 → ≤ 245 (max 225 + 20, plan rule). One-entry check: with neg-meaning known, neg-compare / abs-value / neg-mul-div first asked at Q73–92 / 89–111 / 105–137.
Ruling T2: Negatives keeps the single entry ['neg-add'] — neg-compare, abs-value and neg-mul-div go unasked only when neg-meaning (their prerequisite) is itself not yet, which is the parent design's step-down behaviour (they sit in Not yet with an unmet prerequisite); with neg-meaning solid all three are reached — spec §7.3 intent met — cost if wrong: a student weak on neg-meaning gets no direct evidence on sign rules for ×/÷.
Ruling T3: knows-everything test student seed moves 2 → 11 (seed 2 now has a legitimate 2-miss notYet on neg-compare; 2-slip notYet is by design, Stage 3 §12) — cost: none; note seeds 4,6,8,9,17,18 break other engine tests' assertions (pre-existing fragility of fixed-seed tests; final review to look).
Task 5: review dispatched (Opus)
Task 5: minor (deferred → Task 7): neg-compare visual prompt lists the arrow values (student never reads the line; weakens visual-format evidence); neg-meaning visual answers always negative, thermometer to −60°C unrealistic
Task 5: minor (deferred → Task 6): `fact` tag on +/− "size + 1" wrongs doesn't match spec §10 (times-table fact) — Task 6 classifier to settle
Task 5: minor (deferred): 2-choice neg-compare never negative-vs-positive; isNeg defined 3×, spotPrompt duplicates decimalOps; digitsCompare unused by templates; speak "Line three. eighty-five…" lower-case; test looseness (choices ≤ n, lines[0] /−/, ÷ skipped in property); builder tests not RED-first
Task 5: complete (commits d4c0b05..bb94006, review clean)
Task 6: BASE bb94006; implementer dispatched (Opus)
Task 6: implementer DONE (41802ab). Measurements: seed-11 run 206; 20 seeds mean 209.05, max 225 (≤ 245 holds).
Ruling T4: compound slip (−7 × 8 typed 54) classifies `fact`, per spec §10 ("else fact when its size is a one-off fact slip"); plan Task 6 rule 4's "same sign as the answer" wording loses to the spec — cost if wrong: a wrong-sign + wrong-fact answer shows as a fact error rather than unknown.
Task 6: Task 5 carried minor settled — +/− "size off by one" distractor dropped; carrySlip (regrouping) added instead.
Task 6: review dispatched (Opus)
Task 6: minor (deferred → checkpoint sample review): neg-mul-div word stories tell the student the sign ("Use a negative number for a drop") and are one story shape with three nouns — word format never tests a sign rule
Task 6: minor (deferred): dead branch classify.ts:145; isNeg copies (negativeWords.ts:390, classify.ts:72 isNegS); decimal size logic duplicates sizeWork; accounts story mostly overdrawn; garage level −9; typed 0 on meaning/abs items → unknown not concept; factSlip neighbour 3×8→18 big jump
Task 6: complete (commits bb94006..41802ab, review clean)
Task 7: BASE 41802ab; implementer dispatched (Opus)
Task 7: implementer DONE (02559a6). Engine counts unchanged (seed 11: 206; 20 seeds mean 209.05, max 225). Concerns: neg-compare visual still answerable from choices alone (A/B/C arrow labels would need a new picture field); "−" key alone on a 5th pad row; screen reader may say "negative" and "minus" on the whole-number box.
Task 7: review dispatched (Opus)
Task 7: review spec ✅; Important: step-1 thermometers render ~805 px tall (viewBox 260×1006) — taller than a Chromebook viewport
Task 7: minor (deferred): whole-number box label "Your answer negative" + value "−5" may double-read; neg-compare visual answerable from choices (needs A/B/C arrow labels — checkpoint/teacher); caret jumps to end on signed input; "− 5" with leading space untested, "+" silently dropped; "−" key alone on 5th row (checkpoint visual check)
Task 7: fix round 1 dispatched (thermometer height)
Task 7: fix round 1/5 (1 addressed, 0 open — thermometer ≤ 40 ticks, ≤ ~453 px; commits 02559a6..e18be76)
Task 7: complete (commits 41802ab..e18be76, review clean after fix round 1)
CHECKPOINT (Negatives) started.
CHECKPOINT sample review: d4a9a92 (735 items, mul-div stories rewritten, 5 deferred minors + 3 own fixed). neg-compare visual left for teacher preview. Engine (its method): seed 11 206; 20 seeds mean 206.95 max 213. Reports 2 engine tests time out at default 5s on this machine (also at e18be76).
CHECKPOINT fix review (e18be76..d4a9a92): Approved; Important: cancelled-fees prompt "when the fees are taken away" can be read as money deducted → tagged sign distractor; reword + test no "taken away". Queue after the timeout fix.
CHECKPOINT minor (deferred): howMany (−÷−) shapes solvable without sign rule; howMany n ≥ 3; monthly fee k ≥ 5; trickySet maxNeg floor 2 undocumented. Note: reviewer's npx vite-node fetched vite-node@6.0.0 into the npm cache (no repo change).
CHECKPOINT fixes: 7114f6b (explicit timeouts), f645fef (cancelled-fees wording; howMany n≥3; fee k≥5)
CHECKPOINT verification: vitest 2350 passed/4 skipped; typecheck clean; build + build:single OK; playwright 10/10 (dev + built + single-file). Teacher preview in built app: thermometer, − key (−25 entry), neg-compare number line with 0 label checked by eye. Awaiting user decision on deploying Negatives.
User chose not to deploy Negatives; continue to Part B (2026-12-11). Session handed off to a new chat.
Task 8: BASE f645fef; implementer dispatched (Opus)
Task 8: implementer DONE_WITH_CONCERNS (99f96c2). Engine 20 seeds: mean 221.5, max 230, min 205 (bound ≤ 245 holds). Real not-yets: exp-evaluate on seeds 2, 15 (two slips each).
Ruling T5: knows-everything fixed seed 11 → 17 (seed 11 now has a legitimate spot-check slip and asks exp-meaning/dec-meaning in diagnosis; seed 17 breaks no premise). Same basis as T3.
Task 8 concerns: builders in new exponentCommon.ts (classifier import, like negativeCommon); squares add b(b+1) wrong tagged fact (not in plan list); brackets read "open parenthesis…" as in existing order-of-ops; sqrt.visual picture shows the side (countable); Task 11 draws tileSquare (squares 3–10, cubes 2–5); Task 9 removes both TEMPs in engine.test.ts.
Task 8: review dispatched (Opus)
Task 8: review spec mostly ✅; Important: (1) middle-value giveaway — ±1 padding flanks the key (exp-order-of-ops n=4 100%, sqrt.visual 88%, sqrt.symbolic 39%, exp-meaning reverse e±1); (2) √400 → 200 tag flips concept/placeValue by seed; √100 → 100 tagged placeValue (copied number)
Task 8: fix round 1 dispatched (giveaway, tag collision + cheap minors)
Task 8: fix round 1/5 (2 Important + 4 minors addressed, 0 open; commits 99f96c2..1b7838b)
Task 8: minor (deferred): adjacent-pair 50/50 pattern (key in the only close pair; same level as Stage 1 mul-facts.visual baseline); sqrt keys lean smallest; flanked-test threshold 10% vs measured 0%; exp-meaning shows 3 choices at n=4 ~39% (R3)
Task 8 → Task 10 classifier: √n typed as n → concept; b(b+1) on squares ≤ 12² (not 10²) → fact
Task 8: complete (commits f645fef..1b7838b, review clean after fix round 1)
Task 9: BASE 1b7838b; implementer dispatched (Opus)
Task 9: implementer DONE_WITH_CONCERNS (8f40465). Engine seed 17: 221 → 230; 20 seeds mean 223.25, max 233, min 209 (≤ 245 holds). Task 8 TEMPs removed. Giveaway: never flanked by 10^(e±1); key largest exp 31%, smallest 21% at n=4; stable tags.
Ruling T6: Exponents keeps the single entry ['exp-evaluate'] (spec §7.2 strand entry; same basis as T2). If exp-evaluate is not yet, its dependants stay untested.
Task 9 concerns: extra spot-the-mistake template for sci-notation (so it has 2 formats before Task 10); places+|exp| ≤ 6 applied to small numbers only; compare item always 2 choices; built Playwright specs not run (another session's vite preview, PID 9408, holds the preview lock — not ours, not stopped).
Task 9: review dispatched (Opus)
Task 9: review spec ✅ (places+|exp| ≤ 6 small-only is the spec's intent; spot template allowed by §7.2; 2-choice compare OK under R3); Important: toScientific key is the unrepeated exponent ({e, e+s, e+s, −e}) — sign heuristic finds key 500/500 at n=4
Task 9: fix round 1 dispatched (odd-one-out exponent + cheap minors)
Task 9: fix rounds 1–2 committed (b053d16, cc4ab2e): no repeated exponent, no flank (incl. unnormalised), middle guess 24.1%, signOdd 31.4%, signPair 44.7% at n=4. Double-slip sign flip kept (pure −e would make sign-rule guessing 67%). Re-review dispatched.
Task 9: re-review — odd-one-out ADDRESSED; minors addressed; NEW Important: small-number "agree" compare items tag the wrong pick 'unknown' (should be concept: reading 10⁻² as more than 10⁻¹) — 72/500 items. Fix round 3 dispatched.
Task 9: minor (deferred): toScientific run-end rule 50% at n=4 with no knowledge (Task 8 adjacent-pair precedent level); with sign+normalisation knowledge two cues reach 75%; edge exponents always put the key at the same end.
Task 9 → Task 10 classifier: double-slip sign flip −(e+s) and moved-by-2/3 choices need rules or exclusion from the "each tag classifies to itself" property.
Task 9: fix round 3 (16567b9) — exactly the reviewer's one-line fix (trap || !large → concept) + test expectation; verified by controller from the diff.
Task 9: complete (commits 1b7838b..16567b9, review clean after fix rounds 1–3)
Task 10: BASE 16567b9; implementer dispatched (Opus)
Task 10: implementer DONE_WITH_CONCERNS (255ea96). Suite 2499/4; engine seed 17: 230; 20 seeds mean 224.25, max 233. Classifier property 0 mismatches incl. toScientific.
Task 10 concerns (for review): new optional expOperands.expr; new concept rule a² ± b² → (a ± b)²; rankedChoices adds unknown near misses (≤ 89% of room items at n=4); all-large sci stories key largest exp ~40% at n=4; switch-panel and sun stories typed only; sun/tiny-size stories use fixed real data (small pools).
Task 10: review dispatched (Opus)
Task 10: review spec ✅ (keys, real data, expr field additive, classifier order, property test real); Important: (1) key-anchored near-miss cluster always holds the key (OoO stories 40–43% vs 25%; 29–36% of n=3 items have no tagged wrong); (2) keypad key is the only round number (77%/74% trailing-zero guess)
Task 10: fix round 1 dispatched (+ minors 4–7)
Parent-session request (2026-12-11): final review must also measure the near-miss cluster / middle-pick / odd-one-out guess rates across seeds on the Negatives templates (negativeCommon ±1 unknown near misses), and fix if found.
Task 10: fix round 1 committed (0d14664): fills spread from story wrongs; cluster cue 12–39%; tagged wrongs ≥ 1.52 at n=3; keypad typed only; minors 4–7 fixed. Concerns: root key smallest 45% at n=3 (at bound); lot cluster 34% at n=4. Re-review dispatched.
Task 10: re-review — Important 2 + minors 4–7 ADDRESSED; Important 1 partly: cluster cue gone but NEW: root key smaller 96% at n=2 / middle 52% at n=3; patio/rugs key isolated 45–52%; room key only perfect square (79–94%). Debatable: omitted-term story slips tagged concept (lostTrack fits better).
Ruling T7: Stage 4 choice items are guarded by one generic cue battery (rank position, middle, isolation, cluster, trailing zeros, perfect square, odd exponent) at n = 2, 3, 4; every single-rule guess ≤ chance + 15 points. Fix round 2 dispatched with it.
Task 10: fix round 2 committed (d223c67): cue battery tests/helpers/cueBattery.ts over all Exponents word templates + Task 9 sci choice templates; worst rule 39–52% n=2, 37–48% n=3. Story choices only from honest slips; items typed where the key can't take every rank (room, sqrt stories, sci at n=4, ~all stories at n=4). omitted term/multiplier → lostTrack. Engine seed 17: 228; mean 223.95; max 233.
Task 10 concern: Task 8 symbolic/visual choice templates FAIL the battery (sqrt.symbolic key smallest 81% at n=2; exp-order-of-ops.symbolic rank 2/3 69%) — to be fixed in a separate T7 sweep (with Negatives, per the parent session's request).
Task 10: re-review round 2 — (a)(b)(c) ADDRESSED; battery real; format mix valid (typed word items still format 'word'). NEW Important: crate key the only perfect cube 100% at n=2,3. T7 amended: battery adds a perfect-cube rule. Fix round 3 dispatched.
Task 10 note: at n=4 every Exponents word story is typed (no fair choice set) — acceptable, logged for the user.
Task 10: fix round 3 (42d952d) — crate typed; battery gains perfect cube + perfect power rules; verified by controller from the diff (exactly the reviewer's fix).
Task 10: complete (commits 16567b9..42d952d, review clean after fix rounds 1–3). Note for user: exp-evaluate and sqrt word items are always typed; at n=4 every Exponents word item is typed.
T7 sweep: BASE 42d952d; dispatched (Opus) — battery over Task 8 symbolic/visual Exponents choice templates and all Negatives choice templates; fix generators.
T7 sweep: DONE_WITH_CONCERNS (2d11a00). Battery passes for every Stage 4 choice template at n=2,3,4. Engine seed 17: 228; mean 224.7, max 232, min 209.
T7 sweep concerns: neg ± choice items now show only key and its opposite (2 choices); sign/size fairness holds across items (mirror pairs), not within an item; neg-compare exempt from order rules (ORDER_IS_THE_SKILL); many items typed (√n, most exp-evaluate, |x|, "k less than 0", overdraft/bill stories, most exp-meaning tiles), many show fewer than n choices; tests loosened: 2..n choices, errors-test floor 3000 → 1500, some tag checks moved to typed answers.
T7 sweep: review dispatched (Opus)
T7 sweep review: battery + fairPick sound; Stage 1–3 unchanged; formats kept. Important: (1) sign-only ± pairs answerable from prompt wording 76–100% (temperature colder/warmer 100%, bank 93%, neg-subtract.symbolic 82% — negatives.ts:61 forbids positive a − b); (2) exp-meaning.visual typed fallback = count the tiles (72–90% of items).
Ruling T8: the battery gains a prompt-conditioned rule (the key's sign given the prompt shape); ± choice items use {±key, ±concept} at 4 or 2 choices where the shape mixes sums and differences; shapes whose sign is fixed by the wording are typed or sign-balanced within the shape.
T7 sweep: fix round 1 dispatched
T7 sweep fix round 1 (6efd8ce): sign-by-shape rule in battery (was 74–100% on 10 templates, now within bound); ± sets {±key, ±concept}; fixed-sign shapes typed (neg-meaning, neg-subtract word); a − b may be positive; tile typed item now '7² = 7 × ?'. Engine seed 17: 228; mean 223.8; max 231. Re-review dispatched.
T7 sweep re-review: Important 1 (wording) RESOLVED; Important 2 partly — '7² = 7 × ?' is a weak but real probe, typed 2 classifies 'unknown' (should be concept); minors FIXED. NEW Important: positiveOk makes 21% of neg-subtract.symbolic and 9% of neg-dec-add-sub.symbolic all positive (breaks global constraint + spec §7.1), test negatives.test.ts:193 weakened. Fix round 2 dispatched.
T7 sweep fix round 2 (42cc5d7): positiveOk removed, test reverted; tile missing-factor slips: exponent and b×e → concept, power value → lostTrack. Verified by controller from the diff.
T7 sweep: complete (commits 42d952d..42cc5d7). Notes for user: many Stage 4 items are typed by design (ALWAYS_TYPED list in cueBatteryStage4.test.ts); ± choice items show {±key, ±concept}; neg-subtract.symbolic rank-2-of-4 39.2% on 1000 seeds (33.5% on 5000).
Task 11: BASE 42cc5d7; implementer dispatched (Opus)
Task 11: implementer DONE_WITH_CONCERNS (4655e7a). vitest 2529/4; dev e2e 8/8. Concerns: built e2e not run (vite preview lock PID 9408, another session); Done button below the fold at 650 px (pad height); cube 38% face no HC override; P2 ledger copy left to controller. Review dispatched.
Lock holder PID 9408 was the controller's own leftover vite preview (port 4174) from the Negatives checkpoint; stopped.
Task 11: review Approved (no Critical/Important). Minor (deferred → final review): unit height test can't fail (viewBox-only; e2e is the real bound); comment px wrong (15rem = 300 px at 20 px root); Review Focus #5 is a markup guard only; decisions.md 4-T7 adds amended text without provenance; no HC stroke bump on thin cube cells.
User note: Done button below the fold at 650 px — mostly pre-existing (4-row pad + pictures); the "−" key adds a 5th row (~90 px, ~126 px at xl) on Negatives items.
Task 11: complete (commits 42cc5d7..4655e7a). Exponents sample review running.
Exponents sample review: 5538a2e (~725 items, 25 templates; 3 fixes: sci aria reading 'ten to the third power', room sizes, OoO story answers ≥ a tenth of key). Its review is folded into the final whole-branch review.
FULL VERIFICATION at 5538a2e: vitest 2532 passed/4 skipped; typecheck clean; build + build:single OK; playwright 12/12 (dev + built + single-file + teacher). Teacher preview (built app): cube picture, superscripts, sci typed story on pad checked by eye. Preview server stopped (incl. node child).
FINAL REVIEW (bf18d7a..5538a2e): With fixes. No Critical. Important: I1 neg-mul-div choice sets lack the opposite sign 83–89% (always-positive student masters it 3–6/20 runs) + howMany −÷− solvable without sign rule; I2 exp-meaning.visual typed "7² = 7 × ?" answer printed in prompt (copying → Mastered 15/20 at n=2); I3 P2 ledger copy missing. Minor: M1 island n=3 "farthest" 51% > 48.3% (near() ≤ 100 blind under ~1000); M2 fixed-seed engine tests brittle (recommend slip = 0 premise tests before Stage 5); M3 old app rejects Stage 4 backup with misleading message (no data loss); M4 n=2 knows-everything max 244 near 245; M5 fewer choices than setting; M6 Done below fold.
Ruling T9 (user decision needed, not changed): typed-item guess rate 0.02 lets sign-only guessing count as strong evidence on signed typed items — mastery-model change is out of scope; surfaced to the user.
FINAL fix wave dispatched (I1 template part, I2, M1, decisions.md 4-T7 provenance). I3 by controller at the end.
FINAL fix wave (171ff57): I1 every ×÷ set holds −key, key negative 51%, always-positive Mastered 1/20 (n=4), 4/20 (n=2, via typed — T9); neg-mul-div stories typed. I2 copy-the-base 51%, Mastered 1/20. M1 island 46.8% → 9.7%. decisions.md 4-T7 amended, 4-T9 open, 4-T10..12. Engine seed 17: 228; mean 223.15; max 231. Scoped re-review dispatched.
FINAL re-review (5538a2e..171ff57): I1 template part RESOLVED (0/783 ×÷ sets miss −key; neg-mul-div Mastered 20/20 for knows-everything, 2+ formats); I2 RESOLVED (no single rule > ~50% on typed tile items; residual is T9); M1 RESOLVED for island; NEW N1: patio n=3 "in the tightest pair" 49.9% vs 48.3% bound (the hard "farthest" filter makes the key almost never the outlier).
Ruling T10: × and ÷ choice items are sign-balanced as T8 within each prompt shape; every set holds −key ({key, −key}, or {±key, ±f} at 4 choices, f a times-table slip); fixed-sign shapes typed, so every neg-mul-div story is typed. (Final review I1.)
Ruling T11: the typed exp-meaning tile item asks the missing factor or "How many 7s are multiplied together to make 7²?", half and half, never base = exponent; tags: missing factor — exponent and b×e concept, value lostTrack; how many — 1 concept, base and value lostTrack. (Final review I2.)
Ruling T12: the battery, fairChoices and singlesOut add "farthest from the others" (largest gap to nearest neighbour, 3+ choices). (Final review M1.)
Ruling T13: N1 parked — exp-order-of-ops.story.patio at 3 choices leaves "drop the outlier" at 49.9% vs the 48.3% bound (1.6 points, one story, one setting). No second fix wave per the process; reported to the user as a one-line follow-up (type patio at 3 choices, or add "not the farthest" to the battery). Cost if wrong: on that one story at 3 choices a guessing student is right about half the time instead of a third.
P2: ledger copied to docs/superpowers/handoff/stage4-sdd-ledger.md at the end of Stage 4 (2026-12-11).
MERGE (2026-12-11): user said "Merge, don't deploy". Merged plan/stage4-negatives-and-exponents into master as cdb620f (--no-ff); merged tree identical to the branch tip 9892b94. Verified on merged master: vitest 2534 passed / 4 skipped, typecheck clean (builds and Playwright 12/12 passed at 9892b94, same tree). NOT deployed: live site still runs Stage 3 (master is ahead of live).

DEPLOY (2026-12-11): user said "Yes, publish it". Deployed master b5bb0ae (Stage 4 merged; branch plan/stage4-negatives-and-exponents already merged) to https://math-check-in.netlify.app, deploy 6b1ce054d30c24ae7ad36f58. Checkpoint on master before deploy: vitest 2534 passed / 4 skipped; typecheck clean; build + build:single OK; playwright 12/12. Teacher preview in the built app (vite preview) checked by eye: neg-meaning story with the − key, thermometer visual, exp-meaning tile cube. Live index.html references assets/index-CCjn1wNB.js, same as local dist. no-cache confirmed on sw.js, registerSW.js, manifest.webmanifest. Live matches master.
