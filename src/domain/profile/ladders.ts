import { SKILLS } from '../skillmap'
import type { SkillStatus } from '../model/bkt'
import { skillUnit } from '../engine/engine'
import type { ErrorType, Response } from '../types'

const ERROR_TYPES: ErrorType[] = ['fact', 'regrouping', 'placeValue', 'lostTrack', 'concept', 'wholeNumberThinking', 'unitConversion', 'unknown']
const done = (s: SkillStatus | undefined): boolean => s === 'mastered' || s === 'assumed'

/**
 * Size-ladder summary from unit-level statuses (keys like 'mul-multidigit#3x2', as `statuses(state)` returns; only `status` is read).
 * solidThrough = id of the last rung in the unbroken run of mastered/assumed rungs from the bottom; breaksAt = id of the next
 * rung if it came out Not yet (an untested or Not-sure-yet next rung is neither). Note a ladder skill's skill-level status
 * (`skillStatuses`) is its starting (second) rung's, so it can disagree with this bottom-up view.
 */
export function ladderSummary(
  units: Map<string, { status: SkillStatus }>, skillId: string,
): { solidThrough: string | null; breaksAt: string | null; text: string } {
  const rungs = SKILLS.find(s => s.id === skillId)?.ladder ?? []
  let solid = -1
  while (solid + 1 < rungs.length && done(units.get(skillUnit(skillId, rungs[solid + 1].id))?.status)) solid++
  const next = rungs[solid + 1]
  const breaks = next && units.get(skillUnit(skillId, next.id))?.status === 'notYet' ? next : undefined
  const parts = [
    ...(solid >= 0 ? [`Solid through ${rungs[solid].label}`] : []),
    ...(breaks ? [`${solid >= 0 ? 'breaks' : 'Breaks'} down at ${breaks.label}`] : []),
  ]
  return {
    solidThrough: solid >= 0 ? rungs[solid].id : null,
    breaksAt: breaks?.id ?? null,
    text: parts.length ? parts.join(', ') : 'Not enough evidence yet',
  }
}

/** Wrong answers (not "I don't know") on a skill, counted by classified error type. */
export function errorMix(responses: Response[], skillId: string): Record<ErrorType, number> {
  const out = Object.fromEntries(ERROR_TYPES.map(e => [e, 0])) as Record<ErrorType, number>
  for (const r of responses) if (r.item.skillId === skillId && !r.correct && !r.idk) out[r.error ?? 'unknown']++
  return out
}

/** Correct answers on a skill that were right but not in the usual simplest form. */
export function unsimplifiedCount(responses: Response[], skillId: string): number {
  return responses.filter(r => r.item.skillId === skillId && r.correct && r.note === 'unsimplified').length
}

/**
 * True when at least 40% of wrong answers on rungs with digitsA >= 3 are regrouping or lostTrack AND the error rate
 * (wrong or "I don't know") on the lowest rung of the ladders is under 25%. Needs evidence on both sides.
 */
export function stepSkippingFlag(responses: Response[]): boolean {
  const rungOf = new Map<string, { digitsA: number; lowest: boolean }>()
  for (const s of SKILLS) s.ladder?.forEach((r, i) => rungOf.set(skillUnit(s.id, r.id), { digitsA: r.digitsA, lowest: i === 0 }))
  let wrong = 0, stepErrs = 0, low = 0, lowErrs = 0
  for (const r of responses) {
    const info = rungOf.get(skillUnit(r.item.skillId, r.item.rungId))
    if (!info || r.item.rungId === undefined) continue
    if (info.lowest) { low++; if (!r.correct) lowErrs++ }
    if (info.digitsA >= 3 && !r.correct && !r.idk) {
      wrong++
      if (r.error === 'regrouping' || r.error === 'lostTrack') stepErrs++
    }
  }
  return wrong > 0 && stepErrs / wrong >= 0.4 && low > 0 && lowErrs / low < 0.25
}
