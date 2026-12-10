import type { Rng } from '../rng'
import type { Dec, Item, Op } from '../types'
import { dec, decAdd, decCmp, decDiv, decEq, decLabel, decMul, decNorm, decShift, decSub } from '../decimals'
import { factSlip, formatNumber } from './distractors'
import type { ChoiceCount, ItemTemplate } from './generator'
import {
  columnSlip, decAnswerFor, decChoiceMade, decShown, decTypedMade, decimalsIn, ignorePoint, misalignedDiff, misalignedSum,
  placesWrong, randDec, shiftWrong, withPlaces, workedMade,
} from './decimalCommon'
import type { DecWrong } from './decimalCommon'
import { SYMBOL } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

const SIGN: Record<string, Op> = { '+': '+', '−': '-', '×': '×', '÷': '÷' }
const real = (ws: (DecWrong | null)[]): DecWrong[] => ws.filter((w): w is DecWrong => w !== null)
const places = (n: number): string => `${n} place${n === 1 ? '' : 's'}`
/** Whole-number part of a decimal. */
const wholeOf = (x: Dec): number => Math.floor(x.units / 10 ** x.places)

const startText = (a: Dec, op: Op, b: Dec): string => `${decLabel(a)} ${SYMBOL[op]} ${decLabel(b)}`
const spotPrompt = (start: string): string => `A coworker worked out ${start} one step at a time. Which line has a mistake?`

/** "What is a op b?": half typed, half multiple choice; decOperands always set. */
function opMade(rng: Rng, skillId: string, a: Dec, op: Op, b: Dec, value: Dec, wrongs: DecWrong[], n: ChoiceCount): Made {
  const base = { skillId, format: 'symbolic' as const, prompt: `What is ${startText(a, op, b)}?`, decOperands: { a: decNorm(a), b: decNorm(b), op } }
  return rng.next() < 0.5 ? decTypedMade(base, value) : decChoiceMade(base, rng, value, wrongs, n)
}

// ---------- independent arithmetic for solve() ----------

/** a op b, or null for a quotient that does not end within 6 places. */
function calc(a: Dec, op: Op, b: Dec): Dec | null {
  switch (op) {
    case '+': return decAdd(a, b)
    case '-': return decSub(a, b)
    case '×': return decMul(a, b)
    case '÷': return decDiv(a, b, 6)
  }
}

const EXPR = /([\d,]+(?:\.\d+)?) ([+−×÷]) ([\d,]+(?:\.\d+)?)/

/** "x op y" read from a text. */
function readExpr(text: string): { a: Dec; op: Op; b: Dec } {
  const m = EXPR.exec(text)
  if (!m) throw new Error(`cannot read "${text}"`)
  return { a: decimalsIn(m[1])[0], op: SIGN[m[2]], b: decimalsIn(m[3])[0] }
}

/** Is "x op y = z" true? A quotient is checked by multiplying back (z × y = x). */
function holds(lhs: string, rhs: string): boolean {
  const { a, op, b } = readExpr(lhs)
  const z = decimalsIn(rhs)[0]
  if (op === '÷') return decEq(decMul(z, b), a)
  if (op === '-' && decCmp(a, b) < 0) return false
  return decEq(calc(a, op, b)!, z)
}

const solveOpPrompt = (item: Item): string => {
  const { a, op, b } = readExpr(item.prompt)
  return decAnswerFor(item, calc(a, op, b)!)
}

const LINE = /^(\d+)\. ([^:]+): (.+)$/
const linesOf = (item: Item): { n: string; label: string; body: string }[] => {
  if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
  return item.visual.lines.map(l => { const m = LINE.exec(l)!; return { n: m[1], label: m[2], body: m[3] } })
}

// ---------- dec-add-sub ----------

const ADD_SUB = 'dec-add-sub'

