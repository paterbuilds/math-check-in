import { describe, expect, test } from 'vitest'
import { CONFIG } from '../../src/domain/model/config'
import { SKILLS, STRANDS } from '../../src/domain/skillmap'
import {
  nextItem, nextStep, recordResponse, skillStatuses, skillUnit, SPOT_CHECK_PRIORITY, SPOT_CHECK_QUESTIONS, statuses,
} from '../../src/domain/engine/engine'
import { registerAllTemplates, templatesFor } from '../../src/domain/items'
import type { EngineState, QueueEntry } from '../../src/domain/engine/engine'
import type { ExportFile } from '../../src/storage/exportImport'
import type { Item, Response } from '../../src/domain/types'
import { analyze } from '../../src/domain/engine/analysis'
import { openUnit, skillDone } from '../../src/domain/engine/navigate'
import { allUnits, emptyState, run, SETTINGS, simStudent, T0 } from '../helpers/simStudent'
import type { Run, Student } from '../helpers/simStudent'
import { KNOWS_EVERYTHING_BOUND } from '../helpers/bounds'
import fixture from '../fixtures/stage1-backup.json'

registerAllTemplates()
/** Every measurable unit: plain skills by id, ladder skills by rung. */
const ALL_UNITS: string[] = allUnits()

const allBut = (...drop: string[]): Set<string> => new Set(ALL_UNITS.filter(u => !drop.includes(u)))

const skillOf = (id: string) => SKILLS.find(s => s.id === id)!
const isFraction = (i: Item): boolean => skillOf(i.skillId).strand === 'fractions'
const STAGE1_UNITS = ALL_UNITS.filter(u => ['numberSense', 'wholeOps'].includes(skillOf(u.split('#')[0]).strand))
const FRACTION_UNITS = ALL_UNITS.filter(u => skillOf(u.split('#')[0]).strand === 'fractions')

/**
 * The knows-everything student, with no slips (Stage 5 Task F4). Stages 1–4 used 5% slips and one fixed seed, moved
 * 2 → 11 (Ruling 4-T3) → 17 (Ruling 4-T5) each time new templates shifted the random draws so that the seed slipped
 * where a test assumed it did not. With slip 0 a premise test cannot depend on one lucky seed; the 5% slip behaviour is
 * covered by the 20-seed tests (question bound, not-yet rate).
 */
const knowsEverything = (): Student => simStudent(new Set(ALL_UNITS), 0, 17)

const unitOf = (i: Item): string => skillUnit(i.skillId, i.rungId)

/**
 * Stage 5 Task F4: a test whose random student must avoid some slip or lucky guess states that premise and takes the
 * first `count` student seeds in 1–50 whose run meets it, instead of one fixed seed that new templates can break
 * (their extra questions shift every later random draw). Fails if fewer than `count` seeds meet the premise.
 */
function runsWhere(count: number, premise: (r: Run) => boolean, make: (seed: number) => Run): (Run & { seed: number })[] {
  const out: (Run & { seed: number })[] = []
  for (let seed = 1; seed <= 50 && out.length < count; seed++) {
    const r = make(seed)
    if (premise(r)) out.push({ ...r, seed })
  }
  expect(out.length, 'student seeds in 1–50 meeting the premise').toBe(count)
  return out
}
const firstRunWhere = (premise: (r: Run) => boolean, make: (seed: number) => Run): Run & { seed: number } => runsWhere(1, premise, make)[0]

/** Premise: every answer on these skills went as the student's knowledge says (no slip on a known unit, no lucky guess). */
const noLuck = (r: Run, knows: Set<string>, ...skillIds: string[]): boolean =>
  r.state.responses.every(x => !skillIds.includes(x.item.skillId) || x.correct === knows.has(unitOf(x.item)))

/** Premise: no known unit ended the diagnostic not yet (no two slips on one unit). */
const noKnownNotYet = (r: Run, knows: Set<string>): boolean => {
  const st = statuses(r.diagnosticState)
  return [...knows].every(u => st.get(u)?.status !== 'notYet')
}

/**
 * Knows-everything runs with 5% slips meeting the premise that no unit ends the diagnostic not yet (two slips on one unit
 * stop the walk above it, and its strand then counts as finished, Ruling R8, which the gating checks below do not model).
 */
const knowsEverythingRuns = (count: number, max = 400) =>
  runsWhere(count, x => noKnownNotYet(x, new Set(ALL_UNITS)), seed => run(simStudent(new Set(ALL_UNITS), 0.05, seed), emptyState(), 7, max))

/** The engine's analysis just before response i was given (what navigation saw when it chose item i). */
const analysisBefore = (rs: Response[], i: number) =>
  analyze({ responses: rs.slice(0, i), settings: SETTINGS, flaggedTemplates: [], now: i > 0 ? rs[i - 1].at : T0 })

