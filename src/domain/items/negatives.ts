import type { Rng } from '../rng'
import type { Choice, Item, Op } from '../types'
import { sAdd, sCmp, sEq, sLabel, sNeg, sSub } from '../signedDec'
import type { SDec } from '../signedDec'
import { speakMath } from '../speakMath'
import type { ChoiceCount, ItemTemplate } from './generator'
import {
  factSlip, readSigned, sAbs, sCalc, sExpr, sInt, sShow, signedAnswerFor, signedChoiceMade, balancedOpMade, opDraw, signedOpWrongs, signedTypedMade, signedWorkedMade,
} from './negativeCommon'
import type { SKind, SWrong } from './negativeCommon'
import { formatNumber } from './distractors'
import type { Made } from './wholeOpsCommon'

const isNeg = (a: SDec): boolean => a.neg && a.d.units !== 0
const neg = (n: number): SDec => sInt(-n)
/** "−20" for a JS number (line ends and thermometer readings). */
const numLabel = (n: number): string => sLabel(sInt(n))

// ---------- reading items back (solve) ----------

const SIGN: Record<string, Op> = { '+': '+', '−': '-', '×': '×', '÷': '÷' }
const VALUE = String.raw`−?\$?[\d,]+(?:\.\d+)?`
const EXPR = new RegExp(String.raw`^(${VALUE}) ([+−×÷]) \(?(${VALUE})\)?$`)

/** "a op b" (b may be in brackets) read from a text. */
function readExpr(text: string): { a: SDec; op: Op; b: SDec } {
  const m = EXPR.exec(text.trim())
  if (!m) throw new Error(`cannot read "${text}"`)
  return { a: readSigned(m[1])!, op: SIGN[m[2]], b: readSigned(m[3])! }
}

const valueOf = (text: string): SDec => { const e = readExpr(text); return sCalc(e.a, e.op, e.b)! }

const LINE = /^(\d+)\. ([^:]+): (.+)$/
const linesOf = (item: Item): { n: string; label: string; body: string }[] => {
  if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
  return item.visual.lines.map(l => { const m = LINE.exec(l)!; return { n: m[1], label: m[2], body: m[3] } })
}

/** Is "lhs = rhs" true? */
function holds(body: string): boolean {
  const [lhs, rhs] = body.split(' = ')
  return rhs !== undefined && sEq(valueOf(lhs), readSigned(rhs)!)
}

// ---------- operands ----------

/** A whole number from lo to hi with the sign given. */
const sized = (rng: Rng, lo: number, hi: number, negative: boolean): SDec => sInt((negative ? -1 : 1) * rng.int(lo, hi))

/**
 * a + b (op '+') or a − b (op '-') on integers: at least one negative in the numbers or the answer, sizes different, no
 * zero, every number and the answer within 1–99. Mixed signs give a positive answer half the time.
 * positiveOk (Ruling T8, "What is a − b?" items): a − b with both numbers positive may also have a positive answer
 * (10 − 3), so the shape "a − b" does not always have a negative answer.
 */
function intAddSub(rng: Rng, op: '+' | '-', positiveOk = false): { a: SDec; b: SDec } {
  for (;;) {
    const combo = op === '+' ? rng.pick(['-+', '+-', '--'] as const) : rng.pick(['+-', '-+', '--', '++'] as const)
    const a = sized(rng, 1, 99, combo[0] === '-'), b = sized(rng, 1, 99, combo[1] === '-')
    const r = sCalc(a, op, b)!
    if (sEq(sAbs(a), sAbs(b)) || r.d.units === 0 || r.d.units > 99) continue
    if (combo === '++' && !isNeg(r) && !positiveOk) continue // 3 − 10: every number positive, the answer negative
    return { a, b }
  }
}

// ---------- shared "What is a op b?" items ----------

/** Half typed (signed), half multiple choice with the tagged wrongs (balancedOpMade); signedOperands always set. */
const opMade = (rng: Rng, skillId: string, n: ChoiceCount, draw: () => { a: SDec; op: Op; b: SDec; kind?: SKind }, balance?: null): Made =>
  balancedOpMade(rng, n, () => { const { a, op, b, kind = 'number' } = draw(); return opDraw({ skillId, format: 'symbolic', prompt: `What is ${sExpr(a, op, b, kind)}?` }, a, op, b, kind) }, balance)

