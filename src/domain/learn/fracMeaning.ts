import { frac } from './lines'
import type { FracBar, LinesLesson } from './types'

/** '1', '2', … 'n': a count written in the first n parts of a bar. */
export const counted = (n: number, from = 1): string[] => Array.from({ length: n }, (_v, i) => String(from + i))

/** Whole numbers a bar picture can show: 1 to 12 equal parts. */
export const checkParts = (n: number, d: number): void => {
  if (!Number.isInteger(n) || !Number.isInteger(d) || d < 2 || d > 12 || n < 1) throw new Error('a fraction lesson needs whole numbers and 2 to 12 equal parts')
}

/**
 * What a fraction means: a bar cut into d equal parts with n shaded. Count all the parts for the bottom number, count
 * the shaded parts for the top number, then write the fraction. n = d shows that all the parts make 1 whole.
 */
export function fracMeaningLesson(n: number, d: number): LinesLesson {
  checkParts(n, d)
  if (n > d) throw new Error('the shaded parts cannot be more than the parts of one bar')
  const bar = (shaded: number, cells?: string[]): FracBar[] => [{ parts: d, shaded, ...(cells ? { cells } : {}) }]
  return {
    board: 'lines', skillId: 'frac-meaning', title: `${n} of ${d} equal parts`,
    steps: [
      { say: `A fraction names part of a whole. This bar is one whole, cut into ${d} equal parts.`, bars: bar(0) },
      { say: n === 1 ? '1 of the parts is shaded.' : n === d ? `All ${d} of the parts are shaded.` : `${n} of the parts are shaded.`, bars: bar(n) },
      { say: `Count all the equal parts. There are ${d}. That is the bottom number.`, bars: bar(n, counted(d)) },
      { say: `Count the shaded parts. ${n === 1 ? 'There is 1' : `There are ${n}`}. That is the top number.`, bars: bar(n, counted(n)) },
      { say: `Write ${n} on top and ${d} on the bottom, with a line between them.`, line: [frac(n, d, { fresh: true })] },
      { say: n === d ? `${n}/${d} of the bar is shaded. All ${d} parts make 1 whole.` : `${n}/${d} of the bar is shaded. It means ${n} of ${d} equal parts.` },
    ],
  }
}
