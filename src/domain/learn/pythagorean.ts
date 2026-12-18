import { roundAsk, shapeVisual, sideLabel } from '../items/geometry/geoCommon'
import type { Unit } from '../items/geometry/geoCommon'
import { num } from './areaRect'
import { roundStep } from './circles'
import { row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

type Given = { up: number; across: number } | { long: number; up: number } | { long: number; across: number }
const sq = (n: number): Span => ({ text: String(n), sup: '2' })
const cut3 = (x: number): string => num(Math.floor(x * 1000) / 1000)

/**
 * A right triangle's missing side (`pythagorean`), the legs `up` (legA) and `across` (legB) as the question draws them.
 * The long side: square the two short sides, add, square root. A short side: the long side squared less the other
 * short side squared, square root. A root that is not whole is rounded to the tenth, as the questions ask.
 */
export function pythagoreanLesson(question: string, given: Given, u: Unit): FigureLesson {
  const long = 'long' in given ? given.long : undefined
  const leg = 'up' in given ? given.up : (given as { across: number }).across
  const other = 'long' in given ? leg : (given as { across: number }).across
  const [x, y] = long === undefined ? [leg, other] : [long, other]
  const n = long === undefined ? x * x + y * y : x * x - y * y
  if (n <= 0) throw new Error('the long side must be the longest')
  const root = Math.sqrt(n), whole = Number.isInteger(root)
  const q = whole ? question : `${question} ${roundAsk(1)}`
  const label = (k: 'up' | 'across' | 'long'): string => {
    const v = (given as Record<string, number>)[k]
    return v === undefined ? '?' : sideLabel(v, u)
  }
  const steps: FigureStep[] = [{ say: q, figure: shapeVisual('rightTriangle', { legA: label('up'), legB: label('across'), hyp: label('long') }) }]
  const op = long === undefined ? '+' : '−'
  steps.push({
    say: long === undefined
      ? 'The question mark is on the long side, across from the square corner. To find it, square the two short sides and add them.'
      : `The question mark is on a short side. The long side, ${x}, is across from the square corner. Square the long side and take away the other short side squared.`,
    line: row(sq(x), op, sq(y)),
  })
  steps.push({ say: `Square each one: ${x}² = ${x} × ${x} = ${x * x}, and ${y}² = ${y} × ${y} = ${y * y}.`, line: row(String(x * x), op, String(y * y)) })
  steps.push({ say: `${long === undefined ? 'Add' : 'Take away'}: ${x * x} ${op} ${y * y} = ${n}. That is the ${long === undefined ? 'long' : 'missing'} side squared.`, line: [{ text: String(n) }] })
  let ans: number
  if (whole) {
    steps.push({ say: `Take the square root to undo the squaring: √${n} = ${root}, because ${root} × ${root} = ${n}.`, line: [...row(`√${n}`, '='), { text: ' ' }, { text: String(root), fresh: true }], note: true })
    ans = root
  } else {
    const r = roundStep(root, 1, cut3(root))
    steps.push({ say: `Take the square root on the calculator: √${n} shows ${cut3(root)} and more digits.`, line: row(`√${n}`, '=', `${cut3(root)}…`), note: true })
    steps.push({ say: r.say, line: [...row(cut3(root), 'is about'), { text: ' ' }, { text: num(r.to), fresh: true }], note: true })
    ans = r.to
  }
  steps.push({ say: `The side with the question mark is ${whole ? '' : 'about '}${num(ans)} ${ans === 1 ? u.one : u.many}.` })
  return { board: 'figure', skillId: 'pythagorean', title: q, steps }
}
