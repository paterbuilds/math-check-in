# Math check-in — current design

What is true now, in one place. The dated specs in `specs/` hold the reasoning; where they disagree with this page, this page is newer.
Ids like 2-R15 point to `decisions.md`. As of 2026-12-11 (Stage 4 branch `plan/stage4-negatives-and-exponents`, built, not yet merged or deployed).

## What it is

An offline math diagnostic for unschooled 18–21-year-old special-ed students preparing for the GED. Each student uses it alone on their own Chromebook, over several short sessions. The teacher reads the profile to see what the student can do and where each strand starts to break. (Parent spec §1–§5.)

## Rules that never bend

- Fully offline after install. No student data leaves the device except a teacher export. No analytics.
- One student per device (U-1208a). Teacher mode behind a 4-digit PIN; the PIN is casual protection, data is not encrypted at rest.
- The student screen never shows right/wrong, timers, percentages, confidence, "not yet" lists or grade levels.
- "I don't know this yet" is strong non-mastery evidence and is never shown as wrong.
- Adult contexts only; prompts of 40 words or fewer; sentence case; no exclamation marks.
- Backups stay `schema: 1`; changes are additive. The Stage 1, Stage 2 and Stage 3 fixtures are never regenerated.
- `nextItem(state, seed)` is pure. One `Repo.commitAnswer` call writes every change an answer causes (1-R24).

## Strands

| Order | Strand | Skills | Status | Spec |
|---|---|---|---|---|
| 1 | Number sense | 6 (read-numbers is a teacher check, 1-R1) | live | parent §7 |
| 2 | Whole-number operations | facts, multi-digit with size ladders, long division, order of operations | live | parent §7 |
| 3 | Fractions | 11 | live | Stage 2 §7.1 |
| 4 | Measurement | 9 | live | Stage 2 §7.2 |
| 5 | Decimals | 7 | live (Stage 3) | Stage 3 §7.1 |
| 6 | Ratios and percent | 9 | live (Stage 3) | Stage 3 §7.2 |
| 7 | Negative numbers | 7 | built (Stage 4), not deployed | Stage 4 §7.1 |
| 8 | Exponents and roots | 5 | built (Stage 4), not deployed | Stage 4 §7.2 |
| — | Geometry, Data and statistics, Algebra | — | no stage assigned | parent §7 |

The staging in parent spec §10b is superseded (U-1209a, U-1210a; Stage 4 scope chosen by the user 2026-12-10, Stage 4 §1). Calculator off for every Stage 4 skill; no size ladders.

## Mastery model

Values live in `src/domain/model/config.ts`.

- Update: Bayesian Knowledge Tracing. Prior 0.30 (+0.25 when assumed), slip 0.08, typed guess 0.02, choice guess 1/n capped at 0.5 (1-R6), evidence half-life 120 days.
- **Mastered:** p ≥ 0.90 AND ≥ 4 questions AND ≥ 2 formats of correct answers. Once mastered, later answers never demote it (1-R16); a failed recheck sets "slipped — review".
- **Not yet:** p ≤ 0.25 AND ≥ 3 questions AND ≥ 2 misses (U-1210c, Stage 3 §9).
- **Not sure yet:** anything else, including a skill that hits the 8-question cap.
- **Assumed, not checked:** below a mastered skill and never asked. Never shown as mastered.
- Size ladders: whole-number multi-digit skills only. Decimals have none (Stage 3 §3, narrowing parent §7.1).
- Fact fluency: per fact, 3 seconds × the student's multiplier (1-R20).

## How the next question is chosen

