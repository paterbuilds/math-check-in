import type { VisualSpec } from '../types'
import { money as cents } from './amounts'
import { num } from './areaRect'
import { row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

type Plot = Extract<VisualSpec, { kind: 'dotPlot' }>

const fresh = (t: string): Span => ({ text: t, fresh: true })
const side = (say: string, ...parts: (string | Span)[]): FigureStep => ({ say, line: row(...parts), note: true })
const sorted = (xs: number[]): number[] => [...xs].sort((a, b) => a - b)
const list = (xs: number[]): string => xs.map(num).join(', ')
const lesson = (skillId: string, question: string, steps: FigureStep[]): FigureLesson => ({ board: 'figure', skillId, title: question, steps })
const orderStep = (xs: number[]): FigureStep => side(`Put the numbers in order, smallest first: ${list(sorted(xs))}.`, list(sorted(xs)))
/** How many times each value comes, smallest value first. */
const stacks = (xs: number[]): [number, number][] => [...new Set(sorted(xs))].map(v => [v, xs.filter(x => x === v).length])

/** The single most common value; refused when two values tie or nothing repeats. */
function modeOf(xs: number[]): [number, number] {
  const s = stacks(xs).sort((a, b) => b[1] - a[1])
  if (s[0][1] < 2 || (s.length > 1 && s[1][1] === s[0][1])) throw new Error('no single mode')
  return s[0]
}

/** The mode on a dot plot (`mode-range`): the tallest stack of dots. */
export function modeDotLesson(question: string, plot: Plot): FigureLesson {
  const [m, k] = modeOf(plot.values)
  return lesson('mode-range', question, [
    { say: question, figure: plot },
    { say: 'Each dot stands for one number in the data. The mode is the number that comes up most often: the tallest stack of dots.' },
    { say: `Count the dots in each stack: ${stacks(plot.values).map(([v, n]) => `${num(v)} has ${n}`).join(', ')}.` },
    side(`The tallest stack is over ${num(m)}, with ${k} dots.`, 'Mode:', fresh(num(m))),
    { say: `The mode is ${num(m)}.` },
  ])
}

/** The mode of a list: in order, the same numbers sit together, then the one that comes most often. */
export function modeListLesson(question: string, xs: number[]): FigureLesson {
  const [m, k] = modeOf(xs)
  return lesson('mode-range', question, [
    { say: question },
    orderStep(xs),
    side(`Now the same numbers sit together. ${num(m)} comes ${k} times, more than any other number.`, 'Mode:', fresh(num(m))),
    { say: `The mode is ${num(m)}.` },
  ])
}

/** The range of a list: in order, then the largest − the smallest. */
export function rangeLesson(question: string, xs: number[], unit = ''): FigureLesson {
  const s = sorted(xs), hi = s[s.length - 1], lo = s[0]
  return lesson('mode-range', question, [
    { say: question },
    orderStep(xs),
    { say: `The range is the largest minus the smallest. The largest is ${num(hi)} and the smallest is ${num(lo)}.` },
    side(`${num(hi)} − ${num(lo)} = ${num(hi - lo)}.`, num(hi), '−', num(lo), '=', fresh(num(hi - lo))),
    { say: `The range is ${num(hi - lo)}${unit ? ` ${unit}` : ''}.` },
  ])
}

/** The median of an even count: the middle two, added and divided by 2. */
const middleTwo = (a: number, b: number): FigureStep[] => [
  { say: `Two numbers are left in the middle: ${num(a)} and ${num(b)}. The median is halfway between them.` },
  side(`Add them and divide by 2: ${num(a)} + ${num(b)} = ${num(a + b)}, and ${num(a + b)} ÷ 2 = ${num((a + b) / 2)}.`, `(${num(a)}`, '+', `${num(b)})`, '÷', '2', '=', fresh(num((a + b) / 2))),
]

/** The median by crossing off (`median`): in order, the smallest and the largest crossed off until the middle is left. */
export function medianCrossLesson(question: string, xs: number[], unit = ''): FigureLesson {
  let left = sorted(xs)
  const steps: FigureStep[] = [{ say: question }, orderStep(xs)]
  while (left.length > 2) {
    const [lo, hi] = [left[0], left[left.length - 1]]
    left = left.slice(1, -1)
    steps.push(side(`Cross off the smallest and the largest: ${num(lo)} and ${num(hi)}. Left: ${list(left)}.`, left.length === 1 ? 'Median:' : 'Left:', left.length === 1 ? fresh(num(left[0])) : list(left)))
  }
  const med = left.length === 1 ? left[0] : (left[0] + left[1]) / 2
  if (left.length === 1) steps[steps.length - 1] = { ...steps[steps.length - 1], say: `${steps[steps.length - 1].say} One number is left in the middle.` }
  else steps.push(...middleTwo(left[0], left[1]))
  steps.push({ say: `The median is ${num(med)}${unit ? ` ${unit}` : ''}.` })
  return lesson('median', question, steps)
}

/** The median by counting (an odd count): the middle is number (n + 1) ÷ 2 in order; on a dot plot, counted stack by stack. */
export function medianCountLesson(question: string, data: number[] | Plot): FigureLesson {
  const xs = Array.isArray(data) ? data : data.values, n = xs.length
  if (n % 2 === 0) throw new Error('counting to the middle needs an odd count')
  const k = (n + 1) / 2, s = sorted(xs), med = s[k - 1]
  const steps: FigureStep[] = [Array.isArray(data) ? { say: question } : { say: question, figure: data }]
  steps.push(side(`There are ${n} numbers. The middle one is number (${n} + 1) ÷ 2 = ${k} in order.`, `(${n}`, '+', '1)', '÷', '2', '=', String(k)))
  if (Array.isArray(data)) {
    steps.push(orderStep(xs))
    steps.push(side(`Count along the list to number ${k}: ${list(s.slice(0, k))}.`, `Number ${k}:`, fresh(num(med))))
  } else {
    let total = 0
    const parts: string[] = []
    for (const [v, c] of stacks(xs)) { total += c; parts.push(`${num(v)} brings it to ${total}`); if (total >= k) break }
    steps.push(side(`Count the dots from the left, stack by stack: ${parts.join(', ')}. Dot number ${k} is in the ${num(med)} stack.`, `Dot ${k}:`, fresh(num(med))))
  }
  steps.push({ say: `The median is ${num(med)}.` })
  return lesson('median', question, steps)
}

/** The mean (`mean`): add them all, count them, divide. Money is given in cents and must divide to the cent. */
export function meanLesson(question: string, xs: number[], money = false): FigureLesson {
  const total = xs.reduce((a, b) => a + b, 0), n = xs.length
  if (money && total % n !== 0) throw new Error('the mean must come out to the cent')
  if (!money && Math.round(total * 100 / n) !== total * 100 / n) throw new Error('the mean must come out to 2 places')
  const w = (v: number): string => (money ? cents(v) : num(v))
  const mean = total / n
  return lesson('mean', question, [
    { say: question },
    side(`${money ? 'Use the calculator. ' : ''}Add all the numbers: ${xs.map(w).join(' + ')} = ${w(total)}.`, 'Total:', w(total)),
    side(`Count how many numbers there are: ${n}.`, `${n} numbers`),
    side(`Divide the total by how many: ${w(total)} ÷ ${n} = ${w(mean)}.`, w(total), '÷', String(n), '=', fresh(w(mean))),
    { say: `The mean is ${w(mean)}.` },
  ])
}

/**
 * The mean by evening out: move from the largest to the smallest until every number is the same (whole numbers with a
 * whole mean), then check by adding and dividing.
 */
export function meanBalanceLesson(question: string, xs: number[]): FigureLesson {
  const total = xs.reduce((a, b) => a + b, 0), n = xs.length, m = total / n
  if (!Number.isInteger(m)) throw new Error('evening out needs a whole mean')
  const v = [...xs]
  const steps: FigureStep[] = [
    { say: question },
    side('Even them out: move from the bigger numbers to the smaller ones until every number is the same.', list(v)),
  ]
  while (v.some(x => x !== m)) {
    const hi = v.indexOf(Math.max(...v)), lo = v.indexOf(Math.min(...v))
    const k = Math.min(v[hi] - m, m - v[lo]), from = v[hi], to = v[lo]
    v[hi] -= k; v[lo] += k
    steps.push(side(`Move ${k} from the ${num(from)} to the ${num(to)}. Now they are ${list(v)}.`, list(v)))
  }
  steps.push(side(`Every number is ${num(m)}. Check: ${xs.map(num).join(' + ')} = ${num(total)}, and ${num(total)} ÷ ${n} = ${num(m)}.`, 'Mean:', fresh(num(m))))
  steps.push({ say: `The mean is ${num(m)}.` })
  return lesson('mean', question, steps)
}
