import type { Rng } from '../rng'
import type { Choice, ErrorType, Item, Op } from '../types'
import { parseSignedDecimal } from '../answers'
import { decNorm } from '../decimals'
import { sAdd, sCmp, sDiv, sEq, sLabel, sMoneyLabel, sMul, sNeg, sSub, sText, sdec } from '../signedDec'
import type { SDec } from '../signedDec'
import { speakMath } from '../speakMath'
import { lineChoices, noCarry } from './distractors'
import { SIGNED_BALANCE, fairPick } from './fairChoices'
import type { SignedBalance } from './fairChoices'
import type { ChoiceCount } from './generator'
import { toWords } from './numberSense'
import { SYMBOL } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

export interface SWrong { value: SDec; error: ErrorType }

/**
 * How a signed value is written and typed: a whole number, a decimal ("−1,250.75"; always typed on the decimal pad, so a
 * whole answer does not show itself by its pad) or dollars ("−$42.50").
 */
export type SKind = 'number' | 'decimal' | 'money'

/** A signed integer or decimal from a JS integer or text: sInt(-5). */
export const sInt = (n: number | string): SDec => sdec(String(n))

/** Size (absolute value), normalised. */
export const sAbs = (a: SDec): SDec => ({ neg: false, d: decNorm(a.d) })

const isNeg = (a: SDec): boolean => a.neg && a.d.units !== 0
const isZero = (a: SDec): boolean => a.d.units === 0

/** Choice id of a signed value, normalised so −0.5 and −0.50 share one id: "sm5-1"; 0 is "sp0-0". */
export function sChoiceId(v: SDec): string {
  const n = decNorm(v.d)
  return `s${isNeg(v) ? 'm' : 'p'}${n.units}-${n.places}`
}

/** Display label for a signed value of a kind. */
export const sShow = (v: SDec, kind: SKind = 'number'): string => (kind === 'money' ? sMoneyLabel(v) : sLabel(v))

/** A second operand as written after an operator: a negative goes in brackets, "6 + (−4)", "$20.00 − (−$15.25)". */
export const sOperand = (v: SDec, kind: SKind = 'number'): string => (isNeg(v) ? `(${sShow(v, kind)})` : sShow(v, kind))

/** "−6 + (−4)", "−$42.50 + $60.00", "4 × (−3)" (always with ×, never juxtaposed: carried rule from Task 3). */
export const sExpr = (a: SDec, op: Op, b: SDec, kind: SKind = 'number'): string => `${sShow(a, kind)} ${SYMBOL[op]} ${sOperand(b, kind)}`

/** a op b exactly; ÷ to at most 6 places (null when it does not end). */
export function sCalc(a: SDec, op: Op, b: SDec): SDec | null {
  switch (op) {
    case '+': return sAdd(a, b)
    case '-': return sSub(a, b)
    case '×': return sMul(a, b)
    case '÷': return isZero(b) ? null : sDiv(a, b, 6)
  }
}

/** Same sign (both non-zero). */
const sameSign = (a: SDec, b: SDec): boolean => isNeg(a) === isNeg(b)

/** The answer and every wrong value are whole numbers (whole dollars for money). */
const wholeDollars = (correct: SDec, wrongs: SWrong[]): boolean => [correct, ...wrongs.map(w => w.value)].every(v => decNorm(v.d).places === 0)

/**
 * n choices: the correct value plus n-1 wrong ones. Wrongs equal in value to the answer or to an earlier wrong are dropped
 * (a value listed twice keeps its first tag, so a choice's tag never depends on the shuffle); if too few remain, near
 * misses one step away in the answer's last place (at least `minPlaces`: 2 for money unless every value is whole
 * dollars, so $28.00 gets $27.00, not $27.99), tagged 'unknown', fill the rest. Order is shuffled.
 */
