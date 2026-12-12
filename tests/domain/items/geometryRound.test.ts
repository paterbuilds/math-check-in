import fc from 'fast-check'
import { PI_15, piKeys, piMultipleRounded, roundHalfUp, sqrtRounded } from '../../../src/domain/items/geometry/round'
import { decEq, decMul, decText } from '../../../src/domain/decimals'
import type { Dec } from '../../../src/domain/types'

const d = (units: number, places: number): Dec => ({ units, places })
/** "50.3" -> Dec, for readable expectations. */
const D = (text: string): Dec => {
  const [w, f = ''] = text.split('.')
  return { units: Number(w + f), places: f.length }
}

/** Reference: half-up rounding of units / 10^places to `to` places, as floor(x · 10^to + 1/2) on BigInt. */
function refRound(x: Dec, to: number): Dec {
  if (x.places <= to) return x
  const div = 10n ** BigInt(x.places - to)
  const q = (BigInt(x.units) * 2n + div) / (2n * div)
  return { units: Number(q), places: to }
}

describe('PI_15', () => {
  test('is 3.14159265358979: 15 significant digits of π', () => {
    expect(decText(PI_15)).toBe('3.14159265358979')
    expect(String(PI_15.units)).toHaveLength(15)
  })
})

describe('roundHalfUp', () => {
  test.each([
    ['2.45', 1, '2.5'], ['2.44', 1, '2.4'], ['2.449', 1, '2.4'], ['2.5', 0, '3'], ['3.5', 0, '4'], ['0.05', 1, '0.1'],
    ['0.049', 1, '0'], ['9.995', 2, '10'], ['12.56', 2, '12.56'], ['7', 2, '7'], ['1.005', 2, '1.01'], ['0', 0, '0'],
  ] as [string, 0 | 1 | 2, string][])('roundHalfUp(%s, %i) = %s', (x, places, out) => {
    expect(decText(roundHalfUp(D(x), places))).toBe(out)
  })

  test('matches the BigInt reference over 1000 random decimals (any places up to 14)', () => {
    const anyDec = fc.record({ units: fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }), places: fc.integer({ min: 0, max: 14 }) })
    fc.assert(fc.property(anyDec, fc.constantFrom<0 | 1 | 2>(0, 1, 2), (x, to) => {
      const r = roundHalfUp(x, to)
      expect(decEq(r, refRound(x, to))).toBe(true)
      expect(r.places).toBeLessThanOrEqual(to)
    }), { numRuns: 1000 })
  })
})

describe('piKeys', () => {
  const area = (r: number) => (pi: Dec): Dec => decMul(pi, d(r * r, 0))
  const circumference = (r: number) => (pi: Dec): Dec => decMul(pi, d(2 * r, 0))
  const rs = Array.from({ length: 20 }, (_, i) => i + 1)

  test.each(rs.flatMap(r => [0, 1].flatMap(p => [['area', r, p], ['circumference', r, p]])) as ['area' | 'circumference', number, 0 | 1][])(
    '%s, r = %i, %i places: the key is π rounded, 3.14 rounded is accepted too, and alsoAccept only when they differ',
    (what, r, places) => {
      const c = what === 'area' ? r * r : 2 * r
      // Expected values worked out here on BigInt: c × 3.14 and c × 3.14159265358979, rounded half-up.
      const round = (units: bigint, p: number): Dec => {
        const div = 10n ** BigInt(p - places)
        return { units: Number((units * 2n + div) / (2n * div)), places }
      }
      const byPi = round(BigInt(c) * 314159265358979n, 14)
      const by314 = round(BigInt(c) * 314n, 2)
      const keys = piKeys(what === 'area' ? area(r) : circumference(r), places)
      expect(decEq(keys.key, byPi)).toBe(true)
      if (decEq(byPi, by314)) expect(keys.alsoAccept).toBeUndefined()
      else expect(decEq(keys.alsoAccept!, by314)).toBe(true)
    })

  test('pinned (found by search over r = 1…20, places 0–1): area r = 4 to the tenth crosses 50.25 — π gives 50.3, 3.14 gives 50.2', () => {
    const k = piKeys(area(4), 1)
    expect(decText(k.key)).toBe('50.3')
    expect(decText(k.alsoAccept!)).toBe('50.2')
  })

  test('pinned: area r = 14 to the whole number crosses 615.5 — π gives 616, 3.14 gives 615', () => {
    const k = piKeys(area(14), 0)
    expect(decText(k.key)).toBe('616')
    expect(decText(k.alsoAccept!)).toBe('615')
  })

  test('pinned: circumference r = 5 to the tenth is 31.4 either way, so no alsoAccept', () => {
    const k = piKeys(circumference(5), 1)
    expect(decText(k.key)).toBe('31.4')
    expect(k.alsoAccept).toBeUndefined()
  })

  test('works where c × PI_15 is past the safe-integer range (a cylinder 19 in radius, 20 tall: 7220π)', () => {
    expect(() => decMul(PI_15, d(7220, 0))).toThrow(RangeError)
    const k = piKeys(pi => decMul(pi, d(7220, 0)), 1)
    expect(decText(k.key)).toBe('22682.3')
    expect(decText(k.alsoAccept!)).toBe('22670.8')
  })

  test('a one-place decimal radius: r = 2.5, area to the tenth (19.625 with 3.14 → 19.6; 19.634… with π → 19.6)', () => {
    const k = piKeys(pi => decMul(pi, d(625, 2)), 1)
    expect(decText(k.key)).toBe('19.6')
    expect(k.alsoAccept).toBeUndefined()
  })

  test('refuses an exactWith that is not a multiple of π', () => {
    expect(() => piKeys(pi => decMul(pi, pi), 1)).toThrow(RangeError)
  })
})

