import type { Rng } from '../rng'
import type { Choice, Dec, ErrorType, Item, Op } from '../types'
import { parseDecimal } from '../answers'
import { dec, decAdd, decCmp, decDiv, decEq, decLabel, decMul, decNorm, decShift, decSub } from '../decimals'
import { speakMath } from '../speakMath'
import { lineChoices, noCarry } from './distractors'
import type { ChoiceCount } from './generator'
import { toWords } from './numberSense'
import type { Made } from './wholeOpsCommon'

export interface DecWrong { value: Dec; error: ErrorType }

/** Choice id of a decimal, normalised so 0.5 and 0.50 share one id: "d5-1". */
export function decChoiceId(x: Dec): string {
  const n = decNorm(x)
  return `d${n.units}-${n.places}`
}

/** The decimal exactly as written, trailing zeros kept: { 50, 2 } -> "0.50". */
export function decShown(x: Dec): string {
  const s = String(x.units).padStart(x.places + 1, '0')
  return x.places ? `${s.slice(0, -x.places)}.${s.slice(-x.places)}` : s
}

/** The same value written with exactly p places (p ≥ its own places): withPlaces(0.5, 2) is 0.50. */
export function withPlaces(x: Dec, p: number): Dec {
  const n = decNorm(x)
  return dec(n.units * 10 ** (p - n.places), p)
}

/** A decimal with exactly `places` places (last digit not 0) and a whole part from lo to hi. */
export function randDec(rng: Rng, lo: number, hi: number, places: number): Dec {
  const p = 10 ** places
  let part = rng.int(1, p - 1)
  if (part % 10 === 0) part += rng.int(1, 9)
  return dec(rng.int(lo, hi) * p + part, places)
}

/** Places after the point once trailing zeros are dropped. */
export const placesOf = (x: Dec): number => decNorm(x).places

