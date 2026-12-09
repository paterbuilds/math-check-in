import type { Rng } from '../rng'
import type { Choice, ErrorType, Frac } from '../types'
import { fracText, fracValueEq, mulF, toImproper, toMixed } from '../fractions'
import type { ChoiceCount } from './generator'

export interface FracWrong { value: Frac; error: ErrorType }

export const fracChoiceId = (f: Frac): string => `f${f.whole}-${f.num}-${f.den}`

const top = (f: Frac): number => f.whole * f.den + f.num

/**
 * n choices: the correct fraction plus n-1 wrong ones. Wrongs equal in value to the correct one or to each other
 * are dropped; if too few remain, near misses (one more or less on top, same shape) tagged 'unknown' fill the rest.
 * Labels are fracText; order is shuffled.
 */
export function buildFracChoices(rng: Rng, correct: Frac, wrongs: FracWrong[], n: ChoiceCount): Choice[] {
  const used: Frac[] = [correct]
  const isUsed = (v: Frac): boolean => used.some(u => fracValueEq(u, v))
  const picked: FracWrong[] = []
  for (const w of rng.shuffle(wrongs)) {
    if (picked.length >= n - 1 || isUsed(w.value)) continue
    used.push(w.value)
    picked.push(w)
  }
  const base = toImproper(correct)
  for (let step = 1; picked.length < n - 1; step++) {
    for (const t of [base.num + step, base.num - step]) {
      if (picked.length >= n - 1 || t <= 0) continue
      const raw: Frac = { whole: 0, num: t, den: base.den }
      const v = correct.whole > 0 ? toMixed(raw) : raw
      if (isUsed(v)) continue
      used.push(v)
      picked.push({ value: v, error: 'unknown' })
    }
  }
  const all: Choice[] = [
    { id: fracChoiceId(correct), label: fracText(correct) },
    ...picked.map(w => ({ id: fracChoiceId(w.value), label: fracText(w.value), error: w.error })),
  ]
  return rng.shuffle(all)
}

// ---------- diagnostic fraction distractors ----------

/** Tops added and bottoms added: 1/2 + 1/3 -> 2/5. */
export const addAcross = (a: Frac, b: Frac): FracWrong =>
  ({ value: { whole: 0, num: top(a) + top(b), den: a.den + b.den }, error: 'wholeNumberThinking' })

/** "Bigger bottom number, bigger fraction": the fraction with the larger denominator taken as the larger (a on a tie). */
export const biggerDenBigger = (a: Frac, b: Frac): FracWrong =>
  ({ value: b.den > a.den ? b : a, error: 'wholeNumberThinking' })

/** An "equivalent" fraction with only the numerator scaled: 3/4 by 2 -> 6/4. */
export const numOnlyScaled = (f: Frac, k: number): FracWrong =>
  ({ value: { whole: 0, num: top(f) * k, den: f.den }, error: 'wholeNumberThinking' })

/** Division that flips the dividend instead of the divisor: a ÷ b done as (1/a) × b. */
export const flipWrong = (a: Frac, b: Frac): FracWrong =>
  ({ value: mulF({ whole: 0, num: a.den, den: top(a) }, b), error: 'concept' })

/** Whole × fraction that multiplies top and bottom: 4 × 2/3 -> 8/12. */
export const numOnlyTimesWhole = (f: Frac, k: number): FracWrong =>
  ({ value: { whole: 0, num: top(f) * k, den: f.den * k }, error: 'wholeNumberThinking' })
