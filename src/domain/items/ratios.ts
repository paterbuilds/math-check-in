import type { Rng } from '../rng'
import type { Dec, ErrorType, Frac, Item } from '../types'
import { gcd } from '../math'
import { dec, decAdd, decCmp, decDiv, decEq, decLabel, decMul, decNorm, decSub } from '../decimals'
import { speakMath } from '../speakMath'
import { buildChoices, choiceIdFor, formatNumber, lineChoices } from './distractors'
import type { Wrong } from './distractors'
import type { ChoiceCount, ItemTemplate } from './generator'
import { decAnswerFor, decChoiceMade, decOpWrongs, decTypedMade, decimalsIn, placesOf } from './decimalCommon'
import type { DecWrong } from './decimalCommon'
import { centsOf, moneyLabel } from './decimalBasics'
import { choiceWithValue, fracChoiceMade } from './fractionCommon'
import type { FracWrong } from './fractionCommon'
import { toWords } from './numberSense'
import { typedMade } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

/**
 * Non-word templates for ratio-meaning, unit-rate and proportion (Stage 3 design §7.2). Ratios are written with spaces
 * ("3 : 2"), so speakMath reads "three to two" and never a clock time (a time is "h:mm"). A missing term is written
 * "?" and read "what number". Money is always written $d.cc and answered as money; other answers are whole numbers or
 * decimals with at most 2 places. Each solve() re-reads the numbers from the item.
 */

// ---------- tagged ratio distractors (spec §10: concept) ----------

const W = (n: number): Dec => dec(n, 0)

/**
 * a : b = c : ? set up additively: the difference b − a kept instead of the ratio (2 : 3 = 4 : 5). Null when that
 * would be 0 or less.
 */
export function additiveProportion(a: Dec, b: Dec, c: Dec): DecWrong | null {
  if (decCmp(b, a) >= 0) return { value: decAdd(c, decSub(b, a)), error: 'concept' }
  const diff = decSub(a, b)
  return decCmp(c, diff) > 0 ? { value: decSub(c, diff), error: 'concept' } : null
}

/** a : b = c : ? worked with the ratio upside down: c × a ÷ b. Null when that does not end within 6 places. */
export function invertedRatio(a: Dec, b: Dec, c: Dec): DecWrong | null {
  if (decNorm(b).units === 0) return null
  const v = decDiv(decMul(c, a), b, 6)
  return v && v.units > 0 ? { value: v, error: 'concept' } : null
}

/** A unit rate divided the wrong way: amount ÷ total (12 ounces for $3.00 -> 4). Null when it does not end within 6 places. */
export function wrongUnitRate(total: Dec, amount: Dec): DecWrong | null {
  if (decNorm(total).units === 0) return null
  const v = decDiv(amount, total, 6)
  return v && v.units > 0 ? { value: v, error: 'concept' } : null
}

// ---------- each item family's tagged wrongs, shared with the typed-answer classifier (spec §10) ----------
// A template offers these (or a leading part of them) as its wrong choices; classifyError matches a typed answer
// against the same list, first tag first, so a typed wrong answer gets the tag of the matching choice.

/**
 * a : b = c : ?: the additive set-up, the ratio upside down and the wrong pair multiplied (a × b ÷ c) are concept;
 * ten times the answer is placeValue. Nulls and values that do not end are left out.
 */
export function proportionWrongs(a: Dec, b: Dec, c: Dec): DecWrong[] {
  const x = decDiv(decMul(b, c), a, 6)
  const wrongPair = decNorm(c).units === 0 ? null : decDiv(decMul(a, b), c, 6)
  return [
    additiveProportion(a, b, c),
    invertedRatio(a, b, c),
    wrongPair ? { value: wrongPair, error: 'concept' as const } : null,
    x ? { value: decMul(x, W(10)), error: 'placeValue' as const } : null,
  ].filter((w): w is DecWrong => !!w)
}