/** Different lengths (12.4 + 3.75), the same length, whole − decimal (5 − 1.25), or decimal − decimal. */
function addSubOperands(rng: Rng): { a: Dec; b: Dec; op: '+' | '-' } {
  const kind = rng.pick(['diffLen', 'diffLen', 'sameLen', 'wholeMinus', 'wholeMinus', 'subDec'] as const)
  switch (kind) {
    case 'diffLen': {
      const pa = rng.int(1, 2), pb = pa === 1 ? 2 : rng.pick([1, 3])
      const a = randDec(rng, 0, 60, pa), b = randDec(rng, 0, 60, pb)
      return rng.next() < 0.5 ? { a, b, op: '+' } : { a: b, b: a, op: '+' }
    }
    case 'sameLen': {
      const p = rng.int(1, 2)
      return { a: randDec(rng, 0, 60, p), b: randDec(rng, 0, 60, p), op: '+' }
    }
    case 'wholeMinus': {
      const a = dec(rng.int(2, 40), 0)
      return { a, b: randDec(rng, 0, a.units - 1, rng.int(1, 2)), op: '-' }
    }
    case 'subDec': {
      for (;;) {
        const x = randDec(rng, 1, 60, rng.int(1, 2)), y = randDec(rng, 0, 60, rng.int(1, 2))
        const c = decCmp(x, y)
        if (c !== 0) return c > 0 ? { a: x, b: y, op: '-' } : { a: y, b: x, op: '-' }
      }
    }
  }
}

function addSubWrongs(a: Dec, b: Dec, op: '+' | '-'): DecWrong[] {
  if (op === '+') {
    return real([misalignedSum(a, b), columnSlip(a, b, '+'), ignorePoint(a, b, '+'),
      { value: decCmp(a, b) >= 0 ? decSub(a, b) : decSub(b, a), error: 'concept' }])
  }
  return real([misalignedDiff(a, b), columnSlip(a, b, '-'), ignorePoint(a, b, '-'), { value: decAdd(a, b), error: 'concept' }])
}

const addSubSymbolic: ItemTemplate = {
  id: `${ADD_SUB}.symbolic`, skillId: ADD_SUB, format: 'symbolic',
  make(rng, { choices }) {
    const { a, b, op } = addSubOperands(rng)
    return opMade(rng, ADD_SUB, a, op, b, calc(a, op, b)!, addSubWrongs(a, b, op), choices)
  },
  solve: solveOpPrompt,
}

/** The shorter operand padded on the wrong side of its digits: 12.4 written with 2 places as 12.04. */
const misPadded = (x: Dec, p: number): Dec => dec(wholeOf(x) * 10 ** p + (x.units % 10 ** x.places), p)

/** 12.4 + 3.75 worked as whole parts, then decimal parts, then the total. Bad line: 2–5. */
function addSpot(rng: Rng): Made {
  const pa = rng.int(1, 2)
  let a = randDec(rng, 1, 40, pa), b = randDec(rng, 1, 40, pa === 1 ? 2 : 1)
  if (rng.next() < 0.5) [a, b] = [b, a]
  const bad = rng.int(2, 5)
  const A = bad === 2 && a.places === 1 ? misPadded(a, 2) : withPlaces(a, 2)
  const B = bad === 2 && b.places === 1 ? misPadded(b, 2) : withPlaces(b, 2)
  const wa = wholeOf(A), wb = wholeOf(B)
  const fa = A.units % 100, fb = B.units % 100
  const ws = wa + wb + (bad === 3 ? 1 : 0)
  let fs = fa + fb
  if (bad === 4) fs = fs >= 100 ? fs - 100 : fs + 10 // carry dropped, or a slip in the tenths
  const total = bad === 5 ? (fs >= 100 ? dec(ws * 100 + fs - 100, 2) : dec((ws + 1) * 100 + fs, 2)) : dec(ws * 100 + fs, 2)
  const cents = (u: number): string => decShown(dec(u, 2))
  const lines = [
    `1. Start: ${startText(a, '+', b)}`,
    `2. Same number of decimal places: ${decShown(A)} + ${decShown(B)}`,
    `3. Add the whole numbers: ${wa} + ${wb} = ${ws}`,
    `4. Add the decimal parts: ${cents(fa)} + ${cents(fb)} = ${cents(fs)}`,
    `5. Total: ${ws} + ${cents(fs)} = ${decShown(total)}`,
  ]
  return workedMade(ADD_SUB, spotPrompt(startText(a, '+', b)), lines, bad)
}