const solveOpPrompt = (item: Item): string => {
  const m = /^What is (.+)\?$/.exec(item.prompt)!
  return signedAnswerFor(item, valueOf(m[1]))
}

const spotPrompt = (start: string): string => `A coworker worked out ${start} one step at a time. Which line has a mistake?`

// ---------- worked lines for adding and subtracting (whole numbers, decimals and money) ----------

/** A slip in working out sizes: 10 off for whole numbers, 1 off (a dollar or a whole) for decimals and money. */
function arithSlip(rng: Rng, right: SDec): SDec {
  const step = sInt(right.d.places === 0 ? 10 : 1)
  return sCmp(right, step) > 0 && rng.next() < 0.5 ? sSub(right, step) : sAdd(right, step)
}

/**
 * a + b worked by the sign rules. Line 2: the sizes added (same signs) or the smaller taken from the larger (different
 * signs). Line 3: the sign. Bad line 2 (the wrong rule or a slip) or 3 (the wrong sign).
 */
function addLines(rng: Rng, a: SDec, b: SDec, kind: SKind): { lines: string[]; bad: number } {
  const L = (v: SDec): string => sShow(v, kind)
  const x = sAbs(a), y = sAbs(b)
  const same = isNeg(a) === isNeg(b)
  const [big, small] = sCmp(x, y) >= 0 ? [x, y] : [y, x]
  const bigOperand = sCmp(x, y) >= 0 ? a : b
  const answer = sAdd(a, b)
  const bad = rng.pick([2, 2, 3])
  const wrongRule = bad === 2 && rng.next() < 0.5
  const useAdd = same !== wrongRule
  const rightSize = useAdd ? sAdd(x, y) : sSub(big, small)
  const size = bad === 2 && !wrongRule ? arithSlip(rng, rightSize) : rightSize
  const line2 = useAdd
    ? `${same ? 'Same' : 'Different'} signs, so add the sizes: ${L(x)} + ${L(y)} = ${L(size)}`
    : `${same ? 'Same' : 'Different'} signs, so subtract the sizes: ${L(big)} − ${L(small)} = ${L(size)}`
  const answerNeg = isNeg(answer) !== (bad === 3)
  const result = answerNeg ? sNeg(size) : size
  const why = same ? `Both numbers are ${isNeg(a) ? 'negative' : 'positive'}` : `${L(bigOperand)} has the larger size`
  const line3 = `${why}, so the answer is ${answerNeg ? 'negative' : 'positive'}: ${sExpr(a, '+', b, kind)} = ${L(result)}`
  return { lines: [`1. Start: ${sExpr(a, '+', b, kind)}`, `2. ${line2}`, `3. ${line3}`], bad }
}

/** a − b worked as adding the opposite. Bad line 2 (the opposite not taken, or taken of the wrong number) or 3 (a slip). */
function subLines(rng: Rng, a: SDec, b: SDec, kind: SKind): { lines: string[]; bad: number } {
  const L = (v: SDec): string => sShow(v, kind)
  const answer = sSub(a, b)
  const bad = rng.pick([2, 3])
  const [x, y] = bad === 2 ? (rng.next() < 0.5 ? [a, b] : [sNeg(a), b]) : [a, sNeg(b)]
  const done = sAdd(x, y)
  let shown = done
  if (bad === 3) {
    const ws = signedOpWrongs(a, b, '-').filter(w => w.error !== 'fact')
    shown = ws.length ? rng.pick(ws).value : sNeg(answer)
  }
  return {
    lines: [
      `1. Start: ${sExpr(a, '-', b, kind)}`,
      `2. Add the opposite of ${L(b)}: ${sExpr(x, '+', y, kind)}`,
      `3. Add: ${sExpr(x, '+', y, kind)} = ${L(shown)}`,
    ],
    bad,
  }
}

