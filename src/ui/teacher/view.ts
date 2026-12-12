import { GRAPH, startRungIndex } from '../../domain/engine/analysis'
import { skillStatuses, skillUnit, statuses } from '../../domain/engine/engine'
import type { SkillEvidence, SkillStatus } from '../../domain/model/bkt'
import { zones } from '../../domain/profile/derive'
import type { Zone } from '../../domain/profile/derive'
import { STRANDS } from '../../domain/skillmap'
import type { ErrorType, Format, Response, Skill } from '../../domain/types'
import type { Profile } from '../../storage/db'
import { engineState } from '../student/session'

/** Teacher-screen derivations shared by the profile and skill detail. Teacher screens may show % and confidence. */
export interface TeacherView {
  units: Map<string, { status: SkillStatus; evidence?: SkillEvidence }>
  skills: Map<string, SkillStatus>
  zones: Record<string, Zone>
}

export function teacherView(p: Profile, responses: Response[], now: number): TeacherView {
  const state = engineState(p, responses, now)
  const skills = skillStatuses(state)
  return { units: statuses(state), skills, zones: zones(skills, p.learningNow, p.manualZones) }
}

/** The unit whose evidence stands for the skill: the skill itself, or a ladder skill's starting rung (as skillStatuses does). */
export function displayUnit(s: Skill): string {
  return s.ladder ? skillUnit(s.id, s.ladder[startRungIndex(s)].id) : s.id
}

/**
 * Ruling R27: start-of-year evidence for a unit, judged at the baseline time (never at "now", so it can't drift).
 * Spec §9a: the unit's skill has a skillBaselineAt entry: answers up to it, judged at it. Otherwise baselineAt set: answers
 * up to it, judged at baselineAt. Not yet set: the diagnostic answers, judged at the last one's time.
 */
export function baselineEvidence(p: Profile, responses: Response[], unitKey: string): SkillEvidence | undefined {
  const skillAt = p.skillBaselineAt?.[unitKey.split('#')[0]]
  if (skillAt !== undefined) {
    const upTo = responses.filter(r => r.at <= skillAt)
    return upTo.length === 0 ? undefined : statuses(engineState(p, upTo, skillAt)).get(unitKey)?.evidence
  }
  const base = p.baselineAt !== null ? responses.filter(r => r.at <= p.baselineAt!) : responses.filter(r => r.context === 'diagnostic')
  if (base.length === 0) return undefined
  const at = p.baselineAt ?? Math.max(...base.map(r => r.at))
  return statuses(engineState(p, base, at)).get(unitKey)?.evidence
}

/** Confidence as a whole percent, or undefined with no evidence. */
export const pctOf = (e: SkillEvidence | undefined): number | undefined => (e && e.n > 0 ? Math.round(e.p * 100) : undefined)

export const MEASURED = GRAPH.topo().map(id => GRAPH.get(id)).filter(s => !s.teacherCheckOnly)

/** Strands with at least one measurable skill, in order. A Stage 5 strand stays hidden until its part adds skills (spec §13.1). */
export const MEASURED_STRANDS = STRANDS.filter(st => MEASURED.some(s => s.strand === st.id))

export const ZONE_LABEL: Record<Zone, string> = {
  canDo: 'Can do', learningNow: 'Learning now', readyNext: 'Ready to start next', notYet: 'Not yet',
}

export const STATUS_LABEL: Record<SkillStatus, string> = {
  mastered: 'Mastered', assumed: 'Assumed, not checked', unsure: 'Not sure yet', notYet: 'Not yet', untested: 'Not tested yet',
}

export const FORMAT_LABEL: Record<Format, string> = {
  visual: 'Picture', symbolic: 'Numbers only', word: 'Word problem', spotMistake: 'Spot the mistake',
  spokenToTyped: 'Hear it, type it', writtenToSpoken: 'See it, pick the spoken form',
}

export const ERROR_LABEL: Record<ErrorType, string> = {
  fact: 'Fact slip', regrouping: 'Regrouping', placeValue: 'Place value', lostTrack: 'Lost track of steps',
  concept: 'Wrong operation or idea', wholeNumberThinking: 'Whole-number thinking', unitConversion: 'Unit conversion', sign: 'Sign error',
  formula: 'Wrong formula or measure', misread: 'Misread the picture or table', unknown: 'Other',
}

export const formatDate = (at: number): string =>
  new Date(at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
