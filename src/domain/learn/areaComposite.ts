import { shapeVisual, sideLabel } from '../items/geometry/geoCommon'
import type { Unit } from '../items/geometry/geoCommon'
import { num } from './areaRect'
import { row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

type LDims = { a: number; b: number; c: number; d: number; e: number; f: number }
const r = (x: number): number => Math.round(x * 10_000) / 10_000
const done = (a: number, u: Unit): FigureStep => ({ say: `The area is ${num(a)} square ${a === 1 ? u.one : u.many}.` })
/** A side line "Top: 10 × 8 = 80", the result fresh when it is the answer. */
const sideLine = (head: string, x: string, op: string, y: string, z: number, fresh = false): Span[] =>
  [...row(...(head ? [`${head}:`] : []), x, op, y, '='), { text: ' ' }, { text: num(z), ...(fresh ? { fresh: true } : {}) }]

/**
 * An L-shape (`area-composite`; labels a…f clockwise from the top edge, as the question draws it: e = a + c across the
 * bottom, f = b + d up the left). The side left without a number is found first. `'split'`: a line across makes a top
 * piece a × b and a bottom piece e × d. `'subtract'`: the big rectangle e × f less the missing corner c × b.
 */
export function lShapeLesson(lead: string, dims: LDims, missing: 'a' | 'b' | 'c' | 'd', u: Unit, method: 'split' | 'subtract'): FigureLesson {
  const { a, b, c, d, e, f } = dims
  const labels: Record<string, string> = {}
  for (const k of ['a', 'b', 'c', 'd', 'e', 'f'] as const) if (k !== missing) labels[k] = sideLabel(dims[k], u)
  const question = `${lead} What is its area, in square ${u.many}?`
  const steps: FigureStep[] = [{ say: question, figure: shapeVisual('lShape', labels) }]
  const across = missing === 'a' || missing === 'c'
  const other = { a: c, c: a, b: d, d: b }[missing]
  const whole = across ? e : f
  steps.push({
    say: across
      ? `One side has no number. Across the bottom is ${num(e)} ${u.many}. Across the top, ${num(other)} ${u.many} and the missing side make the same width. So it is ${num(e)} − ${num(other)} = ${num(dims[missing])}.`
      : `One side has no number. Up the left side is ${num(f)} ${u.many}. On the right, the missing side and ${num(other)} ${u.many} make the same height. So it is ${num(f)} − ${num(other)} = ${num(dims[missing])}.`,
    line: sideLine('', num(whole), '−', num(other), dims[missing]), note: true,
  })
  if (method === 'split') {
    steps.push({ say: `Cut the shape with a line across into two rectangles: a top piece ${num(a)} by ${num(b)} and a bottom piece ${num(e)} by ${num(d)}.` })
    steps.push({ say: `Top piece: ${num(a)} × ${num(b)} = ${num(r(a * b))}.`, line: sideLine('Top', num(a), '×', num(b), r(a * b)), note: true })
    steps.push({ say: `Bottom piece: ${num(e)} × ${num(d)} = ${num(r(e * d))}.`, line: sideLine('Bottom', num(e), '×', num(d), r(e * d)), note: true })
    steps.push({ say: `Add the two pieces: ${num(r(a * b))} + ${num(r(e * d))} = ${num(r(a * b + e * d))}.`, line: sideLine('', num(r(a * b)), '+', num(r(e * d)), r(a * b + e * d), true), note: true })
  } else {
    steps.push({ say: `Fill in the missing corner to make one big rectangle, ${num(e)} by ${num(f)}. Its area is ${num(e)} × ${num(f)} = ${num(r(e * f))}.`, line: sideLine('Big', num(e), '×', num(f), r(e * f)), note: true })
    steps.push({ say: `The missing corner is ${num(c)} by ${num(b)}: ${num(c)} × ${num(b)} = ${num(r(c * b))}.`, line: sideLine('Corner', num(c), '×', num(b), r(c * b)), note: true })
    steps.push({ say: `Take the corner away: ${num(r(e * f))} − ${num(r(c * b))} = ${num(r(e * f - c * b))}.`, line: sideLine('', num(r(e * f)), '−', num(r(c * b)), r(e * f - c * b), true), note: true })
  }
  steps.push(done(r(a * b + e * d), u))
  return { board: 'figure', skillId: 'area-composite', title: question, steps }
}

/** The end wall of a building: a rectangle w × h plus a roof triangle w × roof ÷ 2. */
export function houseLesson(building: string, w: number, h: number, roof: number): FigureLesson {
  const question = `This is the end wall of a ${building}. How many square feet of siding will cover it?`
  const rect = r(w * h), tri = r(w * roof / 2), ft = (n: number) => `${num(n)} ft`
  const steps: FigureStep[] = [
    { say: question, figure: shapeVisual('houseShape', { width: ft(w), height: ft(h), slant: ft(roof) }) },
    { say: 'The wall is a rectangle with a triangle on top. Find each one, then add.' },
    { say: `Rectangle: ${num(w)} × ${num(h)} = ${num(rect)}.`, line: sideLine('Rectangle', num(w), '×', num(h), rect), note: true },
    {
      say: `Triangle: the base is ${num(w)} and the height is ${num(roof)}. ${num(w)} × ${num(roof)} = ${num(r(w * roof))}, and half of that is ${num(r(w * roof))} ÷ 2 = ${num(tri)}.`,
      line: [...row('Triangle:', num(w), '×', num(roof), '÷', '2', '='), { text: ' ' }, { text: num(tri) }], note: true,
    },
    { say: `Add: ${num(rect)} + ${num(tri)} = ${num(r(rect + tri))}.`, line: sideLine('', num(rect), '+', num(tri), r(rect + tri), true), note: true },
    { say: `The area is ${num(r(rect + tri))} square feet.` },
  ]
  return { board: 'figure', skillId: 'area-composite', title: question, steps }
}

/** A rectangle with a smaller one cut out (a yard less a patio): the whole, less the piece. */
export function holeLesson(names: { outer: string; inner: string; rest: string }, l: number, w: number, a: number, b: number, u: Unit): FigureLesson {
  const { outer, inner, rest } = names
  const question = `The shaded part of this ${outer} is ${rest}; the ${inner} is not. How many square ${u.many} of ${rest} are there?`
  const big = r(l * w), hole = r(a * b)
  const steps: FigureStep[] = [
    { say: question, figure: shapeVisual('rectangleWithHole', { width: sideLabel(l, u), height: sideLabel(w, u), a: sideLabel(a, u), b: sideLabel(b, u) }) },
    { say: `Find the whole ${outer}, then take the ${inner} away.` },
    { say: `Whole ${outer}: ${num(l)} × ${num(w)} = ${num(big)}.`, line: sideLine('Whole', num(l), '×', num(w), big), note: true },
    { say: `${inner[0].toUpperCase()}${inner.slice(1)}: ${num(a)} × ${num(b)} = ${num(hole)}.`, line: sideLine(`${inner[0].toUpperCase()}${inner.slice(1)}`, num(a), '×', num(b), hole), note: true },
    { say: `Take the ${inner} away: ${num(big)} − ${num(hole)} = ${num(r(big - hole))}.`, line: sideLine('', num(big), '−', num(hole), r(big - hole), true), note: true },
    done(r(big - hole), u),
  ]
  return { board: 'figure', skillId: 'area-composite', title: question, steps }
}