/** First wrong line of an addLines or subLines working, checked from the numbers alone. */
function firstBadAddSub(item: Item): string {
  const [start, l2, l3] = linesOf(item)
  const { a, op, b } = readExpr(start.body)
  const right = sCalc(a, op, b)!
  if (op === '+') {
    const same = isNeg(a) === isNeg(b)
    const e = readExpr(l2.body.split(' = ')[0])
    const sizes = [sAbs(a), sAbs(b)]
    const ruleOk = same ? / add the sizes$/.test(l2.label) && e.op === '+' : / subtract the sizes$/.test(l2.label) && e.op === '-'
    const operandsOk = (sEq(e.a, sizes[0]) && sEq(e.b, sizes[1])) || (sEq(e.a, sizes[1]) && sEq(e.b, sizes[0]))
    if (!ruleOk || !operandsOk || !holds(l2.body) || !sEq(readSigned(l2.body.split(' = ')[1])!, sAbs(right))) return 'line2'
    if (!holds(l3.body) || !sEq(valueOf(l3.body.split(' = ')[0]), right)) return 'line3'
    const said = /so the answer is (negative|positive)$/.exec(l3.label)![1]
    if ((said === 'negative') !== isNeg(right)) return 'line3'
    throw new Error('no mistake found')
  }
  const e2 = readExpr(l2.body)
  if (e2.op !== '+' || !sEq(sCalc(e2.a, '+', e2.b)!, right)) return 'line2'
  if (!holds(l3.body)) return 'line3'
  throw new Error('no mistake found')
}

// ---------- neg-meaning ----------

const MEANING = 'neg-meaning'

/** A number line in 10 equal steps through zero; ends and zero on ticks. */
function lineThroughZero(rng: Rng, steps = [1, 2, 5, 10, 25], zeroAt: [number, number] = [2, 8]): { min: number; max: number; step: number; zero: number } {
  const step = rng.pick(steps), zero = rng.int(zeroAt[0], zeroAt[1])
  return { min: -zero * step, max: (10 - zero) * step, step, zero }
}

const lineText = (min: number, max: number): string => `The number line has 10 equal steps from ${numLabel(min)} to ${numLabel(max)}.`

const meaningVisual: ItemTemplate = {
  id: `${MEANING}.visual`, skillId: MEANING, format: 'visual',
  make(rng) {
    const base = { skillId: MEANING, format: 'visual' as const }
    // About one reading in four is above zero (on the line) or zero and above (thermometer), so the item tests reading
    // the scale, not "the answer is always negative".
    const above = rng.next() < 0.25
    if (rng.next() < 0.5) {
      const { min, max, step, zero } = lineThroughZero(rng)
      // Labelled ticks (the ends and 0) are never the reading.
      const value = min + (above ? rng.int(zero + 1, 9) : rng.int(1, zero - 1)) * step
      return signedTypedMade({ ...base, prompt: `${lineText(min, max)} What number is the arrow pointing to?`, visual: { kind: 'numberLine', min, max, marks: [value] } }, sInt(value))
    }
    // Everyday weather: °F from −30 to 100, °C from −30 to 40; 3 to 7 labels' worth of scale.
    const unit = rng.pick(['F', 'C'] as const)
    const top = unit === 'F' ? 100 : 40
    const [step, labelEvery] = rng.pick([[1, 10], [2, 10], [5, 20]])
    const min = -labelEvery * rng.int(1, Math.floor(30 / labelEvery))
    // At most 40 ticks, so the picture fits a Chromebook screen beside the pad (steps of 1 span at most 40 degrees).
    const max = min + labelEvery * rng.int(Math.max(3, -min / labelEvery + 1), Math.min(7, (top - min) / labelEvery, Math.floor((40 * step) / labelEvery)))
    const zeroAt = -min / step, ticks = (max - min) / step
    let j: number
    do j = above ? rng.int(zeroAt, ticks - 1) : rng.int(1, zeroAt - 1)
    while ((j * step) % labelEvery === 0 && rng.next() < 0.85)
    const value = min + j * step
    const prompt = `What temperature does the thermometer show, in degrees ${unit === 'F' ? 'Fahrenheit' : 'Celsius'}?`
    return signedTypedMade({ ...base, prompt, visual: { kind: 'thermometer', unit, min, max, step, labelEvery, value } }, sInt(value))
  },
  solve: item => {
    const v = item.visual
    if (v?.kind === 'numberLine') return String(v.marks[0])
    if (v?.kind === 'thermometer') return String(v.value)
    throw new Error('no picture')
  },
}

/**
 * "Which number is k less than 0?" is typed (Ruling T7 sweep): its honest slips, k (below zero read as above it) and 0
 * ("you can't go below zero"), are both above the key, so as choices the key was always the smallest; a typed k still
 * classifies sign. "What is the opposite of x?" shows two choices, −x and x (sign), x negative half the time, so neither
 * the smaller nor the negative choice finds the key more than half the time (no third honest slip: 0 or x ± 1 would sit
 * on one side of the key or beside it).
 */
