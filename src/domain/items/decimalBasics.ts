import type { Rng } from '../rng'
import type { Choice, Dec, Frac, Item, VisualSpec } from '../types'
import { parseFraction } from '../answers'
import { gcd } from '../math'
import { dec, decAdd, decCmp, decDiv, decEq, decLabel, decMul, decNorm, decSub, decToFrac, fracToDec } from '../decimals'
import { fracText, fracValueEq } from '../fractions'
import { speakMath } from '../speakMath'
import type { ChoiceCount, ItemTemplate } from './generator'
import { fromWords } from './numberSense'
import { choiceWithValue, coprimeNum, fracChoiceMade } from './fractionCommon'
import type { FracWrong } from './fractionCommon'
import {
  PLACE_NAMES, decAnswerFor, decChoiceId, decChoiceMade, decShown, decTypedMade, decWords, decimalsIn, longerIsLarger,
  placesOf, randDec, shiftWrong, withPlaces, workedMade,
} from './decimalCommon'
import type { DecWrong } from './decimalCommon'
import { formatNumber } from './distractors'

const F = (num: number, den: number): Frac => ({ whole: 0, num, den })
const pow = (k: number): number => 10 ** k
export const capital = (s: string): string => s[0].toUpperCase() + s.slice(1)

// ---------- dec-meaning ----------

const MEANING = 'dec-meaning'

const meaningVisual: ItemTemplate = {
  id: `${MEANING}.visual`, skillId: MEANING, format: 'visual',
  make(rng, { choices }) {
    const grids = rng.next() < 0.25 ? 2 : 1
    let shaded = (grids - 1) * 100 + rng.int(1, 99)
    if (shaded % 10 === 0 && rng.next() < 0.5) shaded += rng.int(1, 9) // mostly hundredths; some tenths
    const visual: VisualSpec = { kind: 'grid100', shaded, ...(grids > 1 ? { grids } : {}) }
    const prompt = grids > 1
      ? 'Each grid is 1 whole, split into 100 equal squares. What decimal is shaded?'
      : 'The grid is 1 whole, split into 100 equal squares. What decimal is shaded?'
    const base = { skillId: MEANING, format: 'visual' as const, prompt, visual }
    const v = dec(shaded, 2)
    if (rng.next() < 0.5) return decTypedMade(base, v)
    const wrongs: DecWrong[] = [shiftWrong(v, 1), shiftWrong(v, -1)]
    if (grids === 1) wrongs.push({ value: dec(100 - shaded, 2), error: 'concept' }) // the unshaded part
    return decChoiceMade(base, rng, v, wrongs, choices)
  },
  solve: item => {
    if (item.visual?.kind !== 'grid100') throw new Error('no grid')
    return decAnswerFor(item, dec(item.visual.shaded, 2))
  },
}

/** A value to name in words: 1–3 places, sometimes with a whole part. */
const meaningValue = (rng: Rng): Dec => randDec(rng, 0, rng.next() < 0.3 ? 9 : 0, rng.int(1, 3))

/**
 * Wrong values for naming a decimal: the digits read as a whole number, and a place off either way (only up to
 * thousandths). The whole-number reading is listed first, so for one place (0.7 -> seven, also 0.7 × 10) it keeps
 * that tag on every seed.
 */
export function namingWrongs(v: Dec): DecWrong[] {
  const n = decNorm(v)
  const out: DecWrong[] = [{ value: dec(n.units, 0), error: 'wholeNumberThinking' }, shiftWrong(n, 1)]
  if (n.places < 3) out.push(shiftWrong(n, -1))
  return out
}

/** "two and five tenths" -> 2.5 (independent of decWords). */
export function wordsToDec(words: string): Dec {
  const m = /^(?:(.+?) and )?(.+) (tenth|hundredth|thousandth)s?$/.exec(words)
  if (!m) return dec(fromWords(words), 0)
  const places = (PLACE_NAMES as readonly string[]).indexOf(m[3])
  return dec((m[1] ? fromWords(m[1]) : 0) * pow(places) + fromWords(m[2]), places)
}