/** Two parts in the ratio part : other, asked as a fraction of the whole: part to part, and the other part (concept). */
export const partWholeWrongs = (part: number, other: number): FracWrong[] => [
  { value: { whole: 0, num: part, den: other }, error: 'concept' },
  { value: { whole: 0, num: other, den: part + other }, error: 'concept' },
]

/** A unit rate (total ÷ amount): divided the wrong way. decOpWrongs on the same division come after it. */
export const rateWrongs = (total: Dec, amount: Dec): DecWrong[] => [wrongUnitRate(total, amount)].filter((w): w is DecWrong => !!w)

// ---------- shared ----------

const ratioText = (x: number, y: number): string => `${formatNumber(x)} : ${formatNumber(y)}`
/** "4 : 6 = 10 : ?" */
const proportionText = (a: number, b: number, c: number): string => `${ratioText(a, b)} = ${formatNumber(c)} : ?`
/** Speech for text with a missing term: "10 : ?" is read "ten to what number". */
const speakMissing = (text: string): string => speakMath(text.replace(/ : \?/g, ' to what number?'))

/** A spot-the-mistake item whose lines may hold a missing term ("10 : ?"); every line is a choice (Q1). */
function workedRatioMade(skillId: string, prompt: string, lines: string[], bad: number): Made {
  const spoken = lines.map(l => {
    const m = /^(\d+)\. (.*)$/.exec(l)!
    return `Line ${toWords(Number(m[1]))}. ${speakMissing(m[2]).replace(/[.?]$/, '')}.`
  })
  return {
    skillId, format: 'spotMistake', prompt,
    speak: `${speakMath(prompt)} ${spoken.join(' ')}`,
    answer: { kind: 'choice', choiceId: `line${bad}` },
    choices: lineChoices(lines.length, bad),
    visual: { kind: 'worked', lines },
  }
}

const LINE = /^(\d+)\. ([^:]+): (.+)$/
function linesOf(item: Item): { n: string; label: string; body: string }[] {
  if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
  return item.visual.lines.map(l => { const m = LINE.exec(l)!; return { n: m[1], label: m[2], body: m[3] } })
}

/** "x op y = z" read from a line body. */
function readEq(body: string): { x: Dec; op: string; y: Dec; z: Dec } {
  const m = /^\$?([\d,]+(?:\.\d+)?) ([×÷]) \$?([\d,]+(?:\.\d+)?) = \$?([\d,]+(?:\.\d+)?)$/.exec(body)
  if (!m) throw new Error(`cannot read "${body}"`)
  return { x: decimalsIn(m[1])[0], op: m[2], y: decimalsIn(m[3])[0], z: decimalsIn(m[4])[0] }
}

/** Positive, with at most maxPlaces places; nulls dropped. Not deduplicated: buildDecChoices drops repeated values. */
export const keep = (ws: (DecWrong | null)[], maxPlaces: number): DecWrong[] =>
  ws.filter((w): w is DecWrong => !!w && w.value.units > 0 && placesOf(w.value) <= maxPlaces)

// ---------- ratio-meaning ----------

const MEANING = 'ratio-meaning'

/**
 * Row labels for a ratio table, each with the ratios (top : bottom, simplest form) that are realistic for it, so no
 * table shows $9 a pound of apples or more rice than water.
 */
export const TABLE_ROWS: { top: string; bottom: string; ratios: [number, number][] }[] = [
  { top: 'Cups of rice', bottom: 'Cups of water', ratios: [[1, 2], [2, 3]] },
  { top: 'Scoops of coffee', bottom: 'Cups of water', ratios: [[1, 2], [2, 3], [1, 3]] },
  { top: 'Cans of red paint', bottom: 'Cans of white paint', ratios: [[1, 2], [1, 3], [1, 4], [2, 3], [3, 5]] },
  { top: 'Bags of cement', bottom: 'Bags of sand', ratios: [[1, 2], [1, 3], [2, 5]] },
  { top: 'Cups of flour', bottom: 'Cups of milk', ratios: [[2, 1], [3, 1], [3, 2], [4, 3]] },
  { top: 'Pounds of apples', bottom: 'Cost in dollars', ratios: [[1, 2], [1, 3], [2, 3], [2, 5]] },
]

