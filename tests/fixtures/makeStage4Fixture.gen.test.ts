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
 * One-off generator: writes tests/fixtures/stage4-backup.json from the UNCHANGED Stage 4 code (master 108ee9b).
 * Does nothing unless MAKE_FIXTURE=4. The fixture is never regenerated after Stage 5 work starts: writeOnce refuses to
 * overwrite it, so the generator throws while the file exists.
 */
const FIXTURE = new URL('./stage4-backup.json', import.meta.url)

const refuse = (url: URL): never => {
  throw new Error(`${url.pathname} already exists: the Stage 4 fixture is never regenerated (it must come from the unchanged Stage 4 code (master 108ee9b))`)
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
const STAGE3_KNOWN = new Set(['dec-meaning', 'dec-add-sub', 'dec-multiply', 'pct-meaning'])
// Stage 4: knows neg-meaning, neg-add, exp-meaning and exp-evaluate (sci-notation is only asked once its prerequisites exp-evaluate and dec-multiply are known); fails sci-notation (and every other Negatives / Exponents unit).
const STAGE4_KNOWN = new Set(['neg-meaning', 'neg-add', 'exp-meaning', 'exp-evaluate'])
const isStage4 = (u: string): boolean => {
  const s = SKILLS.find(k => k.id === u.split('#')[0])
  return !!s && (s.strand === 'negatives' || s.strand === 'exponents')
}
const KNOWS = new Set(
  ALL_UNITS.filter(u => (isStage4(u) ? STAGE4_KNOWN.has(u) : /^(dec|pct|ratio)-/.test(u) ? STAGE3_KNOWN.has(u) : !STAGE2_FAILS(u))),
)

const signText = (neg: boolean, body: string): string => (neg ? `-${body}` : body)
/** The typed text of an answer, or undefined for kinds the fixture does not type. */
function answerText(a: Item['answer'], flip: boolean): string | undefined {
  if (a.kind === 'number') return String(flip ? -a.value : a.value)
  if (a.kind === 'decimal') return signText(!!a.negative !== flip, (a.units / 10 ** a.places).toFixed(a.places))
  if (a.kind === 'money') return signText(!!a.negative !== flip, (a.cents / 100).toFixed(2))
  return undefined
}

interface Built { backup: ExportFile; expectedStatuses: Record<string, string>; expectedBaselinePct: Record<string, number | undefined>; now: number; checks: Record<string, boolean> }

function build(simSeed: number): Built {
  const rng = createRng(simSeed)
  let n = 0
  const answer = (item: Item, context: Response['context'], at: number): Response => {
    const known = KNOWS.has(skillUnit(item.skillId, item.rungId))
    const guess = item.choices && item.choices.length > 0 ? 1 / item.choices.length : 0.02
    const correct = rng.next() < (known ? 0.95 : guess)
    n++
    const typedItem = !(item.choices && item.choices.length > 0)
    let given = correct ? 'right' : 'wrong'
    let error: Response['error']
    if (typedItem && (item.signed || item.skillId === 'sci-notation')) {
      // Typed signed and scientific-notation answers carry real text: right = the canonical answer, wrong = its opposite.
      const t = answerText(item.answer, !correct)
      if (t !== undefined) {
        given = t
        if (!correct && item.signed && t !== answerText(item.answer, false)) error = 'sign'
      }
    }
    return { id: `r${String(n).padStart(7, '0')}-fixture`, itemId: item.id, item, given, idk: false, correct, ms: 4000, at, sessionId: 's1', context, ...(error ? { error } : {}) }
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
  const stage4Has = (v: string): boolean => Object.entries(expectedStatuses).some(([k, st]) => isStage4(k) && st === v)
  const typedItem = (r: Response): boolean => !(r.item.choices && r.item.choices.length > 0)
  const checks = {
    masteredStage4: stage4Has('mastered'),
    notYetStage4: stage4Has('notYet'),
    typedSigned: responses.some(r => typedItem(r) && !!r.item.signed && r.given.startsWith('-')),
    typedSci: responses.some(r => typedItem(r) && r.item.skillId === 'sci-notation' && /\d/.test(r.given)),
    signError: responses.some(r => r.error === 'sign'),
    skillBaselineAt: Object.keys(profile.skillBaselineAt ?? {}).length > 0,
    pendingItem: !!profile.pending,
  }
  const backup: ExportFile = { app: 'ged-math-diagnostic', schema: 1, exportedAt: state.now, studentId: profile.studentId, profile, responses }
  return { backup, expectedStatuses, expectedBaselinePct, now: state.now, checks }
}

test.skipIf(process.env.MAKE_FIXTURE !== '4')('writes tests/fixtures/stage4-backup.json', () => {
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

test('refuses to overwrite an existing stage4-backup.json', () => {
  // Checked first, so a missing fixture fails here instead of being written by the guard under test.
  expect(existsSync(FIXTURE)).toBe(true)
  expect(() => writeOnce(FIXTURE, '{}\n')).toThrow(/already exists.*never regenerated/)
})
