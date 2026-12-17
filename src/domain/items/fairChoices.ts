import type { Rng } from '../rng'

/**
 * Fair choice sets for Stage 4 (Ruling T7 sweep). A test-wise student who never works the problem may pick by one fixed
 * rule: a rank (the smallest, the largest …), the middle, the choice that stands alone or sits in a cluster, the farthest from its nearest neighbour, the most
 * trailing zeros, the perfect square, cube or power, the only positive or negative, the odd sign out, a ± pair or the
 * choice outside one, the largest or smallest size, or for expressions the most or fewest terms, the odd form out or a
 * shared term count. These are the rules of the test battery (tests/helpers/cueBattery.ts), restated here so a
 * generator can check its own choices; the battery stays the independent judge.
 *
 * fairPick looks at every set of honest wrongs a choice item could show and finds the mixture of sets (a small linear
 * programme) that keeps the best rule's chance of finding the key lowest. If that chance is within chance + 6 points
 * (9 points inside the battery's bound, for sampling), one set is drawn from the mixture. Otherwise it tries one choice
 * fewer, down to 2; null when even 2 choices cannot be fair, and the caller makes the item typed.
 */
export interface CueOpt { v: number; terms?: number; form?: string }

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
const isPower = (v: number): boolean => {
  if (!Number.isInteger(v) || v < 4) return false
  for (let e = 2; 2 ** e <= v; e++) { const b = Math.round(v ** (1 / e)); if (b ** e === v) return true }
  return false
}
const oddOut = <T>(opts: CueOpt[], f: (o: CueOpt) => T): CueOpt[] => {
  const times = (x: T): number => opts.filter(o => f(o) === x).length
  return opts.some(o => times(f(o)) > 1) ? opts.filter(o => times(f(o)) === 1) : []
}

/** The chance each rule finds the key, opts[0]: 1 / |set| when the key is in the rule's set (all choices when it is empty). */
export function keyScores(opts: CueOpt[]): Map<string, number> {
  const key = opts[0]
  const out = new Map<string, number>()
  const add = (rule: string, set: CueOpt[]): void => {
    const s = set.length ? set : opts
    out.set(rule, s.includes(key) ? 1 / s.length : 0)
  }
  const sorted = [...opts].sort((a, b) => a.v - b.v)
  sorted.forEach((o, r) => add(`rank ${r + 1}`, [o]))
  if (opts.length >= 3) {
    const mid = (sorted[0].v + sorted[sorted.length - 1].v) / 2
    const inner = sorted.slice(1, -1)
    const best = Math.min(...inner.map(o => Math.abs(o.v - mid)))
    add('middle', inner.filter(o => Math.abs(o.v - mid) === best))
  }
  // Expressions ("3 × 3 × 3"): only their value's rank and the middle, and the expression rules below. A rule that needs
  // the value worked out and then tested (a perfect square, a round number, a near neighbour, a sign) is not a guess.
  if (!opts.some(o => o.form)) {
    const isolated = opts.filter(o => !opts.some(p => p !== o && near(o.v, p.v)))
    add('isolated', isolated)
    if (opts.length >= 3) {
      // The farthest from its nearest neighbour, on the choices' own scale (final review M1).
      const gap = (o: CueOpt): number => Math.min(...opts.filter(p => p !== o).map(p => Math.abs(p.v - o.v)))
      const best = Math.max(...opts.map(gap))
      add('farthest', opts.filter(o => gap(o) === best))
    }
    add('clustered', opts.filter(o => !isolated.includes(o)))
    const z = Math.max(...opts.map(o => zeros(o.v)))
    add('zeros', z > 0 ? opts.filter(o => zeros(o.v) === z) : [])
    add('square', opts.filter(o => isSquare(o.v)))
    add('cube', opts.filter(o => isCube(o.v)))
    add('power', opts.filter(o => isPower(o.v)))
    add('positive', opts.filter(o => o.v > 0))
    add('negative', opts.filter(o => o.v < 0))
    add('odd sign', oddOut(opts, o => Math.sign(o.v)))
    const paired = opts.filter(o => o.v !== 0 && opts.some(p => p.v === -o.v))
    add('pair', paired)
    add('unpaired', opts.filter(o => !paired.includes(o)))
    const sizes = opts.map(o => Math.abs(o.v))
    add('largest size', opts.filter(o => Math.abs(o.v) === Math.max(...sizes)))
    add('smallest size', opts.filter(o => Math.abs(o.v) === Math.min(...sizes)))
  }
  if (opts.some(o => o.form)) {
    const terms = opts.map(o => o.terms ?? 1)
    add('most terms', opts.filter(o => (o.terms ?? 1) === Math.max(...terms)))
    add('fewest terms', opts.filter(o => (o.terms ?? 1) === Math.min(...terms)))
    add('odd form', oddOut(opts, o => o.form ?? 'number'))
    add('shared terms', opts.filter(o => terms.filter(t => t === (o.terms ?? 1)).length > 1))
  }
  return out
}