/** A ratio a : b in simplest form with a ≠ b, both 1–9. */
function simpleRatio(rng: Rng): [number, number] {
  for (;;) {
    const a = rng.int(1, 6), b = rng.int(1, 9)
    if (a !== b && gcd(a, b) === 1) return [a, b]
  }
}

/** The blank cell of a ratio table, worked out exactly (decDiv) from the first full column; it must be a whole number. */
function tableAnswer(item: Item): number {
  if (item.visual?.kind !== 'ratioTable') throw new Error('no ratio table')
  const [top, bottom] = item.visual.rows.map(r => r.values)
  const j = top.indexOf(null) >= 0 ? top.indexOf(null) : bottom.indexOf(null)
  const i = top.findIndex((t, k) => t !== null && bottom[k] !== null)
  const [t, b] = [top[i]!, bottom[i]!]
  const v = top[j] === null ? decDiv(W(bottom[j]! * t), W(b), 0) : decDiv(W(top[j]! * b), W(t), 0)
  if (!v) throw new Error(`ratio table blank is not a whole number in ${item.id}`)
  return v.units
}

/**
 * The table read aloud, row by row: "Cups of rice: two, eight, blank." The blank is read as "blank",
 * never its value (Stage 2 Ruling R19), so a student who cannot read the table can still hear it.
 */
export const speakTable = (rows: { label: string; values: (number | null)[] }[]): string =>
  rows.map(r => `${r.label}: ${r.values.map(v => (v === null ? 'blank' : toWords(v))).join(', ')}.`).join(' ')

const meaningTable: ItemTemplate = {
  id: `${MEANING}.visual.table`, skillId: MEANING, format: 'visual',
  make(rng, { choices }) {
    const row = rng.pick(TABLE_ROWS)
    const [a, b] = rng.pick(row.ratios)
    const cols = rng.int(3, 4)
    const ks = rng.shuffle([1, 2, 3, 4, 5, 6, 8, 10]).slice(0, cols).sort((x, y) => x - y)
    const top: (number | null)[] = ks.map(k => k * a), bottom: (number | null)[] = ks.map(k => k * b)
    const j = rng.int(1, cols - 1), inTop = rng.next() < 0.3
    const answer = (inTop ? top : bottom)[j]!
    if (inTop) top[j] = null; else bottom[j] = null
    const visual = { kind: 'ratioTable' as const, rows: [{ label: row.top, values: top }, { label: row.bottom, values: bottom }] as [{ label: string; values: (number | null)[] }, { label: string; values: (number | null)[] }] }
    const [intro, question] = ['The table shows amounts in the same ratio.', 'What number goes where the question mark is?']
    const prompt = `${intro} ${question}`
    // Read aloud: the table between the two sentences, so the question still comes last.
    const speak = `${speakMath(intro)} ${speakTable(visual.rows)} ${speakMath(question)}`
    // From the first column: the known amount in the blank's column, scaled by the ratio of the other row to its own.
    const [own, other, known] = inTop ? [b * ks[0], a * ks[0], bottom[j]!] : [a * ks[0], b * ks[0], top[j]!]
    const ratioPctOperands = { kind: 'proportion' as const, a: W(own), b: W(other), c: W(known) }
    if (rng.next() < 0.5) return typedMade(MEANING, 'visual', prompt, speak, answer, { visual, ratioPctOperands })
    // The concept wrongs only: ten times the blank is no slip anyone makes in a table.
    const wrongs: Wrong[] = keep(proportionWrongs(W(own), W(other), W(known)).filter(w => w.error === 'concept'), 0)
      .map(w => ({ value: w.value.units, error: w.error }))
    return { skillId: MEANING, format: 'visual', prompt, speak, visual, answer: { kind: 'choice', choiceId: choiceIdFor(answer) }, choices: buildChoices(rng, answer, wrongs, choices), ratioPctOperands }
  },
  solve: item => (item.answer.kind === 'choice' ? choiceIdFor(tableAnswer(item)) : String(tableAnswer(item))),
}

