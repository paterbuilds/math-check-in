// @ts-nocheck -- one-off generator; node types are not installed
import { existsSync, writeFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { createRng } from '../../src/domain/rng'
import { SKILLS } from '../../src/domain/skillmap'
import { enqueueSpotChecks, nextStep, recordResponse, skillUnit, statuses } from '../../src/domain/engine/engine'
import type { EngineState } from '../../src/domain/engine/engine'
import { registerAllTemplates } from '../../src/domain/items'
import { advance, engineState, seedFor, withBaseline, withSkillBaselines } from '../../src/ui/student/session'
import { baselineEvidence, pctOf } from '../../src/ui/teacher/view'
import type { ExportFile } from '../../src/storage/exportImport'
import type { Item, Response } from '../../src/domain/types'
import { mkProfile } from '../storage/helpers'

/**
 * One-off generator: writes tests/fixtures/stage2-backup.json from the UNCHANGED Stage 2 code.
 * Does nothing unless MAKE_FIXTURE=2. The fixture is never regenerated after Stage 3 work starts: writeOnce refuses to
 * overwrite it, so the generator throws while the file exists.
 */
const FIXTURE = new URL('./stage2-backup.json', import.meta.url)

const refuse = (url: URL): never => {
  throw new Error(`${url.pathname} already exists: the Stage 2 fixture is never regenerated (it must come from the unchanged Stage 2 code)`)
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

registerAllTemplates()
const ALL_UNITS: string[] = SKILLS.filter(s => !s.teacherCheckOnly)
  .flatMap(s => (s.ladder ? s.ladder.map(r => skillUnit(s.id, r.id)) : [skillUnit(s.id)]))
// Knows Number sense and whole ops as in the Stage 1 fixture, the fractions up to adding like denominators, and the money
// and time skills. Fails long division, the harder multiplication rungs, unlike-denominator fractions and customary units.
const FAILS = (u: string): boolean =>
  u.startsWith('div-long') || /^mul-multidigit#(3x2|3x3|4x3|5x4)$/.test(u) || u === 'frac-add-sub-unlike' || u === 'units-customary'
const KNOWS = new Set(ALL_UNITS.filter(u => !FAILS(u)))

interface Built { backup: ExportFile; expectedStatuses: Record<string, string>; expectedBaselinePct: Record<string, number | undefined>; oneMissNotYet: string[]; now: number }

function build(simSeed: number): Built {
  const rng = createRng(simSeed)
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
    profile = withBaseline(withSkillBaselines(profile, state, r), state, r)
  }

  for (let i = 0; i < 600; i++) {
    const step = nextStep(state, seed)
    if (!step) break
    commit(answer(step.item, step.context, state.now + 20_000))
  }
  state = enqueueSpotChecks(state)
  // One spot-check answer, not two: after two the queue is empty and advance leaves no pending item, which the fixture needs.
  for (let i = 0; i < 1; i++) {
    const step = nextStep(state, seed)
    if (!step) throw new Error('expected a spot-check question')
    commit(answer(step.item, step.context, state.now + 20_000))
  }
  profile = { ...profile, notes: [{ id: 'n1', at: state.now, text: 'Rushes multiplication facts', skillIds: ['mul-facts'] }] }
  profile = advance({ ...profile, queue: state.queue }, state, 's1')

  const responses = state.responses
  const expectedStatuses: Record<string, string> = {}
  const expectedBaselinePct: Record<string, number | undefined> = {}
  const oneMissNotYet: string[] = []
  for (const [k, v] of statuses(state)) {
    expectedStatuses[k] = v.status
    expectedBaselinePct[k] = pctOf(baselineEvidence(profile, responses, k))
    if (v.status === 'notYet') {
      const misses = responses.filter(r => skillUnit(r.item.skillId, r.item.rungId) === k && (r.idk || !r.correct)).length
      if (misses === 1) oneMissNotYet.push(k)
    }
  }
  const backup: ExportFile = { app: 'ged-math-diagnostic', schema: 1, exportedAt: state.now, studentId: profile.studentId, profile, responses }
  return { backup, expectedStatuses, expectedBaselinePct, oneMissNotYet, now: state.now }
}

test.skipIf(process.env.MAKE_FIXTURE !== '2')('writes tests/fixtures/stage2-backup.json', () => {
  if (existsSync(FIXTURE)) refuse(FIXTURE) // before any work is done
  let chosen: Built | undefined
  let usedSeed = 0
  let last: Built | undefined
  for (let s = 1; s <= 200 && !chosen; s++) {
    last = build(s)
    if (last.oneMissNotYet.length > 0) { chosen = last; usedSeed = s }
  }
  const out = chosen ?? last!
  console.log(`FIXTURE_SEED=${chosen ? usedSeed : 'none (200 seeds, wrote seed 200 with [])'} oneMissNotYet=${JSON.stringify(out.oneMissNotYet)}`)
  const { backup, expectedStatuses, expectedBaselinePct, oneMissNotYet, now } = out
  writeOnce(FIXTURE, JSON.stringify({ backup, expectedStatuses, expectedBaselinePct, oneMissNotYet, now }, null, 1) + '\n')
})

test('refuses to overwrite an existing stage2-backup.json', () => {
  // Checked first, so a missing fixture fails here instead of being written by the guard under test.
  expect(existsSync(FIXTURE)).toBe(true)
  expect(() => writeOnce(FIXTURE, '{}\n')).toThrow(/already exists.*never regenerated/)
})