/** Every decimal or whole number written in a text, as written ("12.40" keeps 2 places). */
export const decimalsIn = (text: string): Dec[] =>
  (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(s => { const [w, f = ''] = s.replace(/,/g, '').split('.'); return dec(Number(w + f), f.length) })

/**
 * n choices: the correct decimal plus n-1 wrong ones. Wrongs equal in value to the answer or to each other are dropped;
 * if too few remain, near misses one step away in the answer's last place (at least `minPlaces`: 2 for money, so a
 * filler is a cent off, not a dollar), tagged 'unknown', fill the rest. A value listed twice keeps its first tag, so a
 * choice's tag never depends on the shuffle. Labels are decLabel (or `label`); order is shuffled.
 */
export function buildDecChoices(rng: Rng, correct: Dec, wrongs: DecWrong[], n: ChoiceCount, label: (x: Dec) => string = decLabel, minPlaces = 0): Choice[] {
  const used: Dec[] = [correct]
  const isUsed = (v: Dec): boolean => used.some(u => decEq(u, v))
  const distinct = wrongs.filter((w, i) => !wrongs.slice(0, i).some(o => decEq(o.value, w.value)))
  const picked: DecWrong[] = []
  for (const w of rng.shuffle(distinct)) {
    if (picked.length >= n - 1 || isUsed(w.value)) continue
    used.push(w.value)
    picked.push(w)
  }
  const c = decNorm(correct)
  const unit = dec(1, Math.max(c.places, minPlaces))
  for (let k = 1; picked.length < n - 1; k++) {
    const step = decMul(unit, dec(k, 0))
    const near = [decAdd(c, step), ...(decCmp(c, step) > 0 ? [decSub(c, step)] : [])]
    for (const v of near) {
      if (picked.length >= n - 1 || isUsed(v)) continue
      used.push(v)
      picked.push({ value: v, error: 'unknown' })
    }
  }
  const all: Choice[] = [
    { id: decChoiceId(correct), label: label(correct) },
    ...picked.map(w => ({ id: decChoiceId(w.value), label: label(w.value), error: w.error })),
  ]
  return rng.shuffle(all)
}

/** A decimal multiple-choice item; spoken from the prompt unless speak is given. */
export function decChoiceMade(
  base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'speak' | 'visual' | 'decOperands' | 'ratioPctOperands'>>,
  rng: Rng, correct: Dec, wrongs: DecWrong[], n: ChoiceCount, label?: (x: Dec) => string, minPlaces?: number,
): Made {
  const { speak, ...rest } = base
  return { ...rest, speak: speak ?? speakMath(base.prompt), answer: { kind: 'choice', choiceId: decChoiceId(correct) }, choices: buildDecChoices(rng, correct, wrongs, n, label, minPlaces) }
}

/** A typed-decimal item; spoken from the prompt unless speak is given. */
export function decTypedMade(base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'speak' | 'visual' | 'decOperands' | 'ratioPctOperands'>>, value: Dec): Made {
  const { speak, ...rest } = base
  const v = decNorm(value)
  return { ...rest, speak: speak ?? speakMath(base.prompt), answer: { kind: 'decimal', units: v.units, places: v.places } }
}

/** solve() answer for a decimal item: the id of the choice worth v, or v as typed text. */
export function decAnswerFor(item: Item, v: Dec): string {
  if (item.answer.kind !== 'choice') return decShown(decNorm(v))
  const c = item.choices!.find(x => { const p = parseDecimal(x.label.replace(/^about |^\$/, '')); return p !== null && decEq(p, v) })
  if (!c) throw new Error(`no choice worth ${decShown(decNorm(v))} in ${item.id}`)
  return c.id
}

/** Place name for 1–3 places after the point; plural adds "s". */
export const PLACE_NAMES = ['', 'tenth', 'hundredth', 'thousandth'] as const

/** A decimal in words: 0.07 -> "seven hundredths", 2.5 -> "two and five tenths", 0.001 -> "one thousandth", 6 -> "six". */
export function decWords(x: Dec): string {
  const n = decNorm(x)
  const p = 10 ** n.places
  const whole = Math.floor(n.units / p), part = n.units % p
  if (part === 0) return toWords(whole)
  const frac = `${toWords(part)} ${PLACE_NAMES[n.places]}${part === 1 ? '' : 's'}`
  return whole > 0 ? `${toWords(whole)} and ${frac}` : frac
}

/** Worked spot-the-mistake item: every line is a choice (Q1); lines spoken with speakMath. */
export function workedMade(skillId: string, prompt: string, lines: string[], bad: number): Made {
  const spoken = lines.map(l => { const m = /^(\d+)\. (.*)$/.exec(l)!; return `Line ${toWords(Number(m[1]))}. ${speakMath(m[2]).replace(/\.$/, '')}.` })
  return {
    skillId, format: 'spotMistake', prompt,
    speak: `${speakMath(prompt)} ${spoken.join(' ')}`,
    answer: { kind: 'choice', choiceId: `line${bad}` },
    choices: lineChoices(lines.length, bad),
    visual: { kind: 'worked', lines },
  }
}

// ---------- diagnostic decimal distractors ----------

/** Both numbers as whole numbers of the same, larger number of places. */
function sameScale(a: Dec, b: Dec): { x: number; y: number; p: number } {
  const na = decNorm(a), nb = decNorm(b)
  const p = Math.max(na.places, nb.places)
  return { x: na.units * 10 ** (p - na.places), y: nb.units * 10 ** (p - nb.places), p }
}

/** Point lined up by the right-hand digit: 2.5 + 1.25 done as 25 + 125 with two places -> 1.50. */
export function misalignedSum(a: Dec, b: Dec): DecWrong {
  const na = decNorm(a), nb = decNorm(b)
  return { value: decNorm(dec(na.units + nb.units, Math.max(na.places, nb.places))), error: 'placeValue' }
}

/** Subtraction with the right-hand digits lined up (8.25 − 1.5 -> 8.10), or null when that would go below 0. */
export function misalignedDiff(a: Dec, b: Dec): DecWrong | null {
  const na = decNorm(a), nb = decNorm(b)
  if (nb.units > na.units) return null
  return { value: decNorm(dec(na.units - nb.units, Math.max(na.places, nb.places))), error: 'placeValue' }
}

/** Product with the point placed by the longer factor only: 0.3 × 0.2 -> 0.6. */
export function placesWrong(a: Dec, b: Dec): DecWrong {
  const na = decNorm(a), nb = decNorm(b)
  return { value: decNorm(dec(na.units * nb.units, Math.max(na.places, nb.places))), error: 'placeValue' }
}

/** Off by a power of ten: d × 10^k (k = 1 or −1 for one place). */
export const shiftWrong = (x: Dec, k: number): DecWrong => ({ value: decShift(x, k), error: 'placeValue' })

/** "Longer is larger": the decimal with more digits after the point taken as the larger (a on a tie). */
export const longerIsLarger = (a: Dec, b: Dec): DecWrong =>
  ({ value: b.places > a.places ? b : a, error: 'wholeNumberThinking' })

/**
 * The point ignored: the digits worked as whole numbers, as written (2.5 + 1.25 -> 150; $20.50 × 3.5 -> 2050 × 35 =
 * 71,750, so money keeps its 2 places). Null when the result is not a whole number ≥ 0.
 */
export function ignorePoint(a: Dec, b: Dec, op: Op): DecWrong | null {
  const x = a.units, y = b.units
  const r = (v: Dec | null): DecWrong | null => (v === null ? null : { value: v, error: 'wholeNumberThinking' })
  switch (op) {
    case '+': return r(dec(x + y, 0))
    case '-': return r(y > x ? null : dec(x - y, 0))
    case '×': return r(dec(x * y, 0))
    case '÷': { if (y === 0) return null; const q = decDiv(dec(x, 0), dec(y, 0), 0); return r(q) }
  }
}

/** Column slip on the lined-up numbers: no carry when adding, smaller digit from larger when subtracting. */
export function columnSlip(a: Dec, b: Dec, op: '+' | '-'): DecWrong {
  const { x, y, p } = sameScale(a, b)
  return { value: decNorm(dec(noCarry(x, y, op), p)), error: 'regrouping' }
}

/** k when b is 10^k for k = 1–3 (× or ÷ by 10, 100 or 1000), else 0. */
export function powerOfTenK(b: Dec): number {
  const n = decNorm(b)
  return n.places === 0 ? [10, 100, 1000].indexOf(n.units) + 1 : 0
}

/** The wrongs with nulls, values equal to the answer and repeated values dropped; a repeated value keeps its first tag. */
function firstTagWins(right: Dec | null, ws: (DecWrong | null)[]): DecWrong[] {
  const out: DecWrong[] = []
  for (const w of ws) {
    if (!w || (right && decEq(w.value, right)) || out.some(o => decEq(o.value, w.value))) continue
    out.push(w)
  }
  return out
}

/**
 * The tagged wrong answers for a op b, in the typed-answer classifier's order: place value, whole-number thinking
 * (the point ignored, or × a power of ten with the number left as it was), regrouping, another operation. Each value
 * appears once with its first tag, so a choice's tag is always what the classifier says when that value is typed.
 * Shared by the decimal templates and classifyError (spec §10).
 */
export function decOpWrongs(a: Dec, b: Dec, op: Op): DecWrong[] {
  switch (op) {
    case '+':
      return firstTagWins(decAdd(a, b), [misalignedSum(a, b), ignorePoint(a, b, '+'), columnSlip(a, b, '+'),
        { value: decCmp(a, b) >= 0 ? decSub(a, b) : decSub(b, a), error: 'concept' }])
    case '-':
      if (decCmp(a, b) < 0) return []
      return firstTagWins(decSub(a, b), [misalignedDiff(a, b), ignorePoint(a, b, '-'), columnSlip(a, b, '-'),
        { value: decAdd(a, b), error: 'concept' }])
    case '×': {
      const v = decMul(a, b), k = powerOfTenK(b)
      if (k > 0) {
        // The number left as it was is the whole-number habit of "adding a zero" (4.35 × 10 -> 4.350); dividing instead
        // is the wrong operation. One place too few is left out at × 10: it is the number left as it was.
        return firstTagWins(v, [shiftWrong(v, 1), k > 1 ? shiftWrong(v, -1) : null, { value: a, error: 'wholeNumberThinking' },
          { value: decShift(a, -k), error: 'concept' }])
      }
      return firstTagWins(v, [placesWrong(a, b), shiftWrong(v, 1), shiftWrong(v, -1), ignorePoint(a, b, '×'),
        { value: decAdd(a, b), error: 'concept' }])
    }
    case '÷': {
      if (decNorm(b).units === 0) return []
      const q = decDiv(a, b, 6)
      if (!q) return []
      const k = powerOfTenK(b)
      return firstTagWins(q, [shiftWrong(q, 1), shiftWrong(q, -1), k > 0 ? null : ignorePoint(a, b, '÷'),
        { value: k > 0 ? decShift(a, k) : decMul(a, b), error: 'concept' }])
    }
  }
}