describe('adaptive engine', () => {
  // Stage 4 Task 5: Negatives adds 7 skills; measured 20-seed max 225 (mean 208.75), so the bound is 225 + 20 = 245.
  // Stage 4 Task 8: four Exponents skills with templates; measured 20-seed max 230 (mean 221.5), still within 245.
  // Stage 4 Task 9: sci-notation added; measured 20-seed max 233 (mean 223.25, min 209), seed 17 230; still within 245.
  // Stage 4 Task 10: Exponents word stories added; measured 20-seed max 233 (mean 224.25, min 209), seed 17 230; within 245.
  // Task 10 fix round 2: room and root stories typed, choices only where every rank is open; seed 17 230 -> 228, mean
  // 224.25 -> 223.95, max 233, min 209.
  // T7 sweep (no single-rule guess in Stage 4 choices): seed 17 228 -> 228, mean 223.95 -> 224.7, max 233 -> 232, min 209.
  // Ruling T8 (sign fair within prompt shapes; tile items ask the power): seed 17 228 -> 228, mean 224.7 -> 223.8, max 232
  // -> 231, min 209. T8 fix round 2 (a negative kept in every operation item; tile slip tagged): unchanged, 228 / 223.8 /
  // 231 / 209.
  // Final review fix wave (× ÷ sign rule, tile question varies, isolation cue): seed 17 228 -> 228, mean 223.8 -> 223.15,
  // max 231, min 209.
  // Stage 5 Task F1 baseline (5% slips, seeds 1–20): seed 17 228, mean 223.15, max 231, min 209. Task F4: the bound is
  // checked over all 20 seeds against KNOWS_EVERYTHING_BOUND. Task I1 (Ruling F7): one bound, the combined measured max
  // + 20 (figures in tests/helpers/bounds.ts).
  test('knows-everything student, 5% slips, seeds 1–20: every run finishes in ≤ KNOWS_EVERYTHING_BOUND questions', () => {
    const counts: number[] = []
    for (let seed = 1; seed <= 20; seed++) {
      const r = run(simStudent(new Set(ALL_UNITS), 0.05, seed))
      expect([seed, r.finished]).toEqual([seed, true])
      expect(nextItem(r.state, 99)).toBeNull()
      counts.push(r.asked.length)
    }
    expect(Math.max(...counts)).toBeLessThanOrEqual(KNOWS_EVERYTHING_BOUND)
  }, 60_000)

  test('knows-everything student (no slips) finishes with every measurable skill mastered or assumed; spot-checks ran and stay assumed', () => {
    const r = run(knowsEverything())
    expect(nextItem(r.state, 99)).toBeNull()
    const st = statuses(r.diagnosticState)
    for (const u of ALL_UNITS) expect([u, st.get(u)?.status]).toEqual([u, expect.stringMatching(/^(mastered|assumed)$/)])
    expect([...st.values()].some(s => s.status === 'assumed')).toBe(true)
    // Spot-checks ran for the assumed priority skills; all answered correctly, so (Ruling R17) those units stay assumed.
    expect(r.finished).toBe(true)
    const spot = r.state.responses.filter(x => x.context === 'spotCheck')
    expect(spot.length).toBeGreaterThan(0)
    // Restates the premise: with no slips every spot-check answer is right.
    expect(spot.every(x => x.correct && !x.idk)).toBe(true)
    const final = statuses(r.state)
    for (const x of spot) expect(final.get(unitOf(x.item))?.status).toBe('assumed')
    for (const u of ALL_UNITS) expect([u, final.get(u)?.status]).toEqual([u, expect.stringMatching(/^(mastered|assumed)$/)])
  })

  test('student who can\'t multiply past 2x2: mul-multidigit#2x2 mastered, #3x2 notYet, #3x3 never asked', () => {
    const knows = allBut('mul-multidigit#3x2', 'mul-multidigit#3x3', 'mul-multidigit#4x3', 'mul-multidigit#5x4')
    // Premise: no slip and no lucky guess on mul-multidigit (Stages 1–4 used student seed 3).
    const r = firstRunWhere(x => noLuck(x, knows, 'mul-multidigit'), seed => run(simStudent(knows, 0.05, seed)))
    const st = statuses(r.state)
    expect(st.get('mul-multidigit#2x2')?.status).toBe('mastered')
    expect(st.get('mul-multidigit#3x2')?.status).toBe('notYet')
    expect(r.asked.some(a => unitOf(a.item) === 'mul-multidigit#3x3')).toBe(false)
    expect(r.asked.some(a => unitOf(a.item) === 'mul-multidigit#4x3')).toBe(false)
  }, 60_000)

  test('student failing mul-facts is stepped down to add-facts and sub-facts', () => {
    // No fractions either: a mastered fraction skill would make the facts below it assumed (e.g. sub-facts).
    const knows = allBut('mul-facts', 'div-facts', 'order-of-ops', ...FRACTION_UNITS,
      ...ALL_UNITS.filter(u => u.startsWith('mul-multidigit#') || u.startsWith('div-long#')))
    // Premise: no slip and no lucky guess on these facts (Stages 1–4 used student seed 5).
    const r = firstRunWhere(x => noLuck(x, knows, 'mul-facts', 'add-facts', 'sub-facts'), seed => run(simStudent(knows, 0.05, seed)))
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
  }, 60_000)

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
    // Several engine seeds: the format drawn for the few type-spoken-numbers questions depends on the seed.
    const seeds = [7, 8, 9, 10]
    for (const seed of seeds) {
      const noSpeech = run(simStudent(knows, 0.05, 41), emptyState({ settings: { ...SETTINGS, speechAvailable: false } }), seed)
      expect(noSpeech.asked.some(a => a.item.skillId === 'type-spoken-numbers')).toBe(true)
      for (const a of noSpeech.asked) expect(['spokenToTyped', 'writtenToSpoken']).not.toContain(a.item.format)
    }
    // Control: with speech available the same student does get a spoken-to-typed item.
    expect(seeds.some(seed => run(simStudent(knows, 0.05, 41), emptyState(), seed).asked.some(a => a.item.format === 'spokenToTyped'))).toBe(true)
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
    const done = run(knowsEverything()).state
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
    const done = run(knowsEverything()).state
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
    // Premise: no slip and no lucky guess on add-multidigit or add-facts (Stages 1–4 used student seed 71).
    const r = firstRunWhere(x => noLuck(x, knows, 'add-multidigit', 'add-facts'), seed => run(simStudent(knows, 0.05, seed)))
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
  }, 60_000)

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


/** Prerequisites of a skill that live in another strand (all of them plain, measurable skills for fractions). */
const otherStrandPrereqs = (id: string): string[] =>
  skillOf(id).prereqs.filter(p => skillOf(p).strand !== skillOf(id).strand && !skillOf(p).teacherCheckOnly)

/** Independent of the engine's navigation: a plain skill is resolved when mastered, not yet, assumed, or capped. */
function resolvedIn(responses: Response[], id: string): boolean {
  expect(skillOf(id).ladder).toBeUndefined()
  const st = statuses(emptyState({ responses, now: responses.length ? responses[responses.length - 1].at : T0 })).get(id)!.status
  return ['mastered', 'notYet', 'assumed'].includes(st) || responses.filter(r => r.item.skillId === id).length >= CONFIG.skillCap
}

/**
 * Ruling R8: the prerequisite's strand had no open unit before response i (its diagnostic walk was finished). A later
 * answer can reopen it (e.g. a mastered fraction skill makes compare-order assumed, so number-line becomes reachable).
 */
const strandFinishedAt = (responses: Response[], i: number, id: string): boolean => {
  registerAllTemplates()
  const prefix = responses.slice(0, i)
  return openUnit(skillOf(id).strand, analyze({ responses: prefix, settings: SETTINGS, flaggedTemplates: [], now: prefix.length ? prefix[i - 1].at : T0 })) === null
}

