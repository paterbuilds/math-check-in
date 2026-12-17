import { describe, expect, test } from 'vitest'
import { SKILLS, STRANDS, buildGraph } from '../../src/domain/skillmap'
import { skillUnit } from '../../src/domain/engine/engine'
import { applyRecheck, needsMoreEvidence, strandLevel, struggleBoundary, zones } from '../../src/domain/profile/derive'
import { factGrid } from '../../src/domain/profile/facts'
import { errorMix, ladderSummary, stepSkippingFlag, unsimplifiedCount } from '../../src/domain/profile/ladders'
import type { Zone } from '../../src/domain/profile/derive'
import type { SkillStatus } from '../../src/domain/model/bkt'
import type { ErrorType, Response } from '../../src/domain/types'

const graph = buildGraph(SKILLS)
const st = (o: Record<string, SkillStatus>): Map<string, SkillStatus> => new Map(Object.entries(o))
const measurable = SKILLS.filter(s => !s.teacherCheckOnly).map(s => s.id)
const all = (status: SkillStatus): Map<string, SkillStatus> => new Map(measurable.map(id => [id, status]))

describe('zones', () => {
  test('mastered and assumed are canDo; skill with all prereqs done is readyNext; else notYet', () => {
    const z = zones(st({ 'place-value': 'mastered', 'add-facts': 'assumed', 'add-multidigit': 'unsure' }), [], {})
    expect(z['place-value']).toBe('canDo')
    expect(z['add-facts']).toBe('canDo')
    expect(z['add-multidigit']).toBe('readyNext') // prereqs add-facts (assumed) + place-value (mastered)
    expect(z['sub-multidigit']).toBe('notYet') // sub-facts untested
  })
  test('failed (notYet) skill with met prereqs is readyNext; roots with no prereqs are readyNext', () => {
    const z = zones(st({ 'type-spoken-numbers': 'notYet' }), [], {})
    expect(z['type-spoken-numbers']).toBe('readyNext')
    expect(z['add-facts']).toBe('readyNext')
  })
  test('teacherCheckOnly skills are excluded', () => {
    expect('read-numbers' in zones(all('mastered'), [], {})).toBe(false)
  })
  test('teacher-placed learningNow beats derived zone but not mastered', () => {
    const z = zones(st({ 'place-value': 'mastered', 'add-multidigit': 'unsure' }), ['add-multidigit', 'place-value', 'sub-multidigit'], {})
    expect(z['add-multidigit']).toBe('learningNow')
    expect(z['sub-multidigit']).toBe('learningNow') // even with unmet prereqs
    expect(z['place-value']).toBe('canDo')
  })
  test('manual override beats everything', () => {
    const manual: Record<string, Zone> = { 'place-value': 'notYet', 'add-facts': 'learningNow' }
    const z = zones(st({ 'place-value': 'mastered' }), ['add-facts'], manual)
    expect(z['place-value']).toBe('notYet')
    expect(z['add-facts']).toBe('learningNow')
  })
  test('needsMoreEvidence marks only unsure', () => {
    expect(needsMoreEvidence('unsure')).toBe(true)
    expect(needsMoreEvidence('notYet')).toBe(false)
  })
})

describe('struggleBoundary', () => {
  test('lowest readyNext skill tested notYet, per strand', () => {
    const b = struggleBoundary(st({ 'place-value': 'mastered', 'add-facts': 'mastered', 'add-multidigit': 'notYet', 'sub-facts': 'mastered', 'sub-multidigit': 'notYet' }), graph)
    expect(b.wholeOps).toBe('add-multidigit')
  })
  test('a notYet skill with unmet prereqs is not the boundary; null when none', () => {
    const b = struggleBoundary(st({ 'place-value': 'mastered', 'add-multidigit': 'notYet' }), graph)
    expect(b.wholeOps).toBeNull() // add-facts not mastered, so add-multidigit is notYet zone
    expect(b.numberSense).toBeNull()
  })
  test('struggleBoundary has a key for every strand', () => {
    expect(Object.keys(struggleBoundary(st({}), graph)).sort()).toEqual(STRANDS.map(s => s.id).sort())
  })
  test('untested/unsure readyNext skills are not boundaries', () => {
    expect(struggleBoundary(st({ 'place-value': 'unsure' }), graph).numberSense).toBeNull()
  })
})

