import type { Rng } from '../rng'
import type { Choice, Frac, Item } from '../types'
import { parseFraction } from '../answers'
import { divF, fracText, mulF } from '../fractions'
import { speakMath } from '../speakMath'
import { buildChoices, choiceIdFor, formatNumber, lineChoices } from './distractors'
import type { Wrong } from './distractors'
import { choiceWithValue, coprimeNum, fracChoiceMade } from './fractionCommon'
import type { FracWrong } from './fractionCommon'
import type { ChoiceCount, ItemTemplate } from './generator'
import { toWords } from './numberSense'
import type { Made } from './wholeOpsCommon'

/**
 * Picking a unit, and customary and metric conversions (non-word formats). Customary answers are whole numbers or
 * fractions (18 inches = 1 1/2 feet); metric answers are whole numbers only (spec §8.1: no decimals). Each solve()
 * re-reads the amounts and unit names from the prompt or the worked lines.
 */

const W = (whole: number): Frac => ({ whole, num: 0, den: 1 })
const top = (f: Frac): number => f.whole * f.den + f.num
const isWhole = (f: Frac): boolean => f.num === 0
const num = (s: string): number => Number(s.replace(/,/g, ''))

/** A conversion between a small unit and a big one: `factor` small units make one big unit. */
interface Conv { small: [string, string]; big: [string, string]; factor: number; dens: number[] }

/** Spec ranges: 12 in/ft, 3 ft/yd, 16 oz/lb, 2 cup/pt, 2 pt/qt, 4 qt/gal, 60 min/hr, 24 hr/day. dens: fraction parts of a big unit that come out whole. */
export const CUSTOMARY: Conv[] = [
  { small: ['inch', 'inches'], big: ['foot', 'feet'], factor: 12, dens: [2, 3, 4] },
  { small: ['foot', 'feet'], big: ['yard', 'yards'], factor: 3, dens: [3] },
  { small: ['ounce', 'ounces'], big: ['pound', 'pounds'], factor: 16, dens: [2, 4] },
  { small: ['cup', 'cups'], big: ['pint', 'pints'], factor: 2, dens: [2] },
  { small: ['pint', 'pints'], big: ['quart', 'quarts'], factor: 2, dens: [2] },
  { small: ['quart', 'quarts'], big: ['gallon', 'gallons'], factor: 4, dens: [2, 4] },
  { small: ['minute', 'minutes'], big: ['hour', 'hours'], factor: 60, dens: [2, 3, 4] },
  { small: ['hour', 'hours'], big: ['day', 'days'], factor: 24, dens: [2, 3, 4] },
]

export const METRIC: Conv[] = [
  { small: ['millimeter', 'millimeters'], big: ['centimeter', 'centimeters'], factor: 10, dens: [] },
  { small: ['centimeter', 'centimeters'], big: ['meter', 'meters'], factor: 100, dens: [] },
  { small: ['meter', 'meters'], big: ['kilometer', 'kilometers'], factor: 1000, dens: [] },
  { small: ['millimeter', 'millimeters'], big: ['meter', 'meters'], factor: 1000, dens: [] },
  { small: ['gram', 'grams'], big: ['kilogram', 'kilograms'], factor: 1000, dens: [] },
  { small: ['milliliter', 'milliliters'], big: ['liter', 'liters'], factor: 1000, dens: [] },
]

/** "1 foot", "3/4 hour", "1 1/2 hours", "3,000 meters": plural above one. */
const qty = (amount: Frac, [one, many]: [string, string]): string =>
  `${isWhole(amount) ? formatNumber(amount.whole) : fracText(amount)} ${top(amount) > amount.den ? many : one}`

/** Converts an amount: toSmall multiplies by the factor, otherwise divides. Result simplified, mixed. */
const convert = (amount: Frac, factor: number, toSmall: boolean): Frac => (toSmall ? mulF(amount, W(factor)) : divF(amount, W(factor)))

// ---------- unit-conversion distractors ----------

/** Factors people mix up (12 ↔ 10 ↔ 16 ↔ 8, and the nearby customary ones). 60 is handled by hundredMinutes. */
const WRONG_FACTORS: Record<number, number[]> = { 12: [10, 16], 16: [12, 10, 8], 8: [12, 16, 10], 10: [12], 3: [12], 2: [4], 4: [2, 8], 24: [12, 60] }

/** The conversion done the wrong way round: multiplied instead of divided, or divided instead of multiplied. */
export const invertedConversion = (amount: Frac, factor: number, toSmall: boolean): FracWrong =>
  ({ value: convert(amount, factor, !toSmall), error: 'unitConversion' })

