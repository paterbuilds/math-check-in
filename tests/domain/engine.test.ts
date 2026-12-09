import { describe, expect, test } from 'vitest'
import { CONFIG } from '../../src/domain/model/config'
import { createRng } from '../../src/domain/rng'
import { SKILLS } from '../../src/domain/skillmap'
import {
  enqueueSpotChecks, nextItem, nextStep, recordResponse, skillStatuses, skillUnit, statuses,
} from '../../src/domain/engine/engine'
import { registerAllTemplates, templatesFor } from '../../src/domain/items'
import type { EngineState, QueueEntry } from '../../src/domain/engine/engine'
import type { Item, Response, StudentSettings } from '../../src/domain/types'

const T0 = Date.UTC(2026, 11, 8, 15)

const SETTINGS: StudentSettings = {
  readAloud: 'button', textSize: 'normal', font: 'default', contrast: 'normal', choices: 4,
  sessionMinutes: 20, breakEveryMinutes: null, fluencyMultiplier: 1, reducedMotion: false, speechAvailable: true,
}

function emptyState(over: Partial<EngineState> = {}): EngineState {
  return { responses: [], queue: [], flaggedTemplates: [], settings: SETTINGS, now: T0, ...over }
}
/** Every measurable unit: plain skills by id, ladder skills by rung.
 * TEMP (Stage 2 Task 2): Stage 1 strands only until fraction templates land (Tasks 3-5); then drop the filter. */
const ALL_UNITS: string[] = SKILLS.filter(s => !s.teacherCheckOnly && (s.strand === 'numberSense' || s.strand === 'wholeOps'))
  .flatMap(s => (s.ladder ? s.ladder.map(r => skillUnit(s.id, r.id)) : [skillUnit(s.id)]))

const allBut = (...drop: string[]): Set<string> => new Set(ALL_UNITS.filter(u => !drop.includes(u)))

type Student = (item: Item, context: Response['context'], at: number) => Response

/** Simulated student: answers a known unit correctly except for slips; guesses on unknown units (1/choices, or 2% typed). */
function simStudent(knows: Set<string>, slip = 0.05, seed = 1): Student {
  const rng = createRng(seed)
  let n = 0
  return (item, context, at) => {
    const known = knows.has(skillUnit(item.skillId, item.rungId))
    const guess = item.choices && item.choices.length > 0 ? 1 / item.choices.length : 0.02
    const correct = rng.next() < (known ? 1 - slip : guess)
    n++
    return { id: `r${n}`, itemId: item.id, item, given: correct ? 'right' : 'wrong', idk: false, correct, ms: 4000, at, sessionId: 's1', context }
  }
}

interface Run { state: EngineState; asked: { item: Item; context: Response['context'] }[]; diagnosticState: EngineState; finished: boolean }

/** Drives the engine to completion (diagnostic, then the spot-checks it asks for, then any reopened skills). */
function run(student: Student, start: EngineState = emptyState(), seed = 7, max = 400): Run {
  let state = start
  let diagnosticState: EngineState | undefined
  let finished = false
  const asked: Run['asked'] = []
  for (let i = 0; i < max; i++) {
    const step = nextStep(state, seed + i)
    if (!step) {
      diagnosticState ??= state
      const withSpot = enqueueSpotChecks(state)
      state = withSpot
      if (withSpot.queue.length === 0) { finished = true; break }
      continue
    }
    asked.push(step)
    const at = state.now + 20_000
    state = recordResponse({ ...state, now: at }, student(step.item, step.context, at))
  }
  return { state, asked, diagnosticState: diagnosticState ?? state, finished }
}

const unitOf = (i: Item): string => skillUnit(i.skillId, i.rungId)

