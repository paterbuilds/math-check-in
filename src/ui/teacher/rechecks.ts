import { analyze, GRAPH, priorFor, skillUnit, unitFor } from '../../domain/engine/analysis'
import type { EngineState } from '../../domain/engine/engine'
import { registerAllTemplates } from '../../domain/items'
import { classify, foldEvidence } from '../../domain/model/bkt'
import type { SkillStatus } from '../../domain/model/bkt'
import { applyRecheck } from '../../domain/profile/derive'
import type { Response } from '../../domain/types'
import type { Profile, RecheckRecord } from '../../storage/db'

/** Questions in one recheck. */
export const RECHECK_QUESTIONS = 4

export interface RecheckTarget { skillId: string; rungId?: string }

/** "Multiplication facts", or "Multi-digit multiplication, 3-digit × 2-digit" for one rung. */
export function recheckLabel(skillId: string, rungId?: string): string {
  const s = GRAPH.get(skillId)
  const rung = rungId === undefined ? undefined : s.ladder?.find(r => r.id === rungId)
  return rung ? `${s.name}, ${rung.label}` : s.name
}

const unitKey = (skillId: string, rungId?: string): string => unitFor(skillId, rungId).key

/** Queues a RECHECK_QUESTIONS-question recheck per target; a unit that already has a recheck waiting is skipped. */
export function enqueueRechecks(p: Profile, targets: RecheckTarget[]): Profile {
  const queue = [...p.queue]
  for (const t of targets) {
    const key = unitKey(t.skillId, t.rungId)
    if (queue.some(e => e.kind === 'recheck' && e.remaining > 0 && unitKey(e.skillId, e.rungId) === key)) continue
    queue.push({ kind: 'recheck', skillId: t.skillId, ...(t.rungId !== undefined ? { rungId: t.rungId } : {}), remaining: RECHECK_QUESTIONS })
  }
  return { ...p, queue }
}

export interface RecheckResult {
  skillId: string
  rungId?: string
  label: string
  /** The unit's (latched) status before this recheck's answers. */
  before: SkillStatus
  /** Ruling R26: the unit's status from all its answers with no mastered latch. */
  raw: SkillStatus
  /** Was mastered, the raw status no longer is: flag "slipped — review"; the skill stays in Can do. */
  slipped: boolean
  /** Was not mastered and now is (latched). */
  mastered: boolean
  /** Newly mastered and not assumed before (assumed skills are already in Can do): show the moved notice. */
  moved: boolean
  /** The skill as a whole is now mastered (for a ladder skill: its starting rung), so it leaves manual and Learning now places. */
  skillMastered: boolean
}

type Judgement = Pick<RecheckResult, 'before' | 'raw' | 'slipped' | 'mastered' | 'moved' | 'skillMastered'>

/**
 * Judges one finished recheck batch. `state.responses` ends with the batch (nothing after it); `batch` holds its ids.
 * before = the unit's latched status from everything before the batch; raw = all the unit's answers with no latch (R26),
 * folded from the same prior the engine used for the unit (priorFor, R28).
 */
function judgeBatch(state: EngineState, key: string, skillId: string, batch: Set<string>): Judgement {
  registerAllTemplates()
  const prev = analyze({ ...state, responses: state.responses.filter(x => !batch.has(x.id)) })
  const cur = analyze(state)
  const info = cur.units.get(key)
  const unitRs = state.responses.filter(x => skillUnit(x.item.skillId, x.item.rungId) === key)
  const before = prev.units.get(key)?.status ?? 'untested'
  const raw = classify(foldEvidence(info?.prior ?? priorFor(false), unitRs, state.now), false)
  const mastered = before !== 'mastered' && info?.status === 'mastered'
  return {
    before, raw, slipped: applyRecheck(before, raw).slipped, mastered,
    moved: mastered && before !== 'assumed',
    skillMastered: cur.skills.get(skillId) === 'mastered',
  }
}

const recheckAnswers = (rs: Response[], key: string): Response[] =>
  rs.filter(x => x.context === 'recheck' && skillUnit(x.item.skillId, x.item.rungId) === key)

/**
 * Ruling R26. `before` and `after` are the engine states either side of recordResponse(before, r). Returns a result only
 * when r is the answer that finished a recheck entry (its remaining reached 0); otherwise null.
 * The batch is the unit's last RECHECK_QUESTIONS recheck answers, so an earlier recheck counts as history, not as this one.
 */
export function recheckResult(before: EngineState, after: EngineState, r: Response): RecheckResult | null {
  if (r.context !== 'recheck') return null
  const key = skillUnit(r.item.skillId, r.item.rungId)
  const entry = before.queue.find(e => e.remaining > 0 && e.kind === 'recheck' && unitKey(e.skillId, e.rungId) === key)
  if (!entry || entry.remaining !== 1) return null
  const batch = new Set(recheckAnswers(after.responses, key).slice(-RECHECK_QUESTIONS).map(x => x.id))
  const { skillId } = r.item
  return {
    skillId, ...(r.item.rungId !== undefined ? { rungId: r.item.rungId } : {}), label: recheckLabel(skillId, r.item.rungId),
    ...judgeBatch(after, key, skillId, batch),
  }
}

/** The stored outcome of one finished recheck (R30). */
export const recheckOutcome = (res: RecheckResult): RecheckRecord['result'] =>
  res.slipped ? 'slipped' : res.raw === 'mastered' || res.mastered ? 'mastered' : 'notYet'

/**
 * Records a finished recheck: always a recheckHistory entry (R30); then the slipped flag and notice, or (newly mastered)
 * the moved notice unless it was assumed, and the R18 clean-up.
 */
export function applyRecheckResult(p0: Profile, res: RecheckResult, at: number): Profile {
  const record: RecheckRecord = { skillId: res.skillId, ...(res.rungId !== undefined ? { rungId: res.rungId } : {}), at, result: recheckOutcome(res) }
  const p: Profile = { ...p0, recheckHistory: [...(p0.recheckHistory ?? []), record] }
  if (!res.slipped && !res.mastered) return p
  const notice = (text: string) => ({ id: `${at}-${skillUnit(res.skillId, res.rungId)}`, at, text })
  if (res.slipped) {
    return {
      ...p,
      slipped: p.slipped.includes(res.skillId) ? p.slipped : [...p.slipped, res.skillId],
      notices: [...(p.notices ?? []).filter(n => n.text !== `${res.label} slipped — review`), notice(`${res.label} slipped — review`)],
    }
  }
  const out: Profile = res.moved ? { ...p, notices: [...(p.notices ?? []), notice(`${res.label} moved to Can do`)] } : p
  if (res.skillMastered && (res.skillId in p.manualZones || p.learningNow.includes(res.skillId))) {
    const { [res.skillId]: _cleared, ...manualZones } = p.manualZones
    out.learningNow = p.learningNow.filter(id => id !== res.skillId)
    out.manualZones = manualZones
  }
  return out
}