/** The conversion done with a wrong factor (10 inches in a foot, 12 ounces in a pound …). */
export const wrongFactor = (amount: Frac, factor: number, toSmall: boolean): FracWrong[] =>
  (WRONG_FACTORS[factor] ?? []).map(f => ({ value: convert(amount, f, toSmall), error: 'unitConversion' }))

/** Hours and minutes converted with 100 minutes in an hour. */
export const hundredMinutes = (amount: Frac, toSmall: boolean): FracWrong =>
  ({ value: convert(amount, 100, toSmall), error: 'unitConversion' })

/** A metric answer off by a power of ten (×10, ÷10, ×100, ÷100), whole results only. */
export function powerOfTenOff(correct: number): Wrong[] {
  const out: Wrong[] = [{ value: correct * 10, error: 'placeValue' }, { value: correct * 100, error: 'placeValue' }]
  if (correct % 10 === 0) out.push({ value: correct / 10, error: 'placeValue' })
  if (correct % 100 === 0) out.push({ value: correct / 100, error: 'placeValue' })
  return out
}

/** A conversion as fraction operands, for classifying typed slips: amount × factor (to the small unit) or amount ÷ factor. */
export const conversionOperands = (amount: Frac, factor: number, toSmall: boolean): { a: Frac; b: Frac; op: '×' | '÷' } =>
  ({ a: amount, b: W(factor), op: toSmall ? '×' : '÷' })

/** Every unit-conversion distractor for a customary conversion. */
export const customaryWrongs = (amount: Frac, factor: number, toSmall: boolean): FracWrong[] =>
  [invertedConversion(amount, factor, toSmall), ...wrongFactor(amount, factor, toSmall), ...(factor === 60 ? [hundredMinutes(amount, toSmall)] : [])]

/**
 * Metric distractors for a whole amount: off by a power of ten (placeValue); the conversion done the wrong way round,
 * when that is a whole number. Ruling R16: when the two give the same number (mm ↔ cm), it is tagged unitConversion.
 */
export function metricWrongs(amount: number, factor: number, toSmall: boolean): Wrong[] {
  const inverted = invertedConversion(W(amount), factor, toSmall)
  const invertedWhole = isWhole(inverted.value) ? inverted.value.whole : null
  const answer = toSmall ? amount * factor : amount / factor
  return [
    ...(invertedWhole !== null ? [{ value: invertedWhole, error: inverted.error }] : []),
    ...powerOfTenOff(answer).filter(w => w.value !== invertedWhole),
  ]
}

// ---------- reading conversions back (solve) ----------

/** The conversion between two unit names (either order, singular or plural), and whether it goes to the small unit. */
function lookup(table: Conv[], from: string, to: string): { factor: number; toSmall: boolean } {
  for (const c of table) {
    if (c.big.includes(from) && c.small.includes(to)) return { factor: c.factor, toSmall: true }
    if (c.small.includes(from) && c.big.includes(to)) return { factor: c.factor, toSmall: false }
  }
  throw new Error(`no conversion from ${from} to ${to}`)
}

const CHANGE_RE = /^Change (.+) ([a-z]+) to ([a-z]+)\.$/

function solveChange(table: Conv[], item: Item): Frac {
  const m = CHANGE_RE.exec(item.prompt)
  if (!m) throw new Error(`cannot read "${item.prompt}"`)
  const amount = parseFraction(m[1].replace(/,/g, ''))!
  const { factor, toSmall } = lookup(table, m[2], m[3])
  return convert(amount, factor, toSmall)
}

const fracSolve = (item: Item, v: Frac): string => (item.answer.kind === 'choice' ? choiceWithValue(item, v) : fracText(v))

/** "Line one. …" for every worked line. */
const speakWorked = (lines: string[]): string =>
  lines.map(l => { const m = /^(\d+)\. (.*)$/.exec(l)!; return `Line ${toWords(Number(m[1]))}. ${speakMath(m[2]).replace(/\.$/, '')}.` }).join(' ')

function spotMade(skillId: string, prompt: string, lines: string[], bad: number): Made {
  return {
    skillId, format: 'spotMistake', prompt,
    speak: `${speakMath(prompt)} ${speakWorked(lines)}`,
    answer: { kind: 'choice', choiceId: `line${bad}` },
    choices: lineChoices(lines.length, bad),
    visual: { kind: 'worked', lines },
  }
}

// ---------- units-choose ----------

const CHOOSE = 'units-choose'

