import type { Dec, Frac } from './types'
import { simplify, toMixed } from './fractions'

/**
 * Exact decimal arithmetic on scaled integers: a Dec's value is units / 10^places. No floats are ever used for a value;
 * the work is done in BigInt so no step can lose digits, and every result is checked to fit back into a safe integer.
 * Results are normalized (no trailing zeros). Operands have 0–6 places; a product or a shift right may have more.
 */

const TEN = 10n
const pow10 = (k: number): bigint => TEN ** BigInt(k)

/** Strips trailing zeros from a BigInt-scaled value and checks it fits. */
function fromBig(units: bigint, places: number): Dec {
  if (units < 0n) throw new RangeError('decimal: result would be negative')
  while (places > 0 && units % TEN === 0n) { units /= TEN; places-- }
  if (units > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('decimal: result is too large')
  return { units: Number(units), places }
}

/** Both values scaled to the same number of places. */
function aligned(a: Dec, b: Dec): [bigint, bigint, number] {
  const p = Math.max(a.places, b.places)
  return [BigInt(a.units) * pow10(p - a.places), BigInt(b.units) * pow10(p - b.places), p]
}

/** Checked constructor: units a non-negative safe integer, places a whole number 0–6. Not normalized. */
export function dec(units: number, places: number): Dec {
  if (!Number.isSafeInteger(units) || units < 0) throw new RangeError(`dec: units must be a non-negative safe integer, got ${units}`)
  if (!Number.isInteger(places) || places < 0 || places > 6) throw new RangeError(`dec: places must be 0–6, got ${places}`)
  return { units, places }
}

/** Same value with no trailing zeros (0 is { units: 0, places: 0 }). */
export const decNorm = (d: Dec): Dec => fromBig(BigInt(d.units), d.places)

export function decCmp(a: Dec, b: Dec): -1 | 0 | 1 {
  const [x, y] = aligned(a, b)
  return x < y ? -1 : x > y ? 1 : 0
}

/** Same value? Trailing zeros never matter. */
export const decEq = (a: Dec, b: Dec): boolean => decCmp(a, b) === 0

export function decAdd(a: Dec, b: Dec): Dec {
  const [x, y, p] = aligned(a, b)
  return fromBig(x + y, p)
}

/** Throws a RangeError if b > a (decimals here are never negative). */
export function decSub(a: Dec, b: Dec): Dec {
  const [x, y, p] = aligned(a, b)
  if (y > x) throw new RangeError('decSub: result would be negative')
  return fromBig(x - y, p)
}

export const decMul = (a: Dec, b: Dec): Dec => fromBig(BigInt(a.units) * BigInt(b.units), a.places + b.places)

/** n/d (d > 0) as a decimal with at most maxPlaces places, or null when it does not end by then. */
function ratioToDec(n: bigint, d: bigint, maxPlaces: number): Dec | null {
  for (let p = 0; p <= maxPlaces; p++) {
    const scaled = n * pow10(p)
    if (scaled % d === 0n) return fromBig(scaled / d, p)
  }
  return null
}

/** a ÷ b, or null when the quotient does not end within maxPlaces places. Throws a RangeError when b is 0. */
export function decDiv(a: Dec, b: Dec, maxPlaces: number): Dec | null {
  if (b.units === 0) throw new RangeError('decDiv: division by zero')
  return ratioToDec(BigInt(a.units) * pow10(b.places), BigInt(b.units) * pow10(a.places), maxPlaces)
}

/** d × 10^powerOfTen: decShift(4.35, 2) = 435, decShift(4.35, −2) = 0.0435. */
export function decShift(d: Dec, powerOfTen: number): Dec {
  if (!Number.isInteger(powerOfTen)) throw new RangeError(`decShift: power must be whole, got ${powerOfTen}`)
  const places = d.places - powerOfTen
  return places >= 0 ? fromBig(BigInt(d.units), places) : fromBig(BigInt(d.units) * pow10(-places), 0)
}

/** Simplified; mixed when 1 or more (0.375 -> 3/8, 2.5 -> 2 1/2, 4 -> 4). */
export function decToFrac(d: Dec): Frac {
  const n = decNorm(d)
  return simplify(toMixed({ whole: 0, num: n.units, den: 10 ** n.places }))
}

/** The fraction as a decimal with at most maxPlaces places, or null when it does not end by then (1/3). */
export const fracToDec = (f: Frac, maxPlaces: number): Dec | null =>
  ratioToDec(BigInt(f.whole) * BigInt(f.den) + BigInt(f.num), BigInt(f.den), maxPlaces)

function parts(d: Dec): [string, string] {
  const n = decNorm(d)
  const digits = String(n.units).padStart(n.places + 1, '0')
  return [digits.slice(0, digits.length - n.places), digits.slice(digits.length - n.places)]
}

/** Canonical text: "0.375", "3", "1250.75" (leading 0, no trailing zeros, no commas). */
export function decText(d: Dec): string {
  const [whole, frac] = parts(d)
  return frac ? `${whole}.${frac}` : whole
}

/** Text with thousands commas, for prompts and choices: "1,250.75". */
export function decLabel(d: Dec): string {
  const [whole, frac] = parts(d)
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',')
  return frac ? `${grouped}.${frac}` : grouped
}

/** The value in whole cents (at most 2 places): centsOf(12.3) is 1230. */
export function centsOf(x: Dec): number {
  const n = decNorm(x)
  return n.units * 10 ** (2 - n.places)
}

/** Dollars to the cent: "$12.30", "$1,250.00". */
export function moneyLabel(x: Dec): string {
  const c = centsOf(x)
  return `$${String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+$)/g, ',')}.${String(c % 100).padStart(2, '0')}`
}