/** "Which ratio is equal to 3 : 5?" The ratio scaled by k is right; upside down, added to and half-scaled are not. */
function equalRatio(rng: Rng, n: ChoiceCount): Made {
  const [a, b] = simpleRatio(rng)
  const g = rng.int(1, 3)
  const [x, y] = [a * g, b * g]
  const k = rng.int(2, 5)
  const right: [number, number] = g > 1 && rng.next() < 0.5 ? [a, b] : [x * k, y * k]
  const id = ([p, q]: [number, number]): string => `r${p}-${q}`
  const m = right[0] - x
  type Pair = { pair: [number, number]; error: ErrorType }
  const concept = (p: number, q: number): Pair => ({ pair: [p, q], error: 'concept' })
  const wrongs: Pair[] = [
    concept(right[1], right[0]), // the ratio upside down (invertedRatio)
    ...(m > 0 ? [concept(x + m, y + m)] : []), // the same amount added to both terms (additiveProportion)
    ...(m > 0 ? [concept(right[0], y)] : []), // only the first term scaled
    ...(m < 0 ? [concept(right[0], y + m)] : []), // the same amount taken from both terms (additiveProportion)
  ].filter(w => w.pair[0] > 0 && w.pair[1] > 0 && w.pair[0] * y !== w.pair[1] * x)
  const picked: Pair[] = rng.shuffle(wrongs).slice(0, n - 1)
  // Fillers: the right first term with a second term one off (never equal to the ratio).
  for (let s = 1; picked.length < n - 1; s++) {
    for (const q of [right[1] + s, right[1] - s]) {
      if (picked.length < n - 1 && q > 0 && !picked.some(w => id(w.pair) === id([right[0], q]))) picked.push({ pair: [right[0], q], error: 'unknown' })
    }
  }
  const prompt = `Which ratio is equal to ${ratioText(x, y)}?`
  const all = [{ id: id(right), label: ratioText(...right) }, ...picked.map(w => ({ id: id(w.pair), label: ratioText(...w.pair), error: w.error }))]
  return { skillId: MEANING, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: id(right) }, choices: rng.shuffle(all) }
}

/** "Two parts are in the ratio 2 : 3. What fraction of the whole is the first part?" Part to part given instead is concept. */
function partOfWhole(rng: Rng, n: ChoiceCount): Made {
  const [a, b] = simpleRatio(rng)
  const first = rng.next() < 0.6
  const [part, other] = first ? [a, b] : [b, a]
  const f = (num: number, den: number): Frac => ({ whole: 0, num, den })
  const right = f(part, a + b)
  const prompt = `Two parts of a whole are in the ratio ${ratioText(a, b)}. What fraction of the whole is the ${first ? 'first' : 'second'} part?`
  const base = { skillId: MEANING, format: 'symbolic' as const, prompt, ratioPctOperands: { kind: 'partWhole' as const, part, other } }
  if (rng.next() < 0.5) return { ...base, speak: speakMath(prompt), answer: { kind: 'fraction', value: right } }
  // Part to part instead of part to whole; the other part.
  return fracChoiceMade(base, rng, right, partWholeWrongs(part, other), n)
}

