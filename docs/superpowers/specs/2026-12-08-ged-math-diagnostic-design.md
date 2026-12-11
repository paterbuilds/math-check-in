# GED Math Diagnostic — Design

Date: 2026-12-08
Status: built
Superseded parts: see docs/superpowers/current-design.md

## 1. Intent and why

A special education teacher works with students aged 18–21 who were unschooled their whole lives and are now preparing for the GED. These students have uneven, unpredictable gaps. Some can do GED-level work in one area and are unsure how to write certain numbers in another.

At the start of the school year the teacher needs to know, for each student:
- what level they're at overall,
- what they already know,
- **exactly where** in each skill area they start to struggle.

During the year the teacher opens a student's profile to see what the diagnostic found, what they're working on now, what's too advanced, and the teacher's own notes.

The teacher's own observations about these students, which the design has to capture:
- some aren't confident writing certain numbers;
- they do too much math in their head instead of writing steps;
- they don't know basics like times tables well enough (knowing a fact is not the same as being fluent);
- they get overwhelmed by the same method at a bigger size (e.g., fine at 2-digit × 2-digit, falls apart at 5-digit × 4-digit).

And one principle the teacher stated directly: **don't decide too fast that a student knows a concept.** Ask it in different ways, several times, and keep a statistical confidence score instead of a yes/no.

## 2. Goals

1. A diagnostic students can complete **on their own** on a Chromebook, over several short sessions.
2. **Math only** (GED Mathematical Reasoning), from the very bottom (reading and writing numbers) up to GED level.
3. A per-skill **mastery estimate with confidence**, built from several questions in several formats.
4. Pinpoint **where struggles start** by following prerequisite links down to solid ground.
5. Capture **how** a student fails, not just whether: fact fluency, problem-size breakdown, error type.
6. A teacher **profile** per student with three zones (Can do / Learning now / Not yet), notes, and history.
7. **Per-student accessibility settings.**
8. A **student progress view** that motivates without exposing gaps.

## 3. Non-goals (for this version)

- RLA, Science, and Social Studies. (Math only; the architecture should allow adding subjects later, but nothing is built for them.)
- Teaching content, lessons, or practice mode. This is diagnosis and tracking. (Rechecks are short diagnostics, not lessons.)
- Logins, accounts, servers, syncing between devices.
- Predicting an official GED score. The overall "level" is the program's own scale, not a GED score claim.
- Multi-teacher sharing, beyond exporting a file.

## 4. Anti-goals (failure even if it "works")

- **Overclaiming mastery.** Marking a skill mastered from one or two right answers, or from a lucky guess.
- **Making the student feel tested or failing.** Any red X, "wrong!", visible timer, score, percentage, grade level, or list of what they can't do on the student's screen.
- **Childish content.** These are 18–21-year-olds. A 3rd-grade skill must still be asked in an adult context (money, jobs, shopping, bills, cooking, transportation). No cartoon mascots or "great job, buddy!" tone.
- **Student data leaving the device.** No network calls with student data. No analytics.
- **Clutter for the student.** One question at a time, large, calm.
- **Students reaching teacher-only data** (notes, confidence scores, Not yet lists) on a shared Chromebook.

## 5. Constraints

- Must run on a **Chromebook** in Chrome. Must also work on any desktop Chrome.
- Must work **fully offline** after first install.
- The Chromebook may be **school-managed**; installing may be blocked by district IT (unknown). A fallback is required (§9.3).
- Each student has their own Chromebook; each device holds one student profile.
- Data is special education student data: treat it as sensitive. It stays on the device except when the teacher exports it.
- Students may have limited reading ability, attention, fine-motor control, or anxiety around testing.