/**
 * max 1ᵀq subject to Mq ≤ 1, q ≥ 0 (M ≥ 0, every column with a 1 somewhere), by the simplex method with Bland's rule.
 * With p = q / Σq this is the mixture p over the columns that makes the largest row M p smallest: 1 / Σq.
 */
export function minimaxMix(M: number[][]): { value: number; p: number[] } {
  const m = M.length, k = M[0].length, eps = 1e-12
  // Tableau rows: [coefficients (k + m) | rhs]; basis[i] the column basic in row i.
  const T = M.map((row, i) => [...row, ...Array.from({ length: m }, (_, j) => (i === j ? 1 : 0)), 1])
  const basis = Array.from({ length: m }, (_, i) => k + i)
  const cost = [...Array(k).fill(1), ...Array(m).fill(0)]
  for (let iter = 0; iter < 1000; iter++) {
    // Reduced costs: c_j − Σ c_B a_ij.
    let enter = -1
    for (let j = 0; j < k + m && enter < 0; j++) {
      let r = cost[j]
      for (let i = 0; i < m; i++) r -= cost[basis[i]] * T[i][j]
      if (r > 1e-9) enter = j
    }
    if (enter < 0) break
    let leave = -1, best = Infinity
    for (let i = 0; i < m; i++) {
      if (T[i][enter] <= eps) continue
      const ratio = T[i][k + m] / T[i][enter]
      if (ratio < best - 1e-12 || (Math.abs(ratio - best) <= 1e-12 && basis[i] < basis[leave])) { best = ratio; leave = i }
    }
    if (leave < 0) throw new Error('unbounded')
    const pv = T[leave][enter]
    T[leave] = T[leave].map(x => x / pv)
    for (let i = 0; i < m; i++) {
      if (i === leave || Math.abs(T[i][enter]) <= eps) continue
      const f = T[i][enter]
      T[i] = T[i].map((x, j) => x - f * T[leave][j])
    }
    basis[leave] = enter
  }
  const q = Array(k).fill(0)
  basis.forEach((b, i) => { if (b < k) q[b] = T[i][k + m] })
  const total = q.reduce((a, b) => a + b, 0)
  return { value: 1 / total, p: q.map(x => x / total) }
}

/** Scores with the sign rules mirrored and the size rules scaled so that the cap meets the target (SignedBalance). */
function balanced(m: Map<string, number>, c: number, b: SignedBalance, target: number): Map<string, number> {
  const out = new Map<string, number>()
  const get = (k: string): number => m.get(k) ?? 0
  for (const [k, v] of m) {
    const rank = /^rank (\d+)$/.exec(k)
    if (rank) out.set(k, (v + get(`rank ${c + 1 - Number(rank[1])}`)) / 2)
    else if (k === 'positive' || k === 'negative') out.set(k, (get('positive') + get('negative')) / 2)
    else if (k === 'largest size' || k === 'smallest size') out.set(k, (v * target) / b.sizeCap(c))
    else out.set(k, v)
  }
  return out
}

/** Every k-element subset of xs, in order. */
function subsets<T>(xs: T[], k: number): T[][] {
  if (k === 0) return [[]]
  return xs.flatMap((x, i) => subsets(xs.slice(i + 1), k - 1).map(rest => [x, ...rest]))
}

export interface Candidate<T> { opt: CueOpt; tagged: boolean; wrong: T }

/** The largest chance a rule may find the key, for c choices: chance + 6 points (the battery allows 15). */
export const fairTarget = (c: number): number => 1 / c + 0.06