const meaningSymbolic: ItemTemplate = {
  id: `${MEANING}.symbolic`, skillId: MEANING, format: 'symbolic',
  make: (rng, { choices }) => (rng.next() < 0.5 ? equalRatio(rng, choices) : partOfWhole(rng, choices)),
  solve: item => {
    const m = /(\d+) : (\d+)/.exec(item.prompt)!
    const [a, b] = [Number(m[1]), Number(m[2])]
    if (/equal to/.test(item.prompt)) {
      const c = item.choices!.find(x => { const r = /^(\d+) : (\d+)$/.exec(x.label)!; return Number(r[1]) * b === Number(r[2]) * a })!
      return c.id
    }
    const part = /first part/.test(item.prompt) ? a : b
    const v: Frac = { whole: 0, num: part, den: a + b }
    return item.answer.kind === 'choice' ? choiceWithValue(item, v) : `${part}/${a + b}`
  },
}

// ---------- unit-rate ----------

const RATE = 'unit-rate'

interface RateKind { money: boolean; text: (amount: string, total: string) => string; amount: (rng: Rng) => number; rate: (rng: Rng) => Dec }

/** Price per unit and pay per hour are money (cents); miles per gallon is a decimal with at most 1 place. */
const RATE_KINDS: RateKind[] = [
  {
    money: true, text: (q, t) => `Ground beef costs ${t} for ${q} pounds. What is the price per pound?`,
    amount: rng => rng.int(2, 8), rate: rng => dec(rng.pick([250, 299, 350, 375, 425, 450, 499, 525]), 2),
  },
  {
    money: true, text: (q, t) => `A ${q}-ounce bottle of shampoo costs ${t}. What is the price per ounce?`,
    amount: rng => rng.pick([8, 10, 12, 16, 20, 24]), rate: rng => dec(rng.pick([20, 25, 30, 35, 40, 45, 50]), 2),
  },
  {
    money: true, text: (q, t) => `You earn ${t} for ${q} hours of work. How much is that per hour?`,
    amount: rng => rng.int(4, 9), rate: rng => dec(rng.pick([1200, 1250, 1400, 1550, 1625, 1800, 2000]), 2),
  },
  {
    money: false, text: (q, t) => `A car goes ${t} miles on ${q} gallons of gas. How many miles is that per gallon?`,
    amount: rng => rng.int(4, 12), rate: rng => (rng.next() < 0.7 ? W(rng.pick([20, 22, 25, 28, 30, 32, 35, 40])) : dec(rng.pick([225, 245, 275, 305]), 1)),
  },
]

/** "6 pounds cost $4.50. What is the price per pound?": half typed, half choices (decOpWrongs and the wrong-way division). */
function rateItem(rng: Rng, n: ChoiceCount): Made {
  const kind = rng.pick(RATE_KINDS)
  const amount = W(kind.amount(rng)), rate = kind.rate(rng)
  const total = decMul(rate, amount)
  const totalWritten = kind.money ? dec(centsOf(total), 2) : total
  const prompt = kind.text(String(amount.units), kind.money ? moneyLabel(total) : decLabel(total))
  const b0 = { skillId: RATE, format: 'symbolic' as const, prompt, decOperands: { a: totalWritten, b: amount, op: '÷' as const }, ratioPctOperands: { kind: 'rate' as const, total: totalWritten, amount } }
  if (rng.next() < 0.5) {
    return kind.money ? { ...b0, speak: speakMath(prompt), answer: { kind: 'money', cents: centsOf(rate) } } : decTypedMade(b0, rate)
  }
  const maxPlaces = kind.money ? 2 : 3
  // On money the point-ignored quotient ($450 ÷ 6 = $75.00 a pound) is left out, as in decimalWords.
  const wrongs = keep([...rateWrongs(totalWritten, amount), ...decOpWrongs(totalWritten, amount, '÷').filter(w => !(kind.money && w.error === 'wholeNumberThinking'))], maxPlaces)
  return decChoiceMade(b0, rng, rate, wrongs, n, kind.money ? moneyLabel : decLabel, kind.money ? 2 : 0)
}

