import { roundAsk, shapeVisual, sideLabel, solidVisual } from '../items/geometry/geoCommon'
import type { Unit } from '../items/geometry/geoCommon'
import { num } from './areaRect'
import { roundStep } from './circles'
import { row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

const r = (x: number): number => Math.round(x * 10_000) / 10_000
const eq = (head: string[], z: number, fresh = false): Span[] => [...row(...head, '='), { text: ' ' }, { text: num(z), ...(fresh ? { fresh: true as const } : {}) }]
const lesson = (title: string, steps: FigureStep[]): FigureLesson => ({ board: 'figure', skillId: 'formula-sheet', title, steps })

/** A cylinder's volume (`formula-sheet`): its line on the sheet, π r² h with 3.14, then rounded as the question asks. */
export function cylinderVolumeLesson(question: string, rad: number, h: number, u: Unit, places: 0 | 1): FigureLesson {
  const q = `${question} ${roundAsk(places)}`
  const rr = r(rad * rad), m = r(rr * h), v = r(3.14 * m)
  const rounded = roundStep(v, places, num(v))
  const steps: FigureStep[] = [
    { say: q, figure: solidVisual('cylinder', { radius: sideLabel(rad, u), height: sideLabel(h, u) }) },
    { say: 'Find the cylinder on the formula sheet. Its volume is π times the radius times the radius times the height.' },
    { say: `Put in the radius, ${num(rad)}, and the height, ${num(h)}. Use 3.14 for π.`, line: row('3.14', '×', num(rad), '×', num(rad), '×', num(h)) },
    { say: `Radius times radius: ${num(rad)} × ${num(rad)} = ${num(rr)}. Then times the height: ${num(rr)} × ${num(h)} = ${num(m)}.`, line: row('3.14', '×', num(m)) },
    { say: `Multiply by 3.14: 3.14 × ${num(m)} = ${num(v)}.`, line: [{ text: num(v) }] },
    { say: rounded.say, line: [...row(num(v), 'is about'), { text: ' ' }, { text: num(rounded.to), fresh: true }], note: true },
    { say: `The volume is about ${num(rounded.to)} cubic ${u.many}.` },
  ]
  return lesson(q, steps)
}

/** A trapezoid's area: the parallel sides added, times the height, then half. */
export function trapezoidLesson(question: string, top: number, bottom: number, h: number, u: Unit): FigureLesson {
  const s = r(top + bottom), p = r(s * h), a = r(p / 2)
  return lesson(question, [
    { say: question, figure: shapeVisual('trapezoid', { top: sideLabel(top, u), bottom: sideLabel(bottom, u), height: sideLabel(h, u) }) },
    { say: 'Find the trapezoid on the formula sheet. Its area is 1/2 times the height times the two parallel sides added together.', line: row(`(${num(top)}`, '+', `${num(bottom)})`, '×', num(h), '÷', '2') },
    { say: `Add the parallel sides, top and bottom: ${num(top)} + ${num(bottom)} = ${num(s)}.`, line: row(num(s), '×', num(h), '÷', '2') },
    { say: `Times the height: ${num(s)} × ${num(h)} = ${num(p)}.`, line: row(num(p), '÷', '2') },
    { say: `Half of that: ${num(p)} ÷ 2 = ${num(a)}.`, line: [{ text: num(a), fresh: true }] },
    { say: `The area is ${num(a)} square ${u.many}.` },
  ])
}

/** A box's surface area: `'faces'` finds one face of each matching pair and doubles it; `'formula'` follows 2lw + 2lh + 2wh. */
export function boxSurfaceLesson(question: string, l: number, w: number, h: number, u: Unit, method: 'faces' | 'formula'): FigureLesson {
  const lw = r(l * w), lh = r(l * h), wh = r(w * h), sa = r(2 * (lw + lh + wh))
  const steps: FigureStep[] = [{ say: question, figure: solidVisual('box', { length: sideLabel(l, u), width: sideLabel(w, u), height: sideLabel(h, u) }) }]
  const total = (): FigureStep => ({ say: `Add the three ${method === 'faces' ? 'pairs' : 'parts'}: ${num(2 * lw)} + ${num(2 * lh)} + ${num(2 * wh)} = ${num(sa)}.`, line: eq([num(2 * lw), '+', num(2 * lh), '+', num(2 * wh)], sa, true), note: true })
  if (method === 'faces') {
    steps.push({ say: 'A box has 6 flat faces in 3 matching pairs. Find one face of each pair, then double it.' })
    for (const [name, head, x, y] of [['Top and bottom', 'Top, bottom:', l, w], ['Front and back', 'Front, back:', l, h], ['The two ends', 'Ends:', w, h]] as const) {
      const one = r(x * y)
      steps.push({ say: `${name}: ${num(x)} × ${num(y)} = ${num(one)}. Two of them make ${num(2 * one)}.`, line: eq([head, '2', '×', num(one)], r(2 * one)), note: true })
    }
  } else {
    steps.push({ say: 'The formula sheet says: 2 times length times width, plus 2 times length times height, plus 2 times width times height.' })
    for (const [x, y] of [[l, w], [l, h], [w, h]]) steps.push({ say: `2 × ${num(x)} × ${num(y)} = ${num(r(2 * x * y))}.`, line: eq(['2', '×', num(x), '×', num(y)], r(2 * x * y)), note: true })
  }
  steps.push(total())
  steps.push({ say: `The surface area is ${num(sa)} square ${u.many}.` })
  return lesson(question, steps)
}
