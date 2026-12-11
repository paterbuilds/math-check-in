## Global Constraints

- Runs in Chrome on a Chromebook; fully offline after install. No network request may carry student data. No analytics.
- One student profile per device. Student mode by default; teacher mode behind a 4-digit PIN.
- Mastered = probability ≥ 0.90 AND ≥ 4 questions AND ≥ 2 distinct formats. Not yet = probability ≤ 0.25 AND ≥ 3 questions AND ≥ 2 misses (wrong or "I don't know this yet"). Otherwise Not sure yet. Skill question cap ≈ 8. All in `src/domain/model/config.ts`.
- Fact fluency default threshold 3 seconds, multiplied by the per-student multiplier setting.
- Default session: 20 minutes or 25 questions, whichever first. Export reminder after 14 days.
- Student screen never shows: right/wrong feedback, timers, percentages, confidence, Not yet lists, grade levels.
- Word problems use adult contexts (money, jobs, shopping, bills, cooking, transportation). No mascots, no childish praise.
- "I don't know this yet" = strong non-mastery evidence, never shown as wrong.
- A failed recheck never auto-demotes a Mastered skill; it sets a "slipped — review" flag.
- UI copy: sentence case, plain words, no exclamation marks on system copy.
- Block colors: Number sense `#378ADD`, Whole-number operations `#7F77DD`, Fractions `#1D9E75`, Measurement `#D85A30`, Decimals `#C9A227`, Ratios and percent `#D4537E`; text on blocks must meet 4.5:1 contrast in normal and high-contrast modes.

## Review Focus

1. **Chromebook lid closed / tab killed mid-session** → every answer is saved the moment it's given; reopening resumes on the same unanswered question with the same numbers. (Test in Task 9 and Task 10.)
2. **Typed answers with commas, spaces, or a trailing period** ("1,200", "1 200", "1200.") → treated as 1200; but leading zeros are kept for number-writing items ("04006" ≠ "4006"). (Test in Task 3.)
3. **No speech voices available** (voices load late, or none installed) → speaker button shows a quiet "Read aloud isn't available on this device" once, never crashes; spoken-to-typed items are skipped and the skill falls back to its other formats. (Test in Task 11.)
4. **Double-tap on an answer** → exactly one response recorded. (Test in Task 11.)
5. **Importing a bad file** (corrupted, wrong app, newer schema version, or a different student's profile) → plain-language refusal or an explicit "replace this student's data?" confirm; current data is never touched before validation passes. (Test in Task 10.)

---
9:| 2 self | read-numbers "teacher check only" vs "measurable skills ≥3 formats" | Needs marker → Ruling R1 |
14:| 8↔10 | StudentSettings consumed in 8, defined in 10 | Order conflict → Ruling R2 |
18:| 11/14 | fonts, Playwright browsers | Ruling R3 |
21:Ruling R1: add `teacherCheckOnly?: boolean` to Skill; read-numbers has it, formats []; "measurable" = !teacherCheckOnly — spec §10a — cost: one field.
22:Ruling R2: StudentSettings type lives in src/domain/types.ts, added in Task 8 (full field list from Task 10); Task 10 imports it — avoids forward reference — cost: none.
23:Ruling R3: fonts via npm @fontsource/atkinson-hyperlegible and @fontsource/opendyslexic (bundled by Vite, offline). Playwright uses system Chrome: channel 'chrome' / executablePath /usr/bin/google-chrome; do not download browsers — cost: e2e depends on system chrome.
