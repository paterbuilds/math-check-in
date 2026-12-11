import type { Rng } from '../rng'
import type { Choice, Dec, ErrorType, Frac, Item, PctAppKind, RatioPctOperands } from '../types'
import { parseDecimal } from '../answers'
import { gcd } from '../math'
import { dec, decAdd, decCmp, decDiv, decEq, decLabel, decMul, decNorm, decShift, decSub, decToFrac, fracToDec } from '../decimals'
import { fracValueEq } from '../fractions'
import { speakMath } from '../speakMath'
import type { ChoiceCount, ItemTemplate } from './generator'
import { decChoiceMade, decShown, decTypedMade, decimalsIn, placesOf, workedMade } from './decimalCommon'
import type { DecWrong } from './decimalCommon'
import { centsOf, moneyLabel } from './decimalBasics'
import { formatNumber } from './distractors'
import { choiceWithValue, coprimeNum, fracChoiceMade } from './fractionCommon'
import type { FracWrong } from './fractionCommon'
import { keep, partWholeWrongs, proportionWrongs, rateWrongs } from './ratios'
import type { Made } from './wholeOpsCommon'

/**
 * Non-word templates for the six percent skills (Stage 3 design §7.2). A percent answer is the percent number
 * ({ kind: 'decimal', percent: true }, at most 2 places); dollars are money (whole cents, always written $d.cc so they
 * are read as dollars and cents); percent -> fraction is a fraction answer graded by value. All arithmetic is exact
 * (decimals.ts); numbers are picked so every answer ends, never rounded. Each solve() re-reads the numbers from the item.
 */

// ---------- tagged percent distractors (spec §10) ----------

/** The percent read as the amount: 15% of 60 -> 15 (concept). */
export const percentAsAmount = (p: Dec): DecWrong => ({ value: p, error: 'concept' })

/** The percent added to the whole: 15% of 60 -> 60 + 15 = 75 (concept). */
export const addedPercent = (whole: Dec, p: Dec): DecWrong => ({ value: decAdd(whole, p), error: 'concept' })

/** The point moved one place too few or too many: 25% -> 2.5 or 0.025 for 0.25 (placeValue). */
export const pointMoved = (right: Dec): DecWrong[] =>
  [{ value: decShift(right, 1), error: 'placeValue' }, { value: decShift(right, -1), error: 'placeValue' }]

/** Percent change worked on the new value: $40 -> $50 as 10 ÷ 50 = 20% (concept). Null when it does not end in 2 places. */
export function wrongBase(from: Dec, to: Dec): DecWrong | null {
  const change = decCmp(to, from) >= 0 ? decSub(to, from) : decSub(from, to)
  if (decNorm(to).units === 0) return null
  const v = decDiv(decShift(change, 2), to, 2)
  return v && v.units > 0 ? { value: v, error: 'concept' } : null
}

/** "What percent of 48 is 12" worked as 48 ÷ 12 = 400% (concept). Null when it does not end in 2 places. */
export function partWholeSwapped(part: Dec, whole: Dec): DecWrong | null {
  if (decNorm(part).units === 0) return null
  const v = decDiv(decShift(whole, 2), part, 2)
  return v ? { value: v, error: 'concept' } : null
}

// ---------- shared ----------

const W = (n: number): Dec => dec(n, 0)
const $c = (cents: number): Dec => dec(cents, 2)
/** p% of x, exactly. */
export const pctOf = (p: Dec, x: Dec): Dec => decShift(decMul(p, x), -2)
/** "12.5%", "1,250%". */
export const pctLabel = (x: Dec): string => `${decLabel(x)}%`

export type Base = Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'speak' | 'visual' | 'ratioPctOperands'>>

/** A typed percent answer (the percent number; spec §8.1). */
export function pctTyped(base: Base, v: Dec): Made {
  const { speak, ...rest } = base
  const n = decNorm(v)
  if (n.places > 2) throw new Error(`percent answer ${decShown(n)} has more than 2 places`)
  return { ...rest, speak: speak ?? speakMath(base.prompt), answer: { kind: 'decimal', units: n.units, places: n.places, percent: true } }
}

/** A typed money answer; the value must be whole cents. */
export function moneyTyped(base: Base, v: Dec): Made {
  const { speak, ...rest } = base
  if (placesOf(v) > 2) throw new Error(`money answer ${decShown(v)} is not whole cents`)
  return { ...rest, speak: speak ?? speakMath(base.prompt), answer: { kind: 'money', cents: centsOf(v) } }
}

export const pctChoice = (base: Base, rng: Rng, v: Dec, wrongs: (DecWrong | null)[], n: ChoiceCount): Made =>
  decChoiceMade(base, rng, v, keep(wrongs, 2), n, pctLabel)
export const moneyChoice = (base: Base, rng: Rng, v: Dec, wrongs: (DecWrong | null)[], n: ChoiceCount): Made =>
  decChoiceMade(base, rng, v, keep(wrongs, 2), n, moneyLabel, 2)
/** Typed half the time, else choices. */
export const pctItem = (rng: Rng, base: Base, v: Dec, wrongs: (DecWrong | null)[], n: ChoiceCount): Made =>
  (rng.next() < 0.5 ? pctTyped(base, v) : pctChoice(base, rng, v, wrongs, n))
export const moneyItem = (rng: Rng, base: Base, v: Dec, wrongs: (DecWrong | null)[], n: ChoiceCount): Made =>
  (rng.next() < 0.5 ? moneyTyped(base, v) : moneyChoice(base, rng, v, wrongs, n))

/** solve() answer worth v: the id of the choice worth v (labels "$12.30", "12.5%", "0.125"), or v as typed text. */
export function answerFor(item: Item, v: Dec): string {
  const a = item.answer
  if (a.kind === 'choice') {
    const c = item.choices!.find(x => { const p = parseDecimal(x.label.replace(/^\$/, ''), true); return p !== null && decEq(p, v) })
    if (!c) throw new Error(`no choice worth ${decShown(decNorm(v))} in ${item.id}`)
    return c.id
  }
  if (a.kind === 'money') return moneyLabel(v)
  return `${decShown(decNorm(v))}${a.kind === 'decimal' && a.percent ? '%' : ''}`
}

const NUM = '[\\d,]+(?:\\.\\d+)?'
/** The first number in a text, as written ("$1,200.00" -> 1200.00). */
const first = (s: string): Dec => decimalsIn(s)[0]

// ---------- pct-meaning ----------

const MEANING = 'pct-meaning'