/** 5 − 1.25 worked as: same places (when the lengths differ), take away the whole number, then the decimal part. */
function subSpot(rng: Rng): Made {
  const b = randDec(rng, 1, 20, rng.int(1, 2))
  const wb = wholeOf(b)
  const a = rng.next() < 0.5 ? dec(rng.int(wb + 2, 40), 0) : randDec(rng, wb + 1, 40, rng.int(1, 2))
  const p = Math.max(a.places, b.places)
  const restate = a.places !== b.places
  // Line 2 can only go wrong when a decimal operand is shorter than the other.
  const canPad = restate && Math.min(a.places, b.places) > 0
  const kinds = [...(canPad ? ['pad'] : []), 'whole', 'part'] as const
  const kind = rng.pick([...kinds])
  const A = kind === 'pad' && a.places < p ? misPadded(a, p) : withPlaces(a, p)
  const B = kind === 'pad' && b.places < p ? misPadded(b, p) : withPlaces(b, p)
  const fb = dec(B.units % 10 ** p, p)
  const m = decAdd(decSub(A, dec(wholeOf(B), 0)), dec(kind === 'whole' ? 1 : 0, 0))
  let r = decSub(m, fb)
  if (kind === 'part') { const slip = columnSlip(m, fb, '-').value; r = decEq(slip, r) ? decAdd(r, dec(1, 1)) : slip }
  const steps = [
    ...(restate ? [`Same number of decimal places: ${decShown(A)} − ${decShown(B)}`] : []),
    `Take away the whole number: ${decShown(A)} − ${wholeOf(B)} = ${decShown(withPlaces(m, p))}`,
    `Take away the decimal part: ${decShown(withPlaces(m, p))} − ${decShown(fb)} = ${decShown(withPlaces(r, p))}`,
  ]
  const lines = [`1. Start: ${startText(a, '-', b)}`, ...steps.map((s, i) => `${i + 2}. ${s}`)]
  const bad = (restate ? 1 : 0) + (kind === 'pad' ? 1 : kind === 'whole' ? 2 : 3)
  return workedMade(ADD_SUB, spotPrompt(startText(a, '-', b)), lines, bad)
}

/** A restatement line keeps the value of line 1; an "x op y = z" line must be true. */
function firstBadAddSub(item: Item): string {
  const [start, ...rest] = linesOf(item)
  const s = readExpr(start.body)
  const v0 = calc(s.a, s.op, s.b)!
  for (const l of rest) {
    const eq = / = /.test(l.body)
    if (eq) { const [lhs, rhs] = l.body.split(' = '); if (!holds(lhs, rhs)) return `line${l.n}` }
    else { const e = readExpr(l.body); if (!decEq(calc(e.a, e.op, e.b)!, v0)) return `line${l.n}` }
  }
  throw new Error('no mistake found')
}

const addSubSpot: ItemTemplate = {
  id: `${ADD_SUB}.spotMistake`, skillId: ADD_SUB, format: 'spotMistake',
  make: rng => (rng.next() < 0.5 ? addSpot(rng) : subSpot(rng)),
  solve: firstBadAddSub,
}

// ---------- dec-multiply ----------

const MUL = 'dec-multiply'
const POWERS = [10, 100, 1000]

const mulSymbolic: ItemTemplate = {
  id: `${MUL}.symbolic`, skillId: MUL, format: 'symbolic',
  make(rng, { choices }) {
    const kind = rng.pick(['byWhole', 'byDecimal', 'byPower'] as const)
    if (kind === 'byPower') {
      const a = randDec(rng, 0, 99, rng.int(1, 3)), k = rng.int(1, 3), b = dec(POWERS[k - 1], 0)
      const v = decShift(a, k)
      // The number left as it was is the whole-number habit of "adding a zero" (4.35 × 10 -> 4.350); other wrong
      // powers of ten are place value; dividing instead is the wrong operation.
      const wrongs: DecWrong[] = [{ value: a, error: 'wholeNumberThinking' }, shiftWrong(v, 1), { value: decShift(a, -k), error: 'concept' }]
      if (k > 1) wrongs.push(shiftWrong(v, -1))
      return opMade(rng, MUL, a, '×', b, v, wrongs, choices)
    }
    const a = kind === 'byWhole' ? randDec(rng, 0, 20, rng.int(1, 2)) : randDec(rng, 0, 9, 1)
    const b = kind === 'byWhole' ? dec(rng.int(2, 9), 0) : randDec(rng, 0, rng.next() < 0.5 ? 0 : 3, rng.int(1, 2))
    const v = decMul(a, b)
    const wrongs = real([placesWrong(a, b), shiftWrong(v, 1), shiftWrong(v, -1), ignorePoint(a, b, '×'),
      { value: decAdd(a, b), error: 'concept' }])
    return opMade(rng, MUL, a, '×', b, v, wrongs, choices)
  },
  solve: solveOpPrompt,
}