/** A thing to measure, the one sensible unit, and units that are far too small, far too big or measure something else. */
const THINGS: { thing: string; right: string; wrongs: string[] }[] = [
  { thing: 'the length of a kitchen table', right: 'feet', wrongs: ['miles', 'pounds', 'gallons'] },
  { thing: 'the distance between two cities', right: 'miles', wrongs: ['inches', 'ounces', 'cups'] },
  { thing: 'the length of a pencil', right: 'inches', wrongs: ['miles', 'yards', 'gallons'] },
  { thing: 'the weight of a newborn baby', right: 'pounds', wrongs: ['tons', 'miles', 'cups'] },
  { thing: 'the weight of a loaded truck', right: 'tons', wrongs: ['ounces', 'inches', 'cups'] },
  { thing: 'the amount of gas in a car tank', right: 'gallons', wrongs: ['teaspoons', 'pounds', 'feet'] },
  { thing: 'the amount of milk in a recipe', right: 'cups', wrongs: ['tons', 'miles', 'yards'] },
  { thing: 'the length of an ant', right: 'millimeters', wrongs: ['kilometers', 'liters', 'kilograms'] },
  { thing: 'the distance a truck drives in a day', right: 'kilometers', wrongs: ['millimeters', 'centimeters', 'grams'] },
  { thing: 'the amount of medicine in a spoon', right: 'milliliters', wrongs: ['liters', 'kilograms', 'meters'] },
  { thing: 'the weight of a paper clip', right: 'grams', wrongs: ['kilograms', 'liters', 'kilometers'] },
]

/** Unlabelled dials (gauge unit ''): the student says which unit the numbers must be in. */
const DIALS: { label: string; story: string; right: string; wrongs: string[]; min: number; max: number; step: number; labelEvery: number; values: [number, number] }[] = [
  { label: 'Bathroom scale', story: 'A man steps on a bathroom scale.', right: 'pounds', wrongs: ['ounces', 'tons', 'feet'], min: 0, max: 300, step: 10, labelEvery: 50, values: [11, 25] },
  { label: 'Kitchen scale', story: 'A bag of flour sits on a kitchen scale.', right: 'grams', wrongs: ['kilograms', 'tons', 'liters'], min: 0, max: 1000, step: 50, labelEvery: 200, values: [2, 18] },
  { label: 'Speedometer', story: 'A car drives down a city street.', right: 'miles per hour', wrongs: ['feet per hour', 'miles per minute', 'gallons per hour'], min: 0, max: 100, step: 5, labelEvery: 20, values: [5, 9] },
]

const unitChoiceId = (u: string): string => `u-${u.replace(/\s+/g, '-')}`

function unitChoices(rng: Rng, right: string, wrongs: string[], n: ChoiceCount): Choice[] {
  const picked = rng.shuffle(wrongs).slice(0, n - 1)
  return rng.shuffle([{ id: unitChoiceId(right), label: right }, ...picked.map(u => ({ id: unitChoiceId(u), label: u, error: 'concept' as const }))])
}

const chooseSymbolic: ItemTemplate = {
  id: `${CHOOSE}.symbolic`, skillId: CHOOSE, format: 'symbolic',
  make(rng, { choices }) {
    const t = rng.pick(THINGS)
    const prompt = `Which unit makes the most sense for measuring ${t.thing}?`
    return { skillId: CHOOSE, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: unitChoiceId(t.right) }, choices: unitChoices(rng, t.right, t.wrongs, choices) }
  },
  solve: item => unitChoiceId(THINGS.find(t => item.prompt.includes(t.thing))!.right),
}

const chooseVisual: ItemTemplate = {
  id: `${CHOOSE}.visual`, skillId: CHOOSE, format: 'visual',
  make(rng, { choices }) {
    const d = rng.pick(DIALS)
    const prompt = `${d.story} Which unit is the ${d.label.toLowerCase()} most likely showing?`
    return {
      skillId: CHOOSE, format: 'visual', prompt, speak: speakMath(prompt),
      answer: { kind: 'choice', choiceId: unitChoiceId(d.right) }, choices: unitChoices(rng, d.right, d.wrongs, choices),
      visual: { kind: 'gauge', label: d.label, min: d.min, max: d.max, step: d.step, labelEvery: d.labelEvery, value: d.step * rng.int(d.values[0], d.values[1]), unit: '' },
    }
  },
  solve: item => {
    if (item.visual?.kind !== 'gauge') throw new Error('no dial')
    const label = item.visual.label
    return unitChoiceId(DIALS.find(d => d.label === label)!.right)
  },
}

