import { shapeVisual, sideLabel } from '../items/geometry/geoCommon'
import type { Unit } from '../items/geometry/geoCommon'
import { row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

const done = (n: number, u: Unit): FigureStep => ({ say: `The perimeter is ${n} ${n === 1 ? u.one : u.many}.` })
const fresh = (n: number): Span[] => [{ text: String(n), fresh: true }]

/** "12 + 8 = 20, 20 + 12 = 32, 32 + 8 = 40": a running total, one side at a time. */
function runningSum(sides: number[]): string {
  const parts: string[] = []
  let t = sides[0]
  for (const s of sides.slice(1)) { parts.push(`${t} + ${s} = ${t + s}`); t += s }
  return `Add the sides one at a time: ${parts.join(', ')}.`
}

/**
 * The perimeter of a rectangle (`perimeter`). `'add'`: all four sides, one at a time. `'double'`: two lengths and two
 * widths (the formula sheet's P = 2l + 2w), multiplied first, then added.
 */
export function rectPerimeterLesson(question: string, l: number, w: number, u: Unit, method: 'add' | 'double'): FigureLesson {
  const steps: FigureStep[] = [{ say: question, figure: shapeVisual('rectangle', { width: sideLabel(l, u), height: sideLabel(w, u) }) }]
  if (method === 'add') {
    steps.push({ say: `Perimeter is the distance all the way around. A rectangle has 4 sides: two long sides of ${l} ${u.many} and two short sides of ${w} ${u.many}.`, line: row(...[l, w, l, w].map(String).flatMap((s, i) => (i ? ['+', s] : [s]))) })
    steps.push({ say: runningSum([l, w, l, w]), line: fresh(2 * (l + w)) })
  } else {
    steps.push({ say: 'A rectangle has two lengths and two widths, so the perimeter is 2 times the length plus 2 times the width.', line: row('2', '×', String(l), '+', '2', '×', String(w)) })
    steps.push({ say: `Multiply first: 2 × ${l} = ${2 * l} and 2 × ${w} = ${2 * w}.`, line: row(String(2 * l), '+', String(2 * w)) })
    steps.push({ say: `Then add: ${2 * l} + ${2 * w} = ${2 * (l + w)}.`, line: fresh(2 * (l + w)) })
  }
  steps.push(done(2 * (l + w), u))
  return { board: 'figure', skillId: 'perimeter', title: question, steps }
}

/** The perimeter of a triangle: its three sides added one at a time. */
export function trianglePerimeterLesson(question: string, [a, b, c]: [number, number, number], u: Unit): FigureLesson {
  const steps: FigureStep[] = [
    { say: question, figure: shapeVisual('triangle', { side: sideLabel(a, u), base: sideLabel(b, u), slant: sideLabel(c, u) }) },
    { say: `Perimeter is the distance all the way around. A triangle has 3 sides: ${a}, ${b} and ${c} ${u.many}.`, line: row(String(a), '+', String(b), '+', String(c)) },
    { say: runningSum([a, b, c]), line: fresh(a + b + c) },
    done(a + b + c, u),
  ]
  return { board: 'figure', skillId: 'perimeter', title: question, steps }
}

/** A rectangle's missing side from its perimeter: the two known sides taken off, then what is left halved. */
export function missingSideLesson(P: number, known: number, u: Unit): FigureLesson {
  const rest = P - 2 * known
  if (rest <= 0 || rest % 2 !== 0) throw new Error(`no whole missing side for ${P} and ${known}`)
  const question = `The perimeter of this rectangle is ${P} ${u.many}. How long is the side with the question mark, in ${u.many}?`
  const steps: FigureStep[] = [
    { say: question, figure: shapeVisual('rectangle', { width: sideLabel(known, u), height: '?' }) },
    { say: `There are two sides of ${known} ${u.many}. Together they are 2 × ${known} = ${2 * known} ${u.many}.`, line: row('2', '×', String(known), '=', String(2 * known)), note: true },
    { say: `Take them off the perimeter: ${P} − ${2 * known} = ${rest}. That is the two other sides together.`, line: row(String(P), '−', String(2 * known), '=', String(rest)), note: true },
    { say: `The two other sides are equal, so each one is ${rest} ÷ 2 = ${rest / 2}.`, line: [...row(String(rest), '÷', '2', '='), { text: ' ' }, ...fresh(rest / 2)], note: true },
    { say: `The side with the question mark is ${rest / 2} ${rest / 2 === 1 ? u.one : u.many}.` },
  ]
  return { board: 'figure', skillId: 'perimeter', title: question, steps }
}
