# SDD ledger — plan: /home/claude/ged-math-diagnostic/docs/superpowers/plans/2026-12-08-stage1-core-and-whole-numbers.md
Spec: docs/superpowers/specs/2026-12-08-ged-math-diagnostic-design.md
Branch: stage1 (repo is new; branch used as isolated workspace)

## Pre-flight scan
| Tasks | Shared file/interface | Finding |
|---|---|---|
| 1↔all | types.ts | OK |
| 2 self | read-numbers "teacher check only" vs "measurable skills ≥3 formats" | Needs marker → Ruling R1 |
| 2↔4,5,6 | SKILLS ids, formats | OK if templates cover each declared format |
| 3↔8,9 | CONFIG, foldEvidence, classify | OK |
| 4↔5,6,7 | ItemTemplate, buildChoices, distractor fns | OK |
| 5↔7 | distractor fns reused by classifyError | OK (export them from distractors.ts) |
| 8↔10 | StudentSettings consumed in 8, defined in 10 | Order conflict → Ruling R2 |
| 9↔12 | zones, ladderSummary, factGrid, applyRecheck | OK |
| 10↔11,12,13 | Profile, Repo | OK |
| 11↔13 | Question component preview prop | OK |
| 11/14 | fonts, Playwright browsers | Ruling R3 |
| each task self | tests vs code | consistent |

Ruling R1: add `teacherCheckOnly?: boolean` to Skill; read-numbers has it, formats []; "measurable" = !teacherCheckOnly — spec §10a — cost: one field.
Ruling R2: StudentSettings type lives in src/domain/types.ts, added in Task 8 (full field list from Task 10); Task 10 imports it — avoids forward reference — cost: none.
Ruling R3: fonts via npm @fontsource/atkinson-hyperlegible and @fontsource/opendyslexic (bundled by Vite, offline). Playwright uses system Chrome: channel 'chrome' / executablePath /usr/bin/google-chrome; do not download browsers — cost: e2e depends on system chrome.

## Tasks
Task 1: complete (commits 4509a2d..3b1eb05, review clean). Parked minors → Task 11: remove Vite demo files (src/app.tsx demo, app.css, assets, public/icons.svg, favicon), set index.html title "Math check-in"; set "strict": true explicitly in tsconfig.app.json. Typecheck command is `npm run typecheck` (tsc -b), not tsc --noEmit.
Ruling R4: read-numbers never a prereq; type-spoken-numbers gets 'symbolic' (written words → type digits) — spec §10a + review focus #3 — cost: none
Task 2: complete (commits 3b1eb05..bd6e30a, review clean)
Ruling R5: type-spoken-numbers also gets format 'word' (amount written in words on a check/receipt → type digits), so without speech it still has 2 formats and can reach mastered — reviewer note on 2-format rule — applied in Task 4.
Ruling R6: SkillEvidence.formats = formats of correct responses only; guess capped 0.5 — teacher's "prove it in ≥2 ways" — cost: none.
Task 3: fix round 1/5 (3 addressed, 0 open; commits be157f9..bb40d4f)
Task 3: complete (commits bd6e30a..bb40d4f, review clean)
Ruling R7 (Task 4 design calls accepted): writtenToSpoken speak doesn't read digits; numberLine = 10 equal steps, marks=[arrow]; spotMistake choice ids line{N}. Task 11 must render accordingly.
Task 4: fix round 1/5 (6 polish addressed; commits 4cb824b..98f2b58)
Task 4: complete (commits bb40d4f..98f2b58, review clean). Deferred minor: two-choice word prompt "the higher/lower" wording; cosmetic dedupe in numberSense.ts.
Task 5: fix round 1/5 (1 important + 4 minor addressed; commits 129d78b..52933f5) — scoped re-review NOT yet run.
PAUSED 2026-12-08: user moving execution to Claude Code on their machine.
