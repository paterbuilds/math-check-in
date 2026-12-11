import type { Rng } from '../rng'
import type { Choice, Item } from '../types'
import { speakMath } from '../speakMath'
import { choiceIdFor, formatNumber as fmt } from './distractors'
import type { Wrong } from './distractors'
import type { ChoiceCount, ItemTemplate } from './generator'
import {
  addFirstWrong, baseTimesExp, exprChoiceMade, halvedRoot, plusText, powerFirstWrong, powerText, powerZeros, speakPrompt, swappedPower,
  timesText, workedMade,
} from './exponentCommon'
import type { ExprWrong } from './exponentCommon'
import { applyAt, leftmostIndex, nextOpIndex, reduce, render } from './orderOfOps'
import type { Tok } from './orderOfOps'
import { evalExpr, firstFalseLine, typedMade } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

const MEANING = 'exp-meaning', EVAL = 'exp-evaluate', ROOT = 'sqrt', OOO = 'exp-order-of-ops'

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
/** The first power written in a text: "What is 7²?" -> { base: 7, exp: 2 }. */
function powerIn(text: string): { base: number; exp: number } {
  const m = /(\d[\d,]*)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(text)
  if (!m) throw new Error(`no power in "${text}"`)
  return { base: Number(m[1].replace(/,/g, '')), exp: Number([...m[2]].map(c => SUP.indexOf(c)).join('')) }
}
/** The number under the first root sign: "√2,500" -> 2500. */
const rootIn = (text: string): number => Number(/√([\d,]+)/.exec(text)![1].replace(/,/g, ''))

/** A typed whole-number item, read with speakMath. */
const typed = (skillId: string, format: Made['format'], prompt: string, value: number, extra: Partial<Made>, speak = speakPrompt(prompt)): Made =>
  typedMade(skillId, format, prompt, speak, value, extra)

/**
 * n choices over whole (or .5) numbers: the answer and n − 1 tagged wrongs. A value listed twice keeps its first tag, so
 * a choice's tag never depends on the seed. Distractors are numbers a student could reach (a swapped power of 6¹⁰, 60
 * million, is not offered). Only if too few remain, near misses tagged 'unknown' fill in, all on one side of the answer,
 * so the answer never sits in the middle of a run x − 1, x, x + 1 (a giveaway, R13).
 */
export function honestChoices(rng: Rng, value: number, wrongs: (Wrong | null)[], n: ChoiceCount): Choice[] {
  const ws: Wrong[] = []
  for (const w of wrongs) {
    if (w === null || w.value === value || w.value <= 0 || w.value > 1_000_000 || ws.some(o => o.value === w.value)) continue
    ws.push(w)
  }
  const picked = rng.shuffle(ws).slice(0, n - 1)
  const has = (v: number): boolean => v === value || picked.some(w => w.value === v)
  const side = has(value + 1) ? 1 : has(value - 1) ? -1 : rng.next() < 0.5 ? 1 : -1
  // A step of 1, then 10 before 2, so the fill does not make a run (14, 15, 16) either.
  const offsets = [1, 10, 2, 20, 3, 5].map(d => side * d).concat([-10, -2, -20, -3].map(d => side * d))
  for (const d of offsets) {
    if (picked.length >= n - 1) break
    const v = value + d
    if (v > 0 && Number.isInteger(v) && !has(v)) picked.push({ value: v, error: 'unknown' })
  }
  return rng.shuffle([{ id: choiceIdFor(value), label: fmt(value) }, ...picked.map(w => ({ id: choiceIdFor(w.value), label: fmt(w.value), error: w.error }))])
}

/** A multiple-choice item over numbers (honestChoices), read with speakMath. */
function numberChoices(base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Made>, rng: Rng, value: number, wrongs: (Wrong | null)[], n: ChoiceCount): Made {
  return { speak: speakPrompt(base.prompt), ...base, answer: { kind: 'choice', choiceId: choiceIdFor(value) }, choices: honestChoices(rng, value, wrongs, n) }
}