/** Products sold in two sizes, by the ounce or the pound. */
const PRODUCTS: { name: string; unit: string; units: string; sizes: number[]; centsPerUnit: [number, number] }[] = [
  { name: 'coffee', unit: 'ounce', units: 'ounces', sizes: [10, 12, 16, 24, 30], centsPerUnit: [30, 60] },
  { name: 'laundry soap', unit: 'ounce', units: 'ounces', sizes: [32, 46, 64, 92, 100], centsPerUnit: [8, 18] },
  { name: 'rice', unit: 'pound', units: 'pounds', sizes: [2, 5, 10, 20], centsPerUnit: [90, 180] },
  { name: 'peanut butter', unit: 'ounce', units: 'ounces', sizes: [12, 16, 28, 40], centsPerUnit: [15, 30] },
]

/** A shelf price ending in 9 cents near the target (at least $0.99). */
const shelf = (cents: number): number => Math.max(99, Math.round(cents / 10) * 10 - 1)

/**
 * Two sizes of one product; the better buy (lower price per unit) is usually the bigger size, sometimes the smaller.
 * Exactly two honest choices (R3), whatever the choice-count setting. Prices differ per unit by at least 5%.
 */
function betterBuy(rng: Rng): Made {
  const p = rng.pick(PRODUCTS)
  for (;;) {
    const [s1, s2] = rng.shuffle(p.sizes).slice(0, 2).sort((x, y) => x - y)
    const u = rng.int(p.centsPerUnit[0], p.centsPerUnit[1])
    const bigBetter = rng.next() < 0.7
    const d = rng.int(8, 20) / 100
    const c1 = shelf(s1 * u), c2 = shelf(s2 * u * (bigBetter ? 1 - d : 1 + d))
    if (c2 <= c1) continue
    // Per-unit prices c1/s1 and c2/s2 compared exactly by cross-multiplying; at least 5% apart.
    const [x, y] = [c1 * s2, c2 * s1]
    if (Math.abs(x - y) * 20 < Math.min(x, y)) continue
    const label = (s: number, c: number): string => `${s} ${p.units} for ${moneyLabel(dec(c, 2))}`
    const better = x < y ? s1 : s2
    const prompt = `Two sizes of ${p.name} are on the shelf. Which is the better buy, the one that costs less per ${p.unit}?`
    const all = [
      { id: `s${s1}`, label: label(s1, c1), ...(better === s1 ? {} : { error: 'concept' as const }) },
      { id: `s${s2}`, label: label(s2, c2), ...(better === s2 ? {} : { error: 'concept' as const }) },
    ]
    return { skillId: RATE, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: `s${better}` }, choices: rng.shuffle(all) }
  }
}

function solveRate(item: Item): string {
  if (/better buy/.test(item.prompt)) {
    const [x, y] = item.choices!.map(c => { const m = /^(\d+) \w+ for \$([\d,]+\.\d{2})$/.exec(c.label)!; return { id: c.id, size: Number(m[1]), cents: decimalsIn(m[2])[0].units } })
    return x.cents * y.size < y.cents * x.size ? x.id : y.id
  }
  const nums = decimalsIn(item.prompt.replace(/\$[\d,]+\.\d{2}/, ''))
  const money = /\$([\d,]+\.\d{2})/.exec(item.prompt)
  const total = money ? decimalsIn(money[1])[0] : nums[0]
  const amount = money ? nums[0] : nums[1]
  const v = decDiv(total, amount, 6)!
  if (item.answer.kind === 'money') return moneyLabel(v).slice(1)
  return decAnswerFor(item, v)
}

const rateSymbolic: ItemTemplate = {
  id: `${RATE}.symbolic`, skillId: RATE, format: 'symbolic',
  make: (rng, { choices }) => (rng.next() < 0.7 ? rateItem(rng, choices) : betterBuy(rng)),
  solve: solveRate,
}