const meaningVisual: ItemTemplate = {
  id: `${MEANING}.visual`, skillId: MEANING, format: 'visual',
  make(rng, { choices }) {
    if (rng.next() < 0.6) {
      const k = rng.int(1, 99)
      const base = { skillId: MEANING, format: 'visual' as const, prompt: 'The grid is split into 100 equal squares. What percent of the grid is shaded?', visual: { kind: 'grid100' as const, shaded: k } }
      // The unshaded part; the decimal 0.35 written with a % (0.35%); one place off (3.5%).
      return pctItem(rng, { ...base, ratioPctOperands: { kind: 'shaded', parts: 100, shaded: k } }, W(k), shadedWrongs(100, k), choices)
    }
    const parts = rng.pick([2, 4, 5, 10]), shaded = rng.int(1, parts - 1)
    const p = W((100 * shaded) / parts)
    const base = { skillId: MEANING, format: 'visual' as const, prompt: 'The bar is split into equal parts. What percent of the bar is shaded?', visual: { kind: 'fractionBar' as const, parts, shaded } }
    return pctItem(rng, { ...base, ratioPctOperands: { kind: 'shaded', parts, shaded } }, p, shadedWrongs(parts, shaded), choices)
  },
  solve: item => {
    const v = item.visual
    if (v?.kind === 'grid100') return answerFor(item, W(v.shaded))
    if (v?.kind === 'fractionBar') return answerFor(item, decDiv(W(100 * v.shaded), W(v.parts), 2)!)
    throw new Error('no picture')
  },
}

const wr = (units: number, places: number, error: ErrorType): DecWrong => ({ value: dec(units, places), error })

/** Everyday amounts and their percents, with the usual slips: the bottom number as the percent, the point moved. */
const BENCHMARKS: { words: string; pct: number; wrongs: DecWrong[] }[] = [
  { words: 'half', pct: 50, wrongs: [wr(2, 0, 'concept'), wr(5, 0, 'placeValue'), wr(5, 1, 'placeValue')] },
  { words: 'a quarter', pct: 25, wrongs: [wr(4, 0, 'concept'), wr(25, 1, 'placeValue'), wr(25, 2, 'placeValue')] },
  { words: 'three quarters', pct: 75, wrongs: [wr(34, 0, 'wholeNumberThinking'), wr(75, 1, 'placeValue'), wr(75, 2, 'placeValue')] },
  { words: 'a tenth', pct: 10, wrongs: [wr(1, 0, 'placeValue'), wr(1, 1, 'placeValue')] },
  { words: 'a fifth', pct: 20, wrongs: [wr(5, 0, 'concept'), wr(2, 0, 'placeValue'), wr(2, 1, 'placeValue')] },
  { words: 'all', pct: 100, wrongs: [wr(1, 0, 'concept'), wr(10, 0, 'placeValue'), wr(1000, 0, 'placeValue')] },
]

/**
 * "What does 35% mean?" Wrong: out of every 1,000 (the point moved; out of every 10 too, for a percent under 10, where
 * it reads like a real slip), 1 out of every 35 and 100 out of every 35 (upside down). A wrong choice worth p/100
 * (1 out of every 10 for 10%) is never offered; fewer honest choices are shown instead (R3).
 */
function whatItMeans(rng: Rng, n: ChoiceCount): Made {
  const p = rng.int(2, 99)
  const prompt = `What does ${p}% mean?`
  const right: Choice = { id: 'per100', label: `${p} out of every 100` }
  const cands: { c: Choice; a: number; b: number }[] = [
    ...(p < 10 ? [{ c: { id: 'per10', label: `${p} out of every 10`, error: 'placeValue' as const }, a: p, b: 10 }] : []),
    { c: { id: 'per1000', label: `${p} out of every 1,000`, error: 'placeValue' }, a: p, b: 1000 },
    { c: { id: 'oneIn', label: `1 out of every ${p}`, error: 'concept' }, a: 1, b: p },
    { c: { id: 'hundredIn', label: `100 out of every ${p}`, error: 'concept' }, a: 100, b: p },
  ]
  // a out of every b is worth a/b; it is the answer when a × 100 = p × b.
  const wrongs = cands.filter(x => x.a * 100 !== p * x.b).map(x => x.c)
  return { skillId: MEANING, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: right.id }, choices: rng.shuffle([right, ...rng.shuffle(wrongs).slice(0, n - 1)]) }
}

const meaningSymbolic: ItemTemplate = {
  id: `${MEANING}.symbolic`, skillId: MEANING, format: 'symbolic',
  make(rng, { choices }) {
    const kind = rng.pick(['means', 'benchmark', 'outOf100'] as const)
    if (kind === 'means') return whatItMeans(rng, choices)
    if (kind === 'benchmark') {
      const b = rng.pick(BENCHMARKS)
      return pctChoice({ skillId: MEANING, format: 'symbolic', prompt: `Which percent means ${b.words} of an amount?`, ratioPctOperands: { kind: 'benchmark', pct: b.pct } }, rng, W(b.pct), b.wrongs, choices)
    }
    const k = rng.int(1, 99)
    const ratioPctOperands = { kind: 'outOf100' as const, k }
    if (rng.next() < 0.5) return pctTyped({ skillId: MEANING, format: 'symbolic', prompt: `Write ${k} out of 100 as a percent.`, ratioPctOperands }, W(k))
    return pctChoice({ skillId: MEANING, format: 'symbolic', prompt: `Which percent is ${k} out of 100?`, ratioPctOperands }, rng, W(k), outOf100Wrongs(k), choices)
  },
  solve: item => {
    const p = item.prompt
    let m = /^What does (\d+)% mean\?$/.exec(p)
    if (m) return item.choices!.find(c => c.label === `${m![1]} out of every 100`)!.id
    m = /^Which percent means (.+) of an amount\?$/.exec(p)
    if (m) {
      const parts: Record<string, [number, number]> = { half: [1, 2], 'a quarter': [1, 4], 'three quarters': [3, 4], 'a tenth': [1, 10], 'a fifth': [1, 5], all: [1, 1] }
      const [a, b] = parts[m[1]]
      return answerFor(item, decDiv(W(100 * a), W(b), 2)!)
    }
    m = /(\d+) out of 100/.exec(p)
    if (m) return answerFor(item, W(Number(m[1])))
    throw new Error(`unknown prompt: ${p}`)
  },
}

// ---------- pct-convert ----------

const CONVERT = 'pct-convert'

/** A percent to convert: mostly whole, some under 10 (5% is not 0.5), some ending in .5 (12.5%), some over 100. */
function convertPercent(rng: Rng): Dec {
  const r = rng.next()
  if (r < 0.5) return W(rng.int(10, 99))
  if (r < 0.7) return W(rng.int(1, 9))
  if (r < 0.9) return dec(rng.pick([125, 125, 125, 375, 625, 875, 25, 75]), 1)
  return W(rng.pick([125, 150, 200, 250]))
}

/** Percents that are tidy fractions. */
const FRACTION_PERCENTS: Dec[] = [5, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 2, 4, 15, 35, 45, 65].map(W).concat([dec(125, 1), dec(375, 1)])
const F = (num: number, den: number): Frac => ({ whole: 0, num, den })

