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
 * One-off generator: writes tests/fixtures/stage3-backup.json from the UNCHANGED Stage 2 code.
 * Does nothing unless MAKE_FIXTURE=3. The fixture is never regenerated after Stage 4 work starts: writeOnce refuses to
 * overwrite it, so the generator throws while the file exists.
 */
const FIXTURE = new URL('./stage3-backup.json', import.meta.url)

const refuse = (url: URL): never => {
  throw new Error(`${url.pathname} already exists: the Stage 3 fixture is never regenerated (it must come from the unchanged Stage 3 code (master 6b44bc0))`)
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
const STAGE2_FAILS = (u: string): boolean =>
  u.startsWith('div-long') || /^mul-multidigit#(3x2|3x3|4x3|5x4)$/.test(u) || u === 'frac-add-sub-unlike' || u === 'units-customary'
// Stage 3: knows decimal meaning, decimal add/subtract and percent meaning; fails percent-find (and, unasked, every other Stage 3 unit).
const STAGE3_KNOWN = new Set(['dec-meaning', 'dec-add-sub', 'pct-meaning'])
const KNOWS = new Set(ALL_UNITS.filter(u => (/^(dec|pct|ratio)-/.test(u) ? STAGE3_KNOWN.has(u) : !STAGE2_FAILS(u))))

interface Built { backup: ExportFile; expectedStatuses: Record<string, string>; expectedBaselinePct: Record<string, number | undefined>; now: number; checks: Record<string, boolean> }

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
  for (const [k, v] of statuses(state)) {
    expectedStatuses[k] = v.status
    expectedBaselinePct[k] = pctOf(baselineEvidence(profile, responses, k))
  }
  const typed = (r: Response, pct: boolean): boolean =>
    r.item.answer.kind === 'decimal' && !!r.item.answer.percent === pct && !(r.item.choices && r.item.choices.length > 0)
  const checks = {
    masteredDecimal: Object.entries(expectedStatuses).some(([k, v]) => k.startsWith('dec-') && v === 'mastered'),
    notYetRatioOrPct: Object.entries(expectedStatuses).some(([k, v]) => /^(ratio|pct)-/.test(k) && v === 'notYet'),
    typedDecimal: responses.some(r => typed(r, false)),
    typedPercent: responses.some(r => typed(r, true)),
    skillBaselineAt: Object.keys(profile.skillBaselineAt ?? {}).length > 0,
    pendingItem: !!profile.pending,
  }
  const backup: ExportFile = { app: 'ged-math-diagnostic', schema: 1, exportedAt: state.now, studentId: profile.studentId, profile, responses }
  return { backup, expectedStatuses, expectedBaselinePct, now: state.now, checks }
}

test.skipIf(process.env.MAKE_FIXTURE !== '3')('writes tests/fixtures/stage3-backup.json', () => {
  if (existsSync(FIXTURE)) refuse(FIXTURE) // before any work is done
  let chosen: Built | undefined
  let usedSeed = 0
  for (let sd = 1; sd <= 200 && !chosen; sd++) {
    const built = build(sd)
    if (Object.values(built.checks).every(Boolean)) { chosen = built; usedSeed = sd }
  }
  if (!chosen) throw new Error('no seed in 1-200 gives every required item')
  console.log(`FIXTURE_SEED=${usedSeed} checks=${JSON.stringify(chosen.checks)}`)
  const { backup, expectedStatuses, expectedBaselinePct, now } = chosen
  writeOnce(FIXTURE, JSON.stringify({ backup, expectedStatuses, expectedBaselinePct, now }, null, 1) + '\n')
})

test('refuses to overwrite an existing stage3-backup.json', () => {
  // Checked first, so a missing fixture fails here instead of being written by the guard under test.
  expect(existsSync(FIXTURE)).toBe(true)
  expect(() => writeOnce(FIXTURE, '{}\n')).toThrow(/already exists.*never regenerated/)
})
