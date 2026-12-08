import type { Skill, StrandId } from '../types'

export interface SkillGraph {
  get(id: string): Skill
  prereqs(id: string): string[]
  dependents(id: string): string[]
  ancestors(id: string): string[]
  topo(): string[]
  byStrand(s: StrandId): string[]
}

export function buildGraph(skills: Skill[]): SkillGraph {
  const byId = new Map<string, Skill>()
  for (const s of skills) {
    if (byId.has(s.id)) throw new Error(`duplicate skill id: ${s.id}`)
    byId.set(s.id, s)
  }
  const deps = new Map<string, string[]>(skills.map(s => [s.id, []]))
  for (const s of skills) {
    for (const p of s.prereqs) {
      if (!byId.has(p)) throw new Error(`unknown prereq "${p}" on skill "${s.id}"`)
      deps.get(p)!.push(s.id)
    }
  }

  // Kahn's algorithm; keeps input order among ready skills for a stable result.
  const indeg = new Map(skills.map(s => [s.id, s.prereqs.length]))
  const queue = skills.filter(s => s.prereqs.length === 0).map(s => s.id)
  const order: string[] = []
  while (queue.length) {
    const id = queue.shift()!
    order.push(id)
    for (const d of deps.get(id)!) {
      const n = indeg.get(d)! - 1
      indeg.set(d, n)
      if (n === 0) queue.push(d)
    }
  }
  if (order.length !== skills.length) {
    const stuck = skills.filter(s => !order.includes(s.id)).map(s => s.id)
    throw new Error(`cycle detected among skills: ${stuck.join(', ')}`)
  }

  const get = (id: string): Skill => {
    const s = byId.get(id)
    if (!s) throw new Error(`unknown skill "${id}"`)
    return s
  }
  return {
    get,
    prereqs: id => [...get(id).prereqs],
    dependents: id => [...(deps.get(get(id).id) ?? [])],
    ancestors(id) {
      const seen = new Set<string>()
      const walk = (x: string) => {
        for (const p of get(x).prereqs) if (!seen.has(p)) { seen.add(p); walk(p) }
      }
      walk(id)
      return order.filter(x => seen.has(x))
    },
    topo: () => [...order],
    byStrand: s => skills.filter(k => k.strand === s).map(k => k.id),
  }
}