const convertSymbolic: ItemTemplate = {
  id: `${CONVERT}.symbolic`, skillId: CONVERT, format: 'symbolic',
  make(rng, { choices }) {
    const kind = rng.pick(['toDec', 'toDec', 'toPct', 'toFrac', 'fracToPct'] as const)
    if (kind === 'toDec') {
      const p = convertPercent(rng)
      const x = decShift(p, -2)
      const base = { skillId: CONVERT, format: 'symbolic' as const, prompt: `Write ${pctLabel(p)} as a decimal.`, ratioPctOperands: { kind: 'toDec' as const, p } }
      if (rng.next() < 0.5) return decTypedMade(base, x)
      return decChoiceMade(base, rng, x, keep(pctToDecWrongs(p), 3), choices)
    }
    if (kind === 'toPct') {
      const q = convertPercent(rng)
      const x = decShift(q, -2)
      return pctItem(rng, { skillId: CONVERT, format: 'symbolic', prompt: `Write ${decLabel(x)} as a percent.`, ratioPctOperands: { kind: 'toPct', p: q } }, q, decToPctWrongs(q), choices)
    }
    if (kind === 'toFrac') {
      const p = rng.pick(FRACTION_PERCENTS)
      const right = decToFrac(decShift(p, -2))
      const prompt = `Write ${pctLabel(p)} as a fraction.`
      const ratioPctOperands = { kind: 'toFrac' as const, p }
      if (rng.next() < 0.5) return { skillId: CONVERT, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'fraction', value: right }, ratioPctOperands }
      return fracChoiceMade({ skillId: CONVERT, format: 'symbolic', prompt, ratioPctOperands }, rng, right, pctToFracWrongs(p), choices)
    }
    const d = rng.pick([2, 4, 5, 10, 20, 25, 50, 8]), n = coprimeNum(rng, d)
    const q = decShift(fracToDec(F(n, d), 3)!, 2)
    return pctItem(rng, { skillId: CONVERT, format: 'symbolic', prompt: `Write ${n}/${d} as a percent.`, ratioPctOperands: { kind: 'fracToPct', num: n, den: d } }, q, fracToPctWrongs(n, d), choices)
  },
  solve: item => {
    const p = item.prompt
    let m = new RegExp(`^Write (${NUM})% as a decimal\\.$`).exec(p)
    if (m) return answerFor(item, decDiv(first(m[1]), W(100), 6)!)
    m = new RegExp(`^Write (${NUM}) as a percent\\.$`).exec(p)
    if (m) return answerFor(item, decMul(first(m[1]), W(100)))
    m = /^Write (\d+)\/(\d+) as a percent\.$/.exec(p)
    if (m) return answerFor(item, decDiv(W(100 * Number(m[1])), W(Number(m[2])), 2)!)
    m = new RegExp(`^Write (${NUM})% as a fraction\\.$`).exec(p)
    if (m) {
      const x = first(m[1])
      const top = x.units, bottom = 100 * 10 ** x.places, g = gcd(top, bottom)
      const v = F(top / g, bottom / g)
      return item.answer.kind === 'choice' ? choiceWithValue(item, v) : `${v.num}/${v.den}`
    }
    throw new Error(`unknown prompt: ${p}`)
  },
}

/** Divisors of 100 and 1000 used for a wrong "lowest terms" (top and bottom divided by different numbers). */
const DIVISORS = [2, 4, 5, 8, 10, 20, 25, 50]
const fracShown = (num: number, den: number): string => (den === 1 ? String(num) : `${num}/${den}`)

/**
 * 45% as a fraction over 100, a decimal and lowest terms. Bad line 2: over 10 or 1000 (later lines follow it); 3: the
 * point one place off; 4: top and bottom divided by different numbers.
 */
const convertSpot: ItemTemplate = {
  id: `${CONVERT}.spotMistake`, skillId: CONVERT, format: 'spotMistake',
  make(rng) {
    let p = rng.int(2, 98)
    while (gcd(p, 100) === 1) p++
    // A wrong lowest terms looks like a real answer: a proper fraction in lowest terms (80/100 = 4/25, never 4/4 or 14/4).
    const g100 = gcd(p, 100)
    const wrongDens = DIVISORS.filter(k => k !== g100 && 100 % k === 0).map(k => 100 / k).filter(d => d > p / g100 && gcd(p / g100, d) === 1)
    let bad = rng.int(2, 4)
    if (bad === 4 && wrongDens.length === 0) bad = 3
    const den = bad === 2 ? rng.pick([10, 1000]) : 100
    const x = decDiv(W(p), W(den), 6)!
    const shown = bad === 3 ? decShift(x, rng.pick([1, -1])) : x
    const g = gcd(p, den)
    const lowDen = bad === 4 ? rng.pick(wrongDens) : den / g
    const lines = [
      `1. Start: ${p}%`,
      `2. Per hundred: ${p}% = ${p}/${den}`,
      `3. As a decimal: ${p}/${den} = ${decLabel(shown)}`,
      `4. In lowest terms: ${p}/${den} = ${fracShown(p / g, lowDen)}`,
    ]
    return workedMade(CONVERT, `A coworker wrote ${p}% as a decimal and as a fraction. Which line has a mistake?`, lines, bad)
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const [l1, l2, l3, l4] = item.visual.lines
    const p = Number(/Start: (\d+)%$/.exec(l1)![1])
    const [, a, b] = /= (\d+)\/(\d+)$/.exec(l2)!.map(Number)
    if (a * 100 !== p * b) return 'line2'
    const m3 = new RegExp(`: (\\d+)/(\\d+) = (${NUM})$`).exec(l3)!
    if (Number(m3[1]) !== a || Number(m3[2]) !== b || !decEq(decMul(first(m3[3]), W(b)), W(a))) return 'line3'
    const m4 = /: (\d+)\/(\d+) = (\d+)(?:\/(\d+))?$/.exec(l4)!
    const [c, e] = [Number(m4[3]), Number(m4[4] ?? 1)]
    if (Number(m4[1]) !== a || Number(m4[2]) !== b || !fracValueEq(F(c, e), F(a, b))) return 'line4'
    throw new Error('no mistake found')
  },
}

// ---------- pct-of-number ----------

const OF = 'pct-of-number'

const ofVisual: ItemTemplate = {
  id: `${OF}.visual`, skillId: OF, format: 'visual',
  make(rng, { choices }) {
    const parts = rng.pick([2, 4, 5, 10] as const), shaded = rng.int(1, parts - 1)
    const money = rng.next() < 0.6
    const total = parts * (money ? rng.int(Math.ceil(20 / parts), Math.floor(400 / parts)) : rng.int(Math.ceil(10 / parts), Math.floor(200 / parts)))
    const p = W((100 * shaded) / parts)
    const right = W((total * shaded) / parts)
    const t = W(total)
    const label = money ? moneyLabel(t) : formatNumber(total)
    const base: Base = {
      skillId: OF, format: 'visual',
      prompt: `The top bar shows percents. The bottom bar shows ${label}, split the same way. What is ${pctLabel(p)} of ${label}?`,
      visual: { kind: 'percentBar', parts, shaded, total, money },
      ratioPctOperands: { kind: 'pctOf', p, whole: money ? $c(total * 100) : t },
    }
    const wrongs = pctOfWrongs(p, t)
    if (money) return moneyItem(rng, base, right, wrongs, choices)
    return rng.next() < 0.5 ? decTypedMade(base, right) : decChoiceMade(base, rng, right, keep(wrongs, 2), choices)
  },
  solve: item => {
    if (item.visual?.kind !== 'percentBar') throw new Error('no percent bar')
    const v = item.visual
    return answerFor(item, decDiv(W(v.total * v.shaded), W(v.parts), 2)!)
  },
}

