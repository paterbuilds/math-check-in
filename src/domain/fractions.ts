import type { Frac } from './types'

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
const topHeavy = (f: Frac): number => f.whole * f.den + f.num

/** Same value? Integer cross-multiplication, no floats. */
export const fracValueEq = (a: Frac, b: Frac): boolean => topHeavy(a) * b.den === topHeavy(b) * a.den

/** Whole part folded into the numerator (whole becomes 0). */
export const toImproper = (f: Frac): Frac => ({ whole: 0, num: topHeavy(f), den: f.den })

/** Whole part pulled out of the numerator, so num < den. */
export const toMixed = (f: Frac): Frac => {
  const n = topHeavy(f)
  return { whole: Math.floor(n / f.den), num: n % f.den, den: f.den }
}

/** Lowest terms; keeps the mixed/improper shape. */
export function simplify(f: Frac): Frac {
  if (f.num === 0) return { whole: f.whole, num: 0, den: 1 }
  const g = gcd(f.num, f.den)
  return { whole: f.whole, num: f.num / g, den: f.den / g }
}

/** In lowest terms (zero is simplest only over 1). Says nothing about mixed versus improper. */
export const isSimplest = (f: Frac): boolean => (f.num === 0 ? f.den === 1 : gcd(f.num, f.den) === 1)

const fromRatio = (n: number, d: number): Frac => simplify(toMixed({ whole: 0, num: n, den: d }))

export const addF = (a: Frac, b: Frac): Frac => fromRatio(topHeavy(a) * b.den + topHeavy(b) * a.den, a.den * b.den)

export function subF(a: Frac, b: Frac): Frac {
  const n = topHeavy(a) * b.den - topHeavy(b) * a.den
  if (n < 0) throw new RangeError('subF: result would be negative')
  return fromRatio(n, a.den * b.den)
}

export const mulF = (a: Frac, b: Frac): Frac => fromRatio(topHeavy(a) * topHeavy(b), a.den * b.den)

export function divF(a: Frac, b: Frac): Frac {
  if (topHeavy(b) === 0) throw new RangeError('divF: division by zero')
  return fromRatio(topHeavy(a) * b.den, a.den * topHeavy(b))
}

/** "3/4", "1 3/4", "2". */
export function fracText(f: Frac): string {
  if (f.num === 0) return String(f.whole)
  return f.whole > 0 ? `${f.whole} ${f.num}/${f.den}` : `${f.num}/${f.den}`
}