/** 2.35 × 4: multiply without the points, count the places, place the point. Bad line: 2–4. */
const mulSpot: ItemTemplate = {
  id: `${MUL}.spotMistake`, skillId: MUL, format: 'spotMistake',
  make(rng) {
    const byWhole = rng.next() < 0.5
    const a = byWhole ? randDec(rng, 1, 20, rng.int(1, 2)) : randDec(rng, 0, 9, 1)
    const b = byWhole ? dec(rng.int(2, 9), 0) : randDec(rng, 0, rng.next() < 0.5 ? 0 : 3, rng.int(1, 2))
    const bad = rng.int(2, 4)
    const P = bad === 2 ? factSlip(a.units, b.units, '×') : a.units * b.units
    const pa = a.places + (bad === 3 ? 1 : 0)
    const r = pa + b.places
    const shown = bad === 4 ? (r >= 2 && rng.next() < 0.5 ? r - 1 : r + 1) : r
    const lines = [
      `1. Start: ${startText(a, '×', b)}`,
      `2. Multiply without the points: ${formatNumber(a.units)} × ${formatNumber(b.units)} = ${formatNumber(P)}`,
      `3. Count the decimal places: ${pa} + ${b.places} = ${r}`,
      `4. Put the point ${places(shown)} from the right: ${decShown(dec(P, shown))}`,
    ]
    return workedMade(MUL, spotPrompt(startText(a, '×', b)), lines, bad)
  },
  solve: item => {
    const l = linesOf(item)
    const [aText, bText] = l[0].body.split(' × ')
    const [a, b] = [decimalsIn(aText)[0], decimalsIn(bText)[0]]
    const [x, y, P] = decimalsIn(l[1].body).map(d => d.units)
    if (x !== a.units || y !== b.units || P !== x * y) return 'line2'
    const [p, q, r] = decimalsIn(l[2].body).map(d => d.units)
    if (p !== a.places || q !== b.places || r !== p + q) return 'line3'
    const m = /^Put the point (\d+) places? from the right$/.exec(l[3].label)!
    const X = decimalsIn(l[3].body)[0]
    if (Number(m[1]) !== r || X.places !== r || X.units !== P) return 'line4'
    throw new Error('no mistake found')
  },
}

// ---------- dec-divide ----------

const DIV = 'dec-divide'

/** Decimal ÷ whole, ÷ a decimal, or ÷ 10/100/1000; built from the quotient so it ends within 3 places. */
function divOperands(rng: Rng): { a: Dec; b: Dec; q: Dec; power: number } {
  const kind = rng.pick(['byWhole', 'byDecimal', 'byPower'] as const)
  if (kind === 'byPower') {
    const k = rng.int(1, 3), pa = rng.int(0, 3 - k)
    const a = pa === 0 ? dec(rng.int(2, 9999), 0) : randDec(rng, 1, 999, pa)
    return { a, b: dec(POWERS[k - 1], 0), q: decShift(a, -k), power: k }
  }
  const b = kind === 'byWhole' ? dec(rng.int(2, 9), 0) : randDec(rng, 0, 2, 1)
  const q = kind === 'byWhole' ? randDec(rng, 0, 20, rng.int(1, 2)) : rng.next() < 0.6 ? dec(rng.int(2, 30), 0) : randDec(rng, 0, 9, 1)
  return { a: decMul(q, b), b, q, power: 0 }
}