/** solve() answer: the id of the choice worth v, or v as typed text. */
function answerFor(item: Item, v: number): string {
  if (item.answer.kind !== 'choice') return String(v)
  const c = item.choices!.find(x => Number(x.label.replace(/,/g, '')) === v)
  if (!c) throw new Error(`no choice worth ${v} in ${item.id}`)
  return c.id
}

// ---------- exp-meaning ----------

/**
 * The wrong readings of b^e as expressions: b × e (not when b = e, where it would read "5 × 5"), repeated addition (worth
 * the same as b × e, so exprChoiceMade shows only one of the two), the swapped power written out (up to eight factors),
 * and, unless `conceptOnly`, one factor too many ('unknown').
 */
function meaningWrongs(b: number, e: number, conceptOnly = false): ExprWrong[] {
  return [
    ...(b !== e ? [{ label: `${b} × ${e}`, error: 'concept' as const }] : []),
    { label: plusText(b, e), error: 'concept' },
    ...(b <= (e === 2 ? 8 : 6) ? [{ label: timesText(e, b), error: 'concept' as const }] : []),
    ...(conceptOnly ? [] : [{ label: timesText(b, e + 1), error: 'unknown' as const }]),
  ]
}

const meaningVisual: ItemTemplate = {
  id: `${MEANING}.visual`, skillId: MEANING, format: 'visual',
  make(rng, { choices }) {
    const cube = rng.next() < 0.4
    const b = cube ? rng.int(2, 5) : rng.int(3, 9)
    const e = cube ? 3 : 2
    const pw = powerText(b, e)
    const prompt = cube ? `This cube of blocks shows ${pw}. Which means the same as ${pw}?` : `This square of tiles shows ${pw}. Which means the same as ${pw}?`
    return exprChoiceMade({ skillId: MEANING, format: 'visual', prompt, visual: cube ? { kind: 'tileSquare', side: b, cube: true } : { kind: 'tileSquare', side: b }, expOperands: { base: b, exp: e } },
      rng, timesText(b, e), meaningWrongs(b, e), choices)
  },
  solve: item => { const { base, exp } = powerIn(item.prompt); return item.choices!.find(c => c.label === timesText(base, exp))!.id },
}

/** b 2–9, e 2–5, b^e ≤ 10,000; never 2² (2 × 2 is both readings). */
function meaningPower(rng: Rng): { b: number; e: number } {
  for (;;) {
    const b = rng.int(2, 9), e = rng.int(2, 5)
    if ((b === 2 && e === 2) || b ** e > 10_000) continue
    return { b, e }
  }
}

const meaningSymbolic: ItemTemplate = {
  id: `${MEANING}.symbolic`, skillId: MEANING, format: 'symbolic',
  make(rng, { choices }) {
    const { b, e } = meaningPower(rng)
    const base = { skillId: MEANING, format: 'symbolic' as const, expOperands: { base: b, exp: e } }
    const pw = powerText(b, e)
    if (rng.next() < 0.6) return exprChoiceMade({ ...base, prompt: `Which means ${pw}?` }, rng, timesText(b, e), meaningWrongs(b, e), choices)
    // The other way round: a product of equal factors as a power. Wrongs: swapped, base × count, one factor off.
    const wrongs: ExprWrong[] = [
      { label: powerText(e, b), error: 'concept' },
      ...(b !== e ? [{ label: `${b} × ${e}`, error: 'concept' as const }] : []),
      // One factor off, on one side only, so the right exponent is not the middle of e − 1, e, e + 1.
      { label: powerText(b, e > 2 && rng.next() < 0.5 ? e - 1 : e + 1), error: 'unknown' },
      { label: plusText(b, e), error: 'concept' },
    ]
    return exprChoiceMade({ ...base, prompt: `Which is the same as ${timesText(b, e)}?` }, rng, pw, wrongs, choices)
  },
  solve: item => {
    const m = /^Which is the same as (.+)\?$/.exec(item.prompt)
    if (m) {
      const factors = m[1].split(' × ')
      return item.choices!.find(c => c.label === powerText(Number(factors[0]), factors.length))!.id
    }
    const { base, exp } = powerIn(item.prompt)
    return item.choices!.find(c => c.label === timesText(base, exp))!.id
  },
}