const meaningSymbolic: ItemTemplate = {
  id: `${MEANING}.symbolic`, skillId: MEANING, format: 'symbolic',
  make(rng) {
    const base = { skillId: MEANING, format: 'symbolic' as const }
    if (rng.next() < 0.5) {
      const k = rng.int(2, 50)
      return signedTypedMade({ ...base, prompt: `Which number is ${k} less than 0?` }, neg(k))
    }
    const x = sized(rng, 2, 99, rng.next() < 0.5)
    return signedChoiceMade({ ...base, prompt: `What is the opposite of ${sLabel(x)}?` }, rng, sNeg(x), [{ value: x, error: 'sign' }], 2)
  },
  solve: item => {
    let m = /^Which number is (\d+) less than 0\?$/.exec(item.prompt)
    if (m) return signedAnswerFor(item, neg(Number(m[1])))
    m = /^What is the opposite of (.+)\?$/.exec(item.prompt)
    if (m) return signedAnswerFor(item, sNeg(readSigned(m[1])!))
    throw new Error(`cannot read "${item.prompt}"`)
  },
}

// ---------- neg-compare ----------

const COMPARE = 'neg-compare'

/**
 * k distinct whole numbers (all sizes different, none 0) whose largest size is a negative number, so comparing digits
 * picks wrong whether the greatest or the least is asked. At least two negatives, except that a pair is a negative and
 * a positive (−7 vs 3) about one time in three; at most `maxNeg` negatives (a few overdrawn accounts, not all of them).
 */
export function trickySet(k: number, pick: () => number, rng?: Rng, maxNeg = k): number[] {
  const mixedPair = k === 2 && rng !== undefined && rng.next() < 1 / 3
  for (;;) {
    const vs = Array.from({ length: k }, pick)
    const sizes = vs.map(Math.abs)
    if (vs.includes(0) || new Set(sizes).size !== k) continue
    const top = vs[sizes.indexOf(Math.max(...sizes))]
    const negs = vs.filter(v => v < 0).length
    if (top < 0 && (mixedPair ? negs === 1 : negs >= 2 && negs <= Math.max(maxNeg, 2))) return vs
  }
}

/**
 * k distinct whole numbers (sizes different, none 0) where comparing digits picks wrong for the question asked (T7
 * sweep): for the greatest the largest size is not the greatest (so it is a negative), for the least the smallest size
 * is not the least. Negatives as trickySet: at least two (a pair is a negative and a positive about one time in three),
 * at most maxNeg. Unlike trickySet, a positive often has the largest size when the least is asked, so "pick the largest
 * size" does not find the least every time.
 */
export function trickyFor(high: boolean, k: number, pick: () => number, rng: Rng, maxNeg = k): number[] {
  const mixedPair = k === 2 && rng.next() < 1 / 3
  for (;;) {
    const vs = Array.from({ length: k }, pick)
    const sizes = vs.map(Math.abs)
    if (vs.includes(0) || new Set(sizes).size !== k) continue
    const negs = vs.filter(v => v < 0).length
    if (mixedPair ? negs !== 1 : negs < 2 || negs > Math.max(maxNeg, 2)) continue
    const digits = vs[sizes.indexOf(high ? Math.max(...sizes) : Math.min(...sizes))]
    const key = high ? Math.max(...vs) : Math.min(...vs)
    if (digits === key) continue
    // The least is the most negative, so it tends to have the largest size; with three or more numbers, redraw such a set
    // 85 times in 100 ("pick the largest size" must not find the least).
    if (!high && k > 2 && Math.abs(key) === Math.max(...sizes) && rng.next() < 0.85) continue
    return vs
  }
}

/** Greatest/least (greater/less for two) of the values as choices; the digits pick tagged, the rest 'unknown'. */
function pickMade(rng: Rng, base: Pick<Made, 'skillId' | 'format'> & Partial<Pick<Made, 'visual'>>, intro: string, values: number[], n: ChoiceCount, high = rng.next() < 0.5): Made {
  const two = values.length === 2
  const word = two ? (high ? 'greater' : 'less') : (high ? 'the greatest' : 'the least')
  const vs = values.map(v => sInt(v))
  const right = vs.reduce((m, v) => ((sCmp(v, m) > 0) === high ? v : m))
  // The digits pick across all the values: the largest size (greatest asked) or the smallest size (least asked).
  const bySize = [...vs].sort((p, q) => sCmp(sAbs(p), sAbs(q)))
  const digits = high ? bySize[bySize.length - 1] : bySize[0]
  const wrongs: SWrong[] = vs.filter(v => !sEq(v, right)).map(v => ({ value: v, error: sEq(v, digits) ? 'wholeNumberThinking' as const : 'unknown' as const }))
  return signedChoiceMade({ ...base, prompt: `${intro}Which number is ${word}?` }, rng, right, wrongs, Math.min(n, values.length) as ChoiceCount)
}