// ---------- units-customary ----------

const CUST = 'units-customary'

const customarySymbolic: ItemTemplate = {
  id: `${CUST}.symbolic`, skillId: CUST, format: 'symbolic',
  make(rng, { choices }) {
    const c = rng.pick(CUSTOMARY)
    const toSmall = rng.next() < 0.5
    // q is the amount in the big unit: whole, or a mixed number / fraction whose small-unit amount is whole.
    let q: Frac
    if (rng.next() < 0.4) q = W(rng.int(2, 9))
    else {
      const den = rng.pick(c.dens)
      q = { whole: rng.int(toSmall ? 1 : 0, 4), num: coprimeNum(rng, den), den }
    }
    const small = W(top(q) * c.factor / q.den)
    const [from, to, amount, answer] = toSmall ? [c.big, c.small, q, small] : [c.small, c.big, small, q]
    const prompt = `Change ${qty(amount, from)} to ${to[1]}.`
    const base = { skillId: CUST, format: 'symbolic' as const, prompt, fracOperands: conversionOperands(amount, c.factor, toSmall) }
    if (rng.next() < 0.6) {
      return { ...base, speak: speakMath(prompt), answer: isWhole(answer) ? { kind: 'number', value: answer.whole } : { kind: 'fraction', value: answer } }
    }
    return fracChoiceMade(base, rng, answer, customaryWrongs(amount, c.factor, toSmall), choices)
  },
  solve: item => fracSolve(item, solveChange(CUSTOMARY, item)),
}

/** Chains of customary units, biggest first. */
const CHAINS: string[][] = [['gallon', 'quart', 'pint', 'cup'], ['yard', 'foot', 'inch'], ['day', 'hour', 'minute']]
const names = (singular: string): [string, string] => CUSTOMARY.flatMap(c => [c.small, c.big]).find(n => n[0] === singular)!
const factorBetween = (big: string, small: string): number => CUSTOMARY.find(c => c.big[0] === big && c.small[0] === small)!.factor

/** "2 gallons = 2 × 4 quarts = 8 quarts" / "48 cups = 48 ÷ 2 pints = 24 pints". */
const CHAIN_LINE = /^(\d+)\. ([\d,]+) ([a-z]+) = ([\d,]+) ([×÷]) (\d+) ([a-z]+) = ([\d,]+) ([a-z]+)$/

const customarySpot: ItemTemplate = {
  id: `${CUST}.spotMistake`, skillId: CUST, format: 'spotMistake',
  make(rng) {
    for (;;) {
      const chain = rng.pick(CHAINS)
      const down = rng.next() < 0.5
      const units = down ? chain : [...chain].reverse()
      const factors = units.slice(1).map((u, i) => (down ? factorBetween(units[i], u) : factorBetween(u, units[i])))
      const start = down ? rng.int(2, 6) : rng.int(2, 6) * factors.reduce((a, b) => a * b, 1)
      const bad = rng.int(1, factors.length)
      const lines: string[] = []
      let at = start, ok = true
      factors.forEach((f, i) => {
        const k = i + 1
        let shownF = f
        let times = down
        let result = down ? at * f : at / f
        if (k === bad) {
          // A wrong factor (half the time), × and ÷ swapped (a quarter), or a times/divide slip (a quarter).
          const kind = rng.next()
          if (kind < 0.5) shownF = rng.pick(f === 60 ? [100] : WRONG_FACTORS[f])
          else if (kind < 0.75) times = !down
          result = times ? at * shownF : at / shownF
          if (kind >= 0.75) result += rng.pick(down ? [f, -f] : [1, -1])
        }
        if (!Number.isInteger(result) || result <= 0) ok = false
        lines.push(`${k}. ${qty(W(at), names(units[i]))} = ${formatNumber(at)} ${times ? '×' : '÷'} ${shownF} ${names(units[k])[1]} = ${qty(W(result), names(units[k]))}`)
        at = result
      })
      if (!ok) continue
      const prompt = `Here is the work to change ${qty(W(start), names(units[0]))} to ${names(units[units.length - 1])[1]}. Which line has a mistake?`
      return spotMade(CUST, prompt, lines, bad)
    }
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    for (const line of item.visual.lines) {
      const m = CHAIN_LINE.exec(line)
      if (!m) throw new Error(`cannot read "${line}"`)
      const [a, b, f, r] = [num(m[2]), num(m[4]), Number(m[6]), num(m[8])]
      const { factor, toSmall } = lookup(CUSTOMARY, m[3], m[9])
      const opRight = (m[5] === '×') === toSmall
      if (a !== b || f !== factor || !opRight || (toSmall ? a * f : a / f) !== r) return `line${m[1]}`
    }
    throw new Error('no mistake found')
  },
}

