// @ts-nocheck -- one-off generator; node types are not installed
import { existsSync, writeFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { speakSnapshot } from '../helpers/speakSnapshot'

/**
 * One-off generator: writes tests/fixtures/speak-stage3.json from the UNCHANGED Stage 3 speakMath (before Stage 4
 * Task 3 touches it). Does nothing unless MAKE_FIXTURE=speak. Never regenerated: it refuses to overwrite the file.
 */
const FIXTURE = new URL('./speak-stage3.json', import.meta.url)

test.skipIf(process.env.MAKE_FIXTURE !== 'speak')('writes the Stage 1–3 speak snapshot', () => {
  if (existsSync(FIXTURE)) throw new Error(`${FIXTURE.pathname} already exists: the speak snapshot is never regenerated`)
  const snap = speakSnapshot()
  expect(Object.keys(snap).length).toBeGreaterThan(0)
  writeFileSync(FIXTURE, `${JSON.stringify(snap, null, 1)}\n`, { flag: 'wx' })
})