const compareVisual: ItemTemplate = {
  id: `${COMPARE}.visual`, skillId: COMPARE, format: 'visual',
  make(rng, { choices }) {
    const { min, max, step } = lineThroughZero(rng, [1, 2, 5], [5, 7])
    const high = rng.next() < 0.5
    const values = trickyFor(high, choices, () => min + rng.int(1, 9) * step, rng)
    // The arrows are on ticks and the prompt does not list them: the student reads each one off the line (ends and 0 labelled).
    const shown = rng.shuffle(values)
    return pickMade(rng, { skillId: COMPARE, format: 'visual', visual: { kind: 'numberLine', min, max, marks: shown } },
      `${lineText(min, max)} Each arrow points to one of the choices. `, values, choices, high)
  },
  solve: solveCompare,
}

/** Choice id of an ordering: "o" and the values, "om10_m3_p2". */
const orderId = (vs: number[]): string => `o${vs.map(v => (v < 0 ? `m${-v}` : `p${v}`)).join('_')}`
const orderLabel = (vs: number[]): string => vs.map(numLabel).join(', ')

/**
 * "Which list is in order from least to greatest?" over four numbers, at least one positive. Wrongs: negatives ordered by
 * their digits then the positives (−3, −10, 2) and every number ordered by size (2, −3, −10): 'wholeNumberThinking';
 * greatest to least: 'concept'; the right order with two neighbours swapped fills any gap: 'unknown'.
 */
function orderMade(rng: Rng, n: ChoiceCount): Made {
  let vs: number[]
  do vs = trickySet(4, () => rng.int(-20, 12))
  while (!vs.some(v => v > 0))
  const right = [...vs].sort((p, q) => p - q)
  const negs = vs.filter(v => v < 0).sort((p, q) => -p - -q), poss = vs.filter(v => v > 0).sort((p, q) => p - q)
  const wrongs: { vs: number[]; error: 'wholeNumberThinking' | 'concept' | 'unknown' }[] = [
    { vs: [...negs, ...poss], error: 'wholeNumberThinking' },
    { vs: [...vs].sort((p, q) => Math.abs(p) - Math.abs(q)), error: 'wholeNumberThinking' },
    { vs: [...right].reverse(), error: 'concept' },
    ...[0, 1, 2].map(i => ({ vs: [...right.slice(0, i), right[i + 1], right[i], ...right.slice(i + 2)], error: 'unknown' as const })),
  ]
  const distinct = wrongs.filter((w, i) => orderId(w.vs) !== orderId(right) && wrongs.findIndex(o => orderId(o.vs) === orderId(w.vs)) === i)
  // The digits order first, so it is always shown; then the other tagged orders. No swapped orders (T7 sweep): one
  // swap away from the key, they made the key the list most like the others; fewer choices when too few remain.
  const tagged = distinct.filter(w => w.error !== 'unknown')
  const picked = [tagged[0], ...rng.shuffle(tagged.slice(1))]
  const cs: Choice[] = [{ id: orderId(right), label: orderLabel(right) },
    // With too few tagged orders for n, two choices (key and digits order): three with only two wrongs made the key and
    // the digits order the two lists most like each other.
    ...picked.slice(0, picked.length < n - 1 ? 1 : n - 1).map(w => ({ id: orderId(w.vs), label: orderLabel(w.vs), error: w.error }))]
  const prompt = 'Which list is in order from least to greatest?'
  return { skillId: COMPARE, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: orderId(right) }, choices: rng.shuffle(cs) }
}

