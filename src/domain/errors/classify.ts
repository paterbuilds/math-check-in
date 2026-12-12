import { isCorrect, normalizeNumber, parseDecimal, parseFraction, parseMoney, parseSignedDecimal, parseSignedMoney, parseSignedNumber, parseTime } from '../answers'
import { decAdd, decCmp, decDiv, decEq, decMul, decNorm, decSub } from '../decimals'
import { addF, divF, fracValueEq, mulF, subF } from '../fractions'
import { classifyData } from './data'
import { classifyGeometry } from './geometry'
import { decOpWrongs } from '../items/decimalCommon'
import { factSlip, noCarry, shiftedPartial } from '../items/distractors'
import type { Wrong } from '../items/distractors'
import { exprWrongs, powerWrongs, rootWrongList, storyExprWrongs, storyPowerWrongs, storyRootWrongs, sumFirstWrongs, tokensOf } from '../items/exponentCommon'
import { sciValue } from '../items/sciNotation'
import { factSlip as signedFactSlip, sCalc, signedOpWrongs, sizeWork } from '../items/negativeCommon'
import { ratioPctFracWrongs, ratioPctWrongs } from '../items/percent'
import { sCmp, sEq, sNeg } from '../signedDec'
import type { SDec } from '../signedDec'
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

// ---------- signed items (Stage 4 Negatives, spec §10) ----------

/** The answer of a signed item as a signed value; null for kinds that cannot be signed. */
function signedValueOf(a: Item['answer']): SDec | null {
  if (a.kind === 'number') return { neg: a.value < 0, d: { units: Math.abs(a.value), places: 0 } }
  if (a.kind === 'decimal') return { neg: !!a.negative, d: decNorm({ units: a.units, places: a.places }) }
  if (a.kind === 'money') return { neg: !!a.negative, d: decNorm({ units: a.cents, places: 2 }) }
  return null
}

/** A typed answer read with the item's own signed parser. Null: unparsable. */
function readTyped(a: Item['answer'], given: string): SDec | null {
  if (a.kind === 'number') { const n = parseSignedNumber(given); return n === null ? null : { neg: n < 0, d: { units: Math.abs(n), places: 0 } } }
  if (a.kind === 'money') { const m = parseSignedMoney(given); return m && { neg: m.neg, d: decNorm({ units: m.cents, places: 2 }) } }
  const d = parseSignedDecimal(given)
  return d && { neg: d.neg, d: decNorm(d.d) }
}

const isNegS = (v: SDec): boolean => v.neg && v.d.units !== 0

/**
 * A one-off times-table slip in the size (× and ÷, whole operands): the tagged factSlip, or one factor (or the dividend)
 * one row off, as the whole-number rules read it (7 × 8 -> 48, 63; 56 ÷ 8 -> 8).
 */
function timesFactSlip(ops: NonNullable<Item['signedOperands']>, size: Dec): boolean {
  const { a, b, op } = ops
  if ((op !== '×' && op !== '÷') || a.d.places !== 0 || b.d.places !== 0 || size.places !== 0) return false
  const tagged = signedFactSlip(a, b, op)
  if (tagged && tagged.value.d.units === size.units) return true
  // The quotient one less (56 ÷ 8 -> 6), as rowSlips offers it (T7 sweep); one more is factSlip.
  const right = sCalc(a, op, b)
  if (op === '÷' && right && right.d.places === 0 && size.units === right.d.units - 1 && size.units > 0) return true
  return oneRowSlips(a.d.units, b.d.units, op).includes(size.units)
}

/**
 * The size of a typed answer with the right sign, checked by the Stage 1–3 rules on an unsigned copy of the item: the
 * sizes as worked (added, or the smaller from the larger, for + and −) as its operands. On + and − a 'fact' there (a sum
 * one off) is not a times-table fact (spec §10), so it is unknown.
 */