const meaningSymbolic: ItemTemplate = {
  id: `${MEANING}.symbolic`, skillId: MEANING, format: 'symbolic',
  make(rng, { choices }) {
    const v = meaningValue(rng)
    const kind = rng.pick(['toWords', 'toDigits', 'writeDigits'] as const)
    if (kind === 'toWords') {
      // Hand-written speech (spec §8.3): the number is read as digits, never as the words that answer it.
      const prompt = `Which words name ${decLabel(v)}?`
      return decChoiceMade({ skillId: MEANING, format: 'symbolic', prompt, speak: `Which words name ${speakMath(decLabel(v))}?` },
        rng, v, namingWrongs(v), choices, x => capital(decWords(x)))
    }
    if (kind === 'toDigits') {
      return decChoiceMade({ skillId: MEANING, format: 'symbolic', prompt: `Which decimal is ${decWords(v)}?` }, rng, v, namingWrongs(v), choices)
    }
    return decTypedMade({ skillId: MEANING, format: 'symbolic', prompt: `Write ${decWords(v)} as a decimal.` }, v)
  },
  solve: item => {
    const p = item.prompt
    let m = /^Which words name (.+)\?$/.exec(p)
    if (m) return decChoiceId(decimalsIn(m[1])[0])
    m = /^(?:Which decimal is (.+)\?|Write (.+) as a decimal\.)$/.exec(p)
    if (m) return decAnswerFor(item, wordsToDec(m[1] ?? m[2]))
    throw new Error(`unknown prompt: ${p}`)
  },
}

// ---------- dec-compare ----------

const COMPARE = 'dec-compare'
const FIRST = 'first', SECOND = 'second', EQUAL = 'equal', ARROW = 'arrow'

/** Two decimals as written: longer but smaller (0.5, 0.45), equal (0.5, 0.50), longer and larger, or the same length. */
function comparePair(rng: Rng): [Dec, Dec] {
  const kind = rng.pick(['longerSmaller', 'longerSmaller', 'equal', 'longerLarger', 'sameLength'] as const)
  const s = rng.int(1, 2)
  const w = rng.next() < 0.4 ? rng.int(1, 20) : 0
  const short = randDec(rng, 0, 0, s).units
  const u = rng.int(1, 9)
  let a: Dec, b: Dec
  switch (kind) {
    case 'longerSmaller': a = dec(short, s); b = dec((short - 1) * 10 + u, s + 1); break
    case 'equal': a = dec(short, s); b = dec(short * 10, s + 1); break
    case 'longerLarger': a = dec(short, s); b = dec(short * 10 + u, s + 1); break
    case 'sameLength': {
      a = dec(short, s)
      let other = randDec(rng, 0, 0, s).units
      if (other === short) other = short === 1 ? short + 1 : short - 1
      b = dec(other, s)
      break
    }
  }
  const addWhole = (x: Dec): Dec => dec(w * pow(x.places) + x.units, x.places)
  const pair: [Dec, Dec] = [addWhole(a), addWhole(b)]
  return rng.next() < 0.5 ? pair : [pair[1], pair[0]]
}

/**
 * "Which is greater?" choices: the two numbers and "They are equal" (at most three, so n = 4 gives three). Picking a
 * number of a different length that is not the greater one is whole-number thinking (longer or shorter "is larger"); the
 * longer-is-larger pick is kept first when there is room for only one wrong choice. Other wrong picks are concept errors.
 */