/** Three powers written out, one wrong (b × e, repeated addition or the swapped power). */
const meaningSpot: ItemTemplate = {
  id: `${MEANING}.spotMistake`, skillId: MEANING, format: 'spotMistake',
  make(rng) {
    for (;;) {
      const pairs: { b: number; e: number }[] = []
      while (pairs.length < 3) {
        const b = rng.int(2, 9), e = rng.int(2, 4)
        if (b ** e > 10_000 || pairs.some(p => p.b === b) || (b === 2 && e === 2)) continue
        pairs.push({ b, e })
      }
      const bad = rng.int(1, 3)
      const p = pairs[bad - 1]
      const wrong = rng.pick(meaningWrongs(p.b, p.e, true)).label
      const lines = pairs.map((q, k) => `${k + 1}. ${powerText(q.b, q.e)} = ${k === bad - 1 ? wrong : timesText(q.b, q.e)}`)
      // A wrong reading that happens to be worth the same (2⁴ written 4 × 4) is not a mistake: draw again.
      let found: string
      try { found = firstFalseLine(lines) } catch { continue }
      if (found !== `line${bad}`) continue
      return workedMade(MEANING, 'A coworker wrote out what three powers mean. Which line has a mistake?', lines, bad, { expOperands: { base: p.b, exp: p.e } })
    }
  },
  solve: item => firstFalseLine((item.visual as { lines: string[] }).lines),
}

// ---------- exp-evaluate ----------

/** Squares to 15², cubes to 5³ and 10³, powers of 2 to 2¹⁰, powers of 10 to 10⁶ (spec §7.2). */
function evalPower(rng: Rng): { b: number; e: number } {
  switch (rng.pick(['square', 'cube', 'two', 'ten'] as const)) {
    case 'square': return { b: rng.int(2, 15), e: 2 }
    case 'cube': return { b: rng.pick([2, 3, 4, 5, 10]), e: 3 }
    case 'two': return { b: 2, e: rng.int(4, 10) }
    case 'ten': return { b: 10, e: rng.int(2, 6) }
  }
}

/**
 * The tagged wrongs for b^e, first tag wins: base × exponent and swapped (concept), a zero off for powers of 10
 * (placeValue), b(b + 1) for a square in the times table (fact), and one factor too many or too few, one side only
 * ('unknown').
 */
const evalWrongs = (rng: Rng, b: number, e: number): (Wrong | null)[] => [
  baseTimesExp(b, e), swappedPower(b, e), ...(b === 10 ? powerZeros(e) : []),
  e === 2 && b <= 12 && b !== 10 ? { value: b * (b + 1), error: 'fact' } : null,
  { value: b ** (e > 2 && rng.next() < 0.5 ? e - 1 : e + 1), error: 'unknown' },
]

const evalSymbolic: ItemTemplate = {
  id: `${EVAL}.symbolic`, skillId: EVAL, format: 'symbolic',
  make(rng, { choices }) {
    const { b, e } = evalPower(rng)
    const base = { skillId: EVAL, format: 'symbolic' as const, prompt: `What is ${powerText(b, e)}?`, expOperands: { base: b, exp: e } }
    if (rng.next() < 0.5) return typed(EVAL, 'symbolic', base.prompt, b ** e, { expOperands: base.expOperands })
    return numberChoices(base, rng, b ** e, evalWrongs(rng, b, e), choices)
  },
  solve: item => { const { base, exp } = powerIn(item.prompt); return answerFor(item, base ** exp) },
}

