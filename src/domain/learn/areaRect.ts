import { shapeVisual, sideLabel } from '../items/geometry/geoCommon'
import type { Unit } from '../items/geometry/geoCommon'
import { row } from './lines'
import type { FigureLesson, FigureStep } from './types'

/** A measure as the board writes it: commas in thousands, at most 4 places, no float noise. */
export function num(n: number): string {
  const [w, p] = String(Math.round(n * 10_000) / 10_000).split('.')
  return w.replace(/\B(?=(\d{3})+$)/g, ',') + (p ? `.${p}` : '')
}
const sq = (n: number, u: Unit): string => `${num(n)} square ${n === 1 ? u.one : u.many}`
const count = (n: number): string => Array.from({ length: n }, (_, i) => i + 1).join(', ')

/** Area on a grid of unit squares (`area-rect`): one row counted, the rows counted, then rows × squares in a row. */
export function gridAreaLesson(cols: number, rows: number, u: Unit): FigureLesson {
  const question = `Each small square is 1 square ${u.one}. What is the area of the rectangle, in square ${u.many}?`
  const steps: FigureStep[] = [
    { say: question, figure: { kind: 'unitGrid', cols, rows } },
    { say: `Area is how many squares cover the inside. Count the squares in one row: ${count(cols)}.`, line: row('1 row', '=', `${cols} squares`), note: true },
    { say: `Count the rows: ${count(rows)}. There are ${rows} rows of ${cols} squares.`, line: row(`${rows} rows`), note: true },
    { say: `Instead of counting every square, multiply: ${rows} × ${cols} = ${rows * cols}.`, line: row(String(rows), '×', String(cols), '=', { text: String(rows * cols), fresh: true }), note: true },
    { say: `The area is ${sq(rows * cols, u)}.` },
  ]
  return { board: 'figure', skillId: 'area-rect', title: question, steps }
}

/** The area of a rectangle, length × width; a square (l = w) is side × side. */
export function rectAreaLesson(question: string, l: number, w: number, u: Unit): FigureLesson {
  const square = l === w
  const a = l * w
  const steps: FigureStep[] = [
    {
      say: question,
      figure: square ? shapeVisual('square', { width: sideLabel(l, u) }) : shapeVisual('rectangle', { width: `${num(l)} ${u.sym}`, height: `${num(w)} ${u.sym}` }),
    },
    {
      say: square
        ? 'Area is the space inside. All four sides of a square are the same, so multiply the side by itself.'
        : `Area is the space inside. For a rectangle, multiply the length by the width: ${num(l)} ${u.many} and ${num(w)} ${u.many}.`,
      line: row(num(l), '×', num(w)),
    },
    { say: `Multiply: ${num(l)} × ${num(w)} = ${num(a)}.`, line: [{ text: num(a), fresh: true }] },
    { say: `The area is ${sq(a, u)}.` },
  ]
  return { board: 'figure', skillId: 'area-rect', title: question, steps }
}