export function buildSignedChoices(rng: Rng, correct: SDec, wrongs: SWrong[], n: ChoiceCount, kind: SKind = 'number', minPlaces = kind === 'money' && !wholeDollars(correct, wrongs) ? 2 : 0): Choice[] {
  const used: SDec[] = [correct]
  const isUsed = (v: SDec): boolean => used.some(u => sEq(u, v))
  const distinct = wrongs.filter((w, i) => !wrongs.slice(0, i).some(o => sEq(o.value, w.value)))
  const picked: SWrong[] = []
  for (const w of rng.shuffle(distinct)) {
    if (picked.length >= n - 1 || isUsed(w.value)) continue
    used.push(w.value)
    picked.push(w)
  }
  const unit: SDec = { neg: false, d: { units: 1, places: Math.max(decNorm(correct.d).places, minPlaces) } }
  for (let k = 1; picked.length < n - 1; k++) {
    const step = sMul(unit, sInt(k))
    for (const v of [sAdd(correct, step), sSub(correct, step)]) {
      if (picked.length >= n - 1 || isUsed(v)) continue
      used.push(v)
      picked.push({ value: v, error: 'unknown' })
    }
  }
  const all: Choice[] = [
    { id: sChoiceId(correct), label: sShow(correct, kind) },
    ...picked.map(w => ({ id: sChoiceId(w.value), label: sShow(w.value, kind), error: w.error })),
  ]
  return rng.shuffle(all)
}

type Base = Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'speak' | 'visual' | 'signedOperands'>>

/** A signed multiple-choice item; spoken with speakMath from the prompt unless speak is given. */
export function signedChoiceMade(base: Base, rng: Rng, correct: SDec, wrongs: SWrong[], n: ChoiceCount, kind: SKind = 'number'): Made {
  const { speak, ...rest } = base
  return { ...rest, speak: speak ?? speakMath(base.prompt), answer: { kind: 'choice', choiceId: sChoiceId(correct) }, choices: buildSignedChoices(rng, correct, wrongs, n, kind) }
}

/**
 * A typed signed item (signed: true, so the "−" key shows and the answer is graded with its sign). Whole numbers are a
 * 'number' answer, other values a 'decimal' answer, money a 'money' answer; spoken with speakMath unless speak is given.
 */
export function signedTypedMade(base: Base, value: SDec, kind: SKind = 'number'): Made {
  const { speak, ...rest } = base
  const v = decNorm(value.d)
  const neg = isNeg(value) ? { negative: true as const } : {}
  const answer: Made['answer'] = kind === 'money'
    ? { kind: 'money', cents: v.units * 10 ** (2 - v.places), ...neg }
    : kind === 'number' && v.places === 0 ? { kind: 'number', value: Number(sText(value)) } : { kind: 'decimal', units: v.units, places: v.places, ...neg }
  return { ...rest, speak: speak ?? speakMath(base.prompt), answer, signed: true }
}

/** A signed value as a JS number, only for the cue rules (fairPick), never for an answer key. */
const cueValue = (v: SDec): number => Number(sText(v))

/**
 * Choices from honest wrongs only, no made-up near misses (Ruling T7 sweep): the key and up to n − 1 of the wrongs, as
 * fairPick picks them so that no single guessing rule finds the key more than chance + 6 points; fewer choices when n
 * cannot be fair; null when no set is fair (the caller types the item).
 */
export function fairSignedChoices(rng: Rng, correct: SDec, wrongs: SWrong[], n: ChoiceCount, kind: SKind = 'number', balance: SignedBalance | null = null): Choice[] | null {
  const pool = firstTagWins(correct, wrongs).map(w => ({ opt: { v: cueValue(w.value) }, tagged: w.error !== 'unknown', wrong: w }))
  const picked = fairPick(rng, { v: cueValue(correct) }, pool, n, balance ?? undefined)
  if (!picked) return null
  return rng.shuffle([
    { id: sChoiceId(correct), label: sShow(correct, kind) },
    ...picked.map(w => ({ id: sChoiceId(w.value), label: sShow(w.value, kind), error: w.error })),
  ])
}