/**
 * b^e multiplied out one factor at a time (cubes, 2⁴, 2⁵, 10⁴). Line 1 writes the factors out; each later line does one
 * multiplication. Bad line 1: written as repeated addition (then added out, so later lines hold); bad line k > 1: a
 * product slip (b more or less; a zero off for 10), carried on.
 */
const evalSpot: ItemTemplate = {
  id: `${EVAL}.spotMistake`, skillId: EVAL, format: 'spotMistake',
  make(rng) {
    for (;;) {
      const { b, e } = rng.pick([{ b: 2, e: 3 }, { b: 3, e: 3 }, { b: 4, e: 3 }, { b: 5, e: 3 }, { b: 10, e: 3 }, { b: 2, e: 4 }, { b: 2, e: 5 }, { b: 10, e: 4 }])
      const bad = rng.int(1, e)
      const op = bad === 1 ? ' + ' : ' × '
      const join = (vs: number[]): string => vs.map(fmt).join(op)
      let vs = Array.from({ length: e }, () => b)
      const lines = [`1. Write it out: ${powerText(b, e)} = ${join(vs)}`]
      for (let k = 2; k <= e; k++) {
        let v = bad === 1 ? vs[0] + vs[1] : vs[0] * vs[1]
        if (k === bad) v = b === 10 ? (rng.next() < 0.5 ? v * 10 : v / 10) : v + (rng.next() < 0.5 ? b : -b)
        const next = [v, ...vs.slice(2)]
        lines.push(`${k}. Next: ${join(vs)} = ${join(next)}`)
        vs = next
      }
      if (vs[0] <= 0 || firstFalseLine(lines) !== `line${bad}`) continue
      return workedMade(EVAL, `A coworker worked out ${powerText(b, e)} one step at a time. Which line has a mistake?`, lines, bad, { expOperands: { base: b, exp: e } })
    }
  },
  solve: item => firstFalseLine((item.visual as { lines: string[] }).lines),
}

// ---------- sqrt ----------

/**
 * Tagged wrongs for √n (n = k²), first tag wins: halved and the number itself, the root not taken (concept); for 10, 20,
 * 30, 50, 100 a zero too many or too few (placeValue; k × 10 only when it is not n ÷ 2 or n, as for √400 -> 200, which
 * is halved); one neighbouring root, one side only ('unknown').
 */
const rootWrongs = (rng: Rng, n: number, k: number): Wrong[] => [
  halvedRoot(n), { value: n, error: 'concept' },
  ...(k % 10 === 0 && k * 10 !== n / 2 && k * 10 !== n ? [{ value: k * 10, error: 'placeValue' as const }] : []),
  ...(k % 10 === 0 ? [{ value: k / 10, error: 'placeValue' as const }] : []),
  { value: k > 2 && rng.next() < 0.5 ? k - 1 : k + 1, error: 'unknown' },
]

/** Which two consecutive whole numbers √n lies between: "7 and 8" (id "b7_8"). */
const pairId = (x: number): string => `b${x}_${x + 1}`
const pairLabel = (x: number): string => `${x} and ${x + 1}`
const floorRoot = (n: number): number => { let k = 1; while ((k + 1) ** 2 <= n) k++; return k }

/**
 * "Which two whole numbers is √50 between?" The right pair sits at a random place in a run of three consecutive pairs
 * (so it is not always the middle one). For an odd number the halved pair (√51: 25 and 26, around 25.5) is the concept
 * wrong; an even number's half (25 for √50) would be a pair's end, so it gets none.
 */