function classifySize(item: Item, right: SDec, g: SDec): ErrorType {
  const ops = item.signedOperands
  const { signed: _signed, signedOperands: _ops, ...rest } = item
  const answer = item.answer
  let work: { a: Dec; b: Dec; op: Op } | undefined
  if (ops) {
    const w = sizeWork(ops.a, ops.b, ops.op)
    if (w) work = { a: { units: w.x, places: 0 }, b: { units: w.y, places: 0 }, op: w.op }
    else if (ops.op === '×' || ops.op === '÷') work = { a: ops.a.d, b: ops.b.d, op: ops.op }
    else {
      // Decimal + and −: the sizes as written, larger first when they are subtracted.
      const bb = ops.op === '-' ? sNeg(ops.b) : ops.b
      const add = isNegS(ops.a) === isNegS(bb)
      const big = sCmp({ neg: false, d: ops.a.d }, { neg: false, d: ops.b.d }) >= 0
      work = add ? { a: ops.a.d, b: ops.b.d, op: '+' } : big ? { a: ops.a.d, b: ops.b.d, op: '-' } : { a: ops.b.d, b: ops.a.d, op: '-' }
    }
  }
  const size = decNorm(g.d), r = decNorm(right.d)
  let shadow: Item, text: string
  if (answer.kind === 'money') {
    const c = size.units * 10 ** (2 - size.places)
    shadow = { ...rest, answer: { kind: 'money', cents: r.units * 10 ** (2 - r.places) }, ...(work ? { decOperands: work } : {}) }
    text = `${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')}`
  } else if (answer.kind === 'number' && size.places === 0 && (!work || (work.a.places === 0 && work.b.places === 0))) {
    shadow = { ...rest, answer: { kind: 'number', value: r.units }, ...(work ? { operands: { a: work.a.units, b: work.b.units, op: work.op } } : {}) }
    text = String(size.units)
  } else {
    shadow = { ...rest, answer: { kind: 'decimal', units: r.units, places: r.places }, ...(work ? { decOperands: work } : {}) }
    text = `${size.units / 10 ** size.places}`
    if (size.places > 0) text = `${Math.floor(size.units / 10 ** size.places)}.${String(size.units % 10 ** size.places).padStart(size.places, '0')}`
  }
  const got = classifyError(shadow, text)
  return got === 'fact' && (ops?.op === '+' || ops?.op === '-') ? 'unknown' : got
}

/**
 * Signed items (spec §10), in order: unparsable or empty -> lostTrack; the right value -> unknown; one of the item's own
 * tagged wrongs (signedOpWrongs on signedOperands, first tag first, as 3-S8) -> its tag; the exact negation of a
 * non-zero answer -> sign; a size that is a one-off times-table slip (× and ÷; also with the wrong sign: a compound
 * slip is fact, never sign) -> fact; the right sign -> the Stage 1–3 rules on the size; else unknown.
 */
function classifySigned(item: Item, given: string): ErrorType {
  const right = signedValueOf(item.answer)
  if (!right) return 'unknown'
  const g = readTyped(item.answer, given)
  if (!g) return 'lostTrack'
  if (sEq(g, right)) return 'unknown'
  const ops = item.signedOperands
  if (ops) {
    const own = signedOpWrongs(ops.a, ops.b, ops.op).find(w => sEq(w.value, g))
    if (own) return own.error
  }
  if (right.d.units !== 0 && sEq(g, sNeg(right))) return 'sign'
  if (ops && timesFactSlip(ops, decNorm(g.d))) return 'fact'
  if (isNegS(g) === isNegS(right) || g.d.units === 0) return isNegS(g) === isNegS(right) ? classifySize(item, right, g) : 'unknown'
  return 'unknown'
}

// ---------- exponent items (Stage 4 Exponents, spec §10) ----------

/**
 * The tagged wrongs of an exponent item, in the order its choices list them (first tag wins), from the Task 8 builders:
 * a power (powerWrongs: 3⁴ -> 12 or 64 concept, 10⁴ -> 1,000 placeValue, 7² -> 56 fact), a root (rootWrongList: √49 ->
 * 24.5 or 49 concept, √900 -> 300 or 3 placeValue), or an expression with powers (exprWrongs, then sumFirstWrongs: 2 +
 * 3² -> 25, 12² − 3² -> 81 concept), read from a story's expOperands.expr or a symbolic prompt "2 + 3² = ?". Stories
 * add their own set-up slips (storyExprWrongs, storyPowerWrongs: 5 × 6 + 40 for 5 × 6² + 40, 4s for a room's area).
 */
function expWrongs(item: Item, ops: { base: number; exp: number; expr?: string }): Wrong[] {
  if (MISSING_FACTOR.test(item.prompt)) return missingFactorWrongs(ops.base, ops.exp)
  if (HOW_MANY.test(item.prompt)) return howManyWrongs(ops.base, ops.exp)
  if (item.skillId === 'sqrt') {
    const n = ops.base * ops.base
    return [...rootWrongList(n, ops.base), ...(item.format === 'word' ? storyRootWrongs(n, ops.base) : [])]
  }
  if (item.skillId === 'exp-order-of-ops') {
    const text = ops.expr ?? /^(.+) = \?$/.exec(item.prompt)?.[1]
    if (!text) return []
    const t = tokensOf(text)
    // A story's own set-up slips (storyExprWrongs) apply only to stories, which keep their expression in expr.
    return [...exprWrongs(t), ...sumFirstWrongs(t), ...(ops.expr ? storyExprWrongs(t) : [])].filter((w): w is Wrong => w !== null)
  }
  return [...powerWrongs(ops.base, ops.exp), ...(item.format === 'word' ? storyPowerWrongs(ops.base, ops.exp) : [])]
}