/**
 * How fairPick treats the sign and size rules of signed choices (T7 sweep). The key's sign is set by the question
 * (−3 + 8 or 3 + (−8)), and the template mixes both, so a rule tied to the sign is balanced across items, not within one:
 * mirrored, the ranks r and n + 1 − r swap and so do "positive" and "negative", and fairPick scores each pair as their
 * average. Whether the key is the largest or smallest size is set by the question too (−3 + 8 is the difference of the
 * sizes, so the smallest; −3 + (−8) the sum, so the largest), so those two rules are capped at 1/2 per item (the key
 * never alone at an end, a tie with its opposite at most) and the question mix balances the rest. With two choices the
 * cap is 0.58 (Ruling T8: {key, −key} mostly, {key, a concept slip} about one item in six); a cap of 3/4 was measured
 * and the story mixes, which lean to differences, let "pick the smaller size" find the key 69–74%. The battery checks
 * the result for every template.
 */
export interface SignedBalance { mirror: true; sizeCap: (c: number) => number }
export const SIGNED_BALANCE: SignedBalance = { mirror: true, sizeCap: c => (c === 2 ? 0.58 : 0.5) }

/**
 * A caller's own rules for fairPick (Data Ruling D6: the Data strand's printed-value rules and its required values).
 * Every field is optional; left out, fairPick behaves as it always has.
 */
export interface FairPickRules<T> {
  /** How many of the pool are used (default 8). */
  cap?: number
  /** The fewest choices to show (default 2); when no set of at least this many is fair, null (typed). */
  min?: number
  /** Only sets this accepts are shown, beside the rule that every set holds a tagged wrong. */
  accept?: (wrongs: T[]) => boolean
  /** More guessing rules for the set [key, ...wrongs]: each rule's chance of finding the key, added to keyScores'. */
  extra?: (key: CueOpt, wrongs: T[]) => Map<string, number>
}

/**
 * The wrongs to show beside the key: n − 1 of the pool, or fewer when n − 1 cannot be fair (at least 1); null when no
 * set is fair. With a SignedBalance the sign and size rules are scored as it says (balanced across items). Every set shown holds a tagged wrong. The pool is used in order and capped at 8 (most diagnostic first).
 * `rules` adds a caller's own rules (FairPickRules).
 */
export function fairPick<T>(rng: Rng, key: CueOpt, pool: Candidate<T>[], n: number, balance?: SignedBalance, rules: FairPickRules<T> = {}): T[] | null {
  const { cap = 8, min = 2, accept, extra } = rules
  const cands = pool.filter(c => c.opt.v !== key.v && !pool.slice(0, pool.indexOf(c)).some(o => o.opt.v === c.opt.v)).slice(0, cap)
  const score = (s: Candidate<T>[], c: number): Map<string, number> => {
    const m = keyScores([key, ...s.map(w => w.opt)])
    if (extra) for (const [r, v] of extra(key, s.map(w => w.wrong))) m.set(r, v)
    return balance ? balanced(m, c, balance, fairTarget(c)) : m
  }
  for (let c = n; c >= min; c--) {
    const sets = subsets(cands, c - 1).filter(s => s.some(w => w.tagged) && (!accept || accept(s.map(w => w.wrong))))
    if (!sets.length) continue
    const scores = sets.map(s => score(s, c))
    const names = [...new Set(scores.flatMap(m => [...m.keys()]))]
    const M = names.map(r => scores.map(m => m.get(r) ?? 0))
    const { value, p: best } = minimaxMix(M)
    if (value > fairTarget(c) + 1e-6) continue
    // The minimax mix is often one set (the key and its opposite). Blend it with every set as evenly as the target
    // allows, so the other honest slips are shown too.
    let p = best
    for (let w = 0; w <= 20; w++) {
      const lam = w / 20
      const mix = best.map(b => lam * b + (1 - lam) / sets.length)
      if (M.every(row => row.reduce((a, s, j) => a + s * mix[j], 0) <= fairTarget(c) + 1e-6)) { p = mix; break }
    }
    let x = rng.next(), j = 0
    while (j < p.length - 1 && x >= p[j]) { x -= p[j]; j++ }
    return sets[j].map(w => w.wrong)
  }
  return null
}