const OF_PERCENTS: Dec[] = [10, 20, 25, 50, 75, 5, 15, 30, 40, 60, 1].map(W).concat([dec(125, 1)])

const ofSymbolic: ItemTemplate = {
  id: `${OF}.symbolic`, skillId: OF, format: 'symbolic',
  make(rng, { choices }) {
    const p = rng.pick(OF_PERCENTS)
    const money = rng.next() < 0.5
    for (;;) {
      const whole = money ? $c(rng.int(4, 200) * 100) : W(rng.int(2, 40) * 5)
      const right = pctOf(p, whole)
      if (placesOf(right) > (money ? 2 : 0) || right.units === 0) continue // no calculator here: plain answers are whole
      const base: Base = { skillId: OF, format: 'symbolic', prompt: `What is ${pctLabel(p)} of ${money ? moneyLabel(whole) : formatNumber(whole.units)}?`, ratioPctOperands: { kind: 'pctOf', p, whole } }
      const wrongs = pctOfWrongs(p, whole)
      if (money) return moneyItem(rng, base, right, wrongs, choices)
      return rng.next() < 0.5 ? decTypedMade(base, right) : decChoiceMade(base, rng, right, keep(wrongs, 2), choices)
    }
  },
  solve: item => {
    const m = new RegExp(`^What is (${NUM})% of \\$?(${NUM})\\?$`).exec(item.prompt)!
    return answerFor(item, decDiv(decMul(first(m[1]), first(m[2])), W(100), 6)!)
  },
}

// ---------- pct-find ----------

const FIND = 'pct-find'
const FIND_PERCENTS: Dec[] = [5, 10, 20, 25, 40, 50, 75, 15, 30, 60, 80].map(W).concat([dec(125, 1)])

/** A whole (dollars or a plain number) and a percent whose part ends (whole number, or whole cents). */
export function findCase(rng: Rng, money: boolean): { q: Dec; whole: Dec; part: Dec } {
  for (;;) {
    const q = rng.pick(FIND_PERCENTS)
    const whole = W(rng.int(1, 20) * rng.pick([10, 20, 25])) // round wholes: the skill has no calculator
    const part = pctOf(q, whole)
    if (placesOf(part) <= (money ? 2 : 0) && part.units > 0) return { q, whole, part }
  }
}

const findSymbolic: ItemTemplate = {
  id: `${FIND}.symbolic`, skillId: FIND, format: 'symbolic',
  make(rng, { choices }) {
    const money = rng.next() < 0.5
    const { q, whole, part } = findCase(rng, money)
    const show = (x: Dec): string => (money ? moneyLabel(x) : decLabel(x))
    // Stored as written: money with its 2 places.
    const sc = (x: Dec): Dec => (money ? $c(centsOf(x)) : x)
    if (rng.next() < 0.6) {
      const prompt = `What percent of ${show(whole)} is ${show(part)}?`
      return pctItem(rng, { skillId: FIND, format: 'symbolic', prompt, ratioPctOperands: { kind: 'findPct', part: sc(part), whole: sc(whole) } }, q, findPctWrongs(part, whole), choices)
    }
    const [noun, what] = money ? ['a price', 'the price'] : ['a number', 'the number']
    const base: Base = { skillId: FIND, format: 'symbolic', prompt: `If ${pctLabel(q)} of ${noun} is ${show(part)}, what is ${what}?`, ratioPctOperands: { kind: 'findWhole', p: q, part: sc(part) } }
    const wrongs = findWholeWrongs(q, part)
    if (money) return moneyItem(rng, base, whole, wrongs, choices)
    return rng.next() < 0.5 ? decTypedMade(base, whole) : decChoiceMade(base, rng, whole, keep(wrongs, 2), choices)
  },
  solve: item => {
    let m = new RegExp(`^What percent of \\$?(${NUM}) is \\$?(${NUM})\\?$`).exec(item.prompt)
    if (m) return answerFor(item, decDiv(decMul(first(m[2]), W(100)), first(m[1]), 6)!)
    m = new RegExp(`^If (${NUM})% of an? [a-z]+ is \\$?(${NUM}), what is the [a-z]+\\?$`).exec(item.prompt)!
    return answerFor(item, decDiv(decMul(first(m[2]), W(100)), first(m[1]), 6)!)
  },
}

/**
 * Find the percent (part ÷ whole, then × 100) or the whole (percent as a decimal, then part ÷ it). Bad line 2: whole ÷
 * part, or the point one place off; bad line 3: × 10 or × 1000, or × instead of ÷, or a slip. Line 3 uses line 2's number.
 */
const findSpot: ItemTemplate = {
  id: `${FIND}.spotMistake`, skillId: FIND, format: 'spotMistake',
  make(rng) {
    const { q, whole, part } = findCase(rng, false)
    const bad = rng.int(2, 3)
    if (rng.next() < 0.5) {
      const x = decDiv(part, whole, 6)!
      const flipped = decDiv(whole, part, 3)
      let line2 = `${decLabel(part)} ÷ ${decLabel(whole)}`, shown = x
      if (bad === 2) {
        if (flipped && rng.next() < 0.6) { line2 = `${decLabel(whole)} ÷ ${decLabel(part)}`; shown = flipped }
        else shown = decShift(x, rng.pick([1, -1]))
      }
      const result = bad === 3 ? decShift(shown, rng.pick([1, 3])) : decShift(shown, 2)
      const lines = [
        `1. Start: what percent of ${decLabel(whole)} is ${decLabel(part)}`,
        `2. Part ÷ whole: ${line2} = ${decLabel(shown)}`,
        `3. As a percent: ${decLabel(shown)} × 100 = ${pctLabel(result)}`,
      ]
      return workedMade(FIND, `A coworker found what percent of ${decLabel(whole)} is ${decLabel(part)}. Which line has a mistake?`, lines, bad)
    }
    const y = decShift(q, -2)
    const shown = bad === 2 ? decShift(y, rng.pick([1, -1])) : y
    let line3 = `${decLabel(part)} ÷ ${decLabel(shown)} = ${decLabel(decDiv(part, shown, 6)!)}`
    if (bad === 3) {
      line3 = rng.next() < 0.5
        ? `${decLabel(part)} × ${decLabel(shown)} = ${decLabel(decMul(part, shown))}`
        : `${decLabel(part)} ÷ ${decLabel(shown)} = ${decLabel(decAdd(whole, rng.pick([W(1), W(10)])))}`
    }
    const lines = [
      `1. Start: ${pctLabel(q)} of a number is ${decLabel(part)}`,
      `2. As a decimal: ${pctLabel(q)} = ${decLabel(shown)}`,
      `3. The number: ${line3}`,
    ]
    return workedMade(FIND, `A coworker found a number when ${pctLabel(q)} of it is ${decLabel(part)}. Which line has a mistake?`, lines, bad)
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const [l1, l2, l3] = item.visual.lines
    const eqn = (s: string): { x: Dec; op: string; y: Dec; z: Dec } => {
      const m = new RegExp(`(${NUM}) ([×÷]) (${NUM}) = (${NUM})%?$`).exec(s)!
      return { x: first(m[1]), op: m[2], y: first(m[3]), z: first(m[4]) }
    }
    let m = new RegExp(`what percent of (${NUM}) is (${NUM})$`).exec(l1)
    if (m) {
      const [whole, part] = [first(m[1]), first(m[2])]
      const two = eqn(l2)
      if (!decEq(two.x, part) || !decEq(two.y, whole) || !decEq(decMul(two.z, whole), part)) return 'line2'
      const three = eqn(l3)
      if (!decEq(three.x, two.z) || !decEq(three.z, decMul(two.z, W(100)))) return 'line3'
      throw new Error('no mistake found')
    }
    m = new RegExp(`Start: (${NUM})% of a number is (${NUM})$`).exec(l1)!
    const [q, part] = [first(m[1]), first(m[2])]
    const y = first(new RegExp(`= (${NUM})$`).exec(l2)![1])
    if (!decEq(decMul(y, W(100)), q)) return 'line2'
    const three = eqn(l3)
    if (three.op !== '÷' || !decEq(three.x, part) || !decEq(three.y, y) || !decEq(decMul(three.z, y), part)) return 'line3'
    throw new Error('no mistake found')
  },
}

