import { sciValue, scisIn } from '../../src/domain/items/sciNotation'
import type { Item } from '../../src/domain/types'

/**
 * The generic cue battery of Ruling T7: how often a test-wise student who never works the problem picks the key by one
 * fixed rule. A rule names a set of choices; the student guesses evenly within it (score 1/size when the key is in it),
 * or among all the choices when the set is empty. Rates are averaged over the choice items given (callers group items
 * by their actual choice count). Every rate must stay at or below chance + 15 points: n = 2 65%, n = 3 48%, n = 4 40%
 * (cueBound).
 *
 * How a label is read (T7 sweep):
 * - a plain or signed number, with or without "$", "°F"/"°C" or " feet": its value ("−$42.50" is −42.5);
 * - scientific notation ("4.5 × 10⁶"): its value, and its exponent;
 * - an expression of powers, products or sums ("3 × 3 × 3", "3 + 3", "4³"): its value, its number of terms and its form
 *   (×, + or a power);
 * - a pair "7 and 8" (which two whole numbers a root lies between): the smaller number (the pairs differ by a shift, so
 *   ranks are the pairs' ranks);
 * - a list "−3, −10, 2" (which list is in order): the list itself (list rules only).
 * An item with a label read none of these ways is left out of the battery.
 *
 * Rules on values: each rank by value (smallest … largest); the middle (nearest the midpoint of the smallest and largest,
 * inner choices only); the isolated choices (no other within 2–100, or within a tenth of the larger for big numbers) and
 * the clustered ones (the rest); the farthest from the others (the largest gap to its nearest neighbour, 3+ choices;
 * final review M1); the most trailing zeros; the perfect squares, the perfect cubes and the perfect powers
 * (b^e, b and e at least 2; amended T7, fix round 3); for scientific notation, the odd exponent out (the one exponent
 * seen once while another repeats) and the largest or smallest exponent.
 * Signed values (T7 sweep): the positives, the negatives, the odd sign out (the one choice whose sign no other shares),
 * the ± pairs (a choice whose opposite is also a choice) and the unpaired, the largest and the smallest size.
 * Expressions (T7 sweep): the ranks of their values and the middle, the most terms, the fewest terms, the odd form out
 * (the one ×, + or power among the others), the choices whose term count another choice shares. The other value rules
 * (perfect square, trailing zeros, near neighbours, signs) are left out for expressions: they need the value worked out
 * and then tested, which is not a guess.
 * The sign by prompt shape (Ruling T8): a student who has seen many items learns which sign the key usually has for a
 * given wording ("… degrees colder …" is negative). The shape is the prompt with every number replaced by "#" (brackets
 * kept, so "a − (−b)" and "a − b" are different shapes); shapes seen fewer than 20 times are pooled. In each shape the
 * student picks the positive or the negative choices, whichever finds the key more often there; the rate is over all
 * the items. Signed values only (not expressions or lists).
 * Lists (T7 sweep): the list most like the others (fewest places that differ, summed: the centre of a cluster of swaps)
 * and the least like them; the lists that start negative, start positive, end negative, end positive.
 */
export type CueRates = Record<string, number>

export const cueBound = (n: number): number => 1 / n + 0.15

interface Opt { v: number; key: boolean; exp?: number; terms?: number; form?: string; list?: number[] }

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const unsup = (s: string): number => Number([...s].map(c => SUP.indexOf(c)).join(''))

/** "−$42.50", "−8°F", "−40 feet", "1,250" -> a number; null when not a number. */
export function signedNumber(label: string): number | null {
  const t = label.trim().replace(/°[FC]$/, '').replace(/ feet$/, '').replace(/,/g, '').replace(/^([-−]?)\$/, '$1').replace(/^−/, '-')
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null
}

/** "3 × 3 × 3", "3 + 3", "4³", "3 × 4": value, terms and form; null when not such an expression. */
function expression(label: string): { v: number; terms: number; form: string } | null {
  const term = /^(\d+)([⁰¹²³⁴⁵⁶⁷⁸⁹]*)$/
  for (const [sep, form] of [[' × ', '×'], [' + ', '+']] as const) {
    const parts = label.split(sep)
    if (parts.length < 2) continue
    const vs = parts.map(p => term.exec(p))
    if (vs.some(m => !m)) return null
    const nums = vs.map(m => Number(m![1]) ** (m![2] ? unsup(m![2]) : 1))
    return { v: form === '×' ? nums.reduce((a, b) => a * b) : nums.reduce((a, b) => a + b), terms: parts.length, form }
  }
  const m = /^(\d+)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(label)
  return m ? { v: Number(m[1]) ** unsup(m[2]), terms: 1, form: 'power' } : null
}