## 6. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Installable offline web app (PWA)**: TypeScript, hosted free on Netlify, installed once, runs offline, data in browser storage (IndexedDB), export/import file for backup | App-like, auto-updates, private. School-managed Chromebooks may block install or the site; data lives on one device unless exported | **Chosen** by the teacher |
| B. Single HTML file opened from USB/Drive | Hardest to block, no hosting. Browser storage from local files is less reliable on ChromeOS; updates are manual | Kept as a **fallback build** of A (§9.3) |
| C. Online app with accounts + database | Data never lost, shareable. Special ed records on a server need district FERPA approval; logins are hard for these students; cost/upkeep | Rejected |

## 7. The skill map

Math is split into **strands** (one block color each). Each strand contains **skills**. Each skill lists its **prerequisites** (other skills). Together they form a directed graph with no cycles. The builder writes the full skill list in data (not code); this is the intended coverage, from the bottom up:

| # | Strand | Skills (in rough order) |
|---|---|---|
| 1 | Number sense | read numbers aloud → write/type numbers from spoken form (incl. zeros: "forty thousand six") → place value → compare/order → rounding → number line |
| 2 | Whole-number operations | addition facts → subtraction facts → multi-digit add (no regroup → regroup) → multi-digit subtract (no regroup → regroup → across zeros) → multiplication facts (0–12) → multi-digit multiply (size ladder) → division facts → long division (size ladder) → order of operations |
| 3 | Fractions | meaning (part of whole, picture) → equivalent → simplify → compare → add/subtract like denominators → unlike denominators → mixed numbers ↔ improper → multiply → divide |
| 4 | Decimals | meaning and place value → compare/order → add/subtract → multiply → divide → convert fraction ↔ decimal |
| 5 | Ratios and percent | ratios → rates and unit price → proportions → percent meaning → percent ↔ decimal ↔ fraction → percent of a number → percent change, discounts, tax, tips |
| 6 | Negative numbers | number line → compare → add/subtract → multiply/divide → absolute value |
| 7 | Exponents and roots | powers → square roots → scientific notation |
| 8 | Measurement | telling time and elapsed time → money (count, make change) → units and conversions → reading rulers, scales, gauges |
| 9 | Geometry | perimeter → area (rectangle, triangle) → circles → volume → Pythagorean theorem → using the GED formula sheet |
| 10 | Data and statistics | read tables → read bar/line/pie graphs → mean, median, mode, range → basic probability |
| 11 | Algebra | variables and expressions → evaluate expressions → one-step equations → two-step equations → inequalities → slope → graphing lines → functions |

Expected size: roughly 80–120 skills. The builder may split or merge skills; the bar is that each skill is **one thing a teacher would teach in one or a few lessons.**

Cross-strand prerequisites must be explicit (e.g., unit price requires division; percent requires decimals; area requires multiplication).

### 7.1 Size ladders

For operations where size matters (multi-digit add, subtract, multiply, long division, decimal operations), **problem size is its own dimension**. Each such skill has a ladder of rungs, for multiplication: 2×1, 2×2, 3×2, 3×3, 4×3, 5×4. The model tracks mastery **per rung**. The profile reports the highest solid rung and where it breaks, e.g. *"Multiplication method: solid through 2-digit × 2-digit, breaks down at 3-digit × 2-digit."*

### 7.2 Fact fluency grid