// ---------- pct-applications ----------

const APPS = 'pct-applications'
type AppKind = PctAppKind
const APP_KINDS: AppKind[] = ['discount', 'tax', 'tip', 'interest']
export interface AppCase { kind: AppKind; rate: Dec; price: Dec; years: number; amount: Dec; total: Dec }

/**
 * Realistic numbers (the calculator is on): discounts 10–50%, sales tax 5–9%, tips 15/18/20%, simple interest 2–8% on a
 * round amount for whole years. Prices end in .00, .25, .50 and so on, and only cases whose amount is whole cents are
 * kept, so nothing is rounded.
 */
export function appCase(rng: Rng, kind: AppKind, minYears = 1): AppCase {
  for (;;) {
    let rate: Dec, price: Dec, years = 1
    switch (kind) {
      case 'discount': rate = W(rng.pick([10, 15, 20, 25, 30, 40, 50])); price = $c(rng.int(12, 150) * 100 + rng.pick([0, 0, 50, 99, 49, 95, 25, 75])); break
      case 'tax': rate = W(rng.int(5, 9)); price = $c(rng.int(8, 300) * 100 + rng.pick([0, 0, 20, 40, 50, 60, 75, 80, 25])); break
      case 'tip': rate = W(rng.pick([15, 18, 20])); price = $c(rng.int(18, 120) * 100 + rng.pick([0, 0, 50, 20, 40, 60, 80, 25, 75])); break
      case 'interest':
        rate = rng.next() < 0.8 ? W(rng.int(2, 8)) : dec(rng.pick([25, 35, 45]), 1)
        price = $c(rng.pick([500, 800, 1000, 1200, 1500, 2000, 2500, 3000, 4000, 5000]) * 100)
        years = rng.int(Math.max(2, minYears), 5) // whole years, never "a year for 1 year"
        break
    }
    const amount = decMul(pctOf(rate, price), W(years))
    if (placesOf(amount) > 2) continue
    const total = kind === 'discount' ? decSub(price, amount) : decAdd(price, amount)
    return { kind, rate, price, years, amount, total }
  }
}

/** "an 18% tip", "an 8% tip", "a 15% tip": by how the number is read aloud. */
export const aOrAn = (x: Dec): string => (/^(8|11|18)(\D|$)|^8\d(\D|$)/.test(decShown(decNorm(x))) ? 'an' : 'a')
export const yearsText = (n: number): string => `${n} year${n === 1 ? '' : 's'}`

function appPrompt(c: AppCase, total: boolean): string {
  const r = pctLabel(c.rate), p = moneyLabel(c.price)
  switch (c.kind) {
    case 'discount': return total ? `Find the sale price: ${r} off ${p}.` : `Find the discount: ${r} off ${p}.`
    case 'tax': return total ? `Find the total with ${r} sales tax on ${p}.` : `Find the sales tax: ${r} on ${p}.`
    case 'tip': return total ? `Find the total of a bill of ${p} with ${aOrAn(c.rate)} ${r} tip.` : `Find the tip: ${r} on a bill of ${p}.`
    case 'interest': return total
      ? `You borrow ${p} at ${r} simple interest a year. How much do you pay back after ${yearsText(c.years)}?`
      : `Find the simple interest: ${p} at ${r} a year for ${yearsText(c.years)}.`
  }
}

const appsSymbolic: ItemTemplate = {
  id: `${APPS}.symbolic`, skillId: APPS, format: 'symbolic',
  make(rng, { choices }) {
    const c = appCase(rng, rng.pick(APP_KINDS))
    const askTotal = rng.next() < 0.5
    const base: Base = { skillId: APPS, format: 'symbolic', prompt: appPrompt(c, askTotal), ratioPctOperands: appOperands(c, askTotal) }
    return moneyItem(rng, base, askTotal ? c.total : c.amount, appWrongs(c, askTotal), choices)
  },
  solve: item => {
    const p = item.prompt
    const rate = first(new RegExp(`(${NUM})%`).exec(p)![1])
    const price = first(new RegExp(`\\$(${NUM})`).exec(p)![1])
    const years = /interest/.test(p) ? Number(/(?:for|after) (\d+) years?[.?]$/.exec(p)![1]) : 1
    const amount = decDiv(decMul(decMul(rate, price), W(years)), W(100), 6)!
    const total = /^Find the (sale price|total)|pay back/.test(p)
    if (!total) return answerFor(item, amount)
    return answerFor(item, /sale price/.test(p) ? decSub(price, amount) : decAdd(price, amount))
  },
}

const APP_SPOT: Record<AppKind, { start: (c: AppCase) => string; step: string; final: string; goal: string }> = {
  discount: { start: c => `${pctLabel(c.rate)} off ${moneyLabel(c.price)}`, step: 'Discount', final: 'Sale price', goal: 'the sale price' },
  tax: { start: c => `${pctLabel(c.rate)} sales tax on ${moneyLabel(c.price)}`, step: 'Tax', final: 'Total', goal: 'the total with sales tax' },
  tip: { start: c => `${pctLabel(c.rate)} tip on ${moneyLabel(c.price)}`, step: 'Tip', final: 'Total', goal: 'the total with the tip' },
  interest: { start: c => `${moneyLabel(c.price)} at ${pctLabel(c.rate)} a year for ${yearsText(c.years)}`, step: 'One year', final: '', goal: 'the simple interest' },
}

