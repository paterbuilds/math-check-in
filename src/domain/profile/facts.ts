import { CONFIG } from '../model/config'
import { answerOrder } from '../answerOrder'
import type { Op, Response } from '../types'

export type FactState = 'fluent' | 'slow' | 'notYet' | 'untested'

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * Fact grid for one operation, keyed like items/facts.ts `key(a, b, op)` (e.g. '7×8', '9-4').
 * Ruling R20, by time: last attempt wrong or "I don't know" → notYet; at least 2 attempts, the last 2 both correct and their
 * median ms <= factFluentMs * multiplier → fluent; every other case (incl. a single correct attempt) → slow. Only attempted facts appear;
 * a fact missing from the result is 'untested' (the grid's extent belongs to the UI).
 */
export function factGrid(responses: Response[], op: Op, multiplier: number): Record<string, FactState> {
  const byFact = new Map<string, Response[]>()
  for (const r of responses) {
    const k = r.item.factKey
    if (!k || !new RegExp(`^\\d+\\${op}\\d+$`).test(k)) continue
    byFact.set(k, [...(byFact.get(k) ?? []), r])
  }
  const out: Record<string, FactState> = {}
  for (const [k, rs] of byFact) {
    const last = rs.sort(answerOrder).slice(-2)
    const ok = (r: Response): boolean => r.correct && !r.idk
    out[k] = !ok(last[last.length - 1]) ? 'notYet'
      : last.length === 2 && ok(last[0]) && median(last.map(r => r.ms)) <= CONFIG.factFluentMs * multiplier ? 'fluent' : 'slow'
  }
  return out
}
