import { templatesFor } from '../items'
import { classify, foldEvidence } from '../model/bkt'
import type { SkillEvidence, SkillStatus } from '../model/bkt'
import { CONFIG } from '../model/config'
import { buildGraph, SKILLS } from '../skillmap'
import type { Format, Response, Skill, StudentSettings } from '../types'

export const GRAPH = buildGraph(SKILLS)

/**
 * Ruling F10 (U5-1): an edge from a calculator-on skill to a prerequisite whose operation has a calculator key
 * (Skill.calculatorKey, e.g. pythagorean → sqrt) is cut — the student can press the key, so the skill shows nothing about
 * that prerequisite. The cut keys on the intermediate skill's calculator flag, edge by edge (Ruling F10), not on the
 * mastered skill a walk of ancestors starts from.
 */
const cutEdge = (skillId: string, prereqId: string): boolean => GRAPH.get(skillId).calculator && GRAPH.get(prereqId).calculatorKey !== undefined

const assumableMemo = new Map<string, Set<string>>()

/**
 * The skills a mastered skill makes assumed: its ancestors reached through uncut edges (cutEdge). An ancestor reached
 * through any uncut path is still assumed, even if another path to it is cut (mul-facts below pythagorean, through
 * area-rect and perimeter as well as through sqrt). The graph is fixed, so memoised.
 */
function assumableAncestors(skillId: string): Set<string> {
  let out = assumableMemo.get(skillId)
  if (!out) {
    const seen = new Set<string>()
    const walk = (x: string) => {
      for (const p of GRAPH.get(x).prereqs) if (!seen.has(p) && !cutEdge(x, p)) { seen.add(p); walk(p) }
    }
    walk(skillId)
    assumableMemo.set(skillId, (out = seen))
  }
  return out
}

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

/** The starting probability for a unit's evidence: boosted for an assumed unit. The only place the prior is worked out (R28). */
export const priorFor = (boosted: boolean): number => CONFIG.pInitDefault + (boosted ? CONFIG.pInitAssumedBoost : 0)

/** prior = the starting probability this unit's evidence was folded from (see priorFor). */
export interface UnitInfo { status: SkillStatus; evidence?: SkillEvidence; n: number; resolved: boolean; formats: Format[]; prior: number }

export interface Analysis {
  units: Map<string, UnitInfo>
  /** Skill-level status used for navigation (ladder skills: the starting rung's status). */
  skills: Map<string, SkillStatus>
  /** Assumed skills: below a mastered skill, no diagnostic questions, no failed spot-check. Boosted prior; not walked into. */
  skipped: Set<string>
  /** Skills with at least one diagnostic response. */
  diagTested: Set<string>
  /** Ruling R17: skills with a wrong or "I don't know" spot-check answer. They leave assumed and reopen in the walk. */
  reopened: Set<string>
  byUnit: Map<string, Response[]>
}

export interface AnalysisInput { responses: Response[]; settings: StudentSettings; flaggedTemplates: string[]; now: number }

/**
 * Ruling R16 (mastered latch): a unit whose responses, taken in order, classify as mastered at any prefix stays mastered,
 * whatever answers come later — a failed recheck never demotes it. Otherwise the status of all its evidence.
 * The returned evidence (displayed p) is folded at `now`, so decay still shows there.
 */
function latchedStatus(prior: number, rs: Response[], now: number, boosted: boolean): { status: SkillStatus; evidence?: SkillEvidence } {
  if (rs.length === 0) return { status: classify(undefined, boosted) }
  const sorted = [...rs].sort((a, b) => a.at - b.at)
  const evidence = foldEvidence(prior, sorted, now)
  let status = classify(evidence, boosted)
  // Ruling R19: each prefix is judged at its own last answer's time, so neither decay nor later answers can unlatch it.
  for (let i = 1; status !== 'mastered' && i <= sorted.length; i++) {
    if (classify(foldEvidence(prior, sorted.slice(0, i), sorted[i - 1].at), boosted) === 'mastered') status = 'mastered'
  }
  return { status, evidence }
}

/**
 * Computes every unit's evidence and status. Skills are processed dependents-first (reverse topological order) so that,
 * when a skill is reached, we already know whether anything above it is mastered (which makes it "assumed", except
 * across a cut calculator-key edge: assumableAncestors).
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
  const reopened = new Set<string>()
  const of = (u: Unit): Response[] => byUnit.get(u.key) ?? []
  const hasDiag = (u: Unit): boolean => of(u).some(r => r.context === 'diagnostic')

  const unitInfo = (u: Unit, boosted: boolean): UnitInfo => {
    const rs = of(u)
    const prior = priorFor(boosted)
    const { status, evidence } = latchedStatus(prior, rs, state.now, boosted)
    const formats = allowedFormats(u, state.settings, flagged)
    const resolved = status === 'mastered' || status === 'notYet' || rs.length >= CONFIG.skillCap || formats.length === 0
    return { status, ...(evidence ? { evidence } : {}), n: rs.length, resolved, formats, prior }
  }

  for (const id of [...GRAPH.topo()].reverse()) {
    const s = GRAPH.get(id)
    const us = unitsOf(s)
    if (us.length === 0) continue
    const tested = us.some(hasDiag)
    if (tested) diagTested.add(id)
    const spot = us.flatMap(u => of(u).filter(r => r.context === 'spotCheck'))
    const spotFailed = spot.some(r => r.idk || !r.correct)
    if (spotFailed) reopened.add(id)
    const boost = belowMastered.has(id) && !tested && !spotFailed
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
    // Ruling R17: an assumed skill whose spot-check answers were all correct stays assumed (never mastered).
    if (boost && spot.length > 0) {
      for (const u of us) {
        const info = units.get(u.key)!
        if (info.status !== 'mastered') units.set(u.key, { ...info, status: 'assumed' })
      }
      if (level !== 'mastered') level = 'assumed'
    }
    skills.set(id, level)
    if (level === 'mastered') for (const a of assumableAncestors(id)) belowMastered.add(a)
  }
  return { units, skills, skipped, diagTested, reopened, byUnit }
}
