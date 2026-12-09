import { SKILLS, STRANDS, buildGraph } from '../skillmap'
import type { SkillGraph } from '../skillmap'
import type { SkillStatus } from '../model/bkt'
import type { StrandId } from '../types'

export type Zone = 'canDo' | 'learningNow' | 'readyNext' | 'notYet'

/** Skill-level statuses, as `skillStatuses(state)` returns them (a ladder skill's status is its starting rung's). */
export type SkillStatusMap = Map<string, SkillStatus>

export const LEVELS = 6

const defaultGraph = buildGraph(SKILLS)
const statusOf = (st: SkillStatusMap, id: string): SkillStatus => st.get(id) ?? 'untested'
const done = (s: SkillStatus): boolean => s === 'mastered' || s === 'assumed'
const measurable = (g: SkillGraph, id: string): boolean => !g.get(id).teacherCheckOnly

/** Prerequisites met: every measurable prerequisite is mastered or assumed (teacher-check-only prerequisites are ignored). */
const prereqsMet = (st: SkillStatusMap, g: SkillGraph, id: string): boolean =>
  g.prereqs(id).every(p => !measurable(g, p) || done(statusOf(st, p)))

/** The "needs more evidence" marker shown beside Not sure yet skills in Ready to start next. */
export const needsMoreEvidence = (s: SkillStatus): boolean => s === 'unsure'

/**
 * Zones per measurable skill (Ruling R18; teacher-check-only skills are omitted). Precedence:
 * manual override > Mastered (canDo) > teacher-placed learningNow > derived (Assumed → canDo; prereqs met → readyNext; else notYet).
 */
export function zones(
  st: SkillStatusMap, learningNow: string[], manual: Record<string, Zone>, graph: SkillGraph = defaultGraph,
): Record<string, Zone> {
  const placed = new Set(learningNow)
  const out: Record<string, Zone> = {}
  for (const id of graph.topo()) {
    if (!measurable(graph, id)) continue
    const s = statusOf(st, id)
    out[id] = manual[id]
      ?? (s === 'mastered' ? 'canDo'
        : placed.has(id) ? 'learningNow'
        : s === 'assumed' ? 'canDo'
        : prereqsMet(st, graph, id) ? 'readyNext' : 'notYet')
  }
  return out
}

/** Per strand: the lowest (topological order) skill whose prerequisites are met and that was tested and came out Not yet; else null. */
export function struggleBoundary(st: SkillStatusMap, graph: SkillGraph = defaultGraph): Record<StrandId, string | null> {
  const out = Object.fromEntries(STRANDS.map(s => [s.id, null])) as Record<StrandId, string | null>
  for (const id of graph.topo()) {
    const strand = graph.get(id).strand
    if (out[strand] === null && measurable(graph, id) && statusOf(st, id) === 'notYet' && prereqsMet(st, graph, id)) out[strand] = id
  }
  return out
}

/**
 * Level on the program's own 0..6 scale. count = measurable skills of the strand, in topological order, that are
 * mastered/assumed before the first one that is not. level = floor(count * 6 / total): none → 0, all → 6.
 */
export function strandLevel(st: SkillStatusMap, graph: SkillGraph, strand: StrandId): { level: number; of: number } {
  const ids = graph.topo().filter(id => graph.get(id).strand === strand && measurable(graph, id))
  let count = 0
  while (count < ids.length && done(statusOf(st, ids[count]))) count++
  return { level: ids.length === 0 ? 0 : Math.floor((count * LEVELS) / ids.length), of: LEVELS }
}

/** A failed recheck never demotes a Mastered skill; it only flags it as slipped. */
export function applyRecheck(prev: SkillStatus, next: SkillStatus): { status: SkillStatus; slipped: boolean } {
  return prev === 'mastered' && next !== 'mastered' ? { status: 'mastered', slipped: true } : { status: next, slipped: false }
}
