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
export function piMultipleRounded(c: Dec, k: 0 | 1 | 2, places: 0 | 1 | 2): { pi: Dec; p314: Dec } {
  const pi = BigInt(PI_15.units) ** BigInt(k), p314 = BigInt(PI_314.units) ** BigInt(k)
  return {
    pi: roundScaled(BigInt(c.units) * pi, c.places + k * PI_15.places, places),
    p314: roundScaled(BigInt(c.units) * p314, c.places + k * PI_314.places, places),
  }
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

/** √n rounded half-up to 0 or 1 places (√52 → 7.2), exactly: no float. n is a whole number ≥ 0. */
export function sqrtRounded(n: number, places: 0 | 1): Dec {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`sqrtRounded: n must be a whole number ≥ 0, got ${n}`)
  const scaled = BigInt(n) * pow10(2 * places)
  const k = isqrt(scaled)
  // √scaled ≥ k + ½ exactly when 4·scaled ≥ (2k + 1)² (never equal: the left side is even, the right odd).
  const q = 4n * scaled >= (2n * k + 1n) ** 2n ? k + 1n : k
  return decNorm({ units: Number(q), places })
}
