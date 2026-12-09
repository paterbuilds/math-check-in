import { isCorrect, normalizeNumber, parseFraction } from '../answers'
import { addF, divF, fracValueEq, mulF, subF } from '../fractions'
import { factSlip, noCarry, shiftedPartial } from '../items/distractors'
import type { ErrorType, Frac, Item, Op } from '../types'

const compute = (a: number, b: number, op: Op): number | null => {
  switch (op) {
    case '+': return a + b
    case '-': return a - b
    case '×': return a * b
    case '÷': return b !== 0 && a % b === 0 ? a / b : null
  }
}

/** The correct digit string with one 0 inserted or one 0 removed. */
function oneZeroOff(correct: string, given: string): boolean {
  for (let i = 0; i <= correct.length; i++) if (correct.slice(0, i) + '0' + correct.slice(i) === given) return true
  for (let i = 0; i < correct.length; i++) {
    if (correct[i] === '0' && correct.slice(0, i) + correct.slice(i + 1) === given && given !== '') return true
  }
  return false
}

/** Basic facts: a one-row slip changes one operand by one (e.g. 7 x 8 -> 6 x 8). */
function oneRowSlips(a: number, b: number, op: Op): number[] {
  const isFact = op === '÷' ? a <= 144 && b <= 12 : a <= 18 && b <= 12
  if (!isFact) return []
  return [[a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]]
    .filter(([x, y]) => x >= 0 && y >= 0)
    .map(([x, y]) => compute(x, y, op))
    .filter((v): v is number => v !== null)
}

const topOf = (f: Frac): number => f.whole * f.den + f.num
const fr = (num: number, den: number): Frac => ({ whole: 0, num, den })
const W = (whole: number): Frac => ({ whole, num: 0, den: 1 })
const valid = (f: Frac): boolean => f.den > 0 && f.num >= 0 && Number.isFinite(f.num) && Number.isFinite(f.den)

/** The result of an operation, or null when it is not defined (negative difference, zero divisor). */
function fracCompute(a: Frac, b: Frac, op: Op): Frac | null {
  if (op === '÷' && topOf(b) === 0) return null
  if (op === '-' && topOf(a) * b.den < topOf(b) * a.den) return null
  return op === '+' ? addF(a, b) : op === '-' ? subF(a, b) : op === '×' ? mulF(a, b) : divF(a, b)
}

/** Whole-number habits: tops and bottoms combined separately, tops only multiplied, whole scaled top and bottom, wrong fraction flipped. */
function wholeNumberWrongs(a: Frac, b: Frac, op: Op): Frac[] {
  const out: Frac[] = []
  const fa = fr(a.num, a.den), fb = fr(b.num, b.den)
  if (op === '+') {
    out.push(fr(topOf(a) + topOf(b), a.den + b.den), addF(W(a.whole + b.whole), fr(fa.num + fb.num, fa.den + fb.den)))
  } else if (op === '-') {
    out.push(fr(topOf(a) - topOf(b), a.den - b.den), addF(W(a.whole - b.whole), fr(fa.num - fb.num, fa.den - fb.den)))
  } else if (op === '×') {
    if (a.den === b.den) out.push(fr(topOf(a) * topOf(b), a.den)) // multiplied only the tops
    const [whole, f] = a.den === 1 ? [a, b] : b.den === 1 ? [b, a] : [null, null]
    if (whole && f) out.push(fr(topOf(f) * topOf(whole), f.den * topOf(whole)))
  } else if (topOf(a) > 0) {
    out.push(mulF(fr(a.den, topOf(a)), b)) // flipped the dividend instead of the divisor
  }
  return out.filter(valid)
}

/** A different operation, or the right one with the bottoms left alone. */
function conceptWrongs(a: Frac, b: Frac, op: Op): Frac[] {
  const out: Frac[] = []
  for (const o of ['+', '-', '×', '÷'] as Op[]) {
    if (o === op) continue
    for (const r of [fracCompute(a, b, o), fracCompute(b, a, o)]) if (r) out.push(r) // either order
  }
  const big = Math.max(a.den, b.den)
  if (op === '+') out.push(fr(a.num + b.num, big), fr(Math.abs(a.num - b.num), a.den))
  if (op === '-') out.push(fr(Math.abs(a.num - b.num), big), fr(Math.abs(a.num - b.num), a.den))
  if (op === '×' && (a.den === 1 || b.den === 1)) {
    const [whole, f] = a.den === 1 ? [a, b] : [b, a]
    out.push(fr(f.num, f.den * topOf(whole)))
  }
  return out.filter(valid)
}

