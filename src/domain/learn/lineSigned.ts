import { num, unitHops } from './numberline'
import type { LineSpec } from './lineCompare'
import type { NumberLineLesson, NumberLineStep } from './types'

/** Sums of decimals without binary dust: thousandths are the smallest place these lessons use. */
const tidy = (v: number): number => Math.round(v * 1000) / 1000
/** A second number as the questions write it: a negative goes in parentheses. */
const second = (b: number): string => (b < 0 ? `(${num(b)})` : num(b))

/** A line from a whole number below the smallest value to one above the largest, always showing 0. */
function lineFor(values: number[]): LineSpec {
  const whole = values.every(Number.isInteger)
  let min = Math.floor(Math.min(...values, 0)) - 1
  const max = Math.ceil(Math.max(...values, 0)) + 1
  if (max - min > 24) throw new Error('the numbers are too far apart for one line')
  const tick = whole || max - min > 10 ? 1 : max - min > 2 ? 0.5 : 0.1
  const every = max - min > 12 ? 2 : 1
  // Labels count from min, so with a label on every second whole number min must be even for 0 to get one.
  if (every === 2 && min % 2 !== 0) min -= 1
  return { min, max, tick, labelEvery: Math.round(every / tick) }
}

/**
 * The move from a by d along the line, landing on the answer. Whole numbers up to 10 apart: one counted hop a place.
 * Otherwise a jump with its size on it, split at 0 when it crosses 0 (Michael, 2026-12-17): "2.5 of the 4 gets you
 * to 0", then what is left. answerNote is written above the line when the move lands.
 */
function moveSteps(a: number, d: number, answerNote: string): NumberLineStep[] {
  const end = tidy(a + d)
  const [size, from] = [Math.abs(d), Math.abs(a)]
  const dir = d > 0 ? 'right' : 'left'
  const landed = { points: [{ at: end, label: num(end), answer: true as const }], note: answerNote }
  if (Number.isInteger(a) && Number.isInteger(d) && size <= 10) {
    return [{ say: `Hop ${size} ${size === 1 ? 'place' : 'places'} to the ${dir}, counting each hop. You land on ${num(end)}.`, hops: unitHops(a, end), ...landed }]
  }
  if (a !== 0 && end !== 0 && a < 0 !== end < 0) {
    const rest = tidy(size - from)
    return [
      { say: `${num(from)} of the ${num(size)} gets you to 0.`, hops: [{ from: a, to: 0, label: `${num(from)} to reach 0` }] },
      { say: `${num(size)} minus ${num(from)} leaves ${num(rest)} more, so you land on ${num(end)}.`, hops: [{ from: 0, to: end, label: `${num(rest)} more` }], ...landed },
    ]
  }
  const how = end === 0 || a === 0 ? ''
    : a < 0 === d < 0 ? ` That takes you further from 0: ${num(from)} plus ${num(size)} is ${num(Math.abs(end))}, so`
      : ` That takes you closer to 0: ${num(from)} minus ${num(size)} is ${num(Math.abs(end))}, so`
  return [{ say: `Jump ${num(size)} to the ${dir}.${how}${how ? ' you' : ' You'} land on ${num(end)}.`, hops: [{ from: a, to: end, label: num(size) }], ...landed }]
}

/** Adding or subtracting signed numbers on the line. Subtracting a negative is rewritten as adding its opposite first. */
function signedLesson(a: number, op: '+' | '−', b: number, skillId: string): NumberLineLesson {
  if (b === 0) throw new Error('the second number must not be 0')
  const title = `${num(a)} ${op} ${second(b)}`
  const d = op === '+' ? b : -b
  const end = tidy(a + d)
  const start: NumberLineStep[] = op === '+' ? [
    { say: `Add ${num(a)} and ${num(b)} on a number line. Start at the first number, ${num(a)}.`, points: [{ at: a, label: num(a) }], note: title },
    { say: `Adding a positive number moves right. Adding a negative number moves left. ${num(b)} is ${b > 0 ? 'positive' : 'negative'}, so move ${b > 0 ? 'right' : 'left'}.` },
  ] : b < 0 ? [
    { say: `Work out ${title}. Taking away a negative is the same as adding its opposite.`, note: title },
    { say: `The opposite of ${num(b)} is ${num(-b)}. So write ${num(a)} + ${num(-b)}.`, note: `${title} = ${num(a)} + ${num(-b)}` },
    { say: `Put ${num(a)} on the line. Adding ${num(-b)} moves right.`, points: [{ at: a, label: num(a) }] },
  ] : [
    { say: `Work out ${title}. Taking away a positive number moves left on the line.`, note: title },
    { say: `Put ${num(a)} on the line.`, points: [{ at: a, label: num(a) }] },
  ]
  return {
    board: 'numberline', skillId, title, ...lineFor([a, end]),
    steps: [...start, ...moveSteps(a, d, `${title} = ${num(end)}`), { say: `${title} is ${num(end)}.` }],
  }
}

const whole = (...xs: number[]): void => { if (!xs.every(Number.isInteger)) throw new Error('needs whole numbers') }
/** "−2.5" or "-2.5" as a number. */
const parse = (s: string): number => {
  if (!/^[−-]?\d+(\.\d{1,2})?$/.test(s)) throw new Error('needs a number with at most 2 decimal places')
  return Number(s.replace('−', '-'))
}

/** a + b with at least one negative number: hops right for a positive b, left for a negative one. */
export function negAddLesson(a: number, b: number): NumberLineLesson {
  whole(a, b)
  if (a >= 0 && b >= 0) throw new Error('needs at least one negative number')
  return signedLesson(a, '+', b, 'neg-add')
}

/** a − b: a negative b is rewritten as adding its opposite (Michael, 2026-12-17); a positive b hops left. */
export function negSubLesson(a: number, b: number): NumberLineLesson {
  whole(a, b)
  return signedLesson(a, '−', b, 'neg-subtract')
}

/** Adding or subtracting signed decimals, as strings ("−2.5", "4"): a jump on the line, split at 0 when it crosses 0. */
export function negDecLesson(a: string, op: '+' | '−', b: string): NumberLineLesson {
  return signedLesson(parse(a), op, parse(b), 'neg-dec-add-sub')
}