function estimateMade(rng: Rng, n: ChoiceCount): Made {
  const k = rng.int(2, 14)
  const v = rng.int(k * k + 1, (k + 1) ** 2 - 1)
  const start = rng.int(Math.max(1, k - 2), k)
  const h = Math.floor((v - 1) / 2)
  const halved = v % 2 === 1 && h !== k ? [{ x: h, error: 'concept' as const }] : []
  // The halved pair keeps its tag when it falls inside the run.
  const window = [start, start + 1, start + 2].filter(x => x !== k && !halved.some(w => w.x === x)).map(x => ({ x, error: 'unknown' as const }))
  const wrongs = [...halved, ...window]
  const picked = rng.shuffle(wrongs).slice(0, n - 1)
  const prompt = `Which two whole numbers is √${v} between?`
  return {
    skillId: ROOT, format: 'symbolic', prompt, speak: speakPrompt(prompt), expOperands: { base: k, exp: 2 },
    answer: { kind: 'choice', choiceId: pairId(k) },
    choices: rng.shuffle([{ id: pairId(k), label: pairLabel(k) }, ...picked.map(w => ({ id: pairId(w.x), label: pairLabel(w.x), error: w.error }))]),
  }
}

const rootSymbolic: ItemTemplate = {
  id: `${ROOT}.symbolic`, skillId: ROOT, format: 'symbolic',
  make(rng, { choices }) {
    if (rng.next() < 0.35) return estimateMade(rng, choices)
    const k = rng.next() < 0.2 ? rng.pick([20, 30, 50, 100]) : rng.int(2, 15)
    const n = k * k
    const base = { skillId: ROOT, format: 'symbolic' as const, prompt: `What is √${fmt(n)}?`, expOperands: { base: k, exp: 2 } }
    if (rng.next() < 0.5) return typed(ROOT, 'symbolic', base.prompt, k, { expOperands: base.expOperands })
    return numberChoices(base, rng, k, rootWrongs(rng, n, k), choices)
  },
  solve: item => {
    const n = rootIn(item.prompt)
    const k = floorRoot(n)
    if (/between/.test(item.prompt)) return pairId(k)
    return answerFor(item, k)
  },
}

/** A square of k × k tiles (k 3–10): the root is the side. */
const rootVisual: ItemTemplate = {
  id: `${ROOT}.visual`, skillId: ROOT, format: 'visual',
  make(rng, { choices }) {
    const k = rng.int(3, 10)
    const n = k * k
    const base = {
      skillId: ROOT, format: 'visual' as const, prompt: `This square is made of ${n} tiles. What is √${n}?`,
      visual: { kind: 'tileSquare' as const, side: k }, expOperands: { base: k, exp: 2 },
    }
    if (rng.next() < 0.5) return typed(ROOT, 'visual', base.prompt, k, { visual: base.visual, expOperands: base.expOperands })
    return numberChoices(base, rng, k, rootWrongs(rng, n, k), choices)
  },
  solve: item => answerFor(item, floorRoot(rootIn(item.prompt))),
}

// ---------- exp-order-of-ops ----------

const r = (rng: Rng, lo: number, hi: number): number => rng.int(lo, hi)

/** Expressions with at least one power; a draw may be invalid (a step below zero or not whole), which callers retry. */
const SHORT: ((rng: Rng) => Tok[])[] = [
  rng => [r(rng, 2, 20), '+', r(rng, 2, 9), '^', 2],
  rng => [r(rng, 2, 20), '+', r(rng, 2, 5), '^', 3],
  rng => ['(', r(rng, 2, 9), '+', r(rng, 2, 9), ')', '^', 2],
  rng => { const b = r(rng, 1, 6); return ['(', b + r(rng, 2, 12), '-', b, ')', '^', 2] },
  rng => [r(rng, 2, 9), '×', r(rng, 2, 9), '^', 2],
  rng => [r(rng, 4, 12), '^', 2, '-', r(rng, 1, 15)],
  rng => [r(rng, 2, 9), '^', 2, '+', r(rng, 2, 9), '^', 2],
  rng => [r(rng, 2, 20), '+', r(rng, 2, 5), '×', r(rng, 2, 6), '^', 2],
  rng => [r(rng, 2, 4), '×', '(', r(rng, 1, 5), '+', r(rng, 1, 5), ')', '^', 2],
  rng => { const c = r(rng, 2, 6); return [c * r(rng, 1, 2), '^', 2, '÷', c] },
  rng => [2, '^', r(rng, 3, 6), '+', r(rng, 2, 30)],
  rng => [10, '^', 2, '-', r(rng, 2, 9), '×', r(rng, 2, 9)],
]

