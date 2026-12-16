import type { Dec } from '../../types'
import { decEq, decMul, decNorm } from '../../decimals'

/**
 * Rounded answers (spec §8.4): items involving π or a non-whole square root ask for a rounding, and the key is the exact
 * value rounded half-up. Everything here is exact, on BigInt: never a float compare.
 */

/** π to 15 significant digits: the calculator's π key (Math.PI) as an exact decimal. */
export const PI_15: Dec = { units: 314159265358979, places: 14 }
/** π = 3.14, as printed on the GED formula sheet. */
const PI_314: Dec = { units: 314, places: 2 }

const pow10 = (k: number): bigint => 10n ** BigInt(k)

/** units / 10^places rounded half-up to `to` places, normalized. The rounded value always fits a Dec. */
function roundScaled(units: bigint, places: number, to: number): Dec {
  if (places <= to) return decNorm({ units: Number(units), places })
  const step = pow10(places - to)
  const q = units / step + (2n * (units % step) >= step ? 1n : 0n)
  return decNorm({ units: Number(q), places: to })
}

/** d rounded half-up to 0, 1 or 2 places (2.45 → 2.5, 2.449 → 2.4), exactly. */
export const roundHalfUp = (d: Dec, places: 0 | 1 | 2): Dec => roundScaled(BigInt(d.units), d.places, places)

/**
 * The answer key of an item whose exact value is a multiple of π (every GED π formula is: πr², 2πr, πd, πr²h, …).
 * `key` uses the π key's value (PI_15); `alsoAccept` is the π = 3.14 value, present only when the two roundings differ.
 *
 * `exactWith(pi)` is the formula with that value of π. It is called with 1 (giving the multiple c) and with 3.14; c × PI_15
 * is then worked out here on BigInt, because the product can be past the safe-integer range of a Dec (7220 × PI_15).
 * Throws a RangeError when exactWith is not c × π.
 */
export function piKeys(exactWith: (pi: Dec) => Dec, places: 0 | 1 | 2): { key: Dec; alsoAccept?: Dec } {
  const c = exactWith({ units: 1, places: 0 })
  const with314 = exactWith(PI_314)
  if (!decEq(with314, decMul(c, PI_314))) throw new RangeError('piKeys: exactWith must be a multiple of π')
  const key = roundScaled(BigInt(c.units) * BigInt(PI_15.units), c.places + PI_15.places, places)
  const alt = roundHalfUp(with314, places)
  return decEq(key, alt) ? { key } : { key, alsoAccept: alt }
}

/**
 * c × π^k rounded half-up to `places`, with the π key (PI_15) and with π = 3.14, on BigInt (Task G6). A wrong answer's
 * two roundings: the arithmetic of another formula (k = 1), π squared along with r, (π × r)² (k = 2), or a measure with
 * no π (k = 0, the two equal), as a student would work it with either value of π. c ≥ 0.
 */
export function piMultipleRounded(c: Dec, k: 0 | 1 | 2, places: number): { pi: Dec; p314: Dec } {
  return piRationalRounded(c, k, 1, places)
}

/** num / den (both ≥ 0, den > 0) rounded half-up to `to` places, normalized: floor((2 · num · 10^to + den) / (2 · den)). */
function roundFraction(num: bigint, den: bigint, to: number): Dec {
  const scaled = num * pow10(to)
  return decNorm({ units: Number((2n * scaled + den) / (2n * den)), places: to })
}

/**
 * c × π^k ÷ den rounded half-up to `places`, with the π key (PI_15) and with π = 3.14, on BigInt (Ruling G24, Task G7):
 * a cone's ⅓πr²h and a sphere's (4/3)πr³ are c × π ÷ 3, which is not a finite decimal, so piKeys (c × π only, Ruling G7)
 * cannot take them. den 1 gives piMultipleRounded's values. c ≥ 0; den a whole number ≥ 1.
 */
export function piRationalRounded(c: Dec, k: 0 | 1 | 2, den: number, places: number): { pi: Dec; p314: Dec } {
  if (!Number.isInteger(den) || den < 1) throw new RangeError(`piRationalRounded: den must be a whole number ≥ 1, got ${den}`)
  const at = (piUnits: number, piPlaces: number): Dec =>
    roundFraction(BigInt(c.units) * BigInt(piUnits) ** BigInt(k), pow10(c.places + k * piPlaces) * BigInt(den), places)
  return { pi: at(PI_15.units, PI_15.places), p314: at(PI_314.units, PI_314.places) }
}

/**
 * The answer key of an item whose exact value is c × π ÷ den (a cone: c = r²h, den 3; a sphere: c = 4r³, den 3), as piKeys:
 * `key` with the π key, `alsoAccept` with π = 3.14 when the two roundings differ (Rulings G7, G24).
 */
export function piRationalKeys(c: Dec, den: number, places: 0 | 1 | 2): { key: Dec; alsoAccept?: Dec } {
  const r = piRationalRounded(c, 1, den, places)
  return decEq(r.pi, r.p314) ? { key: r.pi } : { key: r.pi, alsoAccept: r.p314 }
}

/** ⌊√n⌋ for n ≥ 0, by the digit-by-digit (integer-digit) method: two decimal digits of n per digit of the root. */
function isqrt(n: bigint): bigint {
  const pairs: bigint[] = []
  for (let m = n; m > 0n; m /= 100n) pairs.unshift(m % 100n)
  let root = 0n
  let rem = 0n
  for (const pair of pairs) {
    rem = rem * 100n + pair
    // The largest digit x with (20·root + x)·x ≤ rem.
    let x = 9n
    while ((20n * root + x) * x > rem) x--
    rem -= (20n * root + x) * x
    root = root * 10n + x
  }
  return root
}

/**
 * √n rounded half-up to `places` places (√52 → 7.2; to 2 places 7.21), exactly: no float. n is a whole number ≥ 0; places
 * a whole number ≥ 0 (Task G8: an item asks 0 or 1, and Ruling G23 rounds the exact value at an entry's own places).
 */
export function sqrtRounded(n: number, places: number): Dec {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`sqrtRounded: n must be a whole number ≥ 0, got ${n}`)
  if (!Number.isInteger(places) || places < 0) throw new RangeError(`sqrtRounded: places must be a whole number ≥ 0, got ${places}`)
  const scaled = BigInt(n) * pow10(2 * places)
  const k = isqrt(scaled)
  // √scaled ≥ k + ½ exactly when 4·scaled ≥ (2k + 1)² (never equal: the left side is even, the right odd).
  const q = 4n * scaled >= (2n * k + 1n) ** 2n ? k + 1n : k
  return decNorm({ units: Number(q), places })
}

/** √n when n is a perfect square (a whole Pythagorean triple: √169 = 13), else null; exactly, on BigInt. n a whole number ≥ 0. */
export function wholeSqrt(n: number): number | null {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`wholeSqrt: n must be a whole number ≥ 0, got ${n}`)
  const k = isqrt(BigInt(n))
  return k * k === BigInt(n) ? Number(k) : null
}