/** "6 pounds cost $4.50; find the cost of 4 pounds": price per pound, then the cost. Bad line: 2 or 3. */
const rateSpot: ItemTemplate = {
  id: `${RATE}.spotMistake`, skillId: RATE, format: 'spotMistake',
  make(rng) {
    const [unit, units, what, lo, hi] = rng.pick([
      ['pound', 'pounds', 'pounds of cheese', 299, 899], ['yard', 'yards', 'yards of fabric', 199, 899], ['gallon', 'gallons', 'gallons of paint', 1999, 3999],
    ] as const)
    const rate = rng.int(lo, hi), qty = rng.int(2, 9)
    let n = rng.int(2, 12)
    if (n === qty) n++
    const bad = rng.int(2, 3)
    const r = bad === 2 ? rng.pick([rate + 10, rate * 10, rate > 10 ? rate - 10 : rate + 1]) : rate
    const cost = r * n + (bad === 3 ? rng.pick([10, 100, -10].filter(e => r * n + e > 0)) : 0)
    const $ = (c: number): string => moneyLabel(dec(c, 2))
    const lines = [
      `1. Start: ${qty} ${what} cost ${$(rate * qty)}`,
      `2. Price per ${unit}: ${$(rate * qty)} ÷ ${qty} = ${$(r)}`,
      `3. Cost of ${n} ${units}: ${$(r)} × ${n} = ${$(cost)}`,
    ]
    const prompt = `A coworker found the cost of ${n} ${what} one step at a time. Which line has a mistake?`
    return workedRatioMade(RATE, prompt, lines, bad)
  },
  solve: item => {
    const [start, per, cost] = linesOf(item)
    const [qty, total] = decimalsIn(start.body)
    const n = decimalsIn(/^Cost of ([\d,]+)/.exec(cost.label)![1])[0]
    const p = readEq(per.body)
    if (!decEq(p.x, total) || p.op !== '÷' || !decEq(p.y, qty) || !decEq(decMul(p.z, qty), total)) return 'line2'
    const c = readEq(cost.body)
    if (!decEq(c.x, p.z) || c.op !== '×' || !decEq(c.y, n) || !decEq(decMul(c.x, c.y), c.z)) return 'line3'
    throw new Error('no mistake found')
  },
}

// ---------- proportion ----------

const PROPORTION = 'proportion'

/**
 * a : b = c : x with whole a, b, c, workable without a calculator: c a whole number of times a ("scale", x = k × b),
 * b a whole number of times a ("unit", x = u × c), or a of 2 or 4 so x ends in .5, .25 or .75 ("decimal").
 */
function proportionTerms(rng: Rng): { a: number; b: number; c: number; x: Dec } {
  const kind = rng.pick(['scale', 'scale', 'unit', 'decimal'] as const)
  for (;;) {
    let a: number, b: number, c: number
    if (kind === 'scale') { a = rng.int(2, 9); c = a * rng.int(2, 6); b = rng.int(2, 15) }
    else if (kind === 'unit') { a = rng.int(2, 6); b = a * rng.int(2, 5); c = rng.int(3, 20) }
    else { a = rng.pick([2, 4]); b = rng.int(3, 15); c = rng.int(3, 15) }
    if (a === b || c === a || c === b) continue
    const x = decDiv(W(b * c), W(a), 2)
    if (!x || (kind === 'decimal') !== (placesOf(x) > 0)) continue
    return { a, b, c, x }
  }
}

const proportionSymbolic: ItemTemplate = {
  id: `${PROPORTION}.symbolic`, skillId: PROPORTION, format: 'symbolic',
  make(rng, { choices }) {
    const { a, b, c, x } = proportionTerms(rng)
    const prompt = `Find the missing number: ${proportionText(a, b, c)}`
    const base = { skillId: PROPORTION, format: 'symbolic' as const, prompt, speak: speakMissing(prompt), ratioPctOperands: { kind: 'proportion' as const, a: W(a), b: W(b), c: W(c) } }
    if (rng.next() < 0.5) return decTypedMade(base, x)
    return decChoiceMade(base, rng, x, keep(proportionWrongs(W(a), W(b), W(c)), 2), choices)
  },
  solve: item => {
    const m = /([\d,]+) : ([\d,]+) = ([\d,]+) : \?/.exec(item.prompt)!
    const [a, b, c] = [m[1], m[2], m[3]].map(s => decimalsIn(s)[0])
    return decAnswerFor(item, decDiv(decMul(b, c), a, 6)!)
  },
}

