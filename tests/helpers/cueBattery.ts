import { sciValue, scisIn } from '../../src/domain/items/sciNotation'
import type { Item } from '../../src/domain/types'

/**
 * The generic cue battery of Ruling T7: how often a test-wise student who never works the problem picks the key by one
 * fixed rule. A rule names a set of choices; the student guesses evenly within it (score 1/size when the key is in it),
 * or among all the choices when the set is empty. Rates are averaged over the choice items given. Every rate must stay
 * at or below chance + 15 points: n = 2 65%, n = 3 48%, n = 4 40% (cueBound).
 *
 * Rules: each rank by value (smallest … largest); the middle (nearest the midpoint of the smallest and largest, inner
 * choices only); the isolated choices (no other within 2–100, or within a tenth of the larger for big numbers) and the
 * clustered ones (the rest); the most trailing zeros; the perfect squares, the perfect cubes and the perfect powers (b^e,
 * b and e at least 2; amended T7, fix round 3); for scientific notation, the odd exponent out
 * (the one exponent seen once while another repeats) and the largest or smallest exponent. A rule that does not apply to
 * an item (labels that are not numbers) leaves it out of that rule's average.
 */
export type CueRates = Record<string, number>

export const cueBound = (n: number): number => 1 / n + 0.15

interface Opt { v: number; key: boolean; exp?: number }

function optionsOf(it: Item): Opt[] | null {
  const keyId = (it.answer as { choiceId?: string }).choiceId
  const out: Opt[] = []
  for (const c of it.choices ?? []) {
    const s = scisIn(c.label)
    if (s.length === 1) {
      out.push({ v: Number(sciValue(s[0]).units) / 10 ** sciValue(s[0]).places, key: c.id === keyId, exp: s[0].exp })
      continue
    }
    const t = c.label.replace(/,/g, '').replace(/^\$/, '')
    if (!/^-?\d+(\.\d+)?$/.test(t)) return null
    out.push({ v: Number(t), key: c.id === keyId })
  }
  return out.length ? out : null
}

const near = (a: number, b: number): boolean => {
  const d = Math.abs(a - b)
  return d >= 2 && d <= Math.max(100, Math.max(Math.abs(a), Math.abs(b)) / 10)
}
const zeros = (v: number): number => {
  if (!Number.isInteger(v) || v === 0) return 0
  let k = 0
  while (v % 10 === 0) { v /= 10; k++ }
  return k
}
const isSquare = (v: number): boolean => Number.isInteger(v) && v > 0 && Number.isInteger(Math.sqrt(v))
const isCube = (v: number): boolean => Number.isInteger(v) && v > 0 && Math.round(Math.cbrt(v)) ** 3 === v
/** b^e for whole b ≥ 2 and e ≥ 2 (4, 8, 9, 16, 25, 27, 32 …). */
const isPower = (v: number): boolean => {
  if (!Number.isInteger(v) || v < 4) return false
  for (let e = 2; 2 ** e <= v; e++) { const b = Math.round(v ** (1 / e)); if (b ** e === v) return true }
  return false
}

export function cueRates(items: Item[]): CueRates {
  const sum: Record<string, number> = {}, count: Record<string, number> = {}
  const add = (rule: string, opts: Opt[], set: Opt[]): void => {
    const s = set.length ? set : opts
    sum[rule] = (sum[rule] ?? 0) + (s.some(o => o.key) ? 1 / s.length : 0)
    count[rule] = (count[rule] ?? 0) + 1
  }
  for (const it of items) {
    const opts = optionsOf(it)
    if (!opts) continue
    const sorted = [...opts].sort((a, b) => a.v - b.v)
    sorted.forEach((o, r) => add(`rank ${r + 1} of ${opts.length}`, opts, [o]))
    if (opts.length >= 3) {
      const mid = (sorted[0].v + sorted[sorted.length - 1].v) / 2
      const inner = sorted.slice(1, -1)
      const best = Math.min(...inner.map(o => Math.abs(o.v - mid)))
      add('middle', opts, inner.filter(o => Math.abs(o.v - mid) === best))
    }
    const isolated = opts.filter(o => !opts.some(p => p !== o && near(o.v, p.v)))
    add('isolated', opts, isolated)
    add('clustered', opts, opts.filter(o => !isolated.includes(o)))
    const z = Math.max(...opts.map(o => zeros(o.v)))
    add('most trailing zeros', opts, z > 0 ? opts.filter(o => zeros(o.v) === z) : [])
    add('perfect square', opts, opts.filter(o => isSquare(o.v)))
    add('perfect cube', opts, opts.filter(o => isCube(o.v)))
    add('perfect power', opts, opts.filter(o => isPower(o.v)))
    if (opts.every(o => o.exp !== undefined)) {
      const exps = opts.map(o => o.exp!)
      const times = (e: number): number => exps.filter(x => x === e).length
      if (exps.some(e => times(e) > 1)) add('odd exponent out', opts, opts.filter(o => times(o.exp!) === 1))
      add('largest exponent', opts, opts.filter(o => o.exp === Math.max(...exps)))
      add('smallest exponent', opts, opts.filter(o => o.exp === Math.min(...exps)))
    }
  }
  const out: CueRates = {}
  for (const k of Object.keys(sum)) out[k] = sum[k] / count[k]
  return out
}

/** The rule with the highest rate, for reports: "rank 1 of 3 41%". */
export function worstCue(rates: CueRates): string {
  const [k, v] = Object.entries(rates).sort((a, b) => b[1] - a[1])[0] ?? ['none', 0]
  return `${k} ${(100 * v).toFixed(0)}%`
}
