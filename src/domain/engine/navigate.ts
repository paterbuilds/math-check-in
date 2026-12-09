import type { SkillStatus } from '../model/bkt'
import { STRANDS } from '../skillmap'
import type { Response, StrandId } from '../types'
import { GRAPH, startRungIndex, unitsOf } from './analysis'
import type { Analysis, Unit } from './analysis'

/** Questions in a row on one strand before switching to another strand that still has open work. */
export const INTERLEAVE_RUN = 4

type Nav = { open: Unit } | { done: SkillStatus }

/**
 * Where a skill stands in the walk. Ladder skills: ask the starting (second) rung; if mastered, climb until a rung is
 * not mastered; otherwise ask the bottom rung too. The skill's navigation status is the starting rung's status.
 */
function navState(skillId: string, a: Analysis): Nav {
  const s = GRAPH.get(skillId)
  const us = unitsOf(s)
  const info = (i: number) => a.units.get(us[i].key)!
  if (!s.ladder) return info(0).resolved ? { done: info(0).status } : { open: us[0] }
  const si = startRungIndex(s)
  if (!info(si).resolved) return { open: us[si] }
  const start = info(si).status
  if (start === 'mastered') {
    for (let i = si + 1; i < us.length; i++) {
      if (!info(i).resolved) return { open: us[i] }
      if (info(i).status !== 'mastered') break
    }
  } else if (si > 0 && !info(0).resolved) {
    return { open: us[0] }
  }
  return { done: start }
}

/** True when the skill's walk is finished (navState `done`): resolved, and for a ladder its climb is over. */
export function skillDone(skillId: string, a: Analysis): boolean {
  return 'done' in navState(skillId, a)
}

/**
 * Spec §7.3 per-skill gating: every measurable prerequisite in another strand is mastered, assumed or done (not yet and
 * capped not sure count), so a skill waits until the skills it builds on elsewhere are known, but is never blocked by weak ones.
 */
export function crossStrandReady(skillId: string, a: Analysis): boolean {
  const s = GRAPH.get(skillId)
  return s.prereqs.every(id => {
    const p = GRAPH.get(id)
    if (p.strand === s.strand || p.teacherCheckOnly) return true
    const st = a.skills.get(id)
    return st === 'mastered' || st === 'assumed' || skillDone(id, a)
  })
}

/**
 * The open unit in a strand: walk from the entry skill, up to dependents from a mastered skill and down to prerequisites
 * otherwise (not yet, or capped at not sure yet). Skills already assumed (below a mastered skill) are not walked into —
 * except on a step down from a skill reopened by a failed spot-check (Ruling R17), so the struggle boundary is found.
 * A final sweep picks up skills the walk could not reach whose prerequisites are all mastered or assumed
 * (e.g. subtracting across zeros when multi-digit subtraction is assumed), reopened skills, and continues any walk
 * already started there. Neither the walk nor the sweep enters a skill that is not crossStrandReady.
 */
export function openUnit(strand: StrandId, a: Analysis): Unit | null {
  const visited = new Set<string>()
  const explore = (id: string, rescue: boolean): Unit | null => {
    const s = GRAPH.get(id)
    if (visited.has(id) || s.strand !== strand || s.teacherCheckOnly || !crossStrandReady(id, a)) return null
    if (a.skipped.has(id) && !rescue) return null
    visited.add(id)
    const nav = navState(id, a)
    if ('open' in nav) return nav.open
    const up = nav.done === 'mastered'
    const rescueBelow = !up && (rescue || a.reopened.has(id))
    for (const next of up ? GRAPH.dependents(id) : GRAPH.prereqs(id)) {
      const u = explore(next, rescueBelow)
      if (u) return u
    }
    return null
  }
  for (const entry of STRANDS.find(s => s.id === strand)!.entrySkillIds) {
    const first = explore(entry, false)
    if (first) return first
  }
  for (const id of GRAPH.topo()) {
    const s = GRAPH.get(id)
    if (visited.has(id) || s.strand !== strand || s.teacherCheckOnly || a.skipped.has(id)) continue
    const solidBelow = s.prereqs.every(p => a.skills.get(p) === 'mastered' || a.skills.get(p) === 'assumed')
    if (a.diagTested.has(id) || a.reopened.has(id) || (a.skills.get(id) === 'untested' && solidBelow)) {
      const u = explore(id, false)
      if (u) return u
    }
  }
  return null
}

/**
 * Strand order 1, 2, … with interleave: after INTERLEAVE_RUN diagnostic questions in a row on one strand, switch to
 * the next strand (in order) that has open work. Derived from the response history, so it is resumable.
 */
export function pickDiagnosticUnit(responses: Response[], a: Analysis): Unit | null {
  const order = [...STRANDS].sort((x, y) => x.order - y.order).map(s => s.id)
  const open = new Map(order.map(id => [id, openUnit(id, a)]))
  const diag = responses.filter(r => r.context === 'diagnostic').sort((x, y) => x.at - y.at)
  const strandOf = (r: Response): StrandId => GRAPH.get(r.item.skillId).strand
  const firstOpen = (): Unit | null => order.map(id => open.get(id)).find(u => u) ?? null
  if (diag.length === 0) return firstOpen()
  const last = strandOf(diag[diag.length - 1])
  let run = 0
  for (let i = diag.length - 1; i >= 0 && strandOf(diag[i]) === last; i--) run++
  if (run >= INTERLEAVE_RUN) {
    const i = order.indexOf(last)
    const others = [...order.slice(i + 1), ...order.slice(0, i)]
    const other = others.map(id => open.get(id)).find(u => u)
    if (other) return other
  }
  return open.get(last) ?? firstOpen()
}
