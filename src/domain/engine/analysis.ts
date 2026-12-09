import { templatesFor } from '../items'
import { classify, foldEvidence } from '../model/bkt'
import type { SkillEvidence, SkillStatus } from '../model/bkt'
import { CONFIG } from '../model/config'
import { buildGraph, SKILLS } from '../skillmap'
import type { Format, Response, Skill, StudentSettings } from '../types'

export const GRAPH = buildGraph(SKILLS)

/** Ruling R13: formats that need the device to speak or listen. */
export const SPEECH_FORMATS: readonly Format[] = ['spokenToTyped', 'writtenToSpoken']

export interface Unit { key: string; skillId: string; rungId?: string }

/** Status key: `'mul-multidigit#3x2'` for a ladder rung, the skill id otherwise (facts aggregate into their skill). */
export function skillUnit(skillId: string, rungId?: string): string {
  return rungId === undefined ? skillId : `${skillId}#${rungId}`
}

/** Ladder climbs start at the second rung (or the only rung). */
export const startRungIndex = (s: Skill): number => (s.ladder && s.ladder.length > 1 ? 1 : 0)

export function unitsOf(s: Skill): Unit[] {
  if (s.teacherCheckOnly) return []
  return s.ladder
    ? s.ladder.map(r => ({ key: skillUnit(s.id, r.id), skillId: s.id, rungId: r.id }))
    : [{ key: skillUnit(s.id), skillId: s.id }]
}

/** The unit a queue entry or spot-check addresses: a ladder skill without a rung means its starting rung. */
export function unitFor(skillId: string, rungId?: string): Unit {
  const s = GRAPH.get(skillId)
  const r = rungId ?? (s.ladder ? s.ladder[startRungIndex(s)].id : undefined)
  return { key: skillUnit(skillId, r), skillId, ...(r !== undefined ? { rungId: r } : {}) }
}

/** Formats the skill declares that have at least one usable template for this unit (not flagged, no speech when unavailable). */
export function allowedFormats(u: Unit, settings: StudentSettings, flagged: Set<string>): Format[] {
  const ts = templatesFor(u.skillId, u.rungId).filter(t => !flagged.has(t.id))
  return GRAPH.get(u.skillId).formats.filter(f =>
    !(settings.speechAvailable === false && SPEECH_FORMATS.includes(f)) && ts.some(t => t.format === f))
}

export interface UnitInfo { status: SkillStatus; evidence?: SkillEvidence; n: number; resolved: boolean; formats: Format[] }

export interface Analysis {
  units: Map<string, UnitInfo>
  /** Skill-level status used for navigation (ladder skills: the starting rung's status). */
  skills: Map<string, SkillStatus>
  /** Skills below a mastered skill that had no diagnostic questions: never explored, boosted prior. */
  skipped: Set<string>
  diagTested: Set<string>
  byUnit: Map<string, Response[]>
}

export interface AnalysisInput { responses: Response[]; settings: StudentSettings; flaggedTemplates: string[]; now: number }

/**
 * Computes every unit's evidence and status. Skills are processed dependents-first (reverse topological order) so that,
 * when a skill is reached, we already know whether anything above it is mastered (which makes it "assumed").
 */
export function analyze(state: AnalysisInput): Analysis {
  const flagged = new Set(state.flaggedTemplates)
  const byUnit = new Map<string, Response[]>()
  for (const r of state.responses) {
    const k = skillUnit(r.item.skillId, r.item.rungId)
    const list = byUnit.get(k)
    if (list) list.push(r)
    else byUnit.set(k, [r])
  }
  const units = new Map<string, UnitInfo>()
  const skills = new Map<string, SkillStatus>()
  const belowMastered = new Set<string>()
  const skipped = new Set<string>()
  const diagTested = new Set<string>()
  const hasDiag = (u: Unit): boolean => (byUnit.get(u.key) ?? []).some(r => r.context === 'diagnostic')

  const unitInfo = (u: Unit, boosted: boolean): UnitInfo => {
    const rs = byUnit.get(u.key) ?? []
    const prior = CONFIG.pInitDefault + (boosted ? CONFIG.pInitAssumedBoost : 0)
    const evidence = rs.length ? foldEvidence(prior, rs, state.now) : undefined
    const status = classify(evidence, boosted)
    const formats = allowedFormats(u, state.settings, flagged)
    const resolved = status === 'mastered' || status === 'notYet' || rs.length >= CONFIG.skillCap || formats.length === 0
    return { status, ...(evidence ? { evidence } : {}), n: rs.length, resolved, formats }
  }

  for (const id of [...GRAPH.topo()].reverse()) {
    const s = GRAPH.get(id)
    const us = unitsOf(s)
    if (us.length === 0) continue
    const tested = us.some(hasDiag)
    if (tested) diagTested.add(id)
    const boost = belowMastered.has(id) && !tested
    if (boost) skipped.add(id)
    let level: SkillStatus
    if (s.ladder) {
      // Top rung down: an untested rung below a mastered rung is assumed too.
      let masteredAbove = false
      for (let i = us.length - 1; i >= 0; i--) {
        const info = unitInfo(us[i], boost || (masteredAbove && !hasDiag(us[i])))
        units.set(us[i].key, info)
        if (info.status === 'mastered') masteredAbove = true
      }
      level = units.get(us[startRungIndex(s)].key)!.status
      if (level === 'assumed' && !boost) level = 'untested'
    } else {
      const info = unitInfo(us[0], boost)
      units.set(us[0].key, info)
      level = info.status
    }
    skills.set(id, level)
    if (level === 'mastered') for (const a of GRAPH.ancestors(id)) belowMastered.add(a)
  }
  return { units, skills, skipped, diagTested, byUnit }
}
