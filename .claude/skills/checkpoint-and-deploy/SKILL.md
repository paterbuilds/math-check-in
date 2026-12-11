---
name: checkpoint-and-deploy
description: Use at the end of a stage or plan checkpoint in the GED math diagnostic, or when the user asks to deploy Math check-in to Netlify.
---

# Checkpoint and deploy

## 1. Verify (save output to the plan folder as checkpoint-verify.txt)
1. `npx vitest run` — record passed/skipped counts and compare with the last checkpoint. Note any flaky test.
2. `npm run typecheck`
3. `npm run build` and `npm run build:single`
4. Playwright e2e with the installed Chrome (`npx playwright test`; never download browsers). Covers student, teacher, offline and single-file.
5. Manual pass with `npm run preview`: open the new question kinds in teacher preview and check visuals render.

Stop and report if anything fails. Don't deploy a red build.

## 2. Ask
Summarise the checkpoint (tests, builds, anything deferred) and ask the user whether to deploy. **Never deploy without an explicit yes.**

## 3. Deploy
- `netlify deploy --prod --no-build --dir dist` (site: math-check-in.netlify.app).
- Check the live `index.html` references the same `assets/index-*.js` hash as local `dist`.
- `netlify.toml` must keep `Cache-Control: no-cache` on `sw.js`, `registerSW.js` and `manifest.webmanifest` so Chromebooks pick up updates.

## 4. Record
In the ledger: commit deployed, branch, asset hash, and whether master matches. If the deploy came from a branch that isn't merged, say so plainly — "live is ahead of master" — and remind the user to merge.

## Update safety
A student may have a question open during an update. After reload the same item (same numbers) must show and record normally. Backups stay `schema: 1`.