/** A tile picture's typed missing factor (Ruling T8): "7² = 7 × ?" or "4³ = 4 × 4 × ?", answer the base. */
const MISSING_FACTOR = /= \d+(?: × \d+)* × \?$/

/**
 * The slips of a missing-factor item: the exponent (7² read as 7 × 2, so the blank is 2) and the base times the exponent
 * (14) are concept (spec §10: base × exponent); the power's value (49, the whole power, not the blank) is lostTrack.
 * First tag wins; a value equal to the base (3³ -> 3) is the right answer and never reaches here.
 */
export function missingFactorWrongs(b: number, e: number): Wrong[] {
  return [{ value: e, error: 'concept' as const }, { value: b * e, error: 'concept' as const }, { value: b ** e, error: 'lostTrack' as const }]
}

/** A tile picture's typed "How many 7s are multiplied together to make 7²?" (final review I2), answer the exponent. */
const HOW_MANY = /How many \d+s are multiplied together to make/

/**
 * The slips of a how-many item: 1 (7² read as 7 × 2 holds one 7) is concept, spec §10 base × exponent. The base (7: the
 * number the question names, copied) and the power's value (49) are lostTrack: both answer a question that was not
 * asked (which number, what total) rather than show a wrong idea of a power; the base is never the exponent here.
 */
export function howManyWrongs(b: number, e: number): Wrong[] {
  return [{ value: 1, error: 'concept' as const }, { value: b, error: 'lostTrack' as const }, { value: b ** e, error: 'lostTrack' as const }]
}

/**
 * Scientific notation (expOperands { mantissa, exp }): the same digits with the point moved. The exponent's sign ignored
 * (3.2 × 10⁻⁴ -> 32,000), also with a place off (3.2 × 10³), or the power ignored (4.5 for 4.5 × 10⁶) is concept; the
 * same sign with the point moved 1–3 places too few or too many (4.5 × 10⁶ -> 450,000 or 45,000,000) is placeValue.
 * Exact (Dec), never a float. Null: other digits, or the point moved further.
 */
function sciSlip(s: { mantissa: Dec; exp: number }, g: Dec): ErrorType | null {
  if (decEq(sciValue({ mantissa: s.mantissa, exp: -s.exp }), g)) return 'concept'
  for (let e = -14; e <= 14; e++) {
    if (e === s.exp || !decEq(sciValue({ mantissa: s.mantissa, exp: e }), g)) continue
    if (e === 0 || Math.sign(e) === -Math.sign(s.exp)) return 'concept'
    return Math.abs(e - s.exp) <= 3 ? 'placeValue' : null
  }
  return null
}

/**
 * Exponent items (expOperands, spec §10): a typed value (whole or decimal, commas allowed) matched against the item's own
 * tagged wrongs; for scientific notation, sciSlip. Null when it is not decided here (unparsable, the right value, or no
 * match): the existing rules then run as before.
 */
function classifyExponent(item: Item, given: string): ErrorType | null {
  const ops = item.expOperands
  const answer = item.answer
  if (!ops || (answer.kind !== 'number' && answer.kind !== 'decimal')) return null
  const g = parseDecimal(given)
  if (!g) return null
  const right = decNorm(answer.kind === 'number' ? { units: answer.value, places: 0 } : { units: answer.units, places: answer.places })
  if (decEq(g, right)) return null
  if ('mantissa' in ops) return sciSlip(ops, g)
  return expWrongs(item, ops).find(w => { const v = parseDecimal(String(w.value)); return v !== null && decEq(v, g) })?.error ?? null
}

/**
 * What kind of slip a wrong typed answer looks like. Choice items return the chosen choice's error tag.
 * Signed items and exponent items (their own tagged wrongs) are checked first. Money, time, decimal and fraction answers have their own checks; unit conversions are checked before the number and fraction ones.
 * Typed items with operands are checked in order: regrouping, placeValue, fact, concept, lostTrack, else unknown.
 */
export function classifyError(item: Item, given: string): ErrorType {
  const answer = item.answer
  if (answer.kind === 'choice') return item.choices?.find(c => c.id === given)?.error ?? 'unknown'
  // Stage 5 (spec §10, §13.1): geometry and data items go to their strand's own file first; a non-null result wins.
  const strandOwn = (item.geoOperands ? classifyGeometry(item, given) : null) ?? (item.dataOperands ? classifyData(item, given) : null)
  if (strandOwn) return strandOwn
  if (item.signed) return classifySigned(item, given)
  if (item.expOperands) {
    // Exponent items: the item's own tagged wrongs first (spec §10); otherwise the existing order.
    const own = classifyExponent(item, given)
    if (own) return own
  }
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
