import { generateItem } from '../items'
import type { Rng } from '../rng'
import type { Format, Item, Response, StudentSettings } from '../types'
import { GRAPH } from './analysis'
import type { Unit } from './analysis'

/** Bounded tries when looking for an unseen fact (Ruling R14). */
export const FACT_TRIES = 12

/** Deterministic derived seed (32-bit mix). */
export function deriveSeed(seed: number, k: number): number {
  let h = (seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Format rotation: never the unit's previous format (when another is allowed); among the rest, the least used so far,
 * ties broken by the seed. With ≥ 2 allowed formats this uses 2 formats within the first 2 questions.
 */
export function chooseFormat(unitResponses: Response[], allowed: Format[], rng: Rng): Format {
  if (allowed.length === 1) return allowed[0]
  const sorted = [...unitResponses].sort((a, b) => a.at - b.at)
  const last = sorted.length ? sorted[sorted.length - 1].item.format : undefined
  const cands = allowed.filter(f => f !== last)
  const uses = (f: Format): number => sorted.filter(r => r.item.format === f).length
  const min = Math.min(...cands.map(uses))
  return rng.pick(cands.filter(f => uses(f) === min))
}

const inSixToTwelve = (factKey: string): boolean => (factKey.match(/\d+/g) ?? []).map(Number).some(n => n >= 6 && n <= 12)

/**
 * Builds the item. Fact skills (Ruling R14): draw up to FACT_TRIES candidates from derived seeds and prefer a fact key
 * not seen before — for mul-facts one with an operand in 6–12 first — then any unseen key, then the first candidate.
 */
export function buildItem(u: Unit, format: Format, seed: number, settings: StudentSettings, exclude: Set<string>, skillResponses: Response[]): Item {
  const opts = { format, choices: settings.choices, exclude, ...(u.rungId !== undefined ? { rungId: u.rungId } : {}) }
  if (!GRAPH.get(u.skillId).factOp) return generateItem(u.skillId, { ...opts, seed })
  const seen = new Set(skillResponses.map(r => r.item.factKey).filter((k): k is string => k !== undefined))
  const cands = Array.from({ length: FACT_TRIES }, (_, i) => generateItem(u.skillId, { ...opts, seed: deriveSeed(seed, i) }))
  const unseen = cands.filter(c => c.factKey === undefined || !seen.has(c.factKey))
  const preferred = u.skillId === 'mul-facts' ? unseen.find(c => c.factKey !== undefined && inSixToTwelve(c.factKey)) : undefined
  return preferred ?? unseen[0] ?? cands[0]
}