/** A signed choice item with fairSignedChoices, or the same item typed when no fair set exists. */
export function signedFairMade(base: Base, rng: Rng, correct: SDec, wrongs: SWrong[], n: ChoiceCount, kind: SKind = 'number', balance: SignedBalance | null = null): Made {
  const choices = fairSignedChoices(rng, correct, wrongs, n, kind, balance)
  if (!choices) return signedTypedMade(base, correct, kind)
  const { speak, ...rest } = base
  return { ...rest, speak: speak ?? speakMath(base.prompt), answer: { kind: 'choice', choiceId: sChoiceId(correct) }, choices }
}

/**
 * Honest times-table slips beside factSlip for choices (T7 sweep), so a set has sizes above and below the answer: on ×,
 * one factor one row off ((|a| ± 1) × |b|, |a| × (|b| ± 1)); on ÷, the quotient one less. Each with the answer's sign
 * and with the other sign (a compound slip is fact, Ruling T4). Whole operands only; none on + and −.
 */
export function rowSlips(a: SDec, b: SDec, op: Op): SWrong[] {
  const right = sCalc(a, op, b)
  if ((op !== '×' && op !== '÷') || !right || a.d.places !== 0 || b.d.places !== 0 || right.d.places !== 0) return []
  const x = a.d.units, y = b.d.units, r = right.d.units
  const sizes = op === '×' ? [(x - 1) * y, (x + 1) * y, x * (y - 1), x * (y + 1)] : [r - 1]
  const neg = isNeg(right)
  return sizes.filter(v => v > 0 && v !== r).flatMap(v => [{ neg, d: { units: v, places: 0 } }, { neg: !neg, d: { units: v, places: 0 } }])
    .map(value => ({ value, error: 'fact' as const }))
}

/** The wrongs a one-operation choice item may show: signedOpWrongs first (their tags win), then rowSlips. */
export const signedOpChoiceWrongs = (a: SDec, b: SDec, op: Op): SWrong[] => {
  const ws = signedOpWrongs(a, b, op)
  const f = factSlip(a, b, op)
  // The fact slip with the other sign is a compound slip, fact (Ruling T4).
  return [...ws, ...(f ? [{ value: sNeg(f.value), error: 'fact' as const }] : []), ...rowSlips(a, b, op)]
}

/** One drawn question a op b with its prompt (balancedOpMade). */
export interface OpDraw { base: Base; a: SDec; op: Op; b: SDec; kind: SKind }
export const opDraw = (base: Base, a: SDec, op: Op, b: SDec, kind: SKind = 'number'): OpDraw => ({ base, a, op, b, kind })

/**
 * A one-operation signed item: half typed, half multiple choice (signedFairMade over signedOpChoiceWrongs, typed when no
 * fair set exists), so a typed wrong answer gets the tag of the matching choice. signedOperands are always set.
 *
 * Ruling T7 sweep: + and − (balance SIGNED_BALANCE) cannot hide the key's sign or size within one item (the honest
 * slips of −3 + 8 are all larger, those of −3 + (−8) all smaller), so their choice items balance it across items: a
 * choice item draws its question again (up to 100 times) until the answer has the sign of a fair coin, and fairPick
 * scores the sign and size rules as SignedBalance says. (× and ÷ used to pass null; see final review I1 below.)
 *
 * Ruling T8: the coin is tossed within the prompt's shape (promptShape: the wording with the numbers taken out, so
 * "… degrees colder …" and "a − (−b)" are shapes), not across the template, so a student who learns which sign a shape
 * usually has gains nothing. The first draw picks the shape (at its usual rate); the item then draws again within that
 * shape until the answer has the coin's sign. A shape that never gives the other sign in 300 draws has its sign fixed by
 * the wording, and the item is typed.
 *
 * Final review I1: × and ÷ are balanced the same way (SIGNED_BALANCE; they used to pass null and fairPick chose
 * same-sign fact sets, so an always-positive student scored well). Every × or ÷ choice set holds −key: 2 choices are
 * {key, −key}; 4 are {key, −key, f, −f} with f a times-table slip (timesFour), above or below the key's size by a coin.
 */