describe('strandLevel', () => {
  test('endpoints: none → 0, all → 6', () => {
    expect(strandLevel(all('untested'), graph, 'wholeOps')).toEqual({ level: 0, of: 6 })
    expect(strandLevel(all('mastered'), graph, 'wholeOps')).toEqual({ level: 6, of: 6 })
    expect(strandLevel(all('assumed'), graph, 'numberSense')).toEqual({ level: 6, of: 6 })
  })
  test('counts only the solid run before the first non-mastered skill in topo order', () => {
    const order = graph.topo().filter(id => graph.byStrand('wholeOps').includes(id))
    const m = all('mastered')
    m.set(order[1], 'notYet')
    const n = order.length
    expect(strandLevel(m, graph, 'wholeOps').level).toBe(Math.floor((1 * 6) / n))
    const m2 = all('mastered')
    m2.set(order[n - 1], 'notYet')
    expect(strandLevel(m2, graph, 'wholeOps').level).toBe(Math.floor(((n - 1) * 6) / n))
  })
})

const U = (rung: string, status: SkillStatus) => [skillUnit('mul-multidigit', rung), { status }] as const
describe('ladderSummary', () => {
  const rungs = SKILLS.find(s => s.id === 'mul-multidigit')!.ladder!
  const l = (i: number) => rungs[i].label
  test('exact text with solid and break rungs', () => {
    const u = new Map([U(rungs[0].id, 'mastered'), U(rungs[1].id, 'mastered'), U(rungs[2].id, 'notYet')])
    const r = ladderSummary(u, 'mul-multidigit')
    expect(r).toEqual({ solidThrough: rungs[1].id, breaksAt: rungs[2].id, text: `Solid through ${l(1)}, breaks down at ${l(2)}` })
  })
  test('solid only, break only, nothing', () => {
    expect(ladderSummary(new Map([U(rungs[0].id, 'mastered'), U(rungs[1].id, 'unsure')]), 'mul-multidigit').text).toBe(`Solid through ${l(0)}`)
    const b = ladderSummary(new Map([U(rungs[0].id, 'notYet')]), 'mul-multidigit')
    expect(b).toEqual({ solidThrough: null, breaksAt: rungs[0].id, text: `Breaks down at ${l(0)}` })
    expect(ladderSummary(new Map(), 'mul-multidigit')).toEqual({ solidThrough: null, breaksAt: null, text: 'Not enough evidence yet' })
  })
  test('the exact example text', () => {
    const u = new Map([U('2x1', 'mastered'), U('2x2', 'mastered'), U('3x2', 'notYet')])
    expect(ladderSummary(u, 'mul-multidigit').text).toBe('Solid through 2-digit × 2-digit, breaks down at 3-digit × 2-digit')
  })
})

let seq = 0
function resp(over: { skillId?: string; rungId?: string; factKey?: string; correct?: boolean; ms?: number; at?: number; error?: ErrorType; idk?: boolean }): Response {
  return {
    id: `r${seq++}`, itemId: 'i', item: { skillId: over.skillId ?? 'mul-facts', rungId: over.rungId, factKey: over.factKey, format: 'symbolic' } as Response['item'],
    given: '1', idk: over.idk ?? false, correct: over.correct ?? true, error: over.error, ms: over.ms ?? 1000, at: over.at ?? seq, sessionId: 's', context: 'diagnostic',
  }
}

describe('factGrid', () => {
  const k = '7×8'
  test('fast correct → fluent', () => {
    expect(factGrid([resp({ factKey: k, ms: 1500 }), resp({ factKey: k, ms: 2000 })], '×', 1)[k]).toBe('fluent')
  })
  test('correct at 6s → slow; with multiplier 2.5 → fluent', () => {
    const rs = [resp({ factKey: k, ms: 6000 }), resp({ factKey: k, ms: 6000 })]
    expect(factGrid(rs, '×', 1)[k]).toBe('slow')
    expect(factGrid(rs, '×', 2.5)[k]).toBe('fluent')
  })
  test('a single fast correct attempt is slow, not fluent (R20)', () => {
    expect(factGrid([resp({ factKey: k, ms: 500 })], '×', 1)[k]).toBe('slow')
  })
  test('a wrong answer in the last two → notYet; only last 2 count', () => {
    expect(factGrid([resp({ factKey: k, at: 1 }), resp({ factKey: k, correct: false, at: 2 })], '×', 1)[k]).toBe('notYet')
    expect(factGrid([resp({ factKey: k, correct: false, at: 1 }), resp({ factKey: k, at: 2 })], '×', 1)[k]).toBe('slow') // last right, not two in a row
    expect(factGrid([resp({ factKey: k, correct: false, at: 1 }), resp({ factKey: k, at: 2 }), resp({ factKey: k, at: 3 })], '×', 1)[k]).toBe('fluent')
  })
  test('filters by op, ignores non-fact responses, sorts by time', () => {
    const g = factGrid([resp({ factKey: '3+4' }), resp({}), resp({ factKey: k, correct: false, at: 9 }), resp({ factKey: k, at: 5 })], '×', 1)
    expect(Object.keys(g)).toEqual([k])
    expect(g[k]).toBe('notYet')
  })
  test('uses answer order (sequence ids win over a clock that moved backwards) (R25/R33)', () => {
    const a = { ...resp({ factKey: k, at: 50 }), id: 'r0000001-a' }
    const b = { ...resp({ factKey: k, correct: false, at: 10 }), id: 'r0000002-b' }
    expect(factGrid([a, b], '×', 1)[k]).toBe('notYet')
  })
  test('subtraction keys use the plain minus', () => {
    const r = () => resp({ factKey: '9-4', skillId: 'sub-facts' })
    expect(factGrid([r(), r()], '-', 1)['9-4']).toBe('fluent')
  })
})

