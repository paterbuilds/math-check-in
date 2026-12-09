import { recordResponse, skillStatuses } from '../../src/domain/engine/engine'
import type { EngineState } from '../../src/domain/engine/engine'
import { generateItem, registerAllTemplates } from '../../src/domain/items'
import type { Format, Response } from '../../src/domain/types'
import { applyRecheckResult, enqueueRechecks, recheckResult, RECHECK_QUESTIONS } from '../../src/ui/teacher/rechecks'
import { mkProfile } from '../storage/helpers'

registerAllTemplates()

const settings = { ...mkProfile().settings, speechAvailable: false }
const NOW = 1_800_000_000_000
const FORMATS: Format[] = ['symbolic', 'word', 'visual']

let n = 0
/** A mul-facts response, right or "I don't know", in the given context. */
function resp(i: number, right: boolean, context: Response['context']): Response {
  const item = generateItem('mul-facts', { seed: 100 + i, format: FORMATS[i % 3], choices: 4 })
  const a = item.answer
  const given = a.kind === 'choice' ? a.choiceId : String(a.value)
  return {
    id: `r${String(n++).padStart(7, '0')}-x`, itemId: item.id, item, given: right ? given : null, idk: !right, correct: right,
    ms: 1500, at: NOW - 100_000 + i * 1000, sessionId: 's', context,
  }
}

const base = (responses: Response[] = [], queue = enqueueRechecks(mkProfile(), [{ skillId: 'mul-facts' }]).queue): EngineState =>
  ({ responses, queue, flaggedTemplates: [], settings, now: NOW })

/** Records the recheck answers one by one; returns the result of the answer that finished the entry. */
function runRecheck(start: EngineState, rights: boolean[]) {
  let state = start
  let last = null
  rights.forEach((right, j) => {
    const r = resp(50 + j, right, 'recheck')
    const next = recordResponse(state, r)
    last = recheckResult(state, next, r)
    if (j < rights.length - 1) expect(last).toBeNull()
    state = next
  })
  return { state, result: last as ReturnType<typeof recheckResult> }
}

test('enqueueRechecks adds 4-question recheck entries and skips ones already waiting', () => {
  const p = enqueueRechecks(mkProfile(), [{ skillId: 'mul-facts' }, { skillId: 'mul-multidigit', rungId: '3x2' }])
  expect(RECHECK_QUESTIONS).toBe(4)
  expect(p.queue).toEqual([
    { kind: 'recheck', skillId: 'mul-facts', remaining: 4 },
    { kind: 'recheck', skillId: 'mul-multidigit', rungId: '3x2', remaining: 4 },
  ])
  expect(enqueueRechecks(p, [{ skillId: 'mul-facts' }]).queue).toHaveLength(2)
})

test('a diagnostic answer is not a recheck result', () => {
  const s = base()
  const r = resp(1, true, 'diagnostic')
  expect(recheckResult(s, recordResponse(s, r), r)).toBeNull()
})

test('a failed recheck on a mastered skill is slipped, stays mastered, and is flagged once', () => {
  const history = [0, 1, 2, 3, 4].map(i => resp(i, true, 'diagnostic'))
  const start = base(history)
  expect(skillStatuses(start).get('mul-facts')).toBe('mastered')
  const { state, result } = runRecheck(start, [false, false, false, false])
  expect(result).toMatchObject({ skillId: 'mul-facts', before: 'mastered', slipped: true, moved: false })
  expect(result!.raw).not.toBe('mastered')
  expect(skillStatuses(state).get('mul-facts')).toBe('mastered')
  const p = applyRecheckResult(applyRecheckResult(mkProfile(), result!, NOW), result!, NOW)
  expect(p.slipped).toEqual(['mul-facts'])
  expect(p.notices?.map(x => x.text)).toContain('Multiplication facts slipped — review')
})

test('a recheck that masters a skill reports the move and clears its manual zone and Learning now place (R18)', () => {
  const { result } = runRecheck(base(), [true, true, true, true])
  expect(result).toMatchObject({ skillId: 'mul-facts', moved: true, slipped: false, skillMastered: true })
  expect(result!.before).not.toBe('mastered')
  const p = applyRecheckResult(mkProfile({ learningNow: ['mul-facts', 'add-facts'], manualZones: { 'mul-facts': 'notYet', 'add-facts': 'canDo' } }), result!, NOW)
  expect(p.learningNow).toEqual(['add-facts'])
  expect(p.manualZones).toEqual({ 'add-facts': 'canDo' })
  expect(p.slipped).toEqual([])
  expect(p.notices?.map(x => x.text)).toEqual(['Multiplication facts moved to Can do'])
})

test('a recheck that neither masters nor slips changes nothing', () => {
  const { result } = runRecheck(base(), [true, false, true, false])
  expect(result).toMatchObject({ moved: false, slipped: false })
  const p0 = mkProfile({ learningNow: ['mul-facts'] })
  expect(applyRecheckResult(p0, result!, NOW)).toEqual(p0)
})
