import { isCorrect, normalizeNumber, parseDecimal, parseFraction, parseMoney, parseTime } from '../answers'
import { decAdd, decCmp, decDiv, decEq, decMul, decNorm, decSub } from '../decimals'
import { addF, divF, fracValueEq, mulF, subF } from '../fractions'
import { decOpWrongs } from '../items/decimalCommon'
import { factSlip, noCarry, shiftedPartial } from '../items/distractors'
import { ratioPctFracWrongs, ratioPctWrongs } from '../items/percent'
import { customaryWrongs, powerOfTenOff } from '../items/units'
import type { Dec, ErrorType, Frac, Item, Op } from '../types'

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
  // A ratio or percent item: its own tagged wrongs (part to part for part to whole; 40% as 4/10 or 1/40).
  if (item.ratioPctOperands) {
    const hit = ratioPctFracWrongs(item.ratioPctOperands).find(w => fracValueEq(w.value, g))
    if (hit) return hit.error
  }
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

// ---------- decimals ----------

/** The digits of a decimal without leading or trailing zeros: 0.0435, 4.35 and 4350 all give "435". */
const digitCore = (x: Dec): string => String(decNorm(x).units).replace(/0+$/, '')

/** a op b for every operation, either order; results that are negative, do not end, or are out of range are left out. */
function otherResults(a: Dec, b: Dec): Dec[] {
  const out: Dec[] = []
  const tryPush = (f: () => Dec | null): void => { try { const v = f(); if (v) out.push(v) } catch { /* not defined here */ } }
  tryPush(() => decAdd(a, b))
  tryPush(() => (decCmp(a, b) >= 0 ? decSub(a, b) : decSub(b, a)))
  tryPush(() => decMul(a, b))
  tryPush(() => decDiv(a, b, 6))
  tryPush(() => decDiv(b, a, 6))
  return out
}

/**
 * A wrong decimal value g (right: the answer), in order: one of the item's own tagged wrongs for its decOperands
 * (decOpWrongs: place value — point misaligned, places miscounted, a power of ten off; whole-number thinking — the point
 * ignored; regrouping — the column slip on the scaled whole numbers, 5 − 1.25 as 500 − 125 -> 4.25; another
 * operation), then any other exact power of ten off -> placeValue, then another operation -> concept. Null: no match.
 * The item's own wrongs come first so each typed distractor gets its choice's tag (spec §10): the point ignored in a
 * product is always a power of ten off, and must still read as whole-number thinking.
 */
function decimalSlip(item: Item, g: Dec, right: Dec): ErrorType | null {
  const ops = item.decOperands
  if (ops) {
    const hit = decOpWrongs(ops.a, ops.b, ops.op).find(w => decEq(w.value, g))
    if (hit) return hit.error
  }
  if (g.units > 0 && right.units > 0 && digitCore(g) === digitCore(right)) return 'placeValue'
  if (ops && otherResults(ops.a, ops.b).some(v => decEq(v, g))) return 'concept'
  return null
}

/**
 * A ratio or percent item (ratioPctOperands): the item's own tagged wrongs from the builders that made its choices
 * (ratioPctWrongs: 15% of 60 -> 15 or 75, the new amount as the base, a ratio upside down or set up additively), matched
 * by value, first tag first. Checked before the generic decimal rules, as decOpWrongs are (Ruling S8). Null: no match,
 * or an item saved without operands.
 */
function ratioPctSlip(item: Item, g: Dec): ErrorType | null {
  const ops = item.ratioPctOperands
  return ops ? ratioPctWrongs(ops).find(w => decEq(w.value, g))?.error ?? null : null
}

/**
 * Decimal answers: unparsable or empty -> lostTrack; the right value in any form -> unknown; else the ratio or percent
 * item's own wrongs (ratioPctSlip), then decimalSlip, else unknown.
 */
function classifyDecimal(item: Item, given: string): ErrorType {
  const answer = item.answer
  if (answer.kind !== 'decimal') return 'unknown'
  const g = parseDecimal(given, answer.percent)
  if (!g) return 'lostTrack'
  const right = decNorm({ units: answer.units, places: answer.places })
  if (decEq(g, right)) return 'unknown'
  return ratioPctSlip(item, g) ?? decimalSlip(item, g, right) ?? 'unknown'
}

// ---------- measurement: money, time, unit conversion ----------

/**
 * Money: a ratio or percent item's own wrongs first (ratioPctSlip); on a decimal-operation item (decOperands) the decimal checks next; then the decimal point misplaced
 * (x10, x100, /10, /100), the price given back, then the change-making regrouping slips.
 */
function classifyMoney(item: Item, given: string): ErrorType {
  const answer = item.answer
  if (answer.kind !== 'money') return 'unknown'
  const g = parseMoney(given)
  if (g === null) return 'lostTrack'
  const right = answer.cents
  if (g !== right) {
    const own = ratioPctSlip(item, decNorm({ units: g, places: 2 }))
    if (own) return own
  }
  if (item.decOperands && g !== right) {
    const slip = decimalSlip(item, decNorm({ units: g, places: 2 }), decNorm({ units: right, places: 2 }))
    if (slip) return slip
  }
  const is = (v: number | null): boolean => v !== null && v !== right && v === g
  if (is(right * 10) || is(right * 100) || is(right % 10 === 0 ? right / 10 : null) || is(right % 100 === 0 ? right / 100 : null)) return 'placeValue'
  const ops = item.operands
  if (ops?.op === '-') {
    // Making change: operands are { paid, price }.
    if (is(ops.b)) return 'concept'
    if (is(right + 100) || is(noCarry(ops.a, ops.b, '-'))) return 'regrouping'
  }
  return 'unknown'
}