/**
 * Stage 5 Task F4: the two students below know no skill of a strand after Stage 4 (strand order > 8). A known Stage 5 skill
 * above one they fail would be mastered and make the failed skill assumed (e.g. a Geometry skill needing rounding makes
 * compare-order assumed), which is not the premise these tests are about.
 */
const STAGE5_STRANDS = new Set(STRANDS.filter(s => s.order > 8).map(s => s.id))
const allButUpToStage4 = (...drop: string[]): Set<string> =>
  new Set([...allBut(...drop)].filter(u => !STAGE5_STRANDS.has(skillOf(u.split('#')[0]).strand)))
/** Fails place-value (so compare-order is never tested) and frac-equivalent. */
const R8_STUDENT_UNITS = (): Set<string> => allButUpToStage4('place-value', 'frac-equivalent')
/** Fails the multiplication and division facts and everything built on them, and every fraction skill but frac-meaning. */
const mulFactsStudent = (): Set<string> => allButUpToStage4('mul-facts', 'div-facts', 'order-of-ops',
  ...ALL_UNITS.filter(u => u.startsWith('mul-multidigit#') || u.startsWith('div-long#')),
  ...FRACTION_UNITS.filter(u => u !== 'frac-meaning'))

describe('cross-strand gating and fraction spot-checks', () => {
  const R8_STUDENT = R8_STUDENT_UNITS()

  test('Ruling R15: read-ruler and read-scale-gauge wait while frac-meaning is unresolved and its own other-strand prerequisites are unfinished', () => {
    for (const id of ['read-ruler', 'read-scale-gauge']) expect(otherStrandPrereqs(id)).toContain('frac-meaning')
    for (const [knows, seed] of [[R8_STUDENT, 151], [mulFactsStudent(), 121]] as const) {
      const rs = run(simStudent(knows, 0.05, seed)).state.responses
      let served = 0
      rs.forEach((x, i) => {
        if (x.item.skillId !== 'read-ruler' && x.item.skillId !== 'read-scale-gauge') return
        served++
        const before = rs.slice(0, i)
        if (resolvedIn(before, 'frac-meaning')) return
        // frac-meaning unresolved: its fractions strand may only count as finished when its own prerequisites are settled.
        for (const p of otherStrandPrereqs('frac-meaning')) {
          const ok = resolvedIn(before, p) || strandFinishedAt(rs, i, p)
          expect([seed, x.item.skillId, i, p, ok]).toEqual([seed, x.item.skillId, i, p, true])
        }
      })
      expect(served, `seed ${seed}`).toBeGreaterThan(0)
    }
  })

  test('fresh student: no frac-equivalent item before mul-facts is resolved, no frac-meaning item before div-facts and compare-order are resolved', () => {
    expect(otherStrandPrereqs('frac-equivalent')).toEqual(['mul-facts'])
    expect(otherStrandPrereqs('frac-meaning')).toEqual(['compare-order', 'div-facts'])
    const students = [
      simStudent(new Set(ALL_UNITS), 0.05, 101),
      simStudent(new Set(STAGE1_UNITS), 0.05, 102),
      simStudent(allBut('mul-facts', 'div-facts', 'frac-equivalent', 'frac-meaning'), 0.05, 103),
      simStudent(allBut('place-value', 'frac-equivalent'), 0.05, 104),
    ]
    for (const student of students) {
      const r = run(student)
      const rs = r.state.responses
      let fractionItems = 0
      rs.forEach((x, i) => {
        if (!isFraction(x.item)) return
        fractionItems++
        for (const p of otherStrandPrereqs(x.item.skillId)) {
          const ok = resolvedIn(rs.slice(0, i), p) || strandFinishedAt(rs, i, p)
          expect([x.item.skillId, i, p, ok]).toEqual([x.item.skillId, i, p, true])
        }
      })
      expect(fractionItems).toBeGreaterThan(0)
      // The first fraction question is the strand's entry skill.
      expect(rs.find(x => isFraction(x.item))!.item.skillId).toBe('frac-equivalent')
    }
  })

  test('student failing place-value (compare-order never tested) gets frac-meaning once Number sense is finished (Ruling R8)', () => {
    // Premise: no slip and no lucky guess on place-value or frac-meaning (Stages 1–4 used student seed 151).
    const r = firstRunWhere(x => noLuck(x, R8_STUDENT, 'place-value', 'frac-meaning'), seed => run(simStudent(R8_STUDENT, 0.05, seed)))
    expect(r.finished).toBe(true)
    const rs = r.state.responses
    const st = statuses(r.state)
    expect(st.get('place-value')?.status).toBe('notYet')
    expect(rs.some(x => x.context === 'diagnostic' && x.item.skillId === 'compare-order')).toBe(false)
    const firstMeaning = rs.findIndex(x => x.item.skillId === 'frac-meaning')
    expect(firstMeaning).toBeGreaterThan(0)
    // compare-order was still unresolved then; frac-meaning was served because Number sense had nothing open.
    expect(resolvedIn(rs.slice(0, firstMeaning), 'compare-order')).toBe(false)
    expect(strandFinishedAt(rs, firstMeaning, 'compare-order')).toBe(true)
    expect(st.get('frac-meaning')?.status).toBe('mastered')
  }, 60_000)

  test('student who knows whole numbers but not unlike denominators: frac-add-sub-like mastered, frac-add-sub-unlike notYet', () => {
    const knows = allBut('frac-add-sub-unlike', 'frac-add-sub-mixed')
    // Premise: no slip and no lucky guess on the two skills (Stages 1–4 used student seed 111).
    const r = firstRunWhere(x => noLuck(x, knows, 'frac-add-sub-like', 'frac-add-sub-unlike'), seed => run(simStudent(knows, 0.05, seed)))
    expect(r.finished).toBe(true)
    const st = statuses(r.state)
    expect(st.get('frac-add-sub-like')?.status).toBe('mastered')
    expect(st.get('frac-add-sub-unlike')?.status).toBe('notYet')
  }, 60_000)

  test('student failing mul-facts still reaches fractions once mul-facts is resolved notYet, starting at frac-equivalent and stepping down', () => {
    const knows = mulFactsStudent()
    // Premise: no slip and no lucky guess on mul-facts, frac-equivalent or frac-meaning (Stages 1–4 used student seed 121).
    const r = firstRunWhere(x => noLuck(x, knows, 'mul-facts', 'frac-equivalent', 'frac-meaning'), seed => run(simStudent(knows, 0.05, seed)))
    const rs = r.state.responses
    const st = statuses(r.state)
    expect(st.get('mul-facts')?.status).toBe('notYet')
    const lastMul = rs.map(x => x.item.skillId).lastIndexOf('mul-facts')
    const firstFrac = rs.findIndex(x => isFraction(x.item))
    expect(firstFrac).toBeGreaterThan(lastMul)
    expect(rs[firstFrac].item.skillId).toBe('frac-equivalent')
    expect(st.get('frac-equivalent')?.status).toBe('notYet')
    expect(rs.findIndex(x => x.item.skillId === 'frac-meaning')).toBeGreaterThan(firstFrac)
    expect(st.get('frac-meaning')?.status).toBe('mastered')
  }, 60_000)

  test('nextItem is deterministic for a state in the fractions strand', () => {
    const r = run(simStudent(new Set(ALL_UNITS), 0.1, 131))
    const rs = r.state.responses
    const i = rs.findIndex(x => isFraction(x.item))
    expect(i).toBeGreaterThanOrEqual(0)
    const state = emptyState({ responses: rs.slice(0, i + 1), now: rs[i].at })
    const a = nextItem(state, 4321)
    expect(a).not.toBeNull()
    expect(nextItem(JSON.parse(JSON.stringify(state)) as EngineState, 4321)).toEqual(a)
    expect(nextItem(state, 4321)).toEqual(a)
    // Several steps on: still the same item for the same state and seed, and the walk stays in fractions.
    const later = emptyState({ responses: rs.slice(0, i + 4), now: rs[i + 3].at })
    expect(nextItem(later, 99)).toEqual(nextItem(JSON.parse(JSON.stringify(later)) as EngineState, 99))
  })

  test('a Stage 1-only response history gives the same Stage 1 statuses as before', () => {
    const { backup, expectedStatuses, now } = fixture as unknown as { backup: ExportFile; expectedStatuses: Record<string, string>; now: number }
    const p = backup.profile
    const state: EngineState = { responses: backup.responses, queue: p.queue, flaggedTemplates: p.flags.map(f => f.templateId), settings: p.settings, now }
    const st = statuses(state)
    const stage1 = Object.fromEntries([...st].filter(([k]) => STAGE1_UNITS.includes(k)).map(([k, v]) => [k, v.status]))
    expect(Object.keys(expectedStatuses).sort()).toEqual([...STAGE1_UNITS].sort())
    expect(stage1).toEqual(expectedStatuses)
  })

  test('openUnit falls through to a strand’s second entry skill once the first is resolved', () => {
    expect(STRANDS.find(s => s.id === 'measurement')!.entrySkillIds.slice(0, 2)).toEqual(['time-elapsed', 'money-change'])
    const student = simStudent(new Set(ALL_UNITS), 0, 161)
    /** Answers the queued rechecks (all correct), so only those skills have evidence. */
    const answerRechecks = (queue: QueueEntry[]): EngineState => {
      let state = emptyState({ queue })
      for (let i = 0; state.queue.length > 0; i++) {
        const step = nextStep(state, 600 + i)!
        expect(step.context).toBe('recheck')
        const at = state.now + 1000
        state = recordResponse({ ...state, now: at }, student(step.item, step.context, at))
      }
      return state
    }
    const analysisOf = (st: EngineState) => analyze({ responses: st.responses, settings: SETTINGS, flaggedTemplates: [], now: st.now })
    // sub-across-zeros mastered (money-change's other-strand prerequisite; the multi-digit skills below it are assumed), and
    // number-line mastered: under Ruling S7 time-elapsed also waits on number-line, the other-strand prerequisite of time-read below it.
    const NL: QueueEntry = { kind: 'recheck', skillId: 'number-line', remaining: 6 }
    const control = analysisOf(answerRechecks([NL, { kind: 'recheck', skillId: 'sub-across-zeros', remaining: 6 }]))
    expect(control.skills.get('sub-across-zeros')).toBe('mastered')
    expect(openUnit('measurement', control)?.skillId).toBe('time-elapsed')
    // Now time-elapsed is mastered too: its walk has nowhere to go up, so the next entry, money-change, is open.
    const a = analysisOf(answerRechecks([NL, { kind: 'recheck', skillId: 'sub-across-zeros', remaining: 6 }, { kind: 'recheck', skillId: 'time-elapsed', remaining: 6 }]))
    expect(a.skills.get('time-elapsed')).toBe('mastered')
    expect(skillDone('time-elapsed', a)).toBe(true)
    expect(openUnit('measurement', a)?.skillId).toBe('money-change')
  })

  test('frac-meaning assumed gets a spot-check after the diagnostic; frac-equivalent no longer does', () => {
    // frac-compare mastered on rechecks (not diagnostic), so frac-equivalent and frac-meaning below it are assumed.
    let state = emptyState({ queue: [{ kind: 'recheck', skillId: 'frac-compare', remaining: 6 }] })
    const student = simStudent(new Set(ALL_UNITS), 0, 141)
    for (let i = 0; i < 6; i++) {
      const step = nextStep(state, 500 + i)!
      expect(step.context).toBe('recheck')
      const at = state.now + 1000
      state = recordResponse({ ...state, now: at }, student(step.item, step.context, at))
    }
    expect(statuses(state).get('frac-compare')?.status).toBe('mastered')
    expect(skillStatuses(state).get('frac-equivalent')).toBe('assumed')
    expect(skillStatuses(state).get('frac-meaning')).toBe('assumed')
    const r = run(student, state)
    expect(r.finished).toBe(true)
    expect(r.state.responses.some(x => x.context === 'diagnostic' && x.item.skillId === 'frac-meaning')).toBe(false)
    expect(r.state.responses.filter(x => x.context === 'spotCheck' && x.item.skillId === 'frac-meaning')).toHaveLength(SPOT_CHECK_QUESTIONS)
    expect(r.state.responses.some(x => x.context === 'spotCheck' && x.item.skillId === 'frac-equivalent')).toBe(false)
    expect(SPOT_CHECK_PRIORITY).toEqual(['sub-across-zeros', 'place-value', 'add-multidigit', 'frac-meaning', 'money-count', 'dec-meaning', 'pct-convert', 'neg-meaning', 'exp-meaning', 'perimeter', 'median'])
  })
})