describe('adaptive engine', () => {
  test('student who knows everything finishes in ≤ 120 questions with all skills mastered or assumed', () => {
    const r = run(simStudent(new Set(ALL_UNITS)))
    expect(nextItem(r.state, 99)).toBeNull()
    expect(r.asked.length).toBeLessThanOrEqual(120)
    const st = statuses(r.diagnosticState)
    for (const u of ALL_UNITS) expect([u, st.get(u)?.status]).toEqual([u, expect.stringMatching(/^(mastered|assumed)$/)])
    expect([...st.values()].some(s => s.status === 'assumed')).toBe(true)
    // Spot-checks ran for the assumed priority skills; all answered correctly, so (Ruling R17) those units stay assumed.
    expect(r.finished).toBe(true)
    const spot = r.state.responses.filter(x => x.context === 'spotCheck')
    expect(spot.length).toBeGreaterThan(0)
    expect(spot.every(x => x.correct && !x.idk)).toBe(true)
    const final = statuses(r.state)
    for (const x of spot) expect(final.get(unitOf(x.item))?.status).toBe('assumed')
    for (const u of ALL_UNITS) expect([u, final.get(u)?.status]).toEqual([u, expect.stringMatching(/^(mastered|assumed)$/)])
  })

  test('student who can\'t multiply past 2x2: mul-multidigit#2x2 mastered, #3x2 notYet, #3x3 never asked', () => {
    const knows = allBut('mul-multidigit#3x2', 'mul-multidigit#3x3', 'mul-multidigit#4x3', 'mul-multidigit#5x4')
    const r = run(simStudent(knows, 0.05, 3))
    const st = statuses(r.state)
    expect(st.get('mul-multidigit#2x2')?.status).toBe('mastered')
    expect(st.get('mul-multidigit#3x2')?.status).toBe('notYet')
    expect(r.asked.some(a => unitOf(a.item) === 'mul-multidigit#3x3')).toBe(false)
    expect(r.asked.some(a => unitOf(a.item) === 'mul-multidigit#4x3')).toBe(false)
  })

  test('student failing mul-facts is stepped down to add-facts and sub-facts', () => {
    const knows = allBut('mul-facts', 'div-facts', 'order-of-ops',
      ...ALL_UNITS.filter(u => u.startsWith('mul-multidigit#') || u.startsWith('div-long#')))
    const r = run(simStudent(knows, 0.05, 5))
    const st = statuses(r.state)
    expect(st.get('mul-facts')?.status).toBe('notYet')
    const firstMul = r.asked.findIndex(a => a.item.skillId === 'mul-facts')
    const firstAdd = r.asked.findIndex(a => a.item.skillId === 'add-facts')
    const firstSub = r.asked.findIndex(a => a.item.skillId === 'sub-facts')
    expect(firstMul).toBeGreaterThanOrEqual(0)
    expect(firstAdd).toBeGreaterThan(firstMul)
    expect(firstSub).toBeGreaterThan(firstAdd)
    expect(st.get('add-facts')?.status).toBe('mastered')
    expect(st.get('sub-facts')?.status).toBe('mastered')
  })

  test('no unit gets more than skillCap questions', () => {
    // Slip-heavy students land many units in "not sure yet", which is where the cap matters.
    for (const seed of [11, 12, 13]) {
      const knows = new Set(ALL_UNITS.filter((_, i) => (i + seed) % 3 !== 0))
      const r = run(simStudent(knows, 0.3, seed))
      const counts = new Map<string, number>()
      for (const a of r.asked) counts.set(unitOf(a.item), (counts.get(unitOf(a.item)) ?? 0) + 1)
      for (const [u, n] of counts) expect([u, n <= CONFIG.skillCap]).toEqual([u, true])
    }
  })

  test('first 4 questions on a unit use ≥2 formats', () => {
    for (const seed of [21, 22]) {
      const knows = new Set(ALL_UNITS.filter((_, i) => (i + seed) % 2 === 0))
      const r = run(simStudent(knows, 0.2, seed))
      const byUnit = new Map<string, string[]>()
      for (const a of r.asked) byUnit.set(unitOf(a.item), [...(byUnit.get(unitOf(a.item)) ?? []), a.item.format])
      for (const [u, fs] of byUnit) {
        if (fs.length >= 4) expect([u, new Set(fs.slice(0, 4)).size >= 2]).toEqual([u, true])
        for (let i = 1; i < fs.length; i++) expect([u, i, fs[i] !== fs[i - 1]]).toEqual([u, i, true])
      }
    }
  })

  test('queued recheck items come before diagnostic items', () => {
    const queue: QueueEntry[] = [{ kind: 'recheck', skillId: 'rounding', remaining: 2 }]
    let state = emptyState({ queue })
    const student = simStudent(new Set(ALL_UNITS))
    const steps: { skillId: string; context: string }[] = []
    for (let i = 0; i < 4; i++) {
      const step = nextStep(state, 100 + i)!
      steps.push({ skillId: step.item.skillId, context: step.context })
      const at = state.now + 1000
      state = recordResponse({ ...state, now: at }, student(step.item, step.context, at))
    }
    expect(steps.slice(0, 2)).toEqual([{ skillId: 'rounding', context: 'recheck' }, { skillId: 'rounding', context: 'recheck' }])
    expect(steps.slice(2).every(s => s.context === 'diagnostic')).toBe(true)
    expect(state.queue).toEqual([])
    expect(nextItem(emptyState({ queue }), 5)?.skillId).toBe('rounding')
  })

  test('flagged template is never served', () => {
    const flagged = ['place-value.visual', 'mul-facts.symbolic', 'mul-multidigit.word.2x2', 'compare-order.symbolic']
    const r = run(simStudent(new Set(ALL_UNITS), 0.05, 31), emptyState({ flaggedTemplates: flagged }))
    expect(r.asked.length).toBeGreaterThan(20)
    for (const a of r.asked) expect(flagged).not.toContain(a.item.templateId)
    // Control: without flags those templates do get served.
    const control = run(simStudent(new Set(ALL_UNITS), 0.05, 31))
    expect(control.asked.some(a => flagged.includes(a.item.templateId))).toBe(true)
  })

  test('with speechAvailable false, no spokenToTyped items', () => {
    // Knows nothing in number sense, so the engine steps down to type-spoken-numbers.
    const knows = new Set(ALL_UNITS.filter(u => SKILLS.find(s => u.split('#')[0] === s.id)!.strand === 'wholeOps'))
    const noSpeech = run(simStudent(knows, 0.05, 41), emptyState({ settings: { ...SETTINGS, speechAvailable: false } }))
    expect(noSpeech.asked.some(a => a.item.skillId === 'type-spoken-numbers')).toBe(true)
    for (const a of noSpeech.asked) expect(['spokenToTyped', 'writtenToSpoken']).not.toContain(a.item.format)
    // Control: with speech available the same student does get a spoken-to-typed item.
    const speech = run(simStudent(knows, 0.05, 41))
    expect(speech.asked.some(a => a.item.format === 'spokenToTyped')).toBe(true)
  })

  test('nextItem is deterministic for the same state and seed', () => {
    const r = run(simStudent(allBut('mul-facts'), 0.1, 51), emptyState(), 7, 30)
    expect(r.asked.length).toBe(30)
    const a = nextItem(r.state, 1234)
    const reopened = JSON.parse(JSON.stringify(r.state)) as EngineState
    expect(nextItem(reopened, 1234)).toEqual(a)
    expect(nextItem(r.state, 1234)).toEqual(a)
    expect(a).not.toBeNull()
  })

  test('a wrong recheck never demotes a mastered unit (Ruling R16)', () => {
    const done = run(simStudent(new Set(ALL_UNITS))).state
    const before = statuses(done)
    const beforeSkills = skillStatuses(done)
    expect(before.get('mul-facts')?.status).toBe('mastered')
    expect(before.get('add-facts')?.status).toBe('assumed')
    let state: EngineState = { ...done, queue: [{ kind: 'recheck', skillId: 'mul-facts', remaining: 3 }] }
    const forgetful = simStudent(new Set(), 0, 61)
    for (let i = 0; i < 3; i++) {
      const step = nextStep(state, 300 + i)!
      expect(step.context).toBe('recheck')
      const at = state.now + 1000
      state = recordResponse({ ...state, now: at }, forgetful(step.item, step.context, at))
    }
    expect(state.responses.slice(-3).some(x => !x.correct)).toBe(true)
    const after = statuses(state)
    expect(after.get('mul-facts')?.status).toBe('mastered')
    for (const [u, v] of before) if (v.status === 'assumed') expect([u, after.get(u)?.status]).toEqual([u, 'assumed'])
    expect(skillStatuses(state)).toEqual(beforeSkills)
    expect(nextStep(state, 9)).toBeNull()
  })

  test('the mastered latch survives a year of decay and a wrong recheck (Ruling R19)', () => {
    const done = run(simStudent(new Set(ALL_UNITS))).state
    const before = statuses(done)
    const beforeSkills = skillStatuses(done)
    expect(before.get('mul-facts')?.status).toBe('mastered')
    const later = done.now + 365 * 86_400_000
    let state: EngineState = { ...done, now: later, queue: [{ kind: 'recheck', skillId: 'mul-facts', remaining: 1 }] }
    const step = nextStep(state, 400)!
    expect(step.context).toBe('recheck')
    const r = simStudent(new Set(), 0, 91)(step.item, step.context, later)
    expect(r.correct).toBe(false)
    state = recordResponse(state, r)
    const after = statuses(state)
    expect(after.get('mul-facts')?.status).toBe('mastered')
    // Decay still shows in the evidence; only the status is latched.
    expect(after.get('mul-facts')!.evidence!.p).toBeLessThan(before.get('mul-facts')!.evidence!.p)
    for (const [u, v] of before) expect([u, after.get(u)?.status]).toEqual([u, v.status === 'mastered' || v.status === 'assumed' ? v.status : after.get(u)?.status])
    expect(skillStatuses(state)).toEqual(beforeSkills)
    expect(nextStep(state, 9)).toBeNull()
  })

  test('failed spot-check reopens the skill and steps down to its prerequisites (Ruling R17)', () => {
    const knows = allBut('add-multidigit#3x3', 'add-multidigit#4x4', 'add-multidigit#5x5')
    const r = run(simStudent(knows, 0.05, 71))
    expect(r.finished).toBe(true)
    const rs = r.state.responses
    const spotIdx = rs.findIndex(x => x.context === 'spotCheck' && x.item.skillId === 'add-multidigit')
    expect(spotIdx).toBeGreaterThanOrEqual(0)
    expect(rs.some(x => x.context === 'spotCheck' && x.item.skillId === 'add-multidigit' && !x.correct)).toBe(true)
    const later = rs.slice(spotIdx).filter(x => x.context === 'diagnostic')
    expect(later.some(x => x.item.skillId === 'add-multidigit')).toBe(true)
    expect(later.some(x => x.item.skillId === 'add-facts')).toBe(true)
    const st = statuses(r.state)
    expect(st.get('add-multidigit#3x3')?.status).toBe('notYet')
    expect(st.get('add-facts')?.status).toBe('mastered')
    expect(rs.filter(x => unitOf(x.item) === 'add-multidigit#3x3').length).toBeLessThanOrEqual(CONFIG.skillCap)
  })

  test('an unservable queue entry is dropped and the driver loop terminates', () => {
    registerAllTemplates()
    const flagged = templatesFor('rounding').map(t => t.id)
    const start = emptyState({ flaggedTemplates: flagged, queue: [{ kind: 'recheck', skillId: 'rounding', remaining: 2 }] })
    const r = run(simStudent(new Set(ALL_UNITS), 0.05, 81), start)
    expect(r.finished).toBe(true)
    expect(r.state.queue).toEqual([])
    expect(nextItem(r.state, 1)).toBeNull()
    expect(r.asked.some(a => a.item.skillId === 'rounding')).toBe(false)
  })
})