describe('sqrtRounded', () => {
  test.each([
    [52, 1, '7.2'], [52, 0, '7'], [2, 1, '1.4'], [2, 0, '1'], [50, 1, '7.1'], [49, 1, '7'], [49, 0, '7'], [0, 1, '0'],
    [12, 0, '3'], [13, 0, '4'], [1800, 1, '42.4'], [800, 0, '28'],
  ] as [number, 0 | 1, string][])('sqrtRounded(%i, %i) = %s', (n, places, out) => {
    expect(decText(sqrtRounded(n, places))).toBe(out)
  })

  test('property: the result r satisfies (r − half a step)² ≤ n < (r + half a step)², checked on BigInt', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 2_000_000 }), fc.constantFrom<0 | 1>(0, 1), (n, places) => {
      const r = sqrtRounded(n, places)
      // In units of 1 / (2 · 10^places): r is k / 10^places, so 2k ± 1 brackets 2·√n·10^places.
      const k = BigInt(r.units) * 10n ** BigInt(places - r.places)
      const target = 4n * BigInt(n) * 10n ** BigInt(2 * places)
      expect((2n * k - 1n) ** 2n <= target || k === 0n).toBe(true)
      expect(target < (2n * k + 1n) ** 2n).toBe(true)
    }), { numRuns: 1000 })
  })

  test('refuses a negative or non-whole n', () => {
    expect(() => sqrtRounded(-1, 1)).toThrow(RangeError)
    expect(() => sqrtRounded(2.5, 1)).toThrow(RangeError)
  })
})

describe('piMultipleRounded (Task G6: a wrong answer’s two roundings)', () => {
  test('c × π^k with the π key and with 3.14, rounded half-up', () => {
    // (π × 4)² = 157.91… → 157.9; 3.14² × 16 = 157.7536 → 157.8.
    const sq = piMultipleRounded(d(16, 0), 2, 1)
    expect([decText(sq.pi), decText(sq.p314)]).toEqual(['157.9', '157.8'])
    // 64π = 201.06… → 201.1; 64 × 3.14 = 200.96 → 201.
    const one = piMultipleRounded(d(64, 0), 1, 1)
    expect([decText(one.pi), decText(one.p314)]).toEqual(['201.1', '201'])
    // No π: 7.5 to the whole number is 8 either way.
    const none = piMultipleRounded(d(75, 1), 0, 0)
    expect([decText(none.pi), decText(none.p314)]).toEqual(['8', '8'])
  })
  test('k = 1 agrees with piKeys over r = 1…20 (area and circumference, 0 and 1 places)', () => {
    for (let r = 1; r <= 20; r++) for (const c of [r * r, 2 * r]) for (const p of [0, 1] as const) {
      const k = piKeys(pi => decMul(pi, d(c, 0)), p)
      const w = piMultipleRounded(d(c, 0), 1, p)
      expect(decEq(w.pi, k.key)).toBe(true)
      expect(decEq(w.p314, k.alsoAccept ?? k.key)).toBe(true)
    }
  })
})
