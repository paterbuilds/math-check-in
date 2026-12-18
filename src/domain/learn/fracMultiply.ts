import type { Pair } from './fracCompare'
import { checkParts } from './fracMeaning'
import { mixedThenSimplest } from './fracMixedOps'
import { gcd } from './fracSimplify'
import { frac, row } from './lines'
import type { LinesLesson, LinesStep, Span } from './types'

/** A fraction, or a whole number. */
export type Factor = Pair | number

const ftxt = (x: Factor): string => (typeof x === 'number' ? String(x) : `${x[0]}/${x[1]}`)
const fsp = (x: Factor, more: Partial<Span> = {}): Span => (typeof x === 'number' ? { text: String(x), ...more } : frac(x[0], x[1], more))
const asPair = (x: Factor): Pair => (typeof x === 'number' ? [x, 1] : x)

const checkFactor = (x: Factor): void => {
  if (typeof x === 'number') {
    if (!Number.isInteger(x) || x < 2) throw new Error('a whole number factor must be 2 or more')
  } else checkParts(x[0], x[1])
}

/**
 * Multiplying x by y, both fractions now: the top times top and bottom times bottom as one working line, the answer,
 * then a mixed number and the simplest form. lead goes in front of the first step's words.
 */
export function productSteps(x: Pair, y: Pair, lead: string, title: string): LinesStep[] {
  const [p, q] = [x[0] * y[0], x[1] * y[1]]
  return [
    { say: `${lead}Top times top: ${x[0]} × ${y[0]} = ${p}. Bottom times bottom: ${x[1]} × ${y[1]} = ${q}.`, line: [frac(`${x[0]} × ${y[0]}`, `${x[1]} × ${y[1]}`)] },
    { say: `Write ${p} on top and ${q} on the bottom.`, line: [frac(p, q, { fresh: true })] },
    ...mixedThenSimplest(p, q, title),
  ]
}

/** The step writing a whole number factor over 1, or none. */
export const overOne = (a: Factor, b: Factor, sign = '×'): LinesStep[] => {
  const k = typeof a === 'number' ? a : typeof b === 'number' ? b : null
  if (k === null) return []
  return [{ say: `${k} is ${k} wholes, so it is ${k}/1.`, line: row(fsp(asPair(a), { fresh: typeof a === 'number' || undefined }), sign, fsp(asPair(b), { fresh: typeof b === 'number' || undefined })) }]
}

export { asPair, checkFactor, fsp, ftxt }

/**
 * Multiplying fractions (or a whole number and a fraction). method 'multiply': top times top, bottom times bottom,
 * then simplify. method 'cancel': first divide a top and the other bottom by a number that goes into both, so the
 * numbers stay small. A whole number is written over 1 first.
 */
export function fracMultiplyLesson(a: Factor, b: Factor, method: 'multiply' | 'cancel' = 'multiply'): LinesLesson {
  checkFactor(a)
  checkFactor(b)
  if (typeof a === 'number' && typeof b === 'number') throw new Error('at least one factor must be a fraction')
  const title = `${ftxt(a)} × ${ftxt(b)}`
  const whole = typeof a === 'number' ? a : typeof b === 'number' ? b : null
  let [x, y] = [asPair(a), asPair(b)]
  const cancels: LinesStep[] = []
  if (method === 'cancel') {
    for (const pair of ['ab', 'ba'] as const) {
      const [top, bottom] = pair === 'ab' ? [x[0], y[1]] : [y[0], x[1]]
      const g = gcd(top, bottom)
      if (g < 2) continue
      ;[x, y] = pair === 'ab' ? [[x[0] / g, x[1]], [y[0], y[1] / g]] : [[x[0], x[1] / g], [y[0] / g, y[1]]]
      cancels.push({
        say: `${g} goes into the top ${top} and the bottom ${bottom}. ${top} ÷ ${g} = ${top / g} and ${bottom} ÷ ${g} = ${bottom / g}.`,
        line: row(frac(x[0], x[1]), '×', frac(y[0], y[1])),
      })
    }
    if (cancels.length === 0) throw new Error('nothing to divide first')
  }
  const first = whole !== null
    ? `What is ${title}? Write ${whole} as a fraction first.`
    : method === 'cancel'
      ? `What is ${title}? Before multiplying, look for a number that goes into a top and a bottom. Dividing first keeps the numbers small.`
      : `What is ${title}? Multiply the top numbers, and multiply the bottom numbers.`
  const lead = method === 'cancel' ? 'Now multiply. ' : whole !== null ? 'Now multiply the top numbers, and multiply the bottom numbers. ' : ''
  return {
    board: 'lines', skillId: 'frac-multiply', title,
    steps: [
      { say: first, line: row(fsp(a), '×', fsp(b)) },
      ...overOne(a, b),
      ...cancels,
      ...productSteps(x, y, lead, title),
    ],
  }
}