function compareChoices(rng: Rng, opts: { id: string; label: string; value: Dec; written: Dec }[], n: ChoiceCount): { choices: Choice[]; correctId: string } {
  const [x, y] = opts
  const c = decCmp(x.value, y.value)
  const correctId = c > 0 ? x.id : c < 0 ? y.id : EQUAL
  const trap = x.written.places !== y.written.places ? longerIsLarger(x.written, y.written).value : null
  const all: (Choice & { lead?: boolean })[] = [
    ...opts.map(o => ({ id: o.id, label: o.label, error: x.written.places !== y.written.places ? 'wholeNumberThinking' as const : 'concept' as const, lead: o.written === trap })),
    { id: EQUAL, label: 'They are equal', error: 'concept' as const },
  ]
  const right = all.find(o => o.id === correctId)!
  const wrongs = rng.shuffle(all.filter(o => o !== right)).sort((p, q) => Number(!!q.lead) - Number(!!p.lead))
  const clean = ({ lead: _l, ...rest }: Choice & { lead?: boolean }): Choice => rest
  const { error: _e, ...rightClean } = clean(right)
  return { choices: rng.shuffle([rightClean, ...wrongs.slice(0, Math.min(n, 3) - 1).map(clean)]), correctId }
}

const compareSymbolic: ItemTemplate = {
  id: `${COMPARE}.symbolic`, skillId: COMPARE, format: 'symbolic',
  make(rng, { choices }) {
    const [a, b] = comparePair(rng)
    const prompt = `Which is greater: ${decShown(a)} or ${decShown(b)}?`
    const built = compareChoices(rng, [
      { id: FIRST, label: decShown(a), value: a, written: a },
      { id: SECOND, label: decShown(b), value: b, written: b },
    ], choices)
    return { skillId: COMPARE, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: built.correctId }, choices: built.choices }
  },
  solve: item => {
    const [a, b] = decimalsIn(item.prompt)
    const c = decCmp(a, b)
    return c > 0 ? FIRST : c < 0 ? SECOND : EQUAL
  },
}

/** A number line in 10 equal steps: a whole to the next (tenths), or a tenth to the next (hundredths). */
function lineSpec(rng: Rng): { min: Dec; max: Dec; step: Dec; mark: number } {
  const mark = rng.int(1, 9)
  if (rng.next() < 0.4) {
    const w = rng.int(0, 9)
    return { min: dec(w, 0), max: dec(w + 1, 0), step: dec(1, 1), mark }
  }
  const t = rng.int(0, 99)
  return { min: dec(t, 1), max: dec(t + 1, 1), step: dec(1, 2), mark }
}

/** Value at tick `mark` of a decimalLine (exact). */
function lineValue(v: VisualSpec | undefined): Dec {
  if (v?.kind !== 'decimalLine') throw new Error('no decimal line')
  const step = decDiv(decSub(v.max, v.min), dec(v.ticks, 0), 6)!
  return decAdd(v.min, decMul(step, dec(v.mark, 0)))
}

/** A number to set against the arrow's value: of a different length, or the same value with a trailing zero. */
function comparedTo(rng: Rng, v: Dec, step: Dec): Dec {
  const p = step.places
  const cands: Dec[] = [withPlaces(v, p + 1)] // equal: 0.7 vs 0.70
  const up = decAdd(v, dec(5, p + 1)), down = decSub(v, dec(5, p + 1))
  cands.push(up, down) // longer, a half step either side: 0.75 / 0.65
  if (p === 2) cands.push(decSub(v, dec(v.units % 10, 2)), decAdd(decSub(v, dec(v.units % 10, 2)), dec(1, 1))) // shorter: 2.3 / 2.4
  return rng.pick(cands)
}