/** A clock or duration as typed, read loosely so that 60 or more minutes is still seen ("7:95", "1h 65m", "1 h 75 min"). */
const LOOSE_TIME = { clock: /^(\d{1,2}):(\d{2,3})$/, duration: /^(\d{1,3})\s*h(?:ours?|rs?)?\s*(\d{1,3})\s*m(?:in(?:utes?)?)?$/i }

/** Minutes as the hour-and-minute digits a base-100 slip works on: 7:45 -> 745, 1 h 30 min -> 130. */
const hhmm = (t: number): number => 100 * Math.floor(t / 60) + (t % 60)
/** Hours wrapped onto a 12-hour clock face (13 -> 1, 0 -> 12). */
const faceHour = (h: number): number => ((((h - 1) % 12) + 12) % 12) + 1

/**
 * Time: minutes of 60 or more (checked before parsing) or the hour work done in base 100 -> unitConversion; the duration
 * taken the wrong way (subtracted instead of added, or added instead of subtracted) -> concept. Operands are
 * { start, duration, '+' } or { end, duration, '-' } for clock answers and { end, start, '-' } for durations (minutes).
 */
function classifyTime(item: Item, given: string): ErrorType {
  const answer = item.answer
  if (answer.kind !== 'time') return 'unknown'
  const loose = LOOSE_TIME[answer.mode].exec(given.trim())
  if (loose && Number(loose[2]) >= 60) return 'unitConversion'
  const t = parseTime(given, answer.mode)
  if (!t) return 'lostTrack'
  if (t.hours === answer.hours && t.minutes === answer.minutes) return 'unknown'
  const ops = item.operands
  if (!ops) return 'unknown'
  if (answer.mode === 'duration') {
    return 100 * t.hours + t.minutes === hhmm(ops.a) - hhmm(ops.b) ? 'unitConversion' : 'unknown'
  }
  const face = ((ops.a % 720) + 720) % 720
  const start = 100 * (Math.floor(face / 60) || 12) + (face % 60)
  let r = start + (ops.op === '+' ? hhmm(ops.b) : -hhmm(ops.b))
  if (r < 100) r += 1200
  if (t.hours === faceHour(Math.floor(r / 100)) && t.minutes === r % 100) return 'unitConversion'
  const wrongWay = (((ops.op === '+' ? ops.a - ops.b : ops.a + ops.b) % 720) + 720) % 720
  if ((t.hours % 12) * 60 + t.minutes === wrongWay) return 'concept'
  return 'unknown'
}

const CONVERSION_SKILLS = new Set(['units-customary', 'units-metric'])

/**
 * Unit conversions (fracOperands { amount, factor, '×' to the small unit or '÷' to the big one }): a unitConversion
 * builder's value -> unitConversion (checked first, Ruling R16); off by a power of ten -> placeValue. Null: not decided here.
 */
function classifyConversion(item: Item, given: string): ErrorType | null {
  const ops = item.fracOperands
  const answer = item.answer
  if (!ops || !CONVERSION_SKILLS.has(item.skillId) || (answer.kind !== 'number' && answer.kind !== 'fraction')) return null
  const g = parseFraction(given.replace(/,/g, ''))
  if (!g) return null
  const right: Frac = answer.kind === 'number' ? W(answer.value) : answer.value
  if (fracValueEq(g, right)) return null
  const factor = ops.b.whole
  const toSmall = ops.op === '×'
  if (customaryWrongs(ops.a, factor, toSmall).some(w => fracValueEq(w.value, g))) return 'unitConversion'
  if (right.num === 0 && g.num === 0 && powerOfTenOff(right.whole).some(w => w.value === g.whole)) return 'placeValue'
  return null
}

/**
 * What kind of slip a wrong typed answer looks like. Choice items return the chosen choice's error tag.
 * Money, time, decimal and fraction answers have their own checks; unit conversions are checked before the number and fraction ones.
 * Typed items with operands are checked in order: regrouping, placeValue, fact, concept, lostTrack, else unknown.
 */
export function classifyError(item: Item, given: string): ErrorType {
  const answer = item.answer
  if (answer.kind === 'choice') return item.choices?.find(c => c.id === given)?.error ?? 'unknown'
  if (answer.kind === 'money') return classifyMoney(item, given)
  if (answer.kind === 'time') return classifyTime(item, given)
  if (answer.kind === 'decimal') return classifyDecimal(item, given)
  if (answer.kind === 'number' && item.ratioPctOperands) {
    // A ratio table's blank: a whole-number answer matched against the item's own wrongs first.
    const g = parseDecimal(given)
    const own = g && !decEq(g, decNorm({ units: answer.value, places: 0 })) ? ratioPctSlip(item, g) : null
    if (own) return own
  }
  const conversion = classifyConversion(item, given)
  if (conversion) return conversion

  if (answer.kind === 'fraction') return classifyFraction(item, given)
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