function solveCompare(item: Item): string {
  if (/in order from least to greatest/.test(item.prompt)) {
    return item.choices!.find(c => { const vs = c.label.split(', ').map(x => readSigned(x)!); return vs.every((v, i) => i === 0 || sCmp(vs[i - 1], v) < 0) })!.id
  }
  const high = /is (?:the )?greate(?:r|st)\?$/.test(item.prompt)
  const vals = item.choices!.map(c => ({ id: c.id, v: readSigned(c.label)! }))
  return vals.reduce((m, x) => ((sCmp(x.v, m.v) > 0) === high ? x : m)).id
}

const compareSymbolic: ItemTemplate = {
  id: `${COMPARE}.symbolic`, skillId: COMPARE, format: 'symbolic',
  make(rng, { choices }) {
    if (choices > 2 && rng.next() < 0.4) return orderMade(rng, choices)
    const high = rng.next() < 0.5
    const values = trickyFor(high, choices, () => rng.int(-60, 40), rng)
    return pickMade(rng, { skillId: COMPARE, format: 'symbolic' }, '', values, choices, high)
  },
  solve: solveCompare,
}

// ---------- abs-value ----------

const ABS = 'abs-value'

/**
 * Two numbers: one each side of zero (three times in four), or both negative; `bothNeg` asks for one kind (choice items,
 * T7 sweep: half and half, so the sizes-combined-the-other-way slip is above the key half the time).
 */
function distancePair(rng: Rng, lo: number, step: number, bothNeg?: boolean): [number, number] {
  for (;;) {
    const x = lo + rng.int(1, 9) * step, y = lo + rng.int(1, 9) * step
    if (x === 0 || y === 0 || x === y) continue
    const [l, r] = x < y ? [x, y] : [y, x]
    if (l >= 0) continue
    if (bothNeg === undefined ? r > 0 || rng.next() < 0.33 : (r < 0) === bothNeg) return [l, r]
  }
}

/**
 * The distance from l to r as a typed item (signedOperands: r − l) or two choices: the distance and the sizes combined
 * the other way (concept: |r| − |l| across zero, |l| + |r| for two negatives). Ruling T7 sweep: no negative choice (a
 * distance is never negative, so −d always sat below the key and "the positives" found it); callers ask for two
 * negatives half the time (distancePair's bothNeg), when that slip is above the key, else it is below.
 */
export function distanceMade(rng: Rng, base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'visual'>>, l: number, r: number, n: ChoiceCount, typed: boolean): Made {
  const a = sInt(r), b = sInt(l)
  const right = sSub(a, b)
  const withOps = { ...base, signedOperands: { a, b, op: '-' as const } }
  if (typed) return signedTypedMade(withOps, right)
  const other = r > 0 ? sInt(Math.abs(r - Math.abs(l))) : sInt(Math.abs(l) + Math.abs(r))
  return signedChoiceMade(withOps, rng, right, [{ value: other, error: 'concept' }], Math.min(n, 2) as ChoiceCount)
}

const absVisual: ItemTemplate = {
  id: `${ABS}.visual`, skillId: ABS, format: 'visual',
  make(rng, { choices }) {
    const typed = rng.next() < 0.6
    const bothNeg = typed ? undefined : rng.next() < 0.5
    // Two arrows below zero need at least two ticks there besides the end.
    const { min, max, step } = lineThroughZero(rng, [1, 2, 5, 10], bothNeg ? [3, 8] : [2, 8])
    const [l, r] = distancePair(rng, min, step, bothNeg)
    const marks = rng.shuffle([l, r])
    return distanceMade(rng, { skillId: ABS, format: 'visual', prompt: `${lineText(min, max)} How far apart are the two arrows?`, visual: { kind: 'numberLine', min, max, marks } },
      l, r, choices, typed)
  },
  solve: item => {
    const v = item.visual
    if (v?.kind !== 'numberLine') throw new Error('no line')
    return signedAnswerFor(item, sInt(Math.abs(v.marks[0] - v.marks[1])))
  },
}