Addition, subtraction, multiplication, and division facts are tracked **per fact** (e.g., 7×8), for both accuracy and response time. Each fact is one of: **fluent** (correct and fast), **correct but slow** (likely counting up), or **not yet**. The teacher sees a 12×12 shaded grid. The fluency time threshold is a setting with a sensible default (builder's call, ~3 seconds per fact); it can be adjusted per student so slow motor input isn't mistaken for weak recall. Timers are **never shown to the student**.

### 7.3 Teacher checks

Some things the program can't see. Each such item is a **teacher check**: something the teacher marks after watching the student on paper. Shown separately from measured skills and labeled as teacher-observed. Initial list:
- writes multi-digit numbers on paper confidently and correctly;
- writes out steps instead of doing everything mentally;
- lines up columns correctly on paper;
- uses scratch paper without being reminded.

The teacher can add their own teacher checks.

## 8. Measuring mastery

### 8.1 Questions in several formats

Every skill has questions in **at least three** of these formats:
- **Visual**: a picture, model, or number line.
- **Symbolic**: plain numbers ("Which is bigger, 3/4 or 2/3?").
- **Real-world word problem** in an adult context.
- **Spot the mistake**: a worked problem with an error; the student picks where it went wrong (where it makes sense).
- **Spoken-to-typed** (number-sense skills): the program reads a number aloud; the student types it.

Answer types: multiple choice (big tap targets), typed number (on-screen number pad), and tap-on-picture or number-line where the skill needs it.

**Generated vs. hand-written.** Pure-number questions (facts, multi-digit operations, fraction arithmetic, conversions) are **generated** from templates with random numbers inside controlled ranges, so rechecks never repeat questions. Word problems and visual items are **hand-written** templates, with numbers varied where the story allows. Distractors (wrong choices) should be **diagnostic**: each one corresponds to a known error (forgot to carry, added the denominators, misaligned decimals), so picking it tells the program what went wrong.

### 8.2 Confidence model

Per skill (and per size rung, and per fact), keep a probability that the student has mastered it. Use **Bayesian Knowledge Tracing–style updates** with:
- **guess** probability (getting it right without mastery). Higher for multiple choice (depends on number of choices); low for typed answers;
- **slip** probability (getting it wrong despite mastery). Small;
- a starting prior that depends on prerequisite results (§8.3).

"I don't know this yet" counts as strong evidence of non-mastery, with no guess possibility. It is **not** treated as a wrong answer in tone.

Each skill shows the probability and an **uncertainty band**, plus the number and formats of questions it's based on. States:
- **Mastered**: probability ≥ 0.90 **and** at least 4 questions answered **across at least 2 formats**.
- **Not yet**: probability ≤ 0.25 after at least 3 questions.
- **Not sure yet**: anything else.
- **Assumed, not checked**: inferred from a harder skill going well, never directly tested (§8.3).

Exact parameter values and thresholds are the builder's call, written in one config file so they can be tuned. The format rule (two formats minimum before "mastered") is not negotiable: it's the teacher's core requirement.

### 8.3 Adaptive flow: finding where struggles start

Within a strand:
1. Start at a mid-level skill (builder picks a sensible entry point per strand).
2. Ask questions until the skill reaches Mastered or Not yet, or a **cap** of about 8 questions (then it stays Not sure yet).
3. **Mastered** → move up to skills that depend on it.
4. **Not yet** → step down to its prerequisites until reaching solid ground. The boundary between solid and not-yet skills is "where the struggle starts," and the profile highlights it.
5. Skills below a mastered skill that were never tested get **Assumed, not checked**, with a modestly raised prior, never Mastered. The program schedules **spot-checks** (1–2 questions) for some assumed skills, especially the ones most often missed (e.g., subtracting across zeros).

Strands are given in a sensible order (number sense and whole-number operations first, since everything depends on them). Within a session, interleave strands a little so the student isn't stuck on one topic they find hard.

### 8.4 Error-type analysis

Every wrong answer is classified where possible (via diagnostic distractors and typed-answer pattern matching):
- **Fact error**: method right, a basic fact wrong.
- **Regrouping error**: carry/borrow dropped or misapplied.
- **Place-value / alignment error**: digits shifted, zeros dropped, decimal misplaced.
- **Lost track**: partial or nonsensical answer on a large problem.
- **Concept error**: wrong operation or misunderstanding.

The profile shows each skill's error mix. When regrouping and lost-track errors cluster on bigger problems, the profile raises a **"may be skipping written steps"** flag for the teacher to confirm with the matching teacher check.

## 9. The app

### 9.1 Who uses which screens

On launch: a **"Who's using this?"** screen with big name/initial tiles for each student (plus a small "Teacher" button).

- **Student mode**: diagnostic sessions, rechecks the teacher has queued, and their own progress view. Never shows teacher data.
- **Teacher mode**: behind a **4-digit PIN** set on first launch, so students on a shared Chromebook can't open notes or scores. Contains all profiles, settings, notes, export/import. (My call; the teacher may change it.)

### 9.2 Visual style

Scratch-like: skills are **snap-together blocks**, one color per strand, with a notch on top. Solid blocks for measured skills, faded for locked/assumed, dashed outlines for "ready to start next." Flat, friendly, uncluttered. A mockup was shown and approved in direction. Block colors must keep readable contrast in every display setting, including high-contrast mode.

### 9.3 Platform and data

- **TypeScript + Vite**, installable PWA with a service worker, hosted on Netlify. Fully offline after install.
- All data in **IndexedDB** on the device. No network calls carrying student data, ever.
- **Export** writes one file (JSON) containing all students, or one student. **Import** restores it, merging or replacing. A reminder to export appears if it's been more than ~2 weeks since the last export.
- **Fallback build**: the same code also builds to a **single self-contained HTML file** for USB/Drive use if district IT blocks installing. Export/import is the reliable path in that mode.
- Text-to-speech uses the browser's built-in speech (Chromebook voices work offline).
- Question bank and skill map are **data files** (not hard-coded), so skills and questions can be added without touching logic.

### 9.4 Student experience: diagnostic

- One question per screen. Large text. The strand's block color as a small label at top.
- Big answer targets; on-screen number pad for typed answers.
- Always visible: **speaker** (read aloud), **"I don't know this yet,"** **"Stop for today."**
- No right/wrong feedback during the diagnostic. After answering, the next question appears; a block snaps onto their tower.
- **Calculator**: off for skills that test arithmetic; on (on-screen) for GED-style application items where the real GED allows one. Set per skill in the data.
- Sessions: a default length (builder's call, ~15–20 minutes or ~25 questions), then a break/finish screen. Resume exactly where they left off. Full diagnostic expected over several sessions (about a week of short sittings).
- **End-of-session screen**: their tower ("18 blocks built today"), session dots (■ ■ ■ □ □), and **only the skills they showed they can do**. No gaps, no percentages.

### 9.5 Student experience: progress view

The student sees their own **Can do** and **Learning now** columns as blocks. When a recheck proves mastery, the block animates over to Can do. They never see: percentages, confidence scores, the Not yet list, grade levels, or comparisons to others.

### 9.6 Per-student settings (teacher sets)

- Read aloud: off / speaker button / automatic.
- Text size: normal / large / extra large.
- Font: default / dyslexia-friendly.
- Contrast: normal / high.
- Answer choices: 4 / 3 / 2 (for multiple choice).
- Session length and forced break interval.
- Fluency time threshold multiplier (for students with slow motor input).
- Reduced motion (turn off snap animations).

### 9.7 Teacher experience: profile

Header: student name, Settings, Recheck a skill, Export.

**Three zones** of blocks:
- **Can do**: Mastered skills with confidence %; Assumed, not checked skills flagged.
- **Learning now**: skills the **teacher** has placed here (drag from "Ready to start next," or pick from any skill).
- **Ready to start next** (shown under Learning now): skills whose prerequisites are all Mastered but which aren't mastered themselves. The program's suggestion.
- **Not yet**: skills with unmet prerequisites, greyed, still clickable.

Rules for movement (the agreed "mix"):
- Only the teacher puts skills **into** Learning now.
- A **recheck** that shows mastery moves a skill to Can do **automatically**, and the teacher gets a notice ("7s and 8s facts moved to Can do").
- The teacher can manually move any skill anywhere, with the program noting it was a manual change.

**Skill detail** (click any block): confidence now vs. start of year, questions asked and their formats, error-type mix, size-ladder rungs, fact grid (for fact skills), linked notes, prerequisite chain.

**Where struggles start** summary at the top: per strand, the boundary skill (e.g., "Whole-number ops: breaks at multi-digit subtraction across zeros").

**Overall level**: per strand, a simple level on the program's own scale (e.g., "Level 3 of 6") based on the highest solid skills. Not a GED score. Builder defines the scale.

**Notes**: dated, free text, optionally tagged to one or more skills (then also shown in that skill's detail). Saved on the profile. Editable and deletable.

**Teacher checks**: checkbox list with dates (§7.3).

**Recheck a skill**: the teacher picks one or more skills; they're queued for the student's next session as short checks (generated questions, multiple formats). The start-of-year baseline is kept; history shows each check over time.

## 10. Left to the builder

- Exact skill list within each strand, entry points, and prerequisite edges, following §7.
- BKT parameter values, thresholds, caps, and session defaults, in one config file (respecting the two-format mastery rule).
- Question templates and wording, following the adult-context and diagnostic-distractor rules. **Correctness of every question's answer key must be checked by automated tests.**
- The level scale in §9.7.
- The dyslexia-friendly font choice (must be bundled for offline use).
- Code structure, test approach, PWA details.
- Visual polish within the Scratch-block direction.

## 10a. Resolved after builder review (my calls)

- **Zone assignment** (derived, not stored, except teacher's Learning now picks and manual moves):
  - Can do = Mastered or Assumed, not checked (flagged).
  - Learning now = teacher-placed.
  - Ready to start next = all prerequisites Mastered/Assumed, skill itself not Mastered (includes failed and Not sure yet skills; Not sure yet shows a "needs more evidence" marker).
  - Not yet = at least one prerequisite not Mastered/Assumed.
  - "Where struggles start" = per strand, the lowest skill in Ready to start next that was tested and came out Not yet.
- **"Read numbers aloud"** is not measured by the program (speech recognition would send audio off the device). It becomes a teacher check. The program measures the reverse: hear a number → type it, and see a number → pick the spoken form (played audio choices).
- **Rechecks** continue from the current probability. Older evidence is mildly down-weighted over time (builder sets the decay). A failed recheck **never auto-demotes** a Mastered skill: it flags the skill "slipped — review" for the teacher, who decides. Only success moves automatically.
- **PIN** is casual protection (keeps students out of teacher mode). Data is not encrypted at rest, because a forgotten PIN would then destroy the data. Exports may optionally be password-protected (encrypted file), with a clear warning that a lost password can't be recovered.

## 10b. Teacher answers after builder review

- **One student per Chromebook.** Each device holds one student's profile. The teacher opens that student's profile on the student's own Chromebook, in teacher mode. No cross-device merging is needed; export/import is backup and device replacement only. (The launch screen in §9.1 becomes: student mode by default, with a small Teacher button. First-time setup asks for the student's name and the teacher PIN.)
- **Timeline: as soon as possible, not rushed.** Ship in stages, each usable on its own:
  1. Core app (profile, zones, notes, settings, storage, export) + **Number sense** + **Whole-number operations** (incl. fact grid and size ladders).
  2. Fractions, Decimals, Ratios and percent.
  3. Negative numbers, Exponents, Measurement, Geometry, Data, Algebra.
- **Content review by the teacher using the app.** Add a **teacher preview mode**: from teacher mode, pick any skill and try its questions exactly as a student sees them, without recording anything to the profile. Each question has a **Flag** button with a note box ("wording too hard," "context feels childish," "answer key wrong"). Flagged questions are listed in teacher mode and are excluded from student sessions until unflagged, and the list can be exported so fixes can be made. (My call on the details.)

## 11. Calls I made (teacher to confirm)

- Teacher mode behind a 4-digit PIN.
- Export reminder every ~2 weeks.
- Default session ~15–20 minutes.
- Calculator on/off decided per skill, matching what the real GED allows.
- "Overall level" is the program's own scale, not a GED score estimate.
