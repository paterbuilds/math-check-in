# Implementer rules (read fully before starting)
- Work in /home/claude/ged-math-diagnostic on branch `stage1`. TypeScript + Vite + Preact + Vitest + fast-check. Typecheck: `npm run typecheck` (tsc -b). Tests: `npx vitest run <path>`.
- Implement EXACTLY what your brief specifies, TDD: failing test first (capture RED output), then code, then GREEN.
- Global constraints + rulings: global-constraints.md in this folder. They bind you.
- While iterating run focused tests; run the full suite + typecheck once before committing.
- Commit with `git -c user.email=claude@local -c user.name=Claude commit`, message ending with:
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01YR2LbPPAtocne8CM5XFg31
- Never dispatch subagents or reviewers. Review is scheduled separately.
- If unclear or in over your head: stop and report NEEDS_CONTEXT or BLOCKED with specifics. Never guess silently.
- If a file grows well beyond the plan's intent, report DONE_WITH_CONCERNS rather than restructuring.
- Self-review your diff before reporting: completeness, YAGNI, tests verify real behavior, output pristine.
- Write the full report to your report file: what you implemented, tests + results, TDD evidence (RED cmd+output, GREEN cmd+output), files changed, self-review findings, concerns.
- Reply with ONLY (under 15 lines): Status (DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT), commits (short SHA + subject), one-line test summary, concerns, report path.
- If resumed with review findings: fix, re-run covering tests, append a fix report (changes, command, output) to the report file, reply with the same short contract.