const absSymbolic: ItemTemplate = {
  id: `${ABS}.symbolic`, skillId: ABS, format: 'symbolic',
  make(rng, { choices }) {
    const base = { skillId: ABS, format: 'symbolic' as const }
    if (rng.next() < 0.55) {
      // Typed (Ruling T7 sweep): |x| is never negative, and its honest slips (−|x|, the sign kept; 0) are both below it,
      // so as choices the key was always the largest. A typed −|x| still classifies sign.
      const x = sized(rng, 2, 99, rng.next() < 0.8)
      return signedTypedMade({ ...base, prompt: `What is |${sLabel(x)}|?` }, sAbs(x))
    }
    const typed = rng.next() < 0.5
    const [l, r] = distancePair(rng, -50, 10, typed ? undefined : rng.next() < 0.5).map(v => v + (v % 5 === 0 && rng.next() < 0.6 ? Math.sign(v) * rng.int(1, 4) : 0)) as [number, number]
    const [p, q] = rng.next() < 0.5 ? [l, r] : [r, l]
    return distanceMade(rng, { ...base, prompt: `How far apart are ${numLabel(p)} and ${numLabel(q)} on a number line?` }, Math.min(l, r), Math.max(l, r), choices, typed)
  },
  solve: item => {
    let m = /^What is \|(.+)\|\?$/.exec(item.prompt)
    if (m) return signedAnswerFor(item, sAbs(readSigned(m[1])!))
    m = /^How far apart are (\S+) and (\S+) on a number line\?$/.exec(item.prompt)
    if (m) { const x = readSigned(m[1])!, y = readSigned(m[2])!; return signedAnswerFor(item, sAbs(sSub(x, y))) }
    throw new Error(`cannot read "${item.prompt}"`)
  },
}

// ---------- neg-add and neg-subtract ----------

const ADD = 'neg-add', SUB = 'neg-subtract'

const addSymbolic: ItemTemplate = {
  id: `${ADD}.symbolic`, skillId: ADD, format: 'symbolic',
  make(rng, { choices }) { return opMade(rng, ADD, choices, () => ({ ...intAddSub(rng, '+'), op: '+' })) },
  solve: solveOpPrompt,
}

const addSpot: ItemTemplate = {
  id: `${ADD}.spotMistake`, skillId: ADD, format: 'spotMistake',
  make(rng) {
    const { a, b } = intAddSub(rng, '+')
    const { lines, bad } = addLines(rng, a, b, 'number')
    return signedWorkedMade(ADD, spotPrompt(sExpr(a, '+', b)), lines, bad)
  },
  solve: firstBadAddSub,
}

const subSymbolic: ItemTemplate = {
  id: `${SUB}.symbolic`, skillId: SUB, format: 'symbolic',
  make(rng, { choices }) { return opMade(rng, SUB, choices, () => ({ ...intAddSub(rng, '-', true), op: '-' })) },
  solve: solveOpPrompt,
}

const subSpot: ItemTemplate = {
  id: `${SUB}.spotMistake`, skillId: SUB, format: 'spotMistake',
  make(rng) {
    const { a, b } = intAddSub(rng, '-')
    const { lines, bad } = subLines(rng, a, b, 'number')
    return signedWorkedMade(SUB, spotPrompt(sExpr(a, '-', b)), lines, bad)
  },
  solve: firstBadAddSub,
}

// ---------- neg-dec-add-sub ----------

const DEC = 'neg-dec-add-sub'

/** A signed decimal: 1–2 places (last digit not 0) or, for money, cents (any, shown with 2 places); size below `hi` + 1. */
function randSigned(rng: Rng, hi: number, negative: boolean, kind: SKind): SDec {
  const places = kind === 'money' ? 2 : rng.int(1, 2)
  const p = 10 ** places
  let part = rng.int(1, p - 1)
  if (kind === 'decimal' && part % 10 === 0) part += rng.int(1, 9)
  if (kind === 'money' && rng.next() < 0.3) part = 0 // whole dollars: $60.00
  const units = rng.int(0, hi) * p + part
  return sAdd({ neg: negative, d: { units: units || 1, places } }, sInt(0))
}

/** Like intAddSub, with decimals or money and either operation (positiveOk as there). */
function decOperands(rng: Rng, kind: SKind, positiveOk = false): { a: SDec; b: SDec; op: '+' | '-' } {
  for (;;) {
    const op = rng.pick(['+', '-'] as const)
    const combo = op === '+' ? rng.pick(['-+', '+-', '--'] as const) : rng.pick(['+-', '-+', '--', '++'] as const)
    const hi = kind === 'money' ? 150 : 60
    const a = randSigned(rng, hi, combo[0] === '-', kind), b = randSigned(rng, hi, combo[1] === '-', kind)
    const r = sCalc(a, op, b)!
    if (sEq(sAbs(a), sAbs(b)) || r.d.units === 0) continue
    if (combo === '++' && !isNeg(r) && !positiveOk) continue
    return { a, b, op }
  }
}