/** Three or four steps each, for worked solutions. */
const LONG: ((rng: Rng) => Tok[])[] = [
  rng => [r(rng, 2, 20), '+', r(rng, 2, 6), '^', 2, '×', r(rng, 2, 5)],
  rng => ['(', r(rng, 2, 8), '+', r(rng, 2, 8), ')', '^', 2, '-', r(rng, 2, 30)],
  rng => [r(rng, 5, 12), '^', 2, '-', r(rng, 2, 9), '×', r(rng, 2, 6)],
  rng => [r(rng, 2, 6), '×', r(rng, 2, 7), '^', 2, '+', r(rng, 2, 30)],
  rng => [r(rng, 2, 9), '^', 2, '+', r(rng, 2, 9), '^', 2, '-', r(rng, 2, 20)],
  rng => { const c = r(rng, 1, 6); return [r(rng, 2, 30), '+', '(', c + r(rng, 2, 7), '-', c, ')', '^', 2] },
]

/** The first power in the tokens: its base (a bracket's value for "(2 + 3)²") and exponent. */
function firstPower(t: Tok[]): { base: number; exp: number } {
  const i = t.indexOf('^')
  const exp = t[i + 1] as number
  if (t[i - 1] !== ')') return { base: t[i - 1] as number, exp }
  return { base: reduce(t.slice(t.lastIndexOf('(', i) + 1, i - 1))!, exp }
}

/** The value worked strictly left to right, ignoring which operation comes first (brackets still first). */
function leftToRight(t: Tok[]): number | null {
  try {
    let cur = t
    while (cur.length > 1) { const i = leftmostIndex(cur); cur = applyAt(cur, i < 0 ? nextOpIndex(cur) : i) }
    return cur[0] as number
  } catch { return null }
}

/** The value with every power b^e worked as b × e. */
const powersAsTimes = (t: Tok[]): number | null => reduce(t.map(x => (x === '^' ? '×' : x)))

/**
 * Tagged wrongs (concept), first tag wins: the operation done before the power, the power taken of each bracketed number
 * first, every power worked as base × exponent, and the whole expression worked left to right.
 */
function oooWrongs(t: Tok[]): (Wrong | null)[] {
  const out: (Wrong | null)[] = []
  // "a op b^e" anywhere: (a op b)^e.
  for (let i = 3; i + 1 < t.length; i++) {
    if (t[i] !== '^' || typeof t[i - 1] !== 'number' || typeof t[i - 3] !== 'number' || t[i - 4] === '^') continue
    const op = t[i - 2]
    if (op !== '+' && op !== '-' && op !== '×') continue
    const w = addFirstWrong(t[i - 3] as number, op, t[i - 1] as number, t[i + 1] as number)
    if (w) out.push(firstStepWrong(t, i - 3, i + 1, w))
  }
  // "(a op b)^e": a^e op b^e.
  for (let i = 0; i + 6 < t.length; i++) {
    if (t[i] !== '(' || t[i + 4] !== ')' || t[i + 5] !== '^') continue
    const op = t[i + 2]
    if (op !== '+' && op !== '-') continue
    const w = powerFirstWrong(t[i + 1] as number, op, t[i + 3] as number, t[i + 6] as number)
    if (w) out.push(firstStepWrong(t, i, i + 6, w))
  }
  for (const v of [powersAsTimes(t), leftToRight(t)]) if (v !== null) out.push({ value: v, error: 'concept' })
  return out
}