- Each strand has one or more entry skills, walked in order. Fractions: `frac-equivalent`. Measurement: `time-elapsed`, `money-change`, `units-customary`, `read-scale-gauge`. Decimals: `dec-add-sub`. Ratios and percent: `proportion`, `pct-of-number`. Negative numbers: `neg-add` only (4-T2). Exponents and roots: `exp-evaluate` only (4-T6). Stage 1 entries are in the skill map data.
- Mastered → move up. Not yet → step down to prerequisites. A final sweep picks up skills the walk could not reach.
- **Gating:** a skill is not served until its other-strand prerequisites are resolved (mastered, not yet, capped, or assumed). A prerequisite also counts when its strand is finished (2-R8, 2-R15). A skill also waits for the cross-strand prerequisites of every same-strand skill below it (3-S7). The sweep defers same-strand prerequisites of a gated entry (U-1210e).
- Interleave: switch strand after 4 questions in a row when another strand has open work.
- **Spot-checks** go only to assumed skills: `sub-across-zeros`, `place-value`, `add-multidigit`, `frac-meaning`, `money-count`, `dec-meaning`, `pct-convert`, `neg-meaning` and `exp-meaning` (Stage 3 §7.4, Stage 4 §7.3). A missed spot-check reopens the skill (1-R17).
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
| signed (any Negatives item: number, decimal or money) | the same pads plus a "−" key, shown on every Negatives item, even when the answer is positive; never outside Negatives. "−" pressed again removes the sign; a physical `-` does the same | exact, on BigInt (`signedDec.ts`). Accepts `-5`, `−5`, `−0`, `-$42.50`; refuses `$−5`, `5−`, `−−5`, `+5`. Stored as ASCII `"-5"`, `"-42.50"`; shown with the true minus "−". Items without `signed` grade exactly as before |
| scientific notation | whole-number pad for large numbers; decimal pad with 6 places for small ones (`padPlaces`) | exact value |

Calculator: off everywhere except `pct-applications` and `pct-change` (Stage 3 §7.2).

Powers, roots and absolute values ("3⁴", "10⁻⁴", "√49", "|−8|") are drawn as real superscripts with normal digits in prompts, choices and worked lines, and read in words ("three to the fourth power", "negative five", "five minus negative three").

Choice items (Stage 4): a cue battery (4-T7, 4-T8) checks every Stage 4 choice template at 2, 3 and 4 choices; no single-rule guess (rank, middle, odd one out, cluster, round number, perfect square or cube, the key's sign given the prompt's shape) beats chance by more than 15 points. Where no fair choice set exists the item is typed instead, so many Stage 4 items are typed by design: about 23 templates are always typed (the `ALWAYS_TYPED` list in `tests/domain/items/cueBatteryStage4.test.ts`), every Exponents word item is typed at 4 choices, and ± choice items show the key, its opposite and the concept slip.

## Error types

`fact`, `regrouping`, `placeValue`, `lostTrack`, `concept`, `wholeNumberThinking`, `unitConversion`, `sign`, `unknown`. Stage 3 added none. Stage 4 adds **`sign`** ("Sign error"): only the exact negation of a non-zero answer (−3 − 5 typed 8). A compound slip (wrong sign and a wrong fact) is not `sign`: its own tagged wrong, else `fact`, else `unknown` (4-T4). Every tagged distractor, typed as text, must classify to its own tag.

## Teacher side

Zones: Can do, Learning now (teacher-placed), Ready to start next, Not yet; precedence in 1-R18. Skill detail shows confidence now and at the start, formats, error mix, ladder rungs, fact grid and notes. Start-of-year figures use the per-skill baseline where one exists (U-1209b, 2-R10, 2-R11). Preview mode with question flags (U-1208b). Export and import with an optional password; reminder after 14 days.

## Where the specs are out of date

| Spec text | What holds now |
|---|---|
| All three: "Status: draft for approval" (headers fixed 2026-12-10) | Stages 1–3 are built and live |
| Stage 4 §7.3 entries | one entry per strand: `neg-add` (4-T2), `exp-evaluate` (4-T6) |
| Stage 4 §8.5 "reuses `array` or adds a `tileSquare` kind" | `tileSquare`: a square of tiles or a 3-D stack of blocks, no numbers, aria-label "Square made of tiles" / "Cube made of blocks" |
| Stage 4 plan Task 3 full-text speak snapshot | per-template hash file (4-T1) |
| Parent §10b staging | U-1209a, U-1210a |
| Parent §8.2 "Not yet" rule; `handoff/global-constraints.md` | U-1210c (in force since Part A shipped) |
| Parent §7.1 size ladders for decimal operations | none (Stage 3 §3) |
| Parent §9.1 "Who's using this?" tiles | one student per device (U-1208a) |
| Stage 2 §1 "money gains Decimals as a prerequisite" | reversed (U-1210d) |
| Stage 2 §7.2 elapsed time "two clocks" | one clock (2-R14) |
| Stage 2 §7.3 spot-checks `frac-equivalent`, `money-change` | Stage 3 §7.4 list |
| Stage 2 §8.2 whole box "only for items whose answer may be mixed" | 2-R13 |

## Open questions

- No pilot success criteria are written down.
- No stage or order for the three remaining strands.
- District IT and install policy: still unknown (parent §5).
- `CLAUDE.md` and `.claude/skills/` are not in git.