describe('errorMix', () => {
  test('counts wrong answers by type for the skill; idk and correct excluded', () => {
    const rs = [
      resp({ skillId: 'add-multidigit', correct: false, error: 'regrouping' }),
      resp({ skillId: 'add-multidigit', correct: false, error: 'regrouping' }),
      resp({ skillId: 'add-multidigit', correct: false }),
      resp({ skillId: 'add-multidigit', correct: false, idk: true }),
      resp({ skillId: 'add-multidigit' }),
      resp({ skillId: 'sub-multidigit', correct: false, error: 'fact' }),
    ]
    expect(errorMix(rs, 'add-multidigit')).toEqual({ fact: 0, regrouping: 2, placeValue: 0, lostTrack: 0, concept: 0, wholeNumberThinking: 0, unitConversion: 0, sign: 0, formula: 0, misread: 0, unknown: 1 })
  })
  test('counts the Stage 2 error types', () => {
    const rs = [resp({ skillId: 'frac-add-sub-unlike', correct: false, error: 'wholeNumberThinking' })]
    expect(errorMix(rs, 'frac-add-sub-unlike').wholeNumberThinking).toBe(1)
  })
})

describe('stepSkippingFlag', () => {
  const rungs = SKILLS.find(s => s.id === 'add-multidigit')!.ladder!
  const low = rungs[0].id, high = rungs.find(r => r.digitsA >= 3)!.id
  const lowOk = (n: number) => Array.from({ length: n }, () => resp({ skillId: 'add-multidigit', rungId: low }))
  const hiWrong = (e: ErrorType, n: number) => Array.from({ length: n }, () => resp({ skillId: 'add-multidigit', rungId: high, correct: false, error: e }))
  test('true when high-rung errors are mostly regrouping/lostTrack and the lowest rung is clean', () => {
    expect(stepSkippingFlag([...lowOk(8), ...hiWrong('regrouping', 3), ...hiWrong('lostTrack', 1), ...hiWrong('fact', 2)])).toBe(true) // 4/6
  })
  test('false when those errors are under 40%', () => {
    expect(stepSkippingFlag([...lowOk(8), ...hiWrong('regrouping', 2), ...hiWrong('fact', 4)])).toBe(false) // 2/6
  })
  test('false when the lowest rung is shaky (>= 25% errors)', () => {
    const shaky = [...lowOk(3), resp({ skillId: 'add-multidigit', rungId: low, correct: false })] // 25%
    expect(stepSkippingFlag([...shaky, ...hiWrong('regrouping', 4)])).toBe(false)
  })
  test('false with no high-rung errors or no lowest-rung data', () => {
    expect(stepSkippingFlag(lowOk(5))).toBe(false)
    expect(stepSkippingFlag(hiWrong('regrouping', 4))).toBe(false)
  })
})

describe('applyRecheck', () => {
  test('mastered never demotes; flags slipped', () => {
    expect(applyRecheck('mastered', 'notYet')).toEqual({ status: 'mastered', slipped: true })
    expect(applyRecheck('mastered', 'unsure')).toEqual({ status: 'mastered', slipped: true })
  })
  test('otherwise takes next without a slip', () => {
    expect(applyRecheck('notYet', 'mastered')).toEqual({ status: 'mastered', slipped: false })
    expect(applyRecheck('mastered', 'mastered')).toEqual({ status: 'mastered', slipped: false })
    expect(applyRecheck('unsure', 'notYet')).toEqual({ status: 'notYet', slipped: false })
  })
})

describe('unsimplifiedCount', () => {
  test('counts only correct noted answers of that skill', () => {
    const noted = (o: Parameters<typeof resp>[0], note?: 'unsimplified'): Response => ({ ...resp(o), ...(note ? { note } : {}) })
    const rs = [
      noted({ skillId: 'frac-simplify' }, 'unsimplified'), noted({ skillId: 'frac-simplify' }, 'unsimplified'),
      noted({ skillId: 'frac-simplify' }), noted({ skillId: 'frac-simplify', correct: false }, 'unsimplified'),
      noted({ skillId: 'frac-add-sub-like' }, 'unsimplified'),
    ]
    expect(unsimplifiedCount(rs, 'frac-simplify')).toBe(2)
  })
})