const compareVisual: ItemTemplate = {
  id: `${COMPARE}.visual`, skillId: COMPARE, format: 'visual',
  make(rng, { choices }) {
    const { min, max, step, mark } = lineSpec(rng)
    const visual: VisualSpec = { kind: 'decimalLine', min, max, ticks: 10, mark }
    const v = decAdd(min, decMul(step, dec(mark, 0)))
    const intro = `The number line goes from ${decLabel(min)} to ${decLabel(max)} in equal steps.`
    if (rng.next() < 0.5) {
      const prompt = `${intro} What number is the arrow pointing to?`
      const base = { skillId: COMPARE, format: 'visual' as const, prompt, visual }
      if (rng.next() < 0.4) return decTypedMade(base, v)
      const wrongs: DecWrong[] = [
        { value: decAdd(min, decMul(dec(1, step.places - 1), dec(mark, 0))), error: 'placeValue' }, // counted in the wrong place
        { value: decAdd(min, decMul(dec(1, step.places + 1), dec(mark, 0))), error: 'placeValue' }, // ticks read as the next place
        { value: decSub(max, decMul(step, dec(mark, 0))), error: 'concept' }, // counted from the right-hand end
      ]
      return decChoiceMade(base, rng, v, wrongs, choices)
    }
    const other = comparedTo(rng, v, step)
    const prompt = `${intro} Which is greater: the number at the arrow or ${decShown(other)}?`
    const built = compareChoices(rng, [
      { id: ARROW, label: 'The number at the arrow', value: v, written: decNorm(v) },
      { id: decChoiceId(other), label: decShown(other), value: other, written: other },
    ], choices)
    return { skillId: COMPARE, format: 'visual', prompt, speak: speakMath(prompt), answer: { kind: 'choice', choiceId: built.correctId }, choices: built.choices, visual }
  },
  solve: item => {
    const v = lineValue(item.visual)
    const m = /the arrow or (\d+(?:\.\d+)?)\?$/.exec(item.prompt)
    if (!m) return decAnswerFor(item, v)
    const other = decimalsIn(m[1])[0]
    const c = decCmp(v, other)
    return c > 0 ? ARROW : c < 0 ? decChoiceId(other) : EQUAL
  },
}

// ---------- dec-round ----------

const ROUND = 'dec-round'
const TARGET = ['whole number', 'tenth', 'hundredth'] as const
const DIGIT_NAME = ['ones', 'tenths', 'hundredths'] as const

/** x rounded half up to p places (exact). */
export function roundDec(x: Dec, p: number): Dec {
  const n = decNorm(x)
  if (n.places <= p) return n
  const q = pow(n.places - p)
  const r = Math.floor(n.units / q) + (2 * (n.units % q) >= q ? 1 : 0)
  return dec(r, p)
}
/** x cut to p places. */
const truncDec = (x: Dec, p: number): Dec => { const n = decNorm(x); return n.places <= p ? n : dec(Math.floor(n.units / pow(n.places - p)), p) }

/** A number to round to p places: 1–2 more places than p (at most 3), whole part 0–99 (1–99 for a whole number). */
const roundCase = (rng: Rng, p: number): Dec => randDec(rng, p === 0 ? 1 : 0, 99, Math.min(3, p + rng.int(1, 2)))

export function roundWrongs(x: Dec, p: number): DecWrong[] {
  const t = truncDec(x, p)
  const out: DecWrong[] = [{ value: t, error: 'concept' }, { value: decAdd(t, dec(1, p)), error: 'concept' }]
  for (let q = 0; q <= 2; q++) if (q !== p && q < placesOf(x)) out.push({ value: roundDec(x, q), error: 'placeValue' })
  return out
}

export const centsOf = (x: Dec): number => withPlaces(x, 2).units
/** Dollars to the cent: "$12.30". */
export const moneyLabel = (x: Dec): string => { const c = centsOf(x); return `$${formatNumber(Math.floor(c / 100))}.${String(c % 100).padStart(2, '0')}` }

