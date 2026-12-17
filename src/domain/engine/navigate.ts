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
 * Ruling R8: a prerequisite also counts as ready when its own strand is finished (the prerequisite can never be resolved —
 * e.g. compare-order untested because place-value came out not yet). Ruling R15: finished means no open unit AND no unit
 * held back by an unready cross-strand prerequisite; a strand that is only waiting (fractions on div-facts) is not finished.
 *
 * `stack`: strands whose open state is being worked out further up the call chain. A strand already on it counts as not
 * finished, so a cycle between strands can only make a skill wait (never loop). Strand prerequisites run from later strands
 * to earlier ones, so in practice no cycle arises and the answer is exact.
 */
function ready(skillId: string, a: Analysis, stack: readonly StrandId[]): boolean {
  const s = GRAPH.get(skillId)
  // Ruling S7: the cross-strand prerequisites of every same-strand skill below this one count too, because mastering
  // this skill makes those skills (and, through them, their other-strand prerequisites) assumed.
  const cross = sameStrandClosure(skillId).flatMap(id => GRAPH.get(id).prereqs.filter(p => GRAPH.get(p).strand !== s.strand))
  return [...new Set(cross)].every(id => {
    const p = GRAPH.get(id)
    if (p.teacherCheckOnly) return true
    const st = a.skills.get(id)
    if (st === 'mastered' || st === 'assumed' || skillDone(id, a)) return true
    // A strand-level prerequisite cycle would deadlock here (each strand waits on the other); tests/domain/skillmap.test.ts keeps them acyclic.
    return !stack.includes(p.strand) && strandFinished(p.strand, a, [...stack, s.strand])
  })
}

const closureMemo = new Map<string, string[]>()

/** The skill and every skill of its strand below it through same-strand prerequisites (the graph is fixed, so memoised). */
function sameStrandClosure(skillId: string): string[] {
  let out = closureMemo.get(skillId)
  if (!out) {
    const strand = GRAPH.get(skillId).strand
    const seen = new Set<string>([skillId])
    const todo = [skillId]
    while (todo.length) {
      for (const p of GRAPH.get(todo.pop()!).prereqs) {
        if (!seen.has(p) && GRAPH.get(p).strand === strand) { seen.add(p); todo.push(p) }
      }
    }
    closureMemo.set(skillId, (out = [...seen]))
  }
  return out
}

/** Per-analysis memo of strand-finished answers, keyed by strand and the (sorted) stack it was worked out under. Pure: an Analysis is never mutated. */
const finishedMemo = new WeakMap<Analysis, Map<string, boolean>>()

function strandFinished(strand: StrandId, a: Analysis, stack: readonly StrandId[]): boolean {
  let memo = finishedMemo.get(a)
  if (!memo) finishedMemo.set(a, (memo = new Map()))
  const key = `${strand}|${[...stack].sort().join(',')}`
  let done = memo.get(key)
  if (done === undefined) {
    const r = walkStrand(strand, a, stack)
    memo.set(key, (done = r.unit === null && !r.blocked))
  }
  return done
}

/**
 * The open unit in a strand: walk from the entry skill, up to dependents from a mastered skill and down to prerequisites
 * otherwise (not yet, or capped at not sure yet). Skills already assumed (below a mastered skill) are not walked into —
 * except on a step down from a skill reopened by a failed spot-check (Ruling R17), so the struggle boundary is found.
 * A final sweep picks up skills the walk could not reach whose prerequisites are all mastered or assumed
 * (e.g. subtracting across zeros when multi-digit subtraction is assumed), reopened skills, and continues any walk
 * already started there. Neither the walk nor the sweep enters a skill with a same-strand prerequisite that ended not yet
 * (U5-2: sameStrandNotYetBelow), nor a skill whose cross-strand prerequisites are not ready,
 * and the sweep does not start any same-strand skill below an entry skill that is waiting on them (it is left for the
 * walk down from that entry, so it can be assumed: money-count below money-change, pct-meaning below pct-of-number).
 */
export function openUnit(strand: StrandId, a: Analysis): Unit | null {
  return walkStrand(strand, a, []).unit
}

/**
 * U5-2 (user decision, 2026-12-16; replaces Ruling G25): a skill is not entered while any measurable same-strand
 * prerequisite has ended not yet (resolved not yet), even when another of its prerequisites is mastered — the step-down
 * rule (never test a skill above a not-yet one) for skills with two same-strand prerequisites (formula-sheet waits on
 * circle-area as well as volume-box). An untested prerequisite does not stop it (it can be assumed from above). This is a
 * final state, not a wait, so it does not mark the strand blocked (Ruling R15).
 *
 * The rule (U5-2, Ruling F12), in every strand: no skill is walked into while a same-strand prerequisite ended not yet.
 * Consequences, both intended: a reopened skill (Ruling R17) above a resolved not-yet prerequisite is not re-asked; and a
 * skill the diagnostic tested but left unresolved stays unresolved once a prerequisite of it turns not yet. Neither
 * stalls the strand: the walk skips the skill and moves on, and the strand can still finish.
 */
function sameStrandNotYetBelow(skillId: string, a: Analysis): boolean {
  const strand = GRAPH.get(skillId).strand
  return GRAPH.prereqs(skillId).some(p => {
    const s = GRAPH.get(p)
    return s.strand === strand && !s.teacherCheckOnly && a.skills.get(p) === 'notYet' && skillDone(p, a)
  })
}

/**
 * The strand walk. `blocked`: the walk or sweep reached a skill of this strand that it could not enter only because a
 * cross-strand prerequisite is not ready yet (Ruling R15: such a strand is waiting, not finished).
 */
function walkStrand(strand: StrandId, a: Analysis, stack: readonly StrandId[]): { unit: Unit | null; blocked: boolean } {
  const visited = new Set<string>()
  let blocked = false
  const explore = (id: string, rescue: boolean): Unit | null => {
    const s = GRAPH.get(id)
    if (visited.has(id) || s.strand !== strand || s.teacherCheckOnly) return null
    if (!ready(id, a, stack)) { blocked = true; return null }
    if (a.skipped.has(id) && !rescue) return null
    if (sameStrandNotYetBelow(id, a)) return null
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
  const entries = STRANDS.find(s => s.id === strand)!.entrySkillIds
  for (const entry of entries) {
    const first = explore(entry, false)
    if (first) return { unit: first, blocked }
  }
  // Every same-strand skill below an entry still waiting on cross-strand gating (its whole same-strand closure, not only
  // its direct prerequisites): the sweep leaves them untouched, so the entry is asked first once it is ready, and they can
  // be assumed below it (money-count below money-change; pct-convert and pct-meaning below pct-of-number).
  const waitingBelow = new Set(entries.filter(e => !ready(e, a, stack)).flatMap(e => sameStrandClosure(e).filter(id => id !== e)))
  for (const id of GRAPH.topo()) {
    const s = GRAPH.get(id)
    if (visited.has(id) || s.strand !== strand || s.teacherCheckOnly || a.skipped.has(id)) continue
    const solidBelow = s.prereqs.every(p => a.skills.get(p) === 'mastered' || a.skills.get(p) === 'assumed')
    const fresh = a.skills.get(id) === 'untested' && solidBelow && !waitingBelow.has(id)
    if (a.diagTested.has(id) || a.reopened.has(id) || fresh) {
      const u = explore(id, false)
      if (u) return { unit: u, blocked }
    }
  }
  return { unit: null, blocked }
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