describe('"not yet" needs two misses; spot-checks that fire (Stage 3 §7.4, §9)', () => {
  const misses = (rs: Response[], unit: string): number => rs.filter(r => unitOf(r.item) === unit && (r.idk || !r.correct)).length

  // Explicit timeout: simulated multi-seed diagnostic runs, grown with the Stage 4 strands (near or over 5 s under full-suite load).
  test('knows-everything, 20 seeds: no notYet with < 2 misses; notYet share of tested units ≤ 2%', () => {
    let tested = 0
    let notYet = 0
    for (let seed = 1; seed <= 20; seed++) {
      const r = run(simStudent(new Set(ALL_UNITS), 0.05, seed))
      for (const [u, v] of statuses(r.state)) {
        if (!v.evidence || v.evidence.n === 0) continue
        tested++
        if (v.status !== 'notYet') continue
        notYet++
        expect([seed, u, misses(r.state.responses, u) >= CONFIG.notYetMinMisses]).toEqual([seed, u, true])
        expect(v.evidence.misses).toBe(misses(r.state.responses, u))
      }
    }
    expect(tested).toBeGreaterThan(500)
    expect(notYet / tested).toBeLessThanOrEqual(0.02)
  }, 60_000)

  const spotChecks = (r: Run, id: string): number => r.state.responses.filter(x => x.context === 'spotCheck' && x.item.skillId === id).length

  test('knows-everything: neg-meaning sits below the mastered entry neg-add, is assumed and spot-checked', () => {
    const r = run(knowsEverything())
    const diag = skillStatuses(r.diagnosticState)
    expect(diag.get('neg-add')).toBe('mastered')
    expect(diag.get('neg-meaning')).toBe('assumed')
    expect(r.state.responses.some(x => x.context === 'diagnostic' && x.item.skillId === 'neg-meaning')).toBe(false)
    expect(spotChecks(r, 'neg-meaning')).toBe(SPOT_CHECK_QUESTIONS)
  })

  test('knows-everything: exp-meaning sits below the mastered entry exp-evaluate, is assumed and spot-checked', () => {
    const r = run(knowsEverything())
    const diag = skillStatuses(r.diagnosticState)
    expect(diag.get('exp-evaluate')).toBe('mastered')
    expect(diag.get('exp-meaning')).toBe('assumed')
    expect(r.state.responses.some(x => x.context === 'diagnostic' && x.item.skillId === 'exp-meaning')).toBe(false)
    expect(spotChecks(r, 'exp-meaning')).toBe(SPOT_CHECK_QUESTIONS)
  })

  test('spec §7.3 one entry: knows Stages 1–3 and neg-meaning, fails neg-add: neg-compare, abs-value and neg-mul-div are asked', () => {
    // Walking down from neg-add to the mastered neg-meaning, then up to its dependents, reaches all three (measured over
    // 20 seeds: first asked at questions 73–92, 89–111 and 105–137). A student who also fails neg-meaning is not asked them:
    // the sweep only starts skills whose prerequisites are solid (ruling in the Task 5 report).
    // Premise (Stage 5 Task F4): no slip and no lucky guess on neg-add or neg-meaning; four student seeds from 1–50.
    const knows = allBut('neg-add', 'neg-subtract', 'neg-dec-add-sub')
    for (const r of runsWhere(4, x => noLuck(x, knows, 'neg-add', 'neg-meaning'), seed => run(simStudent(knows, 0.05, seed)))) {
      const seed = r.seed
      expect([seed, skillStatuses(r.diagnosticState).get('neg-add')]).toEqual([seed, 'notYet'])
      for (const id of ['neg-compare', 'abs-value', 'neg-mul-div']) {
        expect([seed, id, r.asked.some(a => a.context === 'diagnostic' && a.item.skillId === id)]).toEqual([seed, id, true])
      }
    }
  }, 60_000)

  test('spec §7.3 one entry (Exponents): sqrt, exp-order-of-ops and sci-notation wait only on exp-evaluate, their prerequisite', () => {
    // All three build on exp-evaluate, the entry. With exp-evaluate solid, failing sqrt still reaches the other two (measured
    // over seeds 1, 3, 4: exp-order-of-ops first asked at Q131–148, sci-notation at Q173–178). With exp-evaluate not yet,
    // none of the three is asked: they wait on an unmet prerequisite, the parent design's step-down behaviour, as for
    // Negatives (Ruling T2), so Exponents keeps the one entry ['exp-evaluate'] (see the Task 9 report).
    const asked = (r: Run, id: string): boolean => r.asked.some(a => a.context === 'diagnostic' && a.item.skillId === id)
    // Premise (Stage 5 Task F4): no slip and no lucky guess on exp-evaluate or sqrt (Stage 4 picked seeds 1, 3, 4 by hand:
    // seed 2 slipped); three student seeds from 1–50, then four for the second student.
    // Ruling F6: both students know no Stage 5 skill (as Ruling F4). A known pythagorean (prerequisite sqrt) would be
    // mastered and made sqrt assumed across strands, which is not this test's premise. (U5-1, Ruling F10: it no longer
    // does — the √ key cuts that edge — but the students stay Stage 1–4 only.)
    const sqrtStudent = allButUpToStage4('sqrt')
    for (const r of runsWhere(3, x => noLuck(x, sqrtStudent, 'exp-evaluate', 'sqrt'), seed => run(simStudent(sqrtStudent, 0.05, seed)))) {
      const seed = r.seed
      const st = skillStatuses(r.diagnosticState)
      expect([seed, st.get('exp-evaluate'), st.get('sqrt')]).toEqual([seed, 'mastered', 'notYet'])
      for (const id of ['exp-order-of-ops', 'sci-notation']) expect([seed, id, asked(r, id)]).toEqual([seed, id, true])
    }
    const expStudent = allButUpToStage4('exp-evaluate')
    for (const r of runsWhere(4, x => noLuck(x, expStudent, 'exp-evaluate'), seed => run(simStudent(expStudent, 0.05, seed)))) {
      const seed = r.seed
      const st = skillStatuses(r.diagnosticState)
      expect([seed, st.get('exp-evaluate')]).toEqual([seed, 'notYet'])
      for (const id of ['sqrt', 'exp-order-of-ops', 'sci-notation']) expect([seed, id, asked(r, id), st.get(id)]).toEqual([seed, id, false, 'untested'])
    }
  }, 60_000)

  test('knows-everything: frac-meaning and money-count are spot-checked when assumed', () => {
    // Fresh run: frac-meaning sits below the mastered entry frac-equivalent, so it is assumed and spot-checked. Every
    // priority skill that ends the diagnostic assumed gets its spot-checks.
    const r = run(knowsEverything())
    const diag = skillStatuses(r.diagnosticState)
    expect(diag.get('frac-meaning')).toBe('assumed')
    for (const id of SPOT_CHECK_PRIORITY) {
      if (diag.get(id) === 'assumed') expect([id, spotChecks(r, id)]).toEqual([id, SPOT_CHECK_QUESTIONS])
    }
    // With money-change mastered first (on rechecks), money-count below it is assumed and gets its spot-checks.
    const student = simStudent(new Set(ALL_UNITS), 0, 171)
    let state = emptyState({ queue: [{ kind: 'recheck', skillId: 'money-change', remaining: 6 }] })
    for (let i = 0; state.queue.length > 0; i++) {
      const step = nextStep(state, 700 + i)!
      expect(step.context).toBe('recheck')
      const at = state.now + 1000
      state = recordResponse({ ...state, now: at }, student(step.item, step.context, at))
    }
    expect(skillStatuses(state).get('money-change')).toBe('mastered')
    expect(skillStatuses(state).get('money-count')).toBe('assumed')
    const m = run(student, state)
    expect(m.finished).toBe(true)
    expect(skillStatuses(m.diagnosticState).get('money-count')).toBe('assumed')
    expect(m.state.responses.some(x => x.context === 'diagnostic' && x.item.skillId === 'money-count')).toBe(false)
    expect(spotChecks(m, 'money-count')).toBe(SPOT_CHECK_QUESTIONS)
  })

  test('Stage 5 (design §7): perimeter and median are spot-checked when assumed', () => {
    // Fresh run: perimeter sits below the mastered entry area-triangle (through area-rect), is assumed (never asked in the
    // diagnostic) and spot-checked.
    const r = run(knowsEverything())
    const diag = skillStatuses(r.diagnosticState)
    expect(diag.get('area-triangle')).toBe('mastered')
    expect(diag.get('perimeter')).toBe('assumed')
    expect(r.state.responses.some(x => x.context === 'diagnostic' && x.item.skillId === 'perimeter')).toBe(false)
    expect(spotChecks(r, 'perimeter')).toBe(SPOT_CHECK_QUESTIONS)
    // median is a Data entry, so a fresh run asks it directly and masters it. With mean mastered first (on rechecks),
    // median below it is assumed and gets its spot-checks.
    expect(diag.get('median')).toBe('mastered')
    const student = simStudent(new Set(ALL_UNITS), 0, 17)
    let state = emptyState({ queue: [{ kind: 'recheck', skillId: 'mean', remaining: 6 }] })
    for (let i = 0; state.queue.length > 0; i++) {
      const step = nextStep(state, 700 + i)!
      expect(step.context).toBe('recheck')
      const at = state.now + 1000
      state = recordResponse({ ...state, now: at }, student(step.item, step.context, at))
    }
    expect(skillStatuses(state).get('mean')).toBe('mastered')
    expect(skillStatuses(state).get('median')).toBe('assumed')
    const m = run(student, state)
    expect(m.finished).toBe(true)
    expect(skillStatuses(m.diagnosticState).get('median')).toBe('assumed')
    expect(m.state.responses.some(x => x.context === 'diagnostic' && x.item.skillId === 'median')).toBe(false)
    expect(spotChecks(m, 'median')).toBe(SPOT_CHECK_QUESTIONS)
  })

  test('U5-1 (Ruling F10): a mastered pythagorean (calculator on, √ key) leaves sqrt untested, not assumed', () => {
    expect(skillOf('pythagorean').calculator).toBe(true)
    expect(skillOf('pythagorean').prereqs).toContain('sqrt')
    expect(skillOf('sqrt').calculatorKey).toBe('√')
    const student = simStudent(new Set(ALL_UNITS), 0, 17)
    let state = emptyState({ queue: [{ kind: 'recheck', skillId: 'pythagorean', remaining: 6 }] })
    for (let i = 0; state.queue.length > 0; i++) {
      const step = nextStep(state, 700 + i)!
      const at = state.now + 1000
      state = recordResponse({ ...state, now: at }, student(step.item, step.context, at))
    }
    const st = skillStatuses(state)
    expect(st.get('pythagorean')).toBe('mastered')
    // Through the uncut edge pythagorean → area-rect, area-rect and perimeter are still assumed.
    expect(st.get('area-rect')).toBe('assumed')
    expect(st.get('perimeter')).toBe('assumed')
    // The cut edge: sqrt, and exp-evaluate and exp-meaning reached only through it, are not assumed.
    expect(st.get('sqrt')).toBe('untested')
    expect(st.get('exp-evaluate')).toBe('untested')
    expect(st.get('exp-meaning')).toBe('untested')
    // Reached through the cut path (sqrt → exp-evaluate → exp-meaning → mul-facts) and an uncut one (area-rect → perimeter
    // → mul-facts; area-rect → mul-multidigit): still assumed.
    expect(st.get('mul-facts')).toBe('assumed')
    expect(st.get('mul-multidigit')).toBe('assumed')
  })

  test('U5-1: knows-everything (no slips) asks sqrt in the diagnostic and masters it; pythagorean is asked too', () => {
    const r = run(knowsEverything())
    const diag = skillStatuses(r.diagnosticState)
    const asked = (id: string): boolean => r.state.responses.some(x => x.context === 'diagnostic' && x.item.skillId === id)
    expect([asked('sqrt'), diag.get('sqrt')]).toEqual([true, 'mastered'])
    expect([asked('pythagorean'), diag.get('pythagorean')]).toEqual([true, 'mastered'])
  })

  // Explicit timeout: simulated multi-seed diagnostic runs, grown with the Stage 4 strands (near or over 5 s under full-suite load).
  test('gating: no dec-add-sub item is asked before money-count, add-multidigit and sub-multidigit are resolved', () => {
    const gates = ['money-count', 'add-multidigit', 'sub-multidigit']
    expect(skillOf('dec-add-sub').prereqs).toContain('money-count')
    let seen = 0
    for (const r of knowsEverythingRuns(6)) {
      const rs = r.state.responses
      rs.forEach((x, i) => {
        if (x.item.skillId !== 'dec-add-sub') return
        seen++
        const an = analysisBefore(rs, i)
        // Known (mastered or assumed, e.g. money-count below a mastered money-change) or done: the spec §7.3 gate.
        for (const g of gates) {
          const st = an.skills.get(g)
          expect([r.seed, g, st === 'mastered' || st === 'assumed' || skillDone(g, an)]).toEqual([r.seed, g, true])
        }
      })
    }
    expect(seen).toBeGreaterThan(0)
  }, 60_000)

  test('Ruling S7: knows decimals, fails frac-equivalent (fractions slowed by failed multiplication facts): frac-meaning is asked, not assumed via dec-add-sub', () => {
    // dec-add-sub waits until frac-meaning (a Fractions prerequisite of dec-meaning, below dec-add-sub) is resolved, so
    // mastering dec-add-sub cannot make frac-meaning assumed before the fraction walk steps down to it.
    // Without the fraction walk slowed, frac-meaning is reached before the Decimals strand opens anyway; mul-facts failing
    // keeps Fractions waiting, which is when dec-add-sub used to get ahead (seed 121 is the original mulFactsStudent case).
    // Premise (Stage 5 Task F4): no slip and no lucky guess on mul-facts or frac-equivalent (a lucky run of guesses can
    // master frac-equivalent, which then makes frac-meaning assumed); five student seeds from 1–50 (Stage 4 used 121–125).
    const knows = mulFactsStudent()
    for (const r of runsWhere(5, x => noLuck(x, knows, 'mul-facts', 'frac-equivalent'), seed => run(simStudent(knows, 0.05, seed)))) {
      const seed = r.seed
      const diagFm = r.state.responses.filter(x => x.context === 'diagnostic' && x.item.skillId === 'frac-meaning').length
      expect([seed, diagFm > 0]).toEqual([seed, true])
      expect([seed, skillStatuses(r.diagnosticState).get('frac-meaning')]).not.toEqual([seed, 'assumed'])
      const firstDecAddSub = r.state.responses.findIndex(x => x.item.skillId === 'dec-add-sub')
      const lastDiagFm = r.state.responses.map(x => x.context === 'diagnostic' && x.item.skillId === 'frac-meaning').lastIndexOf(true)
      expect([seed, firstDecAddSub > lastDiagFm]).toEqual([seed, true])
    }
  }, 60_000)

  test('gating, weak student: no dec-add-sub item before sub-multidigit and money-count are resolved', () => {
    const gates = ['sub-multidigit', 'money-count']
    const knows = allBut('money-count', ...ALL_UNITS.filter(u => u.startsWith('sub-multidigit')))
    let seen = 0
    // Premise (Stage 5 Task F4): no known unit ends the diagnostic not yet; four student seeds from 1–50 (Stage 4 used 31–34).
    for (const r of runsWhere(4, x => noKnownNotYet(x, knows), seed => run(simStudent(knows, 0.05, seed)))) {
      const rs = r.state.responses
      rs.forEach((x, i) => {
        if (x.item.skillId !== 'dec-add-sub') return
        seen++
        const an = analysisBefore(rs, i)
        for (const g of gates) {
          const st = an.skills.get(g)
          expect([r.seed, g, st === 'mastered' || st === 'assumed' || skillDone(g, an)]).toEqual([r.seed, g, true])
        }
      })
    }
    expect(seen).toBeGreaterThan(0)
  }, 60_000)

  test('knows-everything: dec-meaning sits below the mastered entry dec-add-sub, is assumed and spot-checked', () => {
    // dec-add-sub waits on cross-strand gating (money-count and others), so the sweep defers dec-meaning below it; once
    // dec-add-sub is mastered, dec-meaning is assumed without diagnostic questions and gets its spot-checks.
    const r = run(knowsEverything())
    expect(r.finished).toBe(true)
    const diag = skillStatuses(r.diagnosticState)
    expect(diag.get('dec-add-sub')).toBe('mastered')
    expect(diag.get('dec-meaning')).toBe('assumed')
    expect(r.state.responses.some(x => x.context === 'diagnostic' && x.item.skillId === 'dec-meaning')).toBe(false)
    expect(spotChecks(r, 'dec-meaning')).toBe(SPOT_CHECK_QUESTIONS)
    // Restates the premise: with no slips every spot-check answer is right.
    expect(r.state.responses.filter(x => x.context === 'spotCheck' && x.item.skillId === 'dec-meaning').every(x => x.correct)).toBe(true)
  })

  test('knows-everything: pct-convert sits below the mastered entry pct-of-number, is assumed and spot-checked (spec §7.4)', () => {
    // pct-of-number is the percent cluster's entry; once it is mastered, pct-convert below it is assumed without
    // diagnostic questions, so the spot-check (5% is not 0.5) is the only time it is asked.
    const r = run(knowsEverything())
    expect(r.finished).toBe(true)
    const diag = skillStatuses(r.diagnosticState)
    expect(diag.get('pct-of-number')).toBe('mastered')
    expect(diag.get('pct-convert')).toBe('assumed')
    expect(r.state.responses.some(x => x.context === 'diagnostic' && x.item.skillId === 'pct-convert')).toBe(false)
    expect(spotChecks(r, 'pct-convert')).toBe(SPOT_CHECK_QUESTIONS)
    // Restates the premise: with no slips every spot-check answer is right.
    expect(r.state.responses.filter(x => x.context === 'spotCheck' && x.item.skillId === 'pct-convert').every(x => x.correct)).toBe(true)
  })

  // Explicit timeout: simulated multi-seed diagnostic runs, grown with the Stage 4 strands (near or over 5 s under full-suite load).
  test('knows-everything, several seeds: pct-meaning (two levels below the waiting entry pct-of-number) is not asked before it', () => {
    // pct-of-number waits on dec-multiply and dec-frac-convert; the sweep defers its whole same-strand closure, not only
    // pct-convert, so pct-meaning is assumed below it or only asked after the entry.
    for (const r of knowsEverythingRuns(6)) {
      const seed = r.seed
      const diag = r.state.responses.filter(x => x.context === 'diagnostic')
      const firstEntry = diag.findIndex(x => x.item.skillId === 'pct-of-number')
      const firstMeaning = diag.findIndex(x => x.item.skillId === 'pct-meaning')
      expect([seed, firstEntry >= 0]).toEqual([seed, true])
      expect([seed, firstMeaning === -1 || firstMeaning > firstEntry]).toEqual([seed, true])
    }
  }, 60_000)

  // Explicit timeout: simulated multi-seed diagnostic runs, grown with the Stage 4 strands (near or over 5 s under full-suite load).
  test('gating: no Ratios and percent item before the cross-strand prerequisites below it (its Decimals ones included) are resolved', () => {
    // Ruling S7: a skill waits on the other-strand prerequisites of every same-strand skill below it, so unit-rate waits on
    // dec-divide and on frac-equivalent (through ratio-meaning).
    const closure = (id: string): string[] => {
      const seen = new Set([id]), todo = [id]
      while (todo.length) for (const p of skillOf(todo.pop()!).prereqs) if (!seen.has(p) && skillOf(p).strand === 'ratiosPercent') { seen.add(p); todo.push(p) }
      return [...seen]
    }
    const gatesOf = (id: string): string[] => [...new Set(closure(id).flatMap(otherStrandPrereqs))]
    expect(gatesOf('unit-rate')).toEqual(expect.arrayContaining(['dec-divide', 'frac-equivalent']))
    let decimalGates = 0
    const seenSkills = new Set<string>()
    for (const r of knowsEverythingRuns(6)) {
      const rs = r.state.responses
      rs.forEach((x, i) => {
        // Gating is navigation (spec §7.3). A queued spot-check (§7.4) is exempt: a dec-meaning spot-check slip can reopen
        // dec-meaning just before the queued pct-convert spot-check (Stage 4 seed 6), as with money-count (Ruling S5).
        if (skillOf(x.item.skillId).strand !== 'ratiosPercent' || x.context === 'spotCheck') return
        seenSkills.add(x.item.skillId)
        const an = analysisBefore(rs, i)
        for (const g of gatesOf(x.item.skillId)) {
          if (skillOf(g).strand === 'decimals') decimalGates++
          const st = an.skills.get(g)
          expect([r.seed, x.item.skillId, g, st === 'mastered' || st === 'assumed' || skillDone(g, an)]).toEqual([r.seed, x.item.skillId, g, true])
        }
      })
    }
    expect([...seenSkills]).toEqual(expect.arrayContaining(['proportion', 'unit-rate', 'pct-of-number', 'pct-change']))
    expect(decimalGates).toBeGreaterThan(0)
  }, 60_000)

  // Explicit timeout: simulated multi-seed diagnostic runs, grown with the Stage 4 strands (near or over 5 s under full-suite load).
  test('gating: no neg-dec-add-sub item before dec-add-sub is resolved (mastered, assumed or done; rule 3-S4)', () => {
    let seen = 0
    for (const r of knowsEverythingRuns(6, 500)) {
      const rs = r.state.responses
      rs.forEach((x, i) => {
        if (x.item.skillId !== 'neg-dec-add-sub' || x.context === 'spotCheck') return
        seen++
        const an = analysisBefore(rs, i)
        const st = an.skills.get('dec-add-sub')
        expect([r.seed, st === 'mastered' || st === 'assumed' || skillDone('dec-add-sub', an)]).toEqual([r.seed, true])
      })
    }
    expect(seen).toBeGreaterThan(0)
  }, 60_000)

  test('gating: no sci-notation item before dec-multiply and neg-meaning are resolved (mastered, assumed or done)', () => {
    let seen = 0
    for (const r of knowsEverythingRuns(6, 500)) {
      const rs = r.state.responses
      rs.forEach((x, i) => {
        if (x.item.skillId !== 'sci-notation' || x.context === 'spotCheck') return
        seen++
        const an = analysisBefore(rs, i)
        for (const g of ['dec-multiply', 'neg-meaning']) {
          const st = an.skills.get(g)
          expect([r.seed, g, st === 'mastered' || st === 'assumed' || skillDone(g, an)]).toEqual([r.seed, g, true])
        }
      })
    }
    expect(seen).toBeGreaterThan(0)
  }, 60_000)

  // Explicit timeout: simulated multi-seed diagnostic runs, grown with the Stage 4 strands (near or over 5 s under full-suite load).
  test('fresh knows-everything runs, seeds 1–20: money-count waits for the gated entry money-change, ends assumed and is spot-checked', () => {
    // The final sweep defers a same-strand prerequisite of an entry skill still waiting on cross-strand gating, so
    // money-change (waiting on sub-across-zeros) is asked first and money-count below it is assumed once it is mastered.
    // Premise: money-change mastered in the diagnostic; the property is checked on every seed of 1–20 meeting it, and at
    // least 15 must (Stages 1–4 measured 18 or more; Stage 5 Task F4 lowered the guard so new templates cannot break it).
    let assumed = 0
    for (let seed = 1; seed <= 20; seed++) {
      const r = run(simStudent(new Set(ALL_UNITS), 0.05, seed))
      expect([seed, r.finished]).toEqual([seed, true])
      const diag = skillStatuses(r.diagnosticState)
      if (diag.get('money-change') !== 'mastered') continue
      expect([seed, diag.get('money-count')]).toEqual([seed, 'assumed'])
      // During the diagnostic money-count is never asked. (A slip on a spot-check reopens it afterwards, Ruling R17.)
      expect([seed, r.diagnosticState.responses.some(x => x.context === 'diagnostic' && x.item.skillId === 'money-count')]).toEqual([seed, false])
      expect([seed, spotChecks(r, 'money-count')]).toEqual([seed, SPOT_CHECK_QUESTIONS])
      assumed++
    }
    expect(assumed).toBeGreaterThanOrEqual(15)
    const r = run(knowsEverything())
    expect(skillStatuses(r.diagnosticState).get('money-count')).toBe('assumed')
    expect(spotChecks(r, 'money-count')).toBe(SPOT_CHECK_QUESTIONS)
  }, 60_000)
})
