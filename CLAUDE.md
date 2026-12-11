# Math check-in (GED math diagnostic)

Offline diagnostic for unschooled 18–21-year-old special-ed students, run on each student's own Chromebook in Chrome. TypeScript + Vite + Preact, IndexedDB (idb), Vitest + fast-check, Playwright.

Design specs: `docs/superpowers/specs/`. Plans: `docs/superpowers/plans/`. Decision ledgers (rulings R1…): `docs/superpowers/handoff/sdd-ledger.md` (stage 1) and `.superpowers/sdd/<plan>/progress.md` (stage 2+). Rulings bind; read them before changing behaviour they cover.

## Rules that always apply
- Fully offline after install. No network request may carry student data. No analytics.
- One student profile per device. Student mode by default; teacher mode behind a 4-digit PIN.
- Student screen never shows right/wrong feedback, timers, percentages, confidence, "not yet" lists or grade levels.
- "I don't know this yet" is strong non-mastery evidence, never shown as wrong.
- Mastered = p ≥ 0.90 AND ≥ 4 questions AND ≥ 2 distinct formats (formats of correct answers only). Values live in `src/domain/model/config.ts`.
- A failed recheck never auto-demotes Mastered; it sets "slipped — review".
- Word problems use adult contexts (money, jobs, shopping, bills, cooking, transport). Prompts ≤ 40 words. No mascots, no childish praise.
- UI copy: sentence case, plain words, no exclamation marks.
- Block text meets 4.5:1 contrast in normal and high-contrast modes.
- Backups stay `schema: 1`; changes are additive. A stage 1 backup (`tests/fixtures/stage1-backup.json`) must import with identical stage 1 statuses.
- `nextItem(state, seed)` stays pure. Every profile change caused by an answer is written by the one `Repo.commitAnswer` call.

## Commands (Windows machine)
- Use the Bash tool, or `npx.cmd` in PowerShell — `npx.ps1` is blocked.
- Typecheck: `npm run typecheck` (tsc -b, not `tsc --noEmit`). Tests: `npx vitest run <path>`; full suite `npm test`.
- Builds: `npm run build` (PWA → dist) and `npm run build:single` (one-file fallback → dist-single).
- Playwright uses the installed Chrome (`channel: 'chrome'`). Never download Playwright browsers.
- Commit with `git -c user.email=claude@local -c user.name=Claude commit`.

## Workflow
- TDD: failing test first, then code. Run focused tests while iterating; full suite + typecheck before committing.
- Never deploy without the user saying so (see the checkpoint-and-deploy skill).
- Project skills: add-ged-questions, review-sample-questions, checkpoint-and-deploy (in `.claude/skills/`).