export function balancedOpMade(rng: Rng, n: ChoiceCount, draw: () => OpDraw, balance: SignedBalance | null = SIGNED_BALANCE): Made {
  const typedItem = rng.next() < 0.5
  const first = draw()
  const typedOf = (d: OpDraw): Made => signedTypedMade({ ...d.base, signedOperands: { a: d.a, b: d.b, op: d.op } }, sCalc(d.a, d.op, d.b)!, d.kind)
  if (typedItem) return typedOf(first)
  const mulDiv = first.op === '×' || first.op === '÷'
  let d = first
  let four: Choice[] | null = null
  if (balance) {
    // Every (sign, sum or difference) cell this shape can give, each with the first draw found in it.
    const shape = promptShape(first.base.prompt)
    const cells = new Map<string, OpDraw>([[cellOf(first), first]])
    for (let k = 0; k < 300 && cells.size < 4; k++) {
      const e = draw()
      if (promptShape(e.base.prompt) === shape && !cells.has(cellOf(e))) cells.set(cellOf(e), e)
    }
    const signs = new Set([...cells.keys()].map(c => c[0]))
    if (signs.size < 2) return typedOf(first) // the wording fixes the sign
    // Four choices when the shape gives at least three cells: a cell drawn evenly, so the key's rank among ±key and
    // ±concept is spread over the ranks. Otherwise the sign is a fair coin within the shape and two choices show.
    const pool = [...cells.values()]
    const fourDraw = !mulDiv && n === 4 && cells.size >= 3 ? rng.pick(pool) : null
    if (fourDraw) {
      four = plusMinusFour(rng, sCalc(fourDraw.a, fourDraw.op, fourDraw.b)!, signedOpWrongs(fourDraw.a, fourDraw.b, fourDraw.op), fourDraw.kind)
      if (four) d = fourDraw
    }
    if (!four) {
      const wantNeg = rng.next() < 0.5
      const firstNeg = cellOf(first)[0] === '-'
      d = wantNeg === firstNeg ? first : pool.find(e => (cellOf(e)[0] === '-') === wantNeg)!
    }
    if (mulDiv && n === 4) four = timesFour(rng, d)
  }
  const value = sCalc(d.a, d.op, d.b)!
  const withOps = { ...d.base, signedOperands: { a: d.a, b: d.b, op: d.op } }
  if (!four && balance && mulDiv) four = rng.shuffle([{ id: sChoiceId(value), label: sShow(value, d.kind) }, { id: sChoiceId(sNeg(value)), label: sShow(sNeg(value), d.kind), error: 'sign' as const }])
  if (four) {
    const { speak, ...rest } = withOps
    return { ...rest, speak: speak ?? speakMath(withOps.prompt), answer: { kind: 'choice', choiceId: sChoiceId(value) }, choices: four }
  }
  return signedFairMade(withOps, rng, value, signedOpChoiceWrongs(d.a, d.b, d.op), balance ? 2 : n, d.kind, balance)
}

/**
 * Final review I1: four × or ÷ choices, the key, −key ('sign') and a times-table slip f with both signs ('fact'; the
 * other sign is a compound slip, Ruling T4): f is a slip below the key's size or one above it, by a fair coin, so the
 * key's rank and size are spread. Null (two choices instead) when the item has no slip on the side the coin names.
 */
