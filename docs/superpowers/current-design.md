# Math check-in — current design

What is true now, in one place. The dated specs in `specs/` hold the reasoning; where they disagree with this page, this page is newer.
Ids like 2-R15 point to `decisions.md`. As of 2026-12-10 (Stage 3 branch at `48607b3`).

## What it is

An offline math diagnostic for unschooled 18–21-year-old special-ed students preparing for the GED. Each student uses it alone on their own Chromebook, over several short sessions. The teacher reads the profile to see what the student can do and where each strand starts to break. (Parent spec §1–§5.)

## Rules that never bend

- Fully offline after install. No student data leaves the device except a teacher export. No analytics.
- One student per device (U-1208a). Teacher mode behind a 4-digit PIN; the PIN is casual protection, data is not encrypted at rest.
- The student screen never shows right/wrong, timers, percentages, confidence, "not yet" lists or grade levels.
- "I don't know this yet" is strong non-mastery evidence and is never shown as wrong.
- Adult contexts only; prompts of 40 words or fewer; sentence case; no exclamation marks.
- Backups stay `schema: 1`; changes are additive. The Stage 1 and Stage 2 fixtures are never regenerated.
- `nextItem(state, seed)` is pure. One `Repo.commitAnswer` call writes every change an answer causes (1-R24).

## Strands

| Order | Strand | Skills | Status | Spec |
|---|---|---|---|---|
| 1 | Number sense | 6 (read-numbers is a teacher check, 1-R1) | live | parent §7 |
| 2 | Whole-number operations | facts, multi-digit with size ladders, long division, order of operations | live | parent §7 |
| 3 | Fractions | 11 | live | Stage 2 §7.1 |
| 4 | Measurement | 9 | live | Stage 2 §7.2 |
| 5 | Decimals | 7 | building (Stage 3 Part A) | Stage 3 §7.1 |
| 6 | Ratios and percent | 9 | planned (Stage 3 Part B) | Stage 3 §7.2 |
| — | Negative numbers, Exponents and roots, Geometry, Data and statistics, Algebra | — | no stage assigned (U-1210a) | parent §7 |

The staging in parent spec §10b is superseded twice (U-1209a, U-1210a).

## Mastery model

Values live in `src/domain/model/config.ts`.

- Update: Bayesian Knowledge Tracing. Prior 0.30 (+0.25 when assumed), slip 0.08, typed guess 0.02, choice guess 1/n capped at 0.5 (1-R6), evidence half-life 120 days.
- **Mastered:** p ≥ 0.90 AND ≥ 4 questions AND ≥ 2 formats of correct answers. Once mastered, later answers never demote it (1-R16); a failed recheck sets "slipped — review".
- **Not yet:** p ≤ 0.25 AND ≥ 3 questions AND ≥ 2 misses (U-1210c, Stage 3 §9). Live on master it is still the two-part rule until Stage 3 Part A ships.
- **Not sure yet:** anything else, including a skill that hits the 8-question cap.
- **Assumed, not checked:** below a mastered skill and never asked. Never shown as mastered.
- Size ladders: whole-number multi-digit skills only. Decimals have none (Stage 3 §3, narrowing parent §7.1).
- Fact fluency: per fact, 3 seconds × the student's multiplier (1-R20).

## How the next question is chosen

- Each strand has one or more entry skills, walked in order. Fractions: `frac-equivalent`. Measurement: `time-elapsed`, `money-change`, `units-customary`, `read-scale-gauge`. Decimals: `dec-add-sub`. Ratios and percent: `proportion`, `pct-of-number`. Stage 1 entries are in the skill map data.
- Mastered → move up. Not yet → step down to prerequisites. A final sweep picks up skills the walk could not reach.
- **Gating:** a skill is not served until its other-strand prerequisites are resolved (mastered, not yet, capped, or assumed). A prerequisite also counts when its strand is finished (2-R8, 2-R15). A skill also waits for the cross-strand prerequisites of every same-strand skill below it (3-S7). The sweep defers same-strand prerequisites of a gated entry (U-1210e).
- Interleave: switch strand after 4 questions in a row when another strand has open work.
- **Spot-checks** go only to assumed skills: `sub-across-zeros`, `place-value`, `add-multidigit`, `frac-meaning`, `money-count`, `dec-meaning`, and `pct-convert` once Part B lands (Stage 3 §7.4). A missed spot-check reopens the skill (1-R17).
- Session: 20 minutes or 25 questions, whichever comes first. A pending question survives reloads and app updates unchanged.

## Answers

| Kind | Entry | Grading |
|---|---|---|
| number / digits | whole-number pad | commas, spaces, one `$`, one trailing period ignored; leading zeros count on number-writing items (1-R31) |
| choice | big buttons; 2–4 choices by setting | spot-the-mistake: every worked line is a choice (U-1209c); `frac-compare` has at most 3 (2-R3) |
| fraction | fraction pad; whole box always shown except for improper form (2-R13) | by value; unsimplified is correct with a note, except Simplify and form items (2-R5) |
| money | shared number pad, `$` in front, 2 places | to the cent |
| time | hour and minute boxes; no am/pm | minutes 60–99 accepted and graded wrong (2-R18) |
| decimal / percent | shared number pad, 3 places / `%` after, 2 places | exact value on scaled integers, never floats (Stage 3 §8) |

Calculator: off everywhere except `pct-applications` and `pct-change` (Stage 3 §7.2).

## Error types

`fact`, `regrouping`, `placeValue`, `lostTrack`, `concept`, `wholeNumberThinking`, `unitConversion`, `unknown`. Stage 3 adds no new types (Stage 3 §10). Every tagged distractor, typed as text, must classify to its own tag.

## Teacher side

Zones: Can do, Learning now (teacher-placed), Ready to start next, Not yet; precedence in 1-R18. Skill detail shows confidence now and at the start, formats, error mix, ladder rungs, fact grid and notes. Start-of-year figures use the per-skill baseline where one exists (U-1209b, 2-R10, 2-R11). Preview mode with question flags (U-1208b). Export and import with an optional password; reminder after 14 days.

## Where the specs are out of date

| Spec text | What holds now |
|---|---|
| All three: "Status: draft for approval" (headers fixed 2026-12-10) | Stages 1–2 are built and live; Stage 3 is in progress |
| Parent §10b staging | U-1209a, U-1210a |
| Parent §8.2 "Not yet" rule; `handoff/global-constraints.md` | U-1210c (once Part A ships) |
| Parent §7.1 size ladders for decimal operations | none (Stage 3 §3) |
| Parent §9.1 "Who's using this?" tiles | one student per device (U-1208a) |
| Stage 2 §1 "money gains Decimals as a prerequisite" | reversed (U-1210d) |
| Stage 2 §7.2 elapsed time "two clocks" | one clock (2-R14) |
| Stage 2 §7.3 spot-checks `frac-equivalent`, `money-change` | Stage 3 §7.4 list |
| Stage 2 §8.2 whole box "only for items whose answer may be mixed" | 2-R13 |

## Open questions

- No pilot success criteria are written down.
- No stage or order for the five remaining strands.
- District IT and install policy: still unknown (parent §5).
- `CLAUDE.md` and `.claude/skills/` are not in git.