const roundSymbolic: ItemTemplate = {
  id: `${ROUND}.symbolic`, skillId: ROUND, format: 'symbolic',
  make(rng, { choices }) {
    if (rng.next() < 0.25) {
      // To the nearest cent: dollars with three places; answered in money.
      const x = randDec(rng, 1, 99, 3)
      const prompt = `Round $${decLabel(x)} to the nearest cent.`
      const speak = speakMath(`Round ${decLabel(x)} dollars to the nearest cent.`)
      const r = roundDec(x, 2)
      if (rng.next() < 0.5) return { skillId: ROUND, format: 'symbolic', prompt, speak, answer: { kind: 'money', cents: centsOf(r) } }
      return decChoiceMade({ skillId: ROUND, format: 'symbolic', prompt, speak }, rng, r, roundWrongs(x, 2), choices, moneyLabel, 2)
    }
    const p = rng.int(0, 2)
    const x = roundCase(rng, p)
    const base = { skillId: ROUND, format: 'symbolic' as const, prompt: `Round ${decLabel(x)} to the nearest ${TARGET[p]}.` }
    const r = roundDec(x, p)
    if (rng.next() < 0.5) return decTypedMade(base, r)
    return decChoiceMade(base, rng, r, roundWrongs(x, p), choices)
  },
  solve: item => {
    const m = /^Round \$?([\d,.]+) to the nearest (whole number|tenth|hundredth|cent)\.$/.exec(item.prompt)!
    const x = decimalsIn(m[1])[0]
    const p = m[2] === 'cent' ? 2 : (TARGET as readonly string[]).indexOf(m[2])
    // Independent: half up on the digit after the place.
    const n = decNorm(x), q = pow(n.places - p)
    const r = dec(Math.floor(n.units / q) + (Math.floor((n.units % q) / (q / 10)) >= 5 ? 1 : 0), p)
    if (item.answer.kind === 'money') return `${Math.floor(centsOf(r) / 100)}.${String(centsOf(r) % 100).padStart(2, '0')}`
    return decAnswerFor(item, r)
  },
}

const roundSpot: ItemTemplate = {
  id: `${ROUND}.spotMistake`, skillId: ROUND, format: 'spotMistake',
  make(rng) {
    const p = rng.int(0, 2)
    const x = roundCase(rng, p)
    const n = decNorm(x)
    const H = Math.floor(n.units / pow(n.places - p)) % 10
    const R = Math.floor(n.units / pow(n.places - p - 1)) % 10
    const floor = truncDec(x, p)
    const kind = rng.int(1, 4)
    // kind 1: wrong digit to the right (line 2); 2: wrong decision (line 3); 3: answer ignores the decision (line 4);
    // 4: wrong place digit (line 1)
    const shownH = kind === 4 ? (H + rng.int(1, 9)) % 10 : H
    const shownR = kind === 1 ? (R + rng.int(1, 9)) % 10 : R
    const up = kind === 2 ? !(R >= 5) : shownR >= 5
    const roundsUp = kind === 3 ? !up : up
    const result = roundsUp ? decAdd(floor, dec(1, p)) : floor
    const lines = [
      `1. The ${DIGIT_NAME[p]} digit is ${shownH}.`,
      `2. The digit to its right is ${shownR}.`,
      `3. ${shownR} is ${shownR >= 5 ? '5 or more' : 'less than 5'}, so round ${up ? 'up' : 'down'}.`,
      `4. The answer is ${decShown(withPlaces(result, p))}.`,
    ]
    const bad = [0, 2, 3, 4, 1][kind]
    const prompt = `A coworker rounded ${decLabel(x)} to the nearest ${TARGET[p]}. Each line is one step. Which line has a mistake?`
    return workedMade(ROUND, prompt, lines, bad)
  },
  solve: item => {
    if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
    const m = /rounded ([\d,.]+) to the nearest (whole number|tenth|hundredth)\./.exec(item.prompt)!
    const n = decNorm(decimalsIn(m[1])[0])
    const p = (TARGET as readonly string[]).indexOf(m[2])
    const digits = String(n.units).padStart(n.places + 1, '0')
    const at = (k: number): number => Number(digits[digits.length - n.places + k - 1]) // k = 0 ones, 1 tenths, …
    const l = item.visual.lines
    if (Number(/digit is (\d)\./.exec(l[0])![1]) !== at(p)) return 'line1'
    const claimedR = Number(/right is (\d)\./.exec(l[1])![1])
    if (claimedR !== at(p + 1)) return 'line2'
    const claimedUp = /round up\./.test(l[2])
    if (claimedUp !== claimedR >= 5) return 'line3'
    const cut = dec(Math.floor(n.units / pow(n.places - p)), p)
    const want = claimedUp ? decAdd(cut, dec(1, p)) : cut
    if (!decEq(decimalsIn(/answer is ([\d,.]+)\.$/.exec(l[3])![1])[0], want)) return 'line4'
    throw new Error('no mistake found')
  },
}