/** The whole expression's value when tokens lo..hi (inclusive) are worked to the wrong value w. */
function firstStepWrong(t: Tok[], lo: number, hi: number, w: Wrong): Wrong | null {
  const v = reduce([...t.slice(0, lo), w.value, ...t.slice(hi + 1)])
  return v === null ? null : { value: v, error: w.error }
}

function oooSymbolic(rng: Rng, n: ChoiceCount): Made {
  for (;;) {
    const toks = rng.pick(SHORT)(rng)
    const answer = reduce(toks)
    if (answer === null || answer > 999) continue
    const text = render(toks)
    const prompt = `${text} = ?`
    const extra = { expOperands: firstPower(toks) }
    const speak = `What is ${speakMath(text)}?`
    if (rng.next() < 0.5) return typed(OOO, 'symbolic', prompt, answer, extra, speak)
    return numberChoices({ skillId: OOO, format: 'symbolic', prompt, speak, ...extra }, rng, answer, oooWrongs(toks), n)
  }
}

/**
 * Worked steps for a LONG expression, one operation a line. Bad line: the wrong order (the leftmost operation, e.g. the
 * + before the power), a power worked as base × exponent, or a slip of 1 or 10. Only the spoiled line is false.
 */
function oooSpot(rng: Rng): Made {
  for (let tries = 0; tries < 5000; tries++) {
    const start = rng.pick(LONG)(rng)
    const count = start.filter(x => x === '+' || x === '-' || x === '×' || x === '÷' || x === '^').length
    const badLine = rng.int(0, count - 1)
    const kind = rng.pick(['order', 'times', 'slip'] as const)
    const lines: string[] = []
    let cur = start
    try {
      for (let k = 0; k < count; k++) {
        const right = nextOpIndex(cur)
        let next: Tok[]
        if (k !== badLine) next = applyAt(cur, right)
        else if (kind === 'order') {
          const wrong = leftmostIndex(cur)
          if (wrong < 0 || wrong === right) throw new Error('no order trap')
          next = applyAt(cur, wrong)
        } else if (kind === 'times') {
          if (cur[right] !== '^') throw new Error('not a power')
          const b = cur[right - 1] as number, e = cur[right + 1] as number
          next = applyAt(cur, right, b * e - b ** e)
        } else next = applyAt(cur, right, rng.pick([1, -1, 10, -10]))
        lines.push(`${k + 1}. ${render(cur)} = ${render(next)}`)
        cur = next
      }
    } catch { continue }
    if (cur.length !== 1) continue
    let found: string
    try { found = firstFalseLine(lines) } catch { continue }
    if (found !== `line${badLine + 1}`) continue
    return workedMade(OOO, `A coworker simplified ${render(start)}. Each line is one step. Which line has a mistake?`, lines, badLine + 1, { expOperands: firstPower(start) })
  }
  throw new Error('could not build a worked solution with powers')
}

const oooTemplates: ItemTemplate[] = [
  {
    id: `${OOO}.symbolic`, skillId: OOO, format: 'symbolic',
    make: (rng, { choices }) => oooSymbolic(rng, choices),
    solve: item => answerFor(item, evalExpr(item.prompt.replace(/ = \?$/, ''))),
  },
  {
    id: `${OOO}.spotMistake`, skillId: OOO, format: 'spotMistake',
    make: rng => oooSpot(rng),
    solve: item => firstFalseLine((item.visual as { lines: string[] }).lines),
  },
]

/** exp-meaning, exp-evaluate, sqrt and exp-order-of-ops (non-word formats). sci-notation: sciNotation.ts. */
export const EXPONENT_TEMPLATES: ItemTemplate[] = [
  meaningVisual, meaningSymbolic, meaningSpot, evalSymbolic, evalSpot, rootVisual, rootSymbolic, ...oooTemplates,
]
