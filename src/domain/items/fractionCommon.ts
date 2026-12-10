import type { Rng } from '../rng'
import type { Choice, ErrorType, Frac, Item, VisualSpec } from '../types'
import { parseFraction } from '../answers'
import { fracText, fracValueEq, mulF, toImproper, toMixed } from '../fractions'
import { speakMath } from '../speakMath'
import { formatNumber } from './distractors'
import type { ChoiceCount } from './generator'
import type { Made } from './wholeOpsCommon'

export interface FracWrong { value: Frac; error: ErrorType }

export const fracChoiceId = (f: Frac): string => `f${f.whole}-${f.num}-${f.den}`

/** Choice label: fracText, but a whole number gets thousands commas ("5,184"). */
export const fracLabel = (f: Frac): string => (f.num === 0 ? formatNumber(f.whole) : fracText(f))

const top = (f: Frac): number => f.whole * f.den + f.num
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

/** A numerator 1..d-1 with no common factor with d. */
export function coprimeNum(rng: Rng, d: number): number {
  for (;;) { const n = rng.int(1, d - 1); if (gcd(n, d) === 1) return n }
}

/**
 * n choices: the correct fraction plus n-1 wrong ones. Wrongs equal in value to the correct one or to each other
 * are dropped; if too few remain, near misses (one more or less on top, same shape) tagged 'unknown' fill the rest.
 * Labels are fracLabel; order is shuffled.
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
    { id: fracChoiceId(correct), label: fracLabel(correct) },
    ...picked.map(w => ({ id: fracChoiceId(w.value), label: fracLabel(w.value), error: w.error })),
  ]
  return rng.shuffle(all)
}

/** A fraction multiple-choice item; spoken from the prompt unless speak is given. */
export function fracChoiceMade(base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'speak' | 'visual'>>, rng: Rng, correct: Frac, wrongs: FracWrong[], n: ChoiceCount): Made {
  const { speak, ...rest } = base
  return { ...rest, speak: speak ?? speakMath(base.prompt), answer: { kind: 'choice', choiceId: fracChoiceId(correct) }, choices: buildFracChoices(rng, correct, wrongs, n) }
}

/** Id of the choice whose label is a fraction equal in value to v. */
export function choiceWithValue(item: Item, v: Frac): string {
  const c = item.choices!.find(x => { const p = parseFraction(x.label.replace(/,/g, '')); return p !== null && fracValueEq(p, v) })
  if (!c) throw new Error(`no choice worth ${fracText(v)} in ${item.id}`)
  return c.id
}

/** A shaded bar or circle; several of them (all but the last full) when shaded is more than one whole. */
export function shadedPicture(kind: 'bar' | 'circle', parts: number, shaded: number): VisualSpec {
  const count = Math.max(1, Math.ceil(shaded / parts))
  if (kind === 'bar') return { kind: 'fractionBar', parts, shaded, ...(count > 1 ? { bars: count } : {}) }
  return { kind: 'fractionCircle', parts, shaded, ...(count > 1 ? { circles: count } : {}) }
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

/** Division that flips the dividend instead of the divisor: a ÷ b done as (1/a) × b. The dividend must not be 0. */
export function flipWrong(a: Frac, b: Frac): FracWrong {
  if (top(a) === 0) throw new RangeError('flipWrong: dividend is 0')
  return { value: mulF({ whole: 0, num: a.den, den: top(a) }, b), error: 'wholeNumberThinking' }
}

/** Whole × fraction that multiplies top and bottom: 4 × 2/3 -> 8/12. */
export const numOnlyTimesWhole = (f: Frac, k: number): FracWrong =>
  ({ value: { whole: 0, num: top(f) * k, den: f.den * k }, error: 'wholeNumberThinking' })