/**
 * Line 2 works out the percent of the price (one year of interest); line 3 takes it off or adds it (or × the years).
 * Bad line 2: the point one place off, or the percent taken as dollars; bad line 3: added instead of taken off (or the
 * other way), or a slip. Line 3 always uses line 2's number.
 */
const appsSpot: ItemTemplate = {
  id: `${APPS}.spotMistake`, skillId: APPS, format: 'spotMistake',
  make(rng) {
    for (;;) {
      const kind = rng.pick(APP_KINDS)
      const c = appCase(rng, kind, 2)
      const s = APP_SPOT[kind]
      const bad = rng.int(2, 3)
      const step = kind === 'interest' ? pctOf(c.rate, c.price) : c.amount
      let shown = step
      if (bad === 2) {
        const opts = [decShift(step, 1), decShift(step, -1), c.rate].filter(v => placesOf(v) <= 2 && !decEq(v, step) && v.units > 0 && (kind !== 'discount' || decCmp(v, c.price) < 0))
        if (opts.length === 0) continue
        shown = rng.pick(opts)
      }
      const $ = moneyLabel
      let line3: string
      if (kind === 'interest') {
        const r = decMul(shown, W(c.years))
        const res = bad === 3 ? decAdd(r, rng.pick([shown, $c(1000), $c(100)])) : r
        line3 = `3. Over ${yearsText(c.years)}: ${$(shown)} × ${c.years} = ${$(res)}`
      } else {
        const sign = kind === 'discount' ? '−' : '+'
        const right = kind === 'discount' ? decSub(c.price, shown) : decAdd(c.price, shown)
        let res = right
        let shownSign = sign
        if (bad === 3) {
          if (rng.next() < 0.5) {
            // The other operation, worked correctly.
            shownSign = kind === 'discount' ? '+' : '−'
            res = kind === 'discount' ? decAdd(c.price, shown) : decSub(c.price, shown)
          } else res = decAdd(right, rng.pick([$c(100), $c(1000), $c(10)]))
        }
        if (res.units <= 0) continue
        line3 = `3. ${s.final}: ${$(c.price)} ${shownSign} ${$(shown)} = ${$(res)}`
      }
      const lines = [`1. Start: ${s.start(c)}`, `2. ${s.step}: ${pctLabel(c.rate)} of ${$(c.price)} = ${$(shown)}`, line3]
      return workedMade(APPS, `A coworker found ${s.goal} one step at a time. Which line has a mistake?`, lines, bad)
    }
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const [l1, l2, l3] = item.visual.lines
    const rate = first(new RegExp(`(${NUM})%`).exec(l1)![1])
    const price = first(new RegExp(`\\$(${NUM})`).exec(l1)![1])
    const m2 = new RegExp(`: (${NUM})% of \\$(${NUM}) = \\$(${NUM})$`).exec(l2)!
    const step = first(m2[3])
    if (!decEq(first(m2[1]), rate) || !decEq(first(m2[2]), price) || !decEq(decMul(step, W(100)), decMul(rate, price))) return 'line2'
    if (/a year for/.test(l1)) {
      const years = Number(/for (\d+) years?$/.exec(l1)![1])
      const m3 = new RegExp(`: \\$(${NUM}) × (\\d+) = \\$(${NUM})$`).exec(l3)!
      if (!decEq(first(m3[1]), step) || Number(m3[2]) !== years || !decEq(first(m3[3]), decMul(step, W(years)))) return 'line3'
      throw new Error('no mistake found')
    }
    const m3 = new RegExp(`: \\$(${NUM}) ([+−]) \\$(${NUM}) = \\$(${NUM})$`).exec(l3)!
    const want = /off/.test(l1) ? '−' : '+'
    const res = want === '−' ? decSub(price, step) : decAdd(price, step)
    if (m3[2] !== want || !decEq(first(m3[1]), price) || !decEq(first(m3[3]), step) || !decEq(first(m3[4]), res)) return 'line3'
    throw new Error('no mistake found')
  },
}

// ---------- pct-change ----------

const CHANGE = 'pct-change'
const CHANGE_PERCENTS: Dec[] = [5, 10, 15, 20, 25, 30, 40, 50, 2, 3, 4, 8, 12].map(W).concat([25, 75, 125, 175].map(u => dec(u, 1)))

const CONTEXTS: { name: string; base: (rng: Rng) => number }[] = [
  { name: 'A price', base: rng => rng.int(8, 300) * 100 + rng.pick([0, 0, 50]) },
  { name: 'Rent', base: rng => rng.int(60, 180) * 1000 },
  { name: 'Hourly pay', base: rng => rng.int(48, 120) * 25 },
  { name: 'A monthly bill', base: rng => rng.int(30, 200) * 100 },
]

/** An amount (whole cents), a percent and a direction whose change is whole cents. */
export function changeCase(rng: Rng): { ctx: string; from: Dec; to: Dec; q: Dec; up: boolean; change: Dec } {
  for (;;) {
    const ctx = rng.pick(CONTEXTS)
    const from = $c(ctx.base(rng))
    const q = rng.pick(CHANGE_PERCENTS)
    const up = rng.next() < 0.5
    const change = pctOf(q, from)
    if (placesOf(change) > 2) continue
    return { ctx: ctx.name, from, q, up, change, to: up ? decAdd(from, change) : decSub(from, change) }
  }
}

const changeSymbolic: ItemTemplate = {
  id: `${CHANGE}.symbolic`, skillId: CHANGE, format: 'symbolic',
  make(rng, { choices }) {
    const { ctx, from, to, q, up } = changeCase(rng)
    if (rng.next() < 0.7) {
      const prompt = `${ctx} goes from ${moneyLabel(from)} to ${moneyLabel(to)}. What is the percent ${up ? 'increase' : 'decrease'}?`
      return pctItem(rng, { skillId: CHANGE, format: 'symbolic', prompt, ratioPctOperands: { kind: 'changePct', from, to } }, q, changePctWrongs(from, to), choices)
    }
    const prompt = `${ctx} is ${moneyLabel(from)}. It goes ${up ? 'up' : 'down'} ${pctLabel(q)}. What is the new amount?`
    return moneyItem(rng, { skillId: CHANGE, format: 'symbolic', prompt, ratioPctOperands: { kind: 'changeNew', from, p: q, up } }, to, changeNewWrongs(from, q, up), choices)
  },
  solve: item => {
    const p = item.prompt
    let m = new RegExp(`goes from \\$(${NUM}) to \\$(${NUM})\\. What is the percent (increase|decrease)\\?$`).exec(p)
    if (m) {
      const [from, to] = [first(m[1]), first(m[2])]
      const change = m[3] === 'increase' ? decSub(to, from) : decSub(from, to)
      return answerFor(item, decDiv(decMul(change, W(100)), from, 6)!)
    }
    m = new RegExp(`is \\$(${NUM})\\. It goes (up|down) (${NUM})%\\. What is the new amount\\?$`).exec(p)!
    const from = first(m[1])
    const change = decDiv(decMul(from, first(m[3])), W(100), 6)!
    return answerFor(item, m[2] === 'up' ? decAdd(from, change) : decSub(from, change))
  },
}

