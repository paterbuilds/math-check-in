import { registerAllTemplates } from '../items'
import type { SkillEvidence, SkillStatus } from '../model/bkt'
import { createRng } from '../rng'
import type { Item, Response, StudentSettings } from '../types'
import { analyze, unitFor } from './analysis'
import type { Analysis, Unit } from './analysis'
import { pickDiagnosticUnit } from './navigate'
import { buildItem, chooseFormat, deriveSeed } from './select'

export { skillUnit } from './analysis'

/**
 * Adaptive diagnostic engine (spec §8.3). Pure: every answer is a function of (state, seed) — no clock, no Math.random —
 * so a reopened app asks the same question with the same numbers.
 */
export interface EngineState { responses: Response[]; queue: QueueEntry[]; flaggedTemplates: string[]; settings: StudentSettings; now: number }

export type QueueEntry = { kind: 'recheck' | 'spotCheck'; skillId: string; rungId?: string; remaining: number }

export interface Step { item: Item; context: Response['context'] }

/**
 * Assumed skills spot-checked after the diagnostic, most often missed first. Spot-checks go only to assumed skills, and a
 * strand's entry skill is always asked directly, so it is never assumed (Stage 3 §7.4, fixing R21): frac-meaning sits
 * below the entry frac-equivalent, money-count below the entry money-change, dec-meaning below dec-add-sub and pct-convert
 * (5% is not 0.5) below pct-of-number; neg-meaning below neg-add and exp-meaning (3⁴ is not 12) below exp-evaluate.
 * Stage 5 (design §7): perimeter below area-rect (perimeter and area are often confused) and median below mean (the list
 * left unsorted, an even count mishandled); median is a Data entry, so it is assumed only when mean is mastered first.
 */
export const SPOT_CHECK_PRIORITY = ['sub-across-zeros', 'place-value', 'add-multidigit', 'frac-meaning', 'money-count', 'dec-meaning', 'pct-convert', 'neg-meaning', 'exp-meaning', 'perimeter', 'median'] as const
export const SPOT_CHECK_QUESTIONS = 2

const run = (state: EngineState): Analysis => {
  registerAllTemplates()
  return analyze(state)
}

/** Every measurable unit's status (teacher-check-only skills are not included). */
export function statuses(state: EngineState): Map<string, { status: SkillStatus; evidence?: SkillEvidence }> {
  const out = new Map<string, { status: SkillStatus; evidence?: SkillEvidence }>()
  for (const [k, u] of run(state).units) out.set(k, { status: u.status, ...(u.evidence ? { evidence: u.evidence } : {}) })
  return out
}

/** Skill-level status used for navigation: plain skills = their unit; ladder skills = their starting (second) rung. */
export function skillStatuses(state: EngineState): Map<string, SkillStatus> {
  return new Map(run(state).skills)
}

const servable = (e: QueueEntry, a: Analysis): boolean =>
  e.remaining > 0 && (a.units.get(unitFor(e.skillId, e.rungId).key)?.formats.length ?? 0) > 0

/** The first queue entry that can be served: entries with no usable template (all flagged) are passed over. */
function queuedUnit(state: EngineState, a: Analysis): { unit: Unit; kind: QueueEntry['kind'] } | null {
  const e = state.queue.find(q => servable(q, a))
  return e ? { unit: unitFor(e.skillId, e.rungId), kind: e.kind } : null
}

/**
 * The next question and the context to record its response under. Null exactly when the diagnostic is complete and no
 * queue entry can be served; `pruneQueue` (also applied by `recordResponse` and `enqueueSpotChecks`) then leaves the queue empty.
 */
export function nextStep(state: EngineState, seed: number): Step | null {
  const a = run(state)
  const queued = queuedUnit(state, a)
  const unit = queued?.unit ?? pickDiagnosticUnit(state.responses, a)
  if (!unit) return null
  const itemSeed = deriveSeed(seed, state.responses.length)
  const format = chooseFormat(a.byUnit.get(unit.key) ?? [], a.units.get(unit.key)!.formats, createRng(deriveSeed(itemSeed, 0x5eed)))
  const skillResponses = state.responses.filter(r => r.item.skillId === unit.skillId)
  const item = buildItem(unit, format, itemSeed, state.settings, new Set(state.flaggedTemplates), skillResponses)
  return { item, context: queued?.kind ?? 'diagnostic' }
}

export function nextItem(state: EngineState, seed: number): Item | null {
  return nextStep(state, seed)?.item ?? null
}

/** Drops queue entries that are used up or can't be served (every template for the unit flagged, or no usable format). */
export function pruneQueue(state: EngineState): EngineState {
  const a = run(state)
  const queue = state.queue.filter(e => servable(e, a))
  return queue.length === state.queue.length ? state : { ...state, queue }
}

/** Appends a response; a recheck/spot-check response uses up one question of the first matching queue entry. Prunes the queue. */
export function recordResponse(state: EngineState, r: Response): EngineState {
  let queue = state.queue
  if (r.context !== 'diagnostic') {
    const key = unitFor(r.item.skillId, r.item.rungId).key
    const i = queue.findIndex(e => e.remaining > 0 && e.kind === r.context && unitFor(e.skillId, e.rungId).key === key)
    if (i >= 0) queue = queue.map((e, j) => (j === i ? { ...e, remaining: e.remaining - 1 } : e))
  }
  return pruneQueue({ ...state, responses: [...state.responses, r], queue, now: Math.max(state.now, r.at) })
}

/** True when no strand has an open unit (queue not considered). */
export function diagnosticComplete(state: EngineState): boolean {
  return pickDiagnosticUnit(state.responses, run(state)) === null
}

/**
 * After the diagnostic: queue SPOT_CHECK_QUESTIONS spot-check questions for each SPOT_CHECK_PRIORITY skill that is
 * assumed and servable. Idempotent — skips skills already queued or already spot-checked. Always prunes the queue;
 * adds nothing before the diagnostic is complete. Driver: when `nextStep` returns null, call this; if the queue is
 * still empty, the run is finished.
 */
export function enqueueSpotChecks(state: EngineState): EngineState {
  const pruned = pruneQueue(state)
  const a = run(pruned)
  if (pickDiagnosticUnit(pruned.responses, a) !== null) return pruned
  const add: QueueEntry[] = SPOT_CHECK_PRIORITY
    .filter(id => a.skills.get(id) === 'assumed'
      && !pruned.queue.some(e => e.kind === 'spotCheck' && e.skillId === id)
      && !pruned.responses.some(r => r.context === 'spotCheck' && r.item.skillId === id))
    .map(id => {
      const u = unitFor(id)
      return { kind: 'spotCheck' as const, skillId: id, ...(u.rungId !== undefined ? { rungId: u.rungId } : {}), remaining: SPOT_CHECK_QUESTIONS }
    })
    .filter(e => servable(e, a))
  return add.length ? { ...pruned, queue: [...pruned.queue, ...add] } : pruned
}