/** Mixed-number slips: the carried whole dropped or kept, or the smaller fraction taken from the larger. */
function regroupWrongs(a: Frac, b: Frac, op: Op, right: Frac): Frac[] {
  if (a.whole === 0 && b.whole === 0) return []
  const out: Frac[] = []
  if (op === '+' && topOf(right) >= right.den) out.push(subF(right, W(1)))
  if (op === '-') {
    out.push(addF(right, W(1)))
    const fa = fr(a.num, a.den), fb = fr(b.num, b.den)
    if (a.whole > b.whole && topOf(fa) * fb.den < topOf(fb) * fa.den) out.push(addF(W(a.whole - b.whole), subF(fb, fa)))
  }
  return out.filter(valid)
}

/** The right result with one product of the work (a top or the bottom, before reducing) off by one. */
function factWrongs(a: Frac, b: Frac, op: Op): Frac[] {
  const [ta, tb] = [topOf(a), topOf(b)]
  const out: Frac[] = []
  const slip = (parts: number[], den: number, combine: (p: number[]) => number): void => {
    for (let i = 0; i < parts.length; i++) {
      for (const d of [-1, 1]) {
        const p = parts.slice(); p[i] += d
        out.push(fr(combine(p), den))
      }
    }
    for (const d of [-1, 1]) out.push(fr(combine(parts), den + d))
  }
  if (op === '+') slip([ta * b.den, tb * a.den], a.den * b.den, p => p[0] + p[1])
  else if (op === '-') slip([ta * b.den, tb * a.den], a.den * b.den, p => p[0] - p[1])
  else if (op === '×') slip([ta * tb], a.den * b.den, p => p[0])
  else slip([ta * b.den], a.den * tb, p => p[0])
  return out.filter(valid)
}

/** Fraction answers, in order: unparsable, right value in the wrong form, whole-number habits, regrouping, other operation, fact slip. */
function classifyFraction(item: Item, given: string): ErrorType {
  const g = parseFraction(given)
  if (!g) return 'lostTrack'
  const answer = item.answer
  if (answer.kind !== 'fraction') return 'unknown'
  const right = answer.value
  // The right value, but not in the form or lowest terms the question needs.
  if (fracValueEq(g, right)) return isCorrect(item, given) ? 'unknown' : 'concept'
  const ops = item.fracOperands
  if (!ops) return 'unknown'
  const { a, b, op } = ops
  const is = (f: Frac): boolean => !fracValueEq(f, right) && fracValueEq(f, g)
  if (wholeNumberWrongs(a, b, op).some(is)) return 'wholeNumberThinking'
  if (regroupWrongs(a, b, op, right).some(is)) return 'regrouping'
  if (conceptWrongs(a, b, op).some(is)) return 'concept'
  if (factWrongs(a, b, op).some(is)) return 'fact'
  return 'unknown'
}

/**
 * What kind of slip a wrong typed answer looks like. Choice items return the chosen choice's error tag.
 * Typed items with operands are checked in order: regrouping, placeValue, fact, concept, lostTrack, else unknown.
 */
export function classifyError(item: Item, given: string): ErrorType {
  const answer = item.answer
  if (answer.kind === 'choice') return item.choices?.find(c => c.id === given)?.error ?? 'unknown'

  if (answer.kind === 'fraction') return classifyFraction(item, given)
  if (answer.kind !== 'number' && answer.kind !== 'digits') return 'unknown' // fraction, money and time errors are classified separately
  const correctStr = answer.kind === 'number' ? String(answer.value) : answer.value
  const correct = Number(correctStr)
  const cleaned = given.replace(/[,\s]/g, '')
  // Number answers are compared as numbers; digit answers keep their leading zeros.
  const givenNum = answer.kind === 'number' ? normalizeNumber(given) : /^\d+$/.test(cleaned) ? Number(cleaned) : null
  if (givenNum === null) return 'lostTrack'
  const givenStr = answer.kind === 'number' ? String(givenNum) : cleaned
  if (givenStr === correctStr) return 'unknown'

  const is = (candidate: number | null): boolean => candidate !== null && candidate !== correct && candidate === givenNum
  const ops = item.operands

  if (ops) {
    const { a, b, op } = ops
    if (op !== '÷' && is(noCarry(a, b, op))) return 'regrouping'
  }

  if (oneZeroOff(correctStr, givenStr) || is(correct * 10) || is(correct % 10 === 0 ? correct / 10 : null) || (ops?.op === '×' && is(shiftedPartial(ops.a, ops.b)))) {
    return 'placeValue'
  }

  if (ops) {
    const { a, b, op } = ops
    if (is(factSlip(a, b, op)) || oneRowSlips(a, b, op).some(v => is(v))) return 'fact'
    const others: (number | null)[] = [a + b, a - b, b - a, a * b, compute(a, b, '÷')]
    if (others.some(v => is(v))) return 'concept'
  }

  if (cleaned === '' || givenStr.length <= correctStr.length - 2) return 'lostTrack'
  return 'unknown'
}