/**
 * Change, ÷ the original, × 100. Bad line 2: a slip in the change; 3: divided by the new amount, or a slip; 4: × 10 or
 * × 1000. Each line uses the line before it, and every quotient shown ends within 4 places.
 */
const changeSpot: ItemTemplate = {
  id: `${CHANGE}.spotMistake`, skillId: CHANGE, format: 'spotMistake',
  make(rng) {
    for (;;) {
      const { from, to, up } = changeCase(rng)
      const bad = rng.int(2, 4)
      const [big, small] = up ? [to, from] : [from, to]
      const diff = decSub(big, small)
      const d2 = bad === 2 ? decAdd(diff, rng.pick([$c(100), $c(1000), $c(10)])) : diff
      let divisor = from
      let x = decDiv(d2, from, 4)
      if (bad === 3) {
        const byNew = decDiv(d2, to, 4)
        if (byNew && rng.next() < 0.6) { divisor = to; x = byNew }
        else if (x) x = decAdd(x, dec(1, 2))
      }
      if (!x) continue
      const res = decShift(x, bad === 4 ? rng.pick([1, 3]) : 2)
      if (placesOf(res) > 2) continue
      const $ = moneyLabel
      const lines = [
        `1. Start: ${$(from)} to ${$(to)}`,
        `2. Change: ${$(big)} − ${$(small)} = ${$(d2)}`,
        `3. Divide by the original: ${$(d2)} ÷ ${$(divisor)} = ${decLabel(x)}`,
        `4. As a percent: ${decLabel(x)} × 100 = ${pctLabel(res)}`,
      ]
      return workedMade(CHANGE, `A coworker found the percent ${up ? 'increase' : 'decrease'} one step at a time. Which line has a mistake?`, lines, bad)
    }
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const [l1, l2, l3, l4] = item.visual.lines
    const m1 = new RegExp(`Start: \\$(${NUM}) to \\$(${NUM})$`).exec(l1)!
    const [from, to] = [first(m1[1]), first(m1[2])]
    const m2 = new RegExp(`: \\$(${NUM}) − \\$(${NUM}) = \\$(${NUM})$`).exec(l2)!
    const [a, b, d] = [first(m2[1]), first(m2[2]), first(m2[3])]
    const pair = (decEq(a, to) && decEq(b, from)) || (decEq(a, from) && decEq(b, to))
    if (!pair || decCmp(a, b) <= 0 || !decEq(decSub(a, b), d)) return 'line2'
    const m3 = new RegExp(`: \\$(${NUM}) ÷ \\$(${NUM}) = (${NUM})$`).exec(l3)!
    const x = first(m3[3])
    if (!decEq(first(m3[1]), d) || !decEq(first(m3[2]), from) || !decEq(decMul(x, from), d)) return 'line3'
    const m4 = new RegExp(`: (${NUM}) × 100 = (${NUM})%$`).exec(l4)!
    if (!decEq(first(m4[1]), x) || !decEq(first(m4[2]), decMul(x, W(100)))) return 'line4'
    throw new Error('no mistake found')
  },
}

// ---------- each item family's tagged wrongs, shared with the typed-answer classifier (spec §10) ----------
// A template offers these as its wrong choices; classifyError matches a typed answer against the same list (from the
// item's ratioPctOperands), first tag first, so a typed wrong answer gets the tag of the matching choice.

const w = (v: Dec | null, error: ErrorType): DecWrong | null => (v ? { value: v, error } : null)
const real = (ws: (DecWrong | null)[]): DecWrong[] => ws.filter((x): x is DecWrong => !!x)

/**
 * The percent shaded in a picture. A 100-grid: the unshaded part, and the decimal written with a % (0.35%) or one
 * place off (3.5%). A bar of a few parts: the count of shaded parts read as the percent, the unshaded part, and the
 * decimal written with a % (0.75%).
 */
export function shadedWrongs(parts: number, shaded: number): DecWrong[] {
  if (parts === 100) return [{ value: W(100 - shaded), error: 'concept' }, wr(shaded, 2, 'placeValue'), wr(shaded, 1, 'placeValue')]
  const p = decDiv(W(100 * shaded), W(parts), 2)
  if (!p) return []
  return [{ value: W(shaded), error: 'concept' }, { value: decSub(W(100), p), error: 'concept' }, { value: decShift(p, -2), error: 'placeValue' }]
}

/** k out of 100 as a percent: the decimal with a % (0.35%), one place off (3.5%), and the rest of the 100. */
export const outOf100Wrongs = (k: number): DecWrong[] => [wr(k, 2, 'placeValue'), wr(k, 1, 'placeValue'), wr(100 - k, 0, 'concept')]

/** The usual slips for an everyday amount (half: 2%, 5%, 0.5%). */
export const benchmarkWrongs = (pct: number): DecWrong[] => BENCHMARKS.find(b => b.pct === pct)?.wrongs ?? []

/** p% as a decimal: one place off (25% -> 2.5 or 0.025), or the number left as it was (25: two places off). */
export const pctToDecWrongs = (p: Dec): DecWrong[] => [...pointMoved(decShift(p, -2)), { value: p, error: 'placeValue' }]

/** A decimal as the percent q: one place off (0.25 -> 2.5% or 250%), or the decimal kept with a % (0.25%). */
export const decToPctWrongs = (q: Dec): DecWrong[] => [...pointMoved(q), { value: decShift(q, -2), error: 'placeValue' }]

/**
 * p% as a fraction: over 10 or over 1,000 (the point moved); 1/40 for 40% (the percent as the bottom number); the rest
 * of the whole (3/5 for 40%).
 */
export const pctToFracWrongs = (p: Dec): FracWrong[] => [
  { value: decToFrac(decShift(p, -1)), error: 'placeValue' },
  { value: decToFrac(decShift(p, -3)), error: 'placeValue' },
  ...(placesOf(p) === 0 ? [{ value: F(1, p.units), error: 'concept' as const }] : []),
  ...(decCmp(p, W(100)) < 0 ? [{ value: decToFrac(decShift(decSub(W(100), p), -2)), error: 'concept' as const }] : []),
]

/** n/d as a percent: 3/4 -> 34% (digits run together), 0.75% (the decimal with a %), 3% (the top), 7.5% or 750%. */
export function fracToPctWrongs(n: number, d: number): DecWrong[] {
  const q = decDiv(W(100 * n), W(d), 6)
  if (!q) return []
  return [
    { value: W(Number(`${n}${d}`)), error: 'wholeNumberThinking' },
    { value: decShift(q, -2), error: 'placeValue' },
    { value: W(n), error: 'concept' },
    ...pointMoved(q),
  ]
}