function timesFour(rng: Rng, d: OpDraw): Choice[] | null {
  const value = sCalc(d.a, d.op, d.b)!
  const ws = signedOpChoiceWrongs(d.a, d.b, d.op).filter(w => w.error === 'fact' && !isNeg(w.value) === !isNeg(value))
  const below = rng.next() < 0.5
  const side = ws.filter(w => (sCmp(sAbs(w.value), sAbs(value)) < 0) === below && !sEq(sAbs(w.value), sAbs(value)))
  if (!side.length) return null
  const f = rng.pick(side)
  const minusF = signedOpChoiceWrongs(d.a, d.b, d.op).find(w => sEq(w.value, sNeg(f.value)))
  if (!minusF) return null
  return rng.shuffle([
    { id: sChoiceId(value), label: sShow(value, d.kind) },
    { id: sChoiceId(sNeg(value)), label: sShow(sNeg(value), d.kind), error: 'sign' as const },
    { id: sChoiceId(f.value), label: sShow(f.value, d.kind), error: f.error },
    { id: sChoiceId(minusF.value), label: sShow(minusF.value, d.kind), error: minusF.error },
  ])
}

/**
 * Ruling T8 (b): on + and −, four choices are the key, its opposite ('sign') and the sizes combined the other way with
 * both signs ('concept', spec §10): −3 + 8 -> 5, −5, 11, −11. Every choice has its opposite beside it, so no sign, pair
 * or rank rule singles the key out; whether the key is the larger size depends on the question (a sum or a difference),
 * which the battery checks per template. Three choices are not used (one ± pair and a lone choice give the pair away),
 * so 3 asked shows 2. Null when the item has no such concept pair.
 */
function plusMinusFour(rng: Rng, value: SDec, wrongs: SWrong[], kind: SKind): Choice[] | null {
  const flip = wrongs.find(w => sEq(w.value, sNeg(value)))
  const c = wrongs.find(w => w.error === 'concept' && !sEq(sAbs(w.value), sAbs(value)) && wrongs.some(o => o.error === 'concept' && sEq(o.value, sNeg(w.value))))
  if (!flip || !c || isZero(c.value)) return null
  const minusC = wrongs.find(o => sEq(o.value, sNeg(c.value)))!
  return rng.shuffle([
    { id: sChoiceId(value), label: sShow(value, kind) },
    ...[flip, c, minusC].map(w => ({ id: sChoiceId(w.value), label: sShow(w.value, kind), error: w.error })),
  ])
}

/** "-s", "+d" …: the answer's sign and whether its size is the sizes added (s) or the difference (d); Ruling T8. */
function cellOf(d: OpDraw): string {
  const v = sCalc(d.a, d.op, d.b)!
  const big = sCmp(sAbs(d.a), sAbs(d.b)) >= 0 ? sAbs(d.a) : sAbs(d.b)
  return `${isNeg(v) ? '-' : '+'}${sCmp(sAbs(v), big) > 0 ? 's' : 'd'}`
}

/** The prompt's wording with every number taken out ("What is −3 − (−8)?" -> "What is # − (#)?"); Ruling T8. */
export const promptShape = (prompt: string): string => prompt.replace(/[−-]?\$?\d[\d,]*(\.\d+)?/g, '#')

/** A signed value read from a label or typed text: "−$42.50", "−1,250.75", "8". Null when not a signed value. */
export function readSigned(text: string): SDec | null {
  return parseSignedDecimal(text.trim().replace(/^([-−]?)\$/, '$1').replace(/,/g, ''))
}