function optionsOf(it: Item): Opt[] | null {
  const keyId = (it.answer as { choiceId?: string }).choiceId
  const out: Opt[] = []
  for (const c of it.choices ?? []) {
    const key = c.id === keyId
    const s = scisIn(c.label)
    if (s.length === 1) {
      out.push({ v: Number(sciValue(s[0]).units) / 10 ** sciValue(s[0]).places, key, exp: s[0].exp })
      continue
    }
    const num = signedNumber(c.label)
    if (num !== null) { out.push({ v: num, key }); continue }
    const pair = /^(−?\d+) and (−?\d+)$/.exec(c.label)
    if (pair) { out.push({ v: signedNumber(pair[1])!, key }); continue }
    if (c.label.includes(', ')) {
      const list = c.label.split(', ').map(signedNumber)
      if (list.some(x => x === null)) return null
      out.push({ v: NaN, key, list: list as number[] })
      continue
    }
    const e = expression(c.label)
    if (e) { out.push({ v: e.v, key, terms: e.terms, form: e.form }); continue }
    return null
  }
  if (!out.length) return null
  // All lists or none.
  const lists = out.filter(o => o.list).length
  return lists === 0 || lists === out.length ? out : null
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
/** The choices whose `f` no other choice shares, when another value of `f` repeats (the odd one out); else none. */
const oddOut = <T>(opts: Opt[], f: (o: Opt) => T): Opt[] => {
  const times = (x: T): number => opts.filter(o => f(o) === x).length
  return opts.some(o => times(f(o)) > 1) ? opts.filter(o => times(f(o)) === 1) : []
}

/**
 * Rules that need the very skill a neg-compare item tests (T7 sweep): putting signed numbers in order. "Pick the largest"
 * or "pick the only positive" is the maths of "which is greatest", not a guess, so these rules are left out for it.
 * The size rules stay (the largest or smallest size is the digits-only guess the item is built to catch), as do the
 * list rules that need no ordering (the list most or least like the others).
 */
export const ORDER_IS_THE_SKILL = (rule: string): boolean =>
  /^rank /.test(rule) || ['middle', 'positive', 'negative', 'odd sign out', SHAPE_SIGN].includes(rule) || /^list (starts|ends) /.test(rule)

/** The sign-by-prompt-shape rule (Ruling T8). */
export const SHAPE_SIGN = 'sign by prompt shape'

/** A prompt with its numbers replaced by "#" ("What is −3 − (−8)?" -> "What is # − (#)?"). */
export const promptShape = (prompt: string): string => prompt.replace(/[−-]?\$?\d[\d,]*(\.\d+)?/g, '#')

/**
 * The choices farthest from their nearest neighbour (final review M1): "isolated" uses a fixed nearness (within 100),
 * blind to small values ({11, 91, 14}: 91 stands out), so this rule measures it on the choices' own scale.
 */
function farthest<T extends { v: number }>(opts: T[]): T[] {
  const gap = (o: T): number => Math.min(...opts.filter(p => p !== o).map(p => Math.abs(p.v - o.v)))
  const best = Math.max(...opts.map(gap))
  return opts.filter(o => gap(o) === best)
}

export function cueRates(items: Item[], exempt: (rule: string) => boolean = () => false): CueRates {
  const sum: Record<string, number> = {}, count: Record<string, number> = {}
  const add = (rule: string, opts: Opt[], set: Opt[]): void => {
    if (exempt(rule)) return
    const s = set.length ? set : opts
    sum[rule] = (sum[rule] ?? 0) + (s.some(o => o.key) ? 1 / s.length : 0)
    count[rule] = (count[rule] ?? 0) + 1
  }
  const shapes = new Map<string, { pos: number; neg: number; n: number }>()
  for (const it of items) {
    const opts = optionsOf(it)
    if (!opts) continue
    if (!opts[0].list && !opts.some(o => o.form)) {
      const score = (set: Opt[]): number => { const s = set.length ? set : opts; return s.some(o => o.key) ? 1 / s.length : 0 }
      const k = promptShape(it.prompt)
      const g = shapes.get(k) ?? { pos: 0, neg: 0, n: 0 }
      g.pos += score(opts.filter(o => o.v > 0)); g.neg += score(opts.filter(o => o.v < 0)); g.n++
      shapes.set(k, g)
    }
    if (opts[0].list) {
      const diff = (a: number[], b: number[]): number => a.filter((x, i) => x !== b[i]).length
      const dist = opts.map(o => opts.reduce((t, p) => t + diff(o.list!, p.list!), 0))
      add('list most like the others', opts, opts.filter((_, i) => dist[i] === Math.min(...dist)))
      add('list least like the others', opts, opts.filter((_, i) => dist[i] === Math.max(...dist)))
      add('list starts negative', opts, opts.filter(o => o.list![0] < 0))
      add('list starts positive', opts, opts.filter(o => o.list![0] > 0))
      add('list ends negative', opts, opts.filter(o => o.list![o.list!.length - 1] < 0))
      add('list ends positive', opts, opts.filter(o => o.list![o.list!.length - 1] > 0))
      continue
    }
    const sorted = [...opts].sort((a, b) => a.v - b.v)
    sorted.forEach((o, r) => add(`rank ${r + 1} of ${opts.length}`, opts, [o]))
    if (opts.length >= 3) {
      const mid = (sorted[0].v + sorted[sorted.length - 1].v) / 2
      const inner = sorted.slice(1, -1)
      const best = Math.min(...inner.map(o => Math.abs(o.v - mid)))
      add('middle', opts, inner.filter(o => Math.abs(o.v - mid) === best))
    }
    // Expressions ("3 × 3 × 3"): only their value's rank and the middle, and the expression rules below. A rule that needs
    // the value worked out and then tested (a perfect square, a round number, a near neighbour, a sign) is not a guess.
    if (!opts.some(o => o.form)) {
      const isolated = opts.filter(o => !opts.some(p => p !== o && near(o.v, p.v)))
      add('isolated', opts, isolated)
      if (opts.length >= 3) add('farthest from the others', opts, farthest(opts))
      add('clustered', opts, opts.filter(o => !isolated.includes(o)))
      const z = Math.max(...opts.map(o => zeros(o.v)))
      add('most trailing zeros', opts, z > 0 ? opts.filter(o => zeros(o.v) === z) : [])
      add('perfect square', opts, opts.filter(o => isSquare(o.v)))
      add('perfect cube', opts, opts.filter(o => isCube(o.v)))
      add('perfect power', opts, opts.filter(o => isPower(o.v)))
      // Signs and sizes.
      add('positive', opts, opts.filter(o => o.v > 0))
      add('negative', opts, opts.filter(o => o.v < 0))
      add('odd sign out', opts, oddOut(opts, o => Math.sign(o.v)))
      const paired = opts.filter(o => o.v !== 0 && opts.some(p => p.v === -o.v))
      add('± pair', opts, paired)
      add('unpaired', opts, opts.filter(o => !paired.includes(o)))
      const sizes = opts.map(o => Math.abs(o.v))
      add('largest size', opts, opts.filter(o => Math.abs(o.v) === Math.max(...sizes)))
      add('smallest size', opts, opts.filter(o => Math.abs(o.v) === Math.min(...sizes)))
    }
    if (opts.every(o => o.exp !== undefined)) {
      const exps = opts.map(o => o.exp!)
      const times = (e: number): number => exps.filter(x => x === e).length
      if (exps.some(e => times(e) > 1)) add('odd exponent out', opts, opts.filter(o => times(o.exp!) === 1))
      add('largest exponent', opts, opts.filter(o => o.exp === Math.max(...exps)))
      add('smallest exponent', opts, opts.filter(o => o.exp === Math.min(...exps)))
    }
    if (opts.some(o => o.form)) {
      const terms = opts.map(o => o.terms ?? 1)
      add('most terms', opts, opts.filter(o => (o.terms ?? 1) === Math.max(...terms)))
      add('fewest terms', opts, opts.filter(o => (o.terms ?? 1) === Math.min(...terms)))
      add('odd form out', opts, oddOut(opts, o => o.form ?? 'number'))
      add('shares a term count', opts, opts.filter(o => terms.filter(t => t === (o.terms ?? 1)).length > 1))
    }
  }
  const out: CueRates = {}
  for (const k of Object.keys(sum)) out[k] = sum[k] / count[k]
  if (shapes.size && !exempt(SHAPE_SIGN)) {
    const pooled = { pos: 0, neg: 0, n: 0 }
    let hit = 0, total = 0
    for (const g of shapes.values()) {
      if (g.n < 20) { pooled.pos += g.pos; pooled.neg += g.neg; pooled.n += g.n; continue }
      hit += Math.max(g.pos, g.neg); total += g.n
    }
    hit += Math.max(pooled.pos, pooled.neg); total += pooled.n
    out[SHAPE_SIGN] = hit / total
  }
  return out
}

/** The rule with the highest rate, for reports: "rank 1 of 3 41%". */
export function worstCue(rates: CueRates): string {
  const [k, v] = Object.entries(rates).sort((a, b) => b[1] - a[1])[0] ?? ['none', 0]
  return `${k} ${(100 * v).toFixed(0)}%`
}
