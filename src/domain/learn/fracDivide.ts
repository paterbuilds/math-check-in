import { counted } from './fracMeaning'
import { asPair, checkFactor, type Factor, fsp, ftxt, overOne, productSteps } from './fracMultiply'
import { frac, row } from './lines'
import type { FracBar, LinesLesson } from './types'

const PARTS = ['', '', 'halves', 'thirds', 'fourths', 'fifths']

/**
 * A whole number divided by a unit fraction, with a picture: k ÷ 1/d asks how many 1/d fit in k. k wholes are drawn,
 * each is cut into d parts, and the parts are counted. At most 3 wholes of at most 5 parts.
 */
export function fitLesson(k: number, d: number): LinesLesson {
  if (!Number.isInteger(k) || !Number.isInteger(d) || k < 1 || k > 3 || d < 2 || d > 5) throw new Error('the picture holds 1 to 3 wholes of 2 to 5 parts')
  const name = PARTS[d]
  const wholes: FracBar[] = Array.from({ length: k }, () => ({ parts: 1, shaded: 1, narrow: true }))
  const cut = (numbered: boolean): FracBar[] =>
    Array.from({ length: k }, (_v, i) => ({ parts: d, shaded: d, narrow: true as const, ...(numbered ? { cells: counted(d, i * d + 1) } : {}) }))
  const title = `${k} ÷ 1/${d}`
  return {
    board: 'lines', skillId: 'frac-divide', title,
    steps: [
      { say: `What is ${title}? It asks how many ${name} fit in ${k}. Draw ${k} ${k === 1 ? 'whole' : 'wholes'}.`, line: row(String(k), '÷', frac(1, d)), bars: wholes },
      { say: `Cut each whole into ${d} equal parts. Each part is 1/${d}.`, bars: cut(false) },
      {
        say: `Count the parts. Each whole holds ${d} ${name}, and there ${k === 1 ? 'is 1 whole' : `are ${k} wholes`}. ${k} × ${d} = ${k * d}.`,
        line: row(String(k), '×', String(d), '=', { text: String(k * d), fresh: true }), note: true, bars: cut(true),
      },
      { say: `So ${k * d} ${name} fit in ${k}.`, line: [{ text: String(k * d), fresh: true }] },
      { say: `${title} = ${k * d}. Dividing by 1/${d} gives the same answer as multiplying by ${d}.` },
    ],
  }
}

/**
 * Dividing fractions (or a whole number and a fraction): flip the second fraction and multiply, as the check-in's
 * own worked questions say it. A whole number is written over 1 first. Then as fracMultiplyLesson.
 */
export function fracDivideLesson(a: Factor, b: Factor): LinesLesson {
  checkFactor(a)
  checkFactor(b)
  if (typeof a === 'number' && typeof b === 'number') throw new Error('at least one number must be a fraction')
  const title = `${ftxt(a)} ÷ ${ftxt(b)}`
  const [x, y] = [asPair(a), asPair(b)]
  const flipped: [number, number] = [y[1], y[0]]
  return {
    board: 'lines', skillId: 'frac-divide', title,
    steps: [
      { say: `What is ${title}? To divide by a fraction, flip the second fraction and multiply.`, line: row(fsp(a), '÷', fsp(b)) },
      ...overOne(a, b, '÷'),
      {
        say: `Flip ${y[0]}/${y[1]} to get ${flipped[0]}/${flipped[1]}: the top and bottom swap places. Change ÷ to ×.`,
        line: row(frac(x[0], x[1]), '×', frac(flipped[0], flipped[1], { fresh: true })),
      },
      ...productSteps(x, flipped, '', title),
    ],
  }
}
