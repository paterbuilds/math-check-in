// @ts-nocheck -- one-off generator; node types are not installed
import { existsSync, writeFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { speakHashes, STAGE4_STRANDS } from '../helpers/speakSnapshot'

/**
 * One-off generator: writes tests/fixtures/speak-stage3.hashes.json (template id -> SHA-256 of its speak text for
 * seeds 1..200) from the UNCHANGED Stage 3 speakMath. Does nothing unless MAKE_FIXTURE=speak. Never regenerated: it
 * refuses to overwrite the file. (The committed file was converted from the full-text snapshot taken at e446fee.)
 */
const FIXTURE = new URL('./speak-stage3.hashes.json', import.meta.url)

test.skipIf(process.env.MAKE_FIXTURE !== 'speak')('writes the Stage 1–3 speak hashes', () => {
  if (existsSync(FIXTURE)) throw new Error(`${FIXTURE.pathname} already exists: the speak snapshot is never regenerated`)
  const hashes = speakHashes()
  expect(Object.keys(hashes).length).toBeGreaterThan(0)
  writeFileSync(FIXTURE, `${JSON.stringify(hashes, null, 1)}\n`, { flag: 'wx' })
})

const FIXTURE4 = new URL('./speak-stage4.hashes.json', import.meta.url)

/** Same for the Negatives and Exponents templates, from the unchanged Stage 4 speakMath (master 108ee9b). MAKE_FIXTURE=speak4. */
test.skipIf(process.env.MAKE_FIXTURE !== 'speak4')('writes the Stage 4 speak hashes', () => {
  if (existsSync(FIXTURE4)) throw new Error(`${FIXTURE4.pathname} already exists: the speak snapshot is never regenerated`)
  const hashes = speakHashes(STAGE4_STRANDS)
  expect(Object.keys(hashes).length).toBeGreaterThan(0)
  writeFileSync(FIXTURE4, `${JSON.stringify(hashes, null, 1)}\n`, { flag: 'wx' })
})