/** solve() answer for a signed item: the id of the choice worth v, or v as canonical typed text. */
export function signedAnswerFor(item: Item, v: SDec): string {
  if (item.answer.kind === 'money') {
    const c = decNorm(sAbs(v).d)
    const cents = c.units * 10 ** (2 - c.places)
    return `${isNeg(v) ? '-' : ''}${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
  }
  if (item.answer.kind !== 'choice') return sText(v)
  const c = item.choices!.find(x => { const p = readSigned(x.label); return p !== null && sEq(p, v) })
  if (!c) throw new Error(`no choice worth ${sText(v)} in ${item.id}`)
  return c.id
}

/** Worked spot-the-mistake item: every line is a choice (U-1209c); lines spoken with speakMath. */
export function signedWorkedMade(skillId: string, prompt: string, lines: string[], bad: number): Made {
  // Each spoken line starts with a capital, as a sentence: "Line three. Ninety-five has the larger size, …".
  const sentence = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1)
  const spoken = lines.map(l => { const m = /^(\d+)\. (.*)$/.exec(l)!; return `Line ${toWords(Number(m[1]))}. ${sentence(speakMath(m[2]).replace(/\.$/, ''))}.` })
  return {
    skillId, format: 'spotMistake', prompt,
    speak: `${speakMath(prompt)} ${spoken.join(' ')}`,
    answer: { kind: 'choice', choiceId: `line${bad}` },
    choices: lineChoices(lines.length, bad),
    visual: { kind: 'worked', lines },
  }
}

// ---------- tagged distractor builders (spec §10; also used to classify typed answers) ----------

/** Right size, wrong sign (−3 − 5 -> 8). Null when the answer is 0. */
export const flippedSign = (answer: SDec): SWrong | null => (isZero(answer) ? null : { value: sNeg(answer), error: 'sign' })

/** a + b with different signs worked by adding the sizes: −3 + 8 -> 11 or −11. Empty unless the signs differ. */
export function addedMagnitudes(a: SDec, b: SDec): SWrong[] {
  if (isZero(a) || isZero(b) || sameSign(a, b)) return []
  const s = sAdd(sAbs(a), sAbs(b))
  return [{ value: s, error: 'concept' }, { value: sNeg(s), error: 'concept' }]
}

/** a + b with the same sign worked by taking the smaller size from the larger: −6 + (−4) -> −2 or 2. Empty unless the signs match. */
export function subtractedMagnitudes(a: SDec, b: SDec): SWrong[] {
  if (isZero(a) || isZero(b) || !sameSign(a, b)) return []
  const x = sAbs(a), y = sAbs(b)
  const s = sCmp(x, y) >= 0 ? sSub(x, y) : sSub(y, x)
  return [{ value: s, error: 'concept' }, ...(isZero(s) ? [] : [{ value: sNeg(s), error: 'concept' as const }])]
}

/** a − b with b negative, worked as a − |b| (5 − (−3) -> 2): the double negative ignored. Null unless b < 0. */
export const ignoredDoubleNegative = (a: SDec, b: SDec): SWrong | null =>
  (isNeg(b) ? { value: sSub(a, sAbs(b)), error: 'concept' } : null)

/**
 * The number picked by comparing digits and ignoring the signs (−7 > −2 because 7 > 2): the larger size when asked for the
 * greater, the smaller size when asked for the less. Null when the sizes are equal.
 */
export function digitsCompare(a: SDec, b: SDec, want: 'greater' | 'less' = 'greater'): SWrong | null {
  const c = sCmp(sAbs(a), sAbs(b))
  if (c === 0) return null
  return { value: (c > 0) === (want === 'greater') ? a : b, error: 'wholeNumberThinking' }
}

/**
 * Right method and sign, a times-table fact wrong (spec §10). ×: a neighbouring fact in the 12 × 12 table, first
 * (|a| − 1) × (|b| + 1), as 7 × 8 -> 54 (6 × 9); ÷: one more than the quotient. Whole-number operands only. Null on + and
 * −: a size one off there is not a times-table fact (Task 6; those slips are carrySlip's 'regrouping' or unknown).
 */
export function factSlip(a: SDec, b: SDec, op: Op = '×'): SWrong | null {
  if (op === '+' || op === '-') return null
  const right = sCalc(a, op, b)
  if (!right || right.d.places !== 0 || a.d.places !== 0 || b.d.places !== 0) return null
  const x = a.d.units, y = b.d.units, r = right.d.units
  let size: number
  if (op === '×') {
    // The nearest neighbouring fact inside the 12 × 12 table: (x − 1)(y + 1), (x + 1)(y − 1), x(y ± 1), the first of
    // the closest to the right product, so 7 × 8 -> 54 but 3 × 8 -> 27, not 18 (a slip is a near fact, not a big jump).
    const near = [[x - 1, y + 1], [x + 1, y - 1], [x, y + 1], [x, y - 1]].filter(([p, q]) => p >= 1 && q >= 1 && p <= 12 && q <= 12)
    const sizes = near.map(([p, q]) => p * q).filter(v => v !== r)
    size = sizes.length ? sizes.reduce((m, v) => (Math.abs(v - r) < Math.abs(m - r) ? v : m)) : x * (y + 1)
  }
  else size = r + 1
  return { value: { neg: isNeg(right), d: { units: size, places: 0 } }, error: 'fact' }
}

/**
 * The sizes a + b or a − b is worked on, as whole numbers: added when the signs match (after taking the opposite for −),
 * else the smaller taken from the larger. Null for decimal operands, a zero operand, or × and ÷.
 */
export function sizeWork(a: SDec, b: SDec, op: Op): { x: number; y: number; op: '+' | '-' } | null {
  if ((op !== '+' && op !== '-') || a.d.places !== 0 || b.d.places !== 0 || isZero(a) || isZero(b)) return null
  const bb = op === '-' ? sNeg(b) : b
  const x = a.d.units, y = b.d.units
  if (sameSign(a, bb)) return { x, y, op: '+' }
  return x >= y ? { x, y, op: '-' } : { x: y, y: x, op: '-' }
}

/**
 * a + b or a − b with the sizes worked with the whole-number regrouping slip (noCarry): a carry dropped
 * (−47 + (−38) -> −75) or the smaller digit taken from the larger instead of borrowing (85 + (−49) -> 44), with the
 * answer's sign. Null when nothing carries or borrows (the slip is the answer), the slip is 0, or for decimals.
 */
export function carrySlip(a: SDec, b: SDec, op: Op): SWrong | null {
  const w = sizeWork(a, b, op)
  const right = sCalc(a, op, b)
  if (!w || !right) return null
  const size = noCarry(w.x, w.y, w.op)
  if (size === 0 || size === right.d.units) return null
  return { value: { neg: isNeg(right), d: { units: size, places: 0 } }, error: 'regrouping' }
}

/** Drops nulls, values equal to the answer and repeated values (a repeated value keeps its first tag). */
function firstTagWins(right: SDec | null, ws: (SWrong | null)[]): SWrong[] {
  const out: SWrong[] = []
  for (const w of ws) {
    if (!w || (right && sEq(w.value, right)) || out.some(o => sEq(o.value, w.value))) continue
    out.push(w)
  }
  return out
}

/**
 * The tagged wrong answers for a op b, in the order a typed answer is matched (spec §10): the sign flipped first (so an
 * exact negation is always 'sign'), then the sizes combined the wrong way and the double negative ignored ('concept'),
 * then, on + and −, a carry dropped or a borrow skipped on the sizes ('regrouping'), and on × and ÷ a times-table fact slip
 * ('fact'). + and − are treated as adding the opposite. Shared by the templates and the classifier.
 */
export function signedOpWrongs(a: SDec, b: SDec, op: Op): SWrong[] {
  const right = sCalc(a, op, b)
  if (!right) return []
  if (op === '+' || op === '-') {
    const bb = op === '-' ? sNeg(b) : b
    return firstTagWins(right, [flippedSign(right), ...addedMagnitudes(a, bb), ...subtractedMagnitudes(a, bb),
      op === '-' ? ignoredDoubleNegative(a, b) : null, carrySlip(a, b, op)])
  }
  return firstTagWins(right, [flippedSign(right), factSlip(a, b, op)])
}