// ---------- dec-frac-convert ----------

const CONVERT = 'dec-frac-convert'
/** Denominators whose fractions end within 3 places (typed answers). */
const CONVERT_DENS = [2, 4, 5, 8, 10, 20, 25, 100]
const BAR_DENS = [2, 4, 5, 8, 10]
const GRID_DENS = [2, 4, 5, 10, 20, 25, 50]

/** n/d as a decimal (n/d ends within 3 places for every den used here). */
const asDec = (f: Frac): Dec => fracToDec(f, 3)!

/** Fraction-to-decimal slips: digits run together (3/4 -> 0.34 or 3.4), the top read as tenths, the fraction upside down. */
export function toDecWrongs(f: Frac): DecWrong[] {
  const glued = `${f.num}${f.den}`
  const out: DecWrong[] = [
    { value: dec(Number(glued), glued.length), error: 'wholeNumberThinking' },
    { value: dec(Number(glued), String(f.den).length), error: 'wholeNumberThinking' },
  ]
  if (f.num < 10) out.push({ value: dec(f.num, 1), error: 'concept' })
  const flipped = fracToDec(F(f.den, f.num), 3)
  if (flipped) out.push({ value: flipped, error: 'concept' })
  return out
}

/** Independent: n/d as a decimal by long division on whole numbers (3 places at most). */
function divideOut(f: Frac): Dec {
  const top = f.whole * f.den + f.num
  for (let p = 0; p <= 3; p++) if ((top * pow(p)) % f.den === 0) return dec((top * pow(p)) / f.den, p)
  throw new Error(`${fracText(f)} does not end within 3 places`)
}

const convertVisual: ItemTemplate = {
  id: `${CONVERT}.visual`, skillId: CONVERT, format: 'visual',
  make(rng, { choices }) {
    if (rng.next() < 0.5) {
      const d = rng.pick(BAR_DENS), n = coprimeNum(rng, d)
      const base = { skillId: CONVERT, format: 'visual' as const, prompt: 'The bar is 1 whole. What decimal is the shaded part?', visual: { kind: 'fractionBar' as const, parts: d, shaded: n } }
      if (rng.next() < 0.5) return decTypedMade(base, asDec(F(n, d)))
      return decChoiceMade(base, rng, asDec(F(n, d)), toDecWrongs(F(n, d)), choices)
    }
    const d = rng.pick(GRID_DENS), n = coprimeNum(rng, d)
    const k = (100 / d) * n
    const prompt = 'The grid is 1 whole, split into 100 equal squares. What fraction of the grid is shaded?'
    const wrongs: FracWrong[] = [
      { value: F(Math.floor(k / 10), k % 10 || 10), error: 'wholeNumberThinking' }, // digits as top and bottom: 0.25 -> 2/5
      { value: F(k, 10), error: 'placeValue' }, // hundredths read as tenths
      { value: decToFrac(dec(100 - k, 2)), error: 'concept' }, // the unshaded part
    ].filter(w => w.value.num > 0 && w.value.den > 0) as FracWrong[]
    // Too few distinct wrongs (1/2 and n/10 lose their digit reading to the answer): one row of 10 miscounted, in
    // lowest terms, so the fillers are never 2/2, 3/2 or 4/10.
    const answer = decToFrac(dec(k, 2))
    const real = wrongs.filter((w, i) => !fracValueEq(w.value, answer) && !wrongs.slice(0, i).some(o => fracValueEq(o.value, w.value)))
    if (real.length < choices - 1) {
      for (const r of [k + 10, k - 10]) if (r > 0 && r < 100) wrongs.push({ value: decToFrac(dec(r, 2)), error: 'unknown' })
    }
    return fracChoiceMade({ skillId: CONVERT, format: 'visual', prompt, visual: { kind: 'grid100', shaded: k } }, rng, decToFrac(dec(k, 2)), wrongs, choices)
  },
  solve: item => {
    const v = item.visual
    if (v?.kind === 'fractionBar') return decAnswerFor(item, divideOut(F(v.shaded, v.parts)))
    if (v?.kind === 'grid100') { const g = gcd(v.shaded, 100); return choiceWithValue(item, F(v.shaded / g, 100 / g)) }
    throw new Error('no picture')
  },
}

