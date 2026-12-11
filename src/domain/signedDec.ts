import type { Dec } from './types'
import { decDiv, decLabel, decText, moneyLabel } from './decimals'

/**
 * Signed exact decimals for Stage 4 (spec §8.1): a sign beside a non-negative Dec, so Dec and its helpers stay
 * non-negative (the Stage 3 classifier relies on them throwing). Work is done in BigInt; no value is ever a float.
 * Zero is always { neg: false }. Results are normalized (no trailing zeros).
 */
export interface SDec { neg: boolean; d: Dec }

const TEN = 10n
const pow10 = (k: number): bigint => TEN ** BigInt(k)

/** A signed BigInt scaled by 10^places, normalized and checked to fit. */
function fromSigned(n: bigint, places: number): SDec {
  const neg = n < 0n
  let units = neg ? -n : n
  while (places > 0 && units % TEN === 0n) { units /= TEN; places-- }
  if (units > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('signed decimal: result is too large')
  return { neg: neg && units !== 0n, d: { units: Number(units), places } }
}

const big = (a: SDec): bigint => (a.neg ? -1n : 1n) * BigInt(a.d.units)

/** Both values as signed BigInts at the same scale. */
function aligned(a: SDec, b: SDec): [bigint, bigint, number] {
  const p = Math.max(a.d.places, b.d.places)
  return [big(a) * pow10(p - a.d.places), big(b) * pow10(p - b.d.places), p]
}

/** A signed decimal from text: "-42.5", "−42.5", "8", ".5". Throws on anything else (a test and template helper). */
export function sdec(value: string): SDec {
  const m = /^([-−])?(\d*)(?:\.(\d*))?$/.exec(value)
  if (!m || (!m[2] && !m[3])) throw new RangeError(`sdec: not a signed decimal: "${value}"`)
  const frac = m[3] ?? ''
  if (frac.length > 6) throw new RangeError(`sdec: at most 6 places: "${value}"`)
  const n = BigInt((m[2] || '0') + frac)
  return fromSigned(m[1] ? -n : n, frac.length)
}

export function sAdd(a: SDec, b: SDec): SDec {
  const [x, y, p] = aligned(a, b)
  return fromSigned(x + y, p)
}

export function sSub(a: SDec, b: SDec): SDec {
  const [x, y, p] = aligned(a, b)
  return fromSigned(x - y, p)
}

export const sMul = (a: SDec, b: SDec): SDec => fromSigned(big(a) * big(b), a.d.places + b.d.places)

/** a ÷ b, or null when the quotient does not end within maxPlaces places. Throws a RangeError when b is 0. */
export function sDiv(a: SDec, b: SDec, maxPlaces: number): SDec | null {
  const q = decDiv(a.d, b.d, maxPlaces)
  if (q === null) return null
  return { neg: a.neg !== b.neg && q.units !== 0, d: q }
}

/** The same size with the other sign (0 stays not negative). Not normalized: the Dec is kept as it is. */
export const sNeg = (a: SDec): SDec => ({ neg: !a.neg && a.d.units !== 0, d: a.d })

export function sCmp(a: SDec, b: SDec): -1 | 0 | 1 {
  const [x, y] = aligned(a, b)
  return x < y ? -1 : x > y ? 1 : 0
}

export const sEq = (a: SDec, b: SDec): boolean => sCmp(a, b) === 0

const isNeg = (a: SDec): boolean => a.neg && a.d.units !== 0

/** Canonical text, ASCII hyphen-minus first, no commas, no trailing zeros: "-1.25", "0". */
export const sText = (a: SDec): string => `${isNeg(a) ? '-' : ''}${decText(a.d)}`

/** Display text with the true minus sign and thousands commas: "−1,250.75". */
export const sLabel = (a: SDec): string => `${isNeg(a) ? '−' : ''}${decLabel(a.d)}`

/** Dollars to the cent, the sign before the $: "−$42.50". */
export const sMoneyLabel = (a: SDec): string => `${isNeg(a) ? '−' : ''}${moneyLabel(a.d)}`