const divSymbolic: ItemTemplate = {
  id: `${DIV}.symbolic`, skillId: DIV, format: 'symbolic',
  make(rng, { choices }) {
    const { a, b, q, power } = divOperands(rng)
    const wrongs = real([shiftWrong(q, 1), shiftWrong(q, -1),
      power > 0 ? { value: decShift(a, power), error: 'concept' } : { value: decMul(a, b), error: 'concept' },
      power > 0 ? null : ignorePoint(a, b, '÷')])
    return opMade(rng, DIV, a, '÷', b, q, wrongs, choices)
  },
  solve: solveOpPrompt,
}

/** 4.8 ÷ 0.4: move both points, then divide. 7.5 ÷ 3: divide without the point, then place it. Bad line: 2 or 3. */
const divSpot: ItemTemplate = {
  id: `${DIV}.spotMistake`, skillId: DIV, format: 'spotMistake',
  make(rng) {
    const bad = rng.int(2, 3)
    if (rng.next() < 0.5) {
      const b = randDec(rng, 0, rng.next() < 0.5 ? 0 : 2, rng.int(1, 2)), k = b.places
      const a = decMul(dec(rng.int(2, 30), 0), b)
      const X = bad === 2 ? a : decShift(a, k), Y = decShift(b, k)
      const Z = decAdd(decDiv(X, Y, 6)!, dec(bad === 3 ? 1 : 0, 0))
      const lines = [
        `1. Start: ${startText(a, '÷', b)}`,
        `2. Move both points ${places(k)} right: ${decLabel(X)} ÷ ${decLabel(Y)}`,
        `3. Divide: ${decLabel(X)} ÷ ${decLabel(Y)} = ${decLabel(Z)}`,
      ]
      return workedMade(DIV, spotPrompt(startText(a, '÷', b)), lines, bad)
    }
    const b = dec(rng.int(2, 9), 0)
    let q = randDec(rng, 0, 20, rng.int(1, 2))
    while ((q.units * b.units) % 10 === 0) q = randDec(rng, 0, 20, rng.int(1, 2)) // a keeps q's places
    const a = dec(q.units * b.units, q.places)
    const Q = q.units + (bad === 2 ? 1 : 0)
    const p = a.places + (bad === 3 ? 1 : 0)
    const lines = [
      `1. Start: ${startText(a, '÷', b)}`,
      `2. Divide without the point: ${formatNumber(a.units)} ÷ ${b.units} = ${formatNumber(Q)}`,
      `3. Put the point ${places(p)} from the right, as in ${decLabel(a)}: ${decShown(dec(Q, p))}`,
    ]
    return workedMade(DIV, spotPrompt(startText(a, '÷', b)), lines, bad)
  },
  solve: item => {
    const [start, ...rest] = linesOf(item)
    const { a, b } = readExpr(start.body)
    let Q = 0
    for (const l of rest) {
      const bad = `line${l.n}`
      let m = /^Move both points \d+ places? right$/.exec(l.label)
      if (m) { const e = readExpr(l.body); if (!decEq(decMul(e.a, b), decMul(e.b, a))) return bad; continue }
      if (l.label === 'Divide') { const [lhs, rhs] = l.body.split(' = '); if (!holds(lhs, rhs)) return bad; continue }
      if (l.label === 'Divide without the point') {
        const [lhs, rhs] = l.body.split(' = ')
        if (readExpr(lhs).a.units !== a.units || !holds(lhs, rhs)) return bad
        Q = decimalsIn(rhs)[0].units
        continue
      }
      m = /^Put the point (\d+) places? from the right, as in .+$/.exec(l.label)
      if (m) { const X = decimalsIn(l.body)[0]; const n = Number(m[1]); if (n !== a.places || X.places !== n || X.units !== Q) return bad; continue }
      throw new Error(`unknown line: ${l.label}`)
    }
    throw new Error('no mistake found')
  },
}

/** dec-add-sub, dec-multiply and dec-divide (non-word formats). */
export const DECIMAL_OP_TEMPLATES: ItemTemplate[] = [addSubSymbolic, addSubSpot, mulSymbolic, mulSpot, divSymbolic, divSpot]