/**
 * Thirds are offered only as rounded choices, so every choice is a genuine approximation ("about"): the other third,
 * a nearby sixth (1/6, 5/6) and the whole added (1 1/3, 1 2/3), all values that never end, rounded to 2 places.
 */
const THIRDS: Record<1 | 2, { right: Dec; wrongs: DecWrong[] }> = {
  1: { right: dec(33, 2), wrongs: [{ value: dec(67, 2), error: 'concept' }, { value: dec(17, 2), error: 'concept' }, { value: dec(133, 2), error: 'concept' }] },
  2: { right: dec(67, 2), wrongs: [{ value: dec(33, 2), error: 'concept' }, { value: dec(83, 2), error: 'concept' }, { value: dec(167, 2), error: 'concept' }] },
}
const about = (x: Dec): string => `about ${decLabel(x)}`

const convertSymbolic: ItemTemplate = {
  id: `${CONVERT}.symbolic`, skillId: CONVERT, format: 'symbolic',
  make(rng, { choices }) {
    const kind = rng.pick(['toDecTyped', 'toDecChoice', 'toFrac', 'thirds'] as const)
    if (kind === 'thirds') {
      const n = rng.pick([1, 2] as const)
      const t = THIRDS[n]
      return decChoiceMade({ skillId: CONVERT, format: 'symbolic', prompt: `Which decimal is about the same as ${n}/3?` }, rng, t.right, t.wrongs, choices, about)
    }
    const d = rng.pick(CONVERT_DENS), n = coprimeNum(rng, d)
    const f = F(n, d)
    if (kind === 'toFrac') {
      const prompt = `Write ${decLabel(asDec(f))} as a fraction.`
      return { skillId: CONVERT, format: 'symbolic', prompt, speak: speakMath(prompt), answer: { kind: 'fraction', value: f } }
    }
    const base = { skillId: CONVERT, format: 'symbolic' as const, prompt: `Write ${fracText(f)} as a decimal.` }
    if (kind === 'toDecTyped') return decTypedMade(base, asDec(f))
    return decChoiceMade(base, rng, asDec(f), toDecWrongs(f), choices)
  },
  solve: (item: Item) => {
    const p = item.prompt
    let m = /^Which decimal is about the same as ([12])\/3\?$/.exec(p)
    if (m) return decChoiceId(m[1] === '1' ? dec(33, 2) : dec(67, 2))
    m = /^Write (\d+\/\d+) as a decimal\.$/.exec(p)
    if (m) return decAnswerFor(item, divideOut(parseFraction(m[1])!))
    m = /^Write ([\d.]+) as a fraction\.$/.exec(p)
    if (m) { const x = decimalsIn(m[1])[0]; const g = gcd(x.units, pow(x.places)); return `${x.units / g}/${pow(x.places) / g}` }
    throw new Error(`unknown prompt: ${p}`)
  },
}

/** dec-meaning, dec-compare, dec-round and dec-frac-convert (non-word formats). */
export const DECIMAL_BASIC_TEMPLATES: ItemTemplate[] = [
  meaningVisual, meaningSymbolic,
  compareVisual, compareSymbolic,
  roundSymbolic, roundSpot,
  convertVisual, convertSymbolic,
]