/** p% of whole: the percent as the amount, the percent added, the point one place off, the rest of the whole, no ÷ 100. */
export function pctOfWrongs(p: Dec, whole: Dec): DecWrong[] {
  const right = pctOf(p, whole)
  return real([
    percentAsAmount(p), addedPercent(whole, p), ...pointMoved(right),
    w(decCmp(whole, right) > 0 ? decSub(whole, right) : null, 'concept'),
    { value: decShift(right, 2), error: 'placeValue' },
  ])
}

/** What percent of whole is part: whole ÷ part, the decimal with a % (0.25%), one place off, the part as the percent. */
export function findPctWrongs(part: Dec, whole: Dec): DecWrong[] {
  const q = decDiv(decShift(part, 2), whole, 6)
  if (!q) return []
  return real([partWholeSwapped(part, whole), { value: decShift(q, -2), error: 'placeValue' }, ...pointMoved(q), percentAsAmount(part)])
}

/** p% of a number is part: the part taken as the whole (p% of the part), and the point one place off. */
export function findWholeWrongs(p: Dec, part: Dec): DecWrong[] {
  if (decNorm(p).units === 0) return []
  const whole = decDiv(decShift(part, 2), p, 6)
  return whole ? [{ value: pctOf(p, part), error: 'concept' }, ...pointMoved(whole)] : []
}

/** The case behind a pct-applications item, worked out again from its numbers. */
export function appCaseOf(kind: AppKind, rate: Dec, price: Dec, years: number): AppCase {
  const amount = decMul(pctOf(rate, price), W(years))
  return { kind, rate, price, years, amount, total: kind === 'discount' ? decSub(price, amount) : decAdd(price, amount) }
}

export const appOperands = (c: AppCase, total: boolean): RatioPctOperands =>
  ({ kind: 'apply', app: c.kind, rate: c.rate, price: c.price, years: c.years, total })

/**
 * A discount, tax, tip or interest. Asked the total: only the amount, the other way (added for taken off), the percent
 * as dollars, the rate's point one place off, one year of interest only. Asked the amount: the percent as dollars, the
 * point one place off, one year of interest only, the total paid back.
 */
export function appWrongs(c: AppCase, askTotal: boolean): DecWrong[] {
  const oneYear = pctOf(c.rate, c.price)
  const down = c.kind === 'discount'
  const other = (x: Dec): Dec | null => (down ? decAdd(c.price, x) : decCmp(c.price, x) > 0 ? decSub(c.price, x) : null)
  const ownWay = (x: Dec): Dec | null => (down ? (decCmp(c.price, x) > 0 ? decSub(c.price, x) : null) : decAdd(c.price, x))
  return real(askTotal
    ? [
        w(c.amount, 'concept'), // only the discount, tax, tip or interest
        w(other(c.amount), 'concept'), // added instead of taken off, or taken off instead of added
        w(ownWay(c.rate), 'concept'), // the percent taken as dollars: $60 − $20
        w(ownWay(decShift(c.amount, -1)), 'placeValue'), // the rate's point one place off: 2% for 20%
        c.years > 1 ? w(decAdd(c.price, oneYear), 'concept') : null, // one year of interest only
      ]
    : [
        percentAsAmount(c.rate), // $20.00 for 20%
        ...pointMoved(c.amount),
        c.years > 1 ? w(oneYear, 'concept') : null,
        c.kind === 'interest' ? w(c.total, 'concept') : null,
      ])
}

/**
 * The percent change from one amount to another: the new amount as the base, the dollar change read as the percent,
 * new ÷ old (125% for a 25% increase), one place off, and the decimal with a % (0.25%).
 */
export function changePctWrongs(from: Dec, to: Dec): DecWrong[] {
  const change = decCmp(to, from) >= 0 ? decSub(to, from) : decSub(from, to)
  const q = decNorm(from).units === 0 ? null : decDiv(decShift(change, 2), from, 6)
  if (!q) return []
  return real([
    wrongBase(from, to),
    w(change, 'concept'),
    w(decDiv(decShift(to, 2), from, 2), 'concept'),
    ...pointMoved(q),
    w(decShift(q, -2), 'placeValue'),
  ])
}

/** An amount after it goes up or down p%: only the change, the wrong direction, the percent as dollars, one place off. */
export function changeNewWrongs(from: Dec, p: Dec, up: boolean): DecWrong[] {
  const change = pctOf(p, from)
  const sign = (x: Dec): Dec | null => (up ? decAdd(from, x) : decCmp(from, x) > 0 ? decSub(from, x) : null)
  const otherWay = (x: Dec): Dec | null => (up ? (decCmp(from, x) > 0 ? decSub(from, x) : null) : decAdd(from, x))
  return real([w(change, 'concept'), w(otherWay(change), 'concept'), w(sign(p), 'concept'), w(sign(decShift(change, -1)), 'placeValue')])
}

/**
 * The tagged wrong decimal, percent or money values for a ratio or percent item, in the order its template offers
 * them (spec §10). Used by classifyError; fraction answers use ratioPctFracWrongs.
 */
export function ratioPctWrongs(ops: RatioPctOperands): DecWrong[] {
  switch (ops.kind) {
    case 'proportion': return proportionWrongs(ops.a, ops.b, ops.c)
    case 'rate': return rateWrongs(ops.total, ops.amount)
    case 'shaded': return shadedWrongs(ops.parts, ops.shaded)
    case 'outOf100': return outOf100Wrongs(ops.k)
    case 'benchmark': return benchmarkWrongs(ops.pct)
    case 'toDec': return pctToDecWrongs(ops.p)
    case 'toPct': return decToPctWrongs(ops.p)
    case 'fracToPct': return fracToPctWrongs(ops.num, ops.den)
    case 'pctOf': return pctOfWrongs(ops.p, ops.whole)
    case 'findPct': return findPctWrongs(ops.part, ops.whole)
    case 'findWhole': return findWholeWrongs(ops.p, ops.part)
    case 'apply': return appWrongs(appCaseOf(ops.app, ops.rate, ops.price, ops.years), ops.total)
    case 'changePct': return changePctWrongs(ops.from, ops.to)
    case 'changeNew': return changeNewWrongs(ops.from, ops.p, ops.up)
    case 'partWhole': case 'toFrac': return []
  }
}

/** The tagged wrong fractions for a ratio or percent item with a fraction answer. */
export function ratioPctFracWrongs(ops: RatioPctOperands): FracWrong[] {
  if (ops.kind === 'partWhole') return partWholeWrongs(ops.part, ops.other)
  if (ops.kind === 'toFrac') return pctToFracWrongs(ops.p)
  return []
}

/** pct-meaning, pct-convert, pct-of-number, pct-find, pct-applications and pct-change (non-word formats). */
export const PERCENT_TEMPLATES: ItemTemplate[] = [
  meaningVisual, meaningSymbolic,
  convertSymbolic, convertSpot,
  ofVisual, ofSymbolic,
  findSymbolic, findSpot,
  appsSymbolic, appsSpot,
  changeSymbolic, changeSpot,
]
