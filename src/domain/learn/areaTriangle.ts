import { shapeVisual } from '../items/geometry/geoCommon'
import type { Unit } from '../items/geometry/geoCommon'
import { num } from './areaRect'
import { frac, row } from './lines'
import type { FigureLesson, FigureStep } from './types'

const label = (n: number, u: Unit): string => `${num(n)} ${u.sym}`
const done = (a: number, u: Unit): FigureStep => ({ say: `The area is ${num(a)} square ${a === 1 ? u.one : u.many}.` })

/**
 * The area of a triangle (`area-triangle`). `'half'`: half of a rectangle, base × height then ÷ 2. `'halfFirst'`: the
 * formula sheet's 1/2 × base × height, halving an even base first. A `slant` side is named and left out.
 */
export function triAreaLesson(question: string, b: number, h: number, u: Unit, method: 'half' | 'halfFirst', slant?: number): FigureLesson {
  if (method === 'halfFirst' && b % 2 !== 0) throw new Error('halve the base first needs an even base')
  const labels = { base: label(b, u), height: label(h, u), ...(slant ? { slant: label(slant, u) } : {}) }
  const steps: FigureStep[] = [{ say: question, figure: shapeVisual('triangle', labels) }]
  if (slant) steps.push({ say: `The height goes straight up from the base: ${num(h)} ${u.many}. The sloped side, ${num(slant)} ${u.many}, is not used for the area.` })
  if (method === 'half') {
    steps.push({ say: 'A triangle is half of a rectangle with the same base and height. So multiply the base by the height, then divide by 2.', line: row(num(b), '×', num(h), '÷', '2') })
    steps.push({ say: `Multiply: ${num(b)} × ${num(h)} = ${num(b * h)}. That is the whole rectangle.`, line: row(num(b * h), '÷', '2') })
    steps.push({ say: `Divide by 2 for the half that is the triangle: ${num(b * h)} ÷ 2 = ${num(b * h / 2)}.`, line: [{ text: num(b * h / 2), fresh: true }] })
  } else {
    steps.push({ say: 'The formula sheet says the area of a triangle is 1/2 times the base times the height.', line: row(frac(1, 2), '×', num(b), '×', num(h)) })
    steps.push({ say: `Half of the base first: ${num(b)} ÷ 2 = ${num(b / 2)}.`, line: row(num(b / 2), '×', num(h)) })
    steps.push({ say: `Then multiply by the height: ${num(b / 2)} × ${num(h)} = ${num(b * h / 2)}.`, line: [{ text: num(b * h / 2), fresh: true }] })
  }
  steps.push(done(b * h / 2, u))
  return { board: 'figure', skillId: 'area-triangle', title: question, steps }
}

/** The area of a parallelogram: a triangle moved from one end to the other makes a rectangle, so base × height. */
export function parallelogramAreaLesson(b: number, h: number, slant: number, u: Unit): FigureLesson {
  const question = `What is the area of this parallelogram, in square ${u.many}?`
  const steps: FigureStep[] = [
    { say: question, figure: shapeVisual('parallelogram', { base: label(b, u), height: label(h, u), slant: label(slant, u) }) },
    { say: `Cut the triangle off one end and move it to the other end: the parallelogram becomes a rectangle ${num(b)} ${u.many} long and ${num(h)} ${u.many} high.` },
    { say: `So multiply the base by the height. The slanted side, ${num(slant)} ${u.many}, is not used for the area.`, line: row(num(b), '×', num(h)) },
    { say: `Multiply: ${num(b)} × ${num(h)} = ${num(b * h)}.`, line: [{ text: num(b * h), fresh: true }] },
    done(b * h, u),
  ]
  return { board: 'figure', skillId: 'area-triangle', title: question, steps }
}