const decSymbolic: ItemTemplate = {
  id: `${DEC}.symbolic`, skillId: DEC, format: 'symbolic',
  make(rng, { choices }) {
    const kind: SKind = rng.next() < 0.5 ? 'money' : 'decimal'
    return opMade(rng, DEC, choices, () => ({ ...decOperands(rng, kind, true), kind }))
  },
  solve: solveOpPrompt,
}

const decSpot: ItemTemplate = {
  id: `${DEC}.spotMistake`, skillId: DEC, format: 'spotMistake',
  make(rng) {
    const kind: SKind = rng.next() < 0.5 ? 'money' : 'decimal'
    const { a, b, op } = decOperands(rng, kind)
    const { lines, bad } = op === '+' ? addLines(rng, a, b, kind) : subLines(rng, a, b, kind)
    return signedWorkedMade(DEC, spotPrompt(sExpr(a, op, b, kind)), lines, bad)
  },
  solve: firstBadAddSub,
}

// ---------- neg-mul-div ----------

const MD = 'neg-mul-div'

/** a × b (factors 2–12) or a ÷ b (divisor and quotient 2–12); at least one negative, every sign combination. */
function mulDivOperands(rng: Rng): { a: SDec; b: SDec; op: '×' | '÷' } {
  const op = rng.pick(['×', '÷'] as const)
  const combo = rng.pick(['-+', '+-', '--'] as const)
  const x = rng.int(2, 12), y = rng.int(2, 12)
  const [sa, sb] = [combo[0] === '-' ? -1 : 1, combo[1] === '-' ? -1 : 1]
  return op === '×' ? { a: sInt(sa * x), b: sInt(sb * y), op } : { a: sInt(sa * x * y), b: sInt(sb * y), op }
}

const mdSymbolic: ItemTemplate = {
  id: `${MD}.symbolic`, skillId: MD, format: 'symbolic',
  make(rng, { choices }) { return opMade(rng, MD, choices, () => mulDivOperands(rng), null) },
  solve: solveOpPrompt,
}

/** Line 2: the sizes (bad: a fact slip). Line 3: the sign rule (bad: the wrong sign). */
const mdSpot: ItemTemplate = {
  id: `${MD}.spotMistake`, skillId: MD, format: 'spotMistake',
  make(rng) {
    const { a, b, op } = mulDivOperands(rng)
    const bad = rng.int(2, 3)
    const x = sAbs(a), y = sAbs(b)
    const size = bad === 2 ? sAbs(factSlip(a, b, op)!.value) : sAbs(sCalc(a, op, b)!)
    const same = isNeg(a) === isNeg(b)
    const answerNeg = !same !== (bad === 3)
    const lines = [
      `1. Start: ${sExpr(a, op, b)}`,
      `2. ${op === '×' ? 'Multiply' : 'Divide'} the sizes: ${formatNumber(x.d.units)} ${op} ${formatNumber(y.d.units)} = ${formatNumber(size.d.units)}`,
      `3. ${same ? 'Same' : 'Different'} signs, so the answer is ${answerNeg ? 'negative' : 'positive'}: ${sExpr(a, op, b)} = ${sLabel(answerNeg ? sNeg(size) : size)}`,
    ]
    return signedWorkedMade(MD, spotPrompt(sExpr(a, op, b)), lines, bad)
  },
  solve: item => {
    const [start, l2, l3] = linesOf(item)
    const { a, op, b } = readExpr(start.body)
    const right = sCalc(a, op, b)!
    const e = readExpr(l2.body.split(' = ')[0])
    if (!sEq(e.a, sAbs(a)) || !sEq(e.b, sAbs(b)) || e.op !== op || !holds(l2.body)) return 'line2'
    const said = /so the answer is (negative|positive)$/.exec(l3.label)![1]
    if (!holds(l3.body) || !sEq(valueOf(l3.body.split(' = ')[0]), right) || (said === 'negative') !== isNeg(right)) return 'line3'
    throw new Error('no mistake found')
  },
}

/** The seven Negatives skills (non-word formats). */
export const NEGATIVE_TEMPLATES: ItemTemplate[] = [
  meaningVisual, meaningSymbolic, compareVisual, compareSymbolic, absVisual, absSymbolic,
  addSymbolic, addSpot, subSymbolic, subSpot, decSymbolic, decSpot, mdSymbolic, mdSpot,
]