/**
 * a : b = c : ? worked by the amount for 1 (b ÷ a, then × c) or by how many times as big (c ÷ a, then b ×). Bad line 2:
 * a slip, or the division the wrong way round; bad line 3: a slip in the product. Line 3 always uses line 2's number.
 */
const proportionSpot: ItemTemplate = {
  id: `${PROPORTION}.spotMistake`, skillId: PROPORTION, format: 'spotMistake',
  make(rng) {
    for (;;) {
      const a = rng.pick([2, 4, 5, 10]), b = rng.int(2, 15), c = rng.int(2, 30)
      if (a === b || c === a || c === b) continue
      const perOne = rng.next() < 0.5
      const [p, q] = perOne ? [b, a] : [c, a]
      const r = decDiv(W(p), W(q), 2)
      if (!r || placesOf(r) === 0 && rng.next() < 0.5) continue // mostly a decimal step
      const bad = rng.int(2, 3)
      let shown = r
      let line2 = `${formatNumber(p)} ÷ ${q}`
      if (bad === 2) {
        const flipped = decDiv(W(q), W(p), 2)
        if (flipped && !decEq(flipped, r) && rng.next() < 0.5) { line2 = `${q} ÷ ${formatNumber(p)}`; shown = flipped }
        else shown = decAdd(r, rng.pick([dec(1, 0), dec(5, 1)]))
      }
      const other = perOne ? c : b
      const product = decMul(shown, W(other))
      const result = bad === 3 ? decAdd(product, rng.pick([W(1), W(2), W(10)])) : product
      const label2 = perOne ? 'For each 1' : 'How many times as big'
      const line3 = perOne ? `${decLabel(shown)} × ${formatNumber(c)}` : `${formatNumber(b)} × ${decLabel(shown)}`
      const lines = [
        `1. Start: ${proportionText(a, b, c)}`,
        `2. ${label2}: ${line2} = ${decLabel(shown)}`,
        `3. Multiply: ${line3} = ${decLabel(result)}`,
      ]
      return workedRatioMade(PROPORTION, 'A coworker found the missing number one step at a time. Which line has a mistake?', lines, bad)
    }
  },
  solve: item => {
    const [start, two, three] = linesOf(item)
    const m = /^([\d,]+) : ([\d,]+) = ([\d,]+) : \?$/.exec(start.body)!
    const [a, b, c] = [m[1], m[2], m[3]].map(s => decimalsIn(s)[0])
    const perOne = two.label === 'For each 1'
    const s = /^([\d,]+(?:\.\d+)?) ÷ ([\d,]+(?:\.\d+)?) = ([\d,]+(?:\.\d+)?)$/.exec(two.body)!
    const [p, q, r] = [s[1], s[2], s[3]].map(t => decimalsIn(t)[0])
    const [wantP, wantQ] = perOne ? [b, a] : [c, a]
    if (!decEq(p, wantP) || !decEq(q, wantQ) || !decEq(decMul(r, q), p)) return 'line2'
    const t = readEq(three.body)
    const [factor, other] = perOne ? [t.x, t.y] : [t.y, t.x]
    if (!decEq(factor, r) || !decEq(other, perOne ? c : b) || !decEq(decMul(t.x, t.y), t.z)) return 'line3'
    throw new Error('no mistake found')
  },
}

/** ratio-meaning, unit-rate and proportion (non-word formats). */
export const RATIO_TEMPLATES: ItemTemplate[] = [meaningTable, meaningSymbolic, rateSymbolic, rateSpot, proportionSymbolic, proportionSpot]