// ---------- units-metric ----------

const MET = 'units-metric'

const metricSymbolic: ItemTemplate = {
  id: `${MET}.symbolic`, skillId: MET, format: 'symbolic',
  make(rng, { choices }) {
    const c = rng.pick(METRIC)
    const toSmall = rng.next() < 0.5
    const q = rng.next() < 0.7 ? rng.int(1, 9) : rng.int(10, 40)
    const [from, to, amount, answer] = toSmall ? [c.big, c.small, q, q * c.factor] : [c.small, c.big, q * c.factor, q]
    const prompt = `Change ${qty(W(amount), from)} to ${to[1]}.`
    const fracOperands = conversionOperands(W(amount), c.factor, toSmall)
    if (rng.next() < 0.6) return { skillId: MET, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'number', value: answer }, fracOperands }
    return { skillId: MET, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: choiceIdFor(answer) }, choices: buildChoices(rng, answer, metricWrongs(amount, c.factor, toSmall), choices), fracOperands }
  },
  solve: item => {
    const v = solveChange(METRIC, item)
    if (!isWhole(v)) throw new Error(`metric answer is not whole: ${fracText(v)}`)
    return item.answer.kind === 'choice' ? choiceIdFor(v.whole) : String(v.whole)
  },
}

/** Mixed metric amounts added up in the small unit. */
const SUMS: Conv[] = [METRIC[1], METRIC[2], METRIC[4], METRIC[5]]
/** "1. 2 kilograms 300 grams = 2,000 grams + 300 grams = 2,300 grams" or "3. 2,300 grams + 1,900 grams = 4,200 grams". */
const SUM_LINE = /^(\d+)\. (?:([\d,]+) ([a-z]+) ([\d,]+) ([a-z]+) = )?([\d,]+) ([a-z]+) \+ ([\d,]+) ([a-z]+) = ([\d,]+) ([a-z]+)$/

const metricSpot: ItemTemplate = {
  id: `${MET}.spotMistake`, skillId: MET, format: 'spotMistake',
  make(rng) {
    const c = rng.pick(SUMS)
    const step = c.factor === 100 ? 5 : 50
    const parts = [0, 1].map(() => ({ big: rng.int(1, 9), small: step * rng.int(1, c.factor / step - 1) }))
    const bad = rng.int(1, 3)
    const totals: number[] = []
    const lines = parts.map((p, i) => {
      // A wrong line converts the big unit with a factor ten times too small (1 kilogram = 100 grams).
      const conv = p.big * (i + 1 === bad ? c.factor / 10 : c.factor)
      totals.push(conv + p.small)
      return `${i + 1}. ${qty(W(p.big), c.big)} ${qty(W(p.small), c.small)} = ${qty(W(conv), c.small)} + ${qty(W(p.small), c.small)} = ${qty(W(conv + p.small), c.small)}`
    })
    const sum = totals[0] + totals[1] + (bad === 3 ? rng.pick([c.factor, -c.factor, c.factor / 10]) : 0)
    lines.push(`3. ${qty(W(totals[0]), c.small)} + ${qty(W(totals[1]), c.small)} = ${qty(W(sum), c.small)}`)
    const amounts = parts.map(p => `${qty(W(p.big), c.big)} ${qty(W(p.small), c.small)}`)
    const prompt = `Find the total of ${amounts[0]} and ${amounts[1]} in ${c.small[1]}. Which line of the work has a mistake?`
    return spotMade(MET, prompt, lines, bad)
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const results: number[] = []
    for (const line of item.visual.lines) {
      const m = SUM_LINE.exec(line)
      if (!m) throw new Error(`cannot read "${line}"`)
      const [a, b, r] = [num(m[6]), num(m[8]), num(m[10])]
      let ok = a + b === r
      if (m[2] !== undefined) {
        const { factor } = lookup(METRIC, m[3], m[5])
        ok = ok && a === num(m[2]) * factor && b === num(m[4])
      } else ok = ok && a === results[0] && b === results[1]
      if (!ok) return `line${m[1]}`
      results.push(r)
    }
    throw new Error('no mistake found')
  },
}

export const UNIT_TEMPLATES: ItemTemplate[] = [chooseVisual, chooseSymbolic, customarySymbolic, customarySpot, metricSymbolic, metricSpot]
