// @ts-nocheck -- one-off generator; node types are not installed
import { existsSync, writeFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { createRng } from '../../src/domain/rng'
import { SKILLS } from '../../src/domain/skillmap'
import { enqueueSpotChecks, nextStep, recordResponse, skillUnit, statuses } from '../../src/domain/engine/engine'
import type { EngineState } from '../../src/domain/engine/engine'
import { advance, engineState, seedFor, withBaseline } from '../../src/ui/student/session'
import { baselineEvidence, pctOf } from '../../src/ui/teacher/view'
import type { ExportFile } from '../../src/storage/exportImport'
import type { Item, Response } from '../../src/domain/types'
import { mkProfile } from '../storage/helpers'

/**
 * One-off generator: writes tests/fixtures/stage1-backup.json from the UNCHANGED Stage 1 code.
 * Does nothing unless MAKE_FIXTURE=1. The fixture is never regenerated after Stage 2 work starts: writeOnce refuses to
 * overwrite it, so the generator throws while the file exists.
 */
const FIXTURE = new URL('./stage1-backup.json', import.meta.url)

const refuse = (url: URL): never => {
  throw new Error(`${url.pathname} already exists: the Stage 1 fixture is never regenerated (it must come from the unchanged Stage 1 code)`)
}

/** Writes the file only if it does not exist yet; otherwise throws and leaves it untouched. */
function writeOnce(url: URL, text: string): void {
  if (existsSync(url)) refuse(url)
  try {
    writeFileSync(url, text, { flag: 'wx' })
  } catch (e) {
    if (e.code === 'EEXIST') refuse(url)
    throw e
  }
}

const NOW = Date.UTC(2026, 11, 8, 15)

const ALL_UNITS: string[] = SKILLS.filter(s => !s.teacherCheckOnly)
  .flatMap(s => (s.ladder ? s.ladder.map(r => skillUnit(s.id, r.id)) : [skillUnit(s.id)]))
// Knows Number sense and whole ops through mul-multidigit 2x2; fails long division and the harder multiplication rungs.
const KNOWS = new Set(ALL_UNITS.filter(u => !u.startsWith('div-long') && !/^mul-multidigit#(3x2|3x3|4x3|5x4)$/.test(u)))

test.skipIf(!process.env.MAKE_FIXTURE)('writes tests/fixtures/stage1-backup.json', () => {
  if (existsSync(FIXTURE)) refuse(FIXTURE) // before any work is done
  const rng = createRng(1)
  let n = 0
  const answer = (item: Item, context: Response['context'], at: number): Response => {
    const known = KNOWS.has(skillUnit(item.skillId, item.rungId))
    const guess = item.choices && item.choices.length > 0 ? 1 / item.choices.length : 0.02
    const correct = rng.next() < (known ? 0.95 : guess)
    n++
    return { id: `r${String(n).padStart(7, '0')}-fixture`, itemId: item.id, item, given: correct ? 'right' : 'wrong', idk: false, correct, ms: 4000, at, sessionId: 's1', context }
  }

  let profile = mkProfile({ createdAt: NOW - 86_400_000 })
  const seed = seedFor(profile.studentId)
  let state: EngineState = engineState(profile, [], NOW)
  const commit = (r: Response): void => {
    state = recordResponse({ ...state, now: r.at }, r)
    profile = withBaseline(profile, state, r)
  }

  for (let i = 0; i < 400; i++) {
    const step = nextStep(state, seed)
    if (!step) break
    commit(answer(step.item, step.context, state.now + 20_000))
  }
  state = enqueueSpotChecks(state)
  for (let i = 0; i < 2; i++) {
    const step = nextStep(state, seed)
    if (!step) throw new Error('expected a spot-check question')
    commit(answer(step.item, step.context, state.now + 20_000))
  }
  profile = { ...profile, notes: [{ id: 'n1', at: state.now, text: 'Rushes multiplication facts', skillIds: ['mul-facts'] }] }
  profile = advance({ ...profile, queue: state.queue }, state, 's1')

  const responses = state.responses
  const now = state.now
  const expectedStatuses: Record<string, string> = {}
  const expectedBaselinePct: Record<string, number | undefined> = {}
  for (const [k, v] of statuses(state)) {
    expectedStatuses[k] = v.status
    expectedBaselinePct[k] = pctOf(baselineEvidence(profile, responses, k))
  }
  const backup: ExportFile = { app: 'ged-math-diagnostic', schema: 1, exportedAt: now, studentId: profile.studentId, profile, responses }
  writeOnce(FIXTURE, JSON.stringify({ backup, expectedStatuses, expectedBaselinePct, now }, null, 1) + '\n')
})

test('refuses to overwrite an existing stage1-backup.json', () => {
  // Checked first, so a missing fixture fails here instead of being written by the guard under test.
  expect(existsSync(FIXTURE)).toBe(true)
  expect(() => writeOnce(FIXTURE, '{}\n')).toThrow(/already exists.*never regenerated/)
})
