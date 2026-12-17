import { counted } from './fracMeaning'
import { frac, row } from './lines'
import type { FracBar, LinesLesson } from './types'

const check = (w: number, n: number, d: number): void => {
  if (![w, n, d].every(Number.isInteger) || w < 1 || d < 2 || n < 1 || n >= d) throw new Error('a mixed number lesson needs a whole number and a fraction under 1')
}

/** Narrow bars side by side for `total` parts of size 1/d: full bars, then the part bar. counts: number the parts. */
const pieces = (total: number, d: number, cut: boolean, counts: number): FracBar[] =>
  Array.from({ length: Math.ceil(total / d) }, (_v, i) => {
    const shaded = Math.min(d, total - i * d)
    const whole = shaded === d && !cut
    const cells = counted(Math.max(0, Math.min(shaded, counts - i * d)), i * d + 1)
    return { parts: whole ? 1 : d, shaded: whole ? 1 : shaded, narrow: true as const, ...(cells.length > 0 ? { cells } : {}) }
  })

/** The picture fits when there are at most 3 bars of at most 5 parts. */
const fits = (total: number, d: number): boolean => Math.ceil(total / d) <= 3 && d <= 5

/**
 * A mixed number as an improper fraction: each whole is d parts, so multiply the whole number by the bottom number,
 * then add the top number. picture: bars that show the wholes being cut and the parts counted.
 */
export function toImproperLesson(w: number, n: number, d: number, picture = false): LinesLesson {
  check(w, n, d)
  const [wd, t] = [w * d, w * d + n]
  if (picture && !fits(t, d)) throw new Error('the picture holds at most 3 bars of at most 5 parts')
  const bars = (cut: boolean, counts: number): { bars?: FracBar[] } => (picture ? { bars: pieces(t, d, cut, counts) } : {})
  return {
    board: 'lines', skillId: 'frac-mixed-improper', title: `${w} ${n}/${d} as an improper fraction`,
    steps: [
      { say: `Write the mixed number. It is ${w} ${w === 1 ? 'whole' : 'wholes'} and ${n}/${d}.`, line: [frac(n, d, { text: String(w) })], ...bars(false, 0) },
      {
        say: `Each whole is ${d} parts. Multiply the whole number by the bottom number. ${w} × ${d} = ${wd} parts in the ${w === 1 ? 'whole' : 'wholes'}.`,
        line: row(String(w), '×', String(d), '=', { text: String(wd), fresh: true }), note: true, ...bars(true, wd),
      },
      {
        say: `Add the top number, for the ${n === 1 ? 'part' : 'parts'} in the fraction. ${wd} + ${n} = ${t}.`,
        line: row(String(wd), '+', String(n), '=', { text: String(t), fresh: true }), note: true, ...bars(true, t),
      },
      { say: `Write ${t} on top. The bottom number stays ${d}, because the parts are still the same size.`, line: [frac(t, d, { fresh: true })] },
      { say: `${w} ${n}/${d} = ${t}/${d}.` },
    ],
  }
}

/**
 * An improper fraction as a mixed number: divide the top by the bottom. The answer is the wholes, what is left over is
 * the new top. The fraction must not come out as a whole number.
 */
export function toMixedLesson(t: number, d: number, picture = false): LinesLesson {
  const [w, r] = [Math.floor(t / d), t % d]
  check(w, r, d)
  if (picture && !fits(t, d)) throw new Error('the picture holds at most 3 bars of at most 5 parts')
  return {
    board: 'lines', skillId: 'frac-mixed-improper', title: `${t}/${d} as a mixed number`,
    steps: [
      {
        say: 'Write the fraction. The top is bigger than the bottom, so it is more than 1 whole.',
        line: [frac(t, d)], ...(picture ? { bars: pieces(t, d, true, t) } : {}),
      },
      {
        say: `${d} parts make 1 whole. Divide the top by the bottom to find the wholes. ${t} ÷ ${d} = ${w}, with ${r} left over.`,
        line: row(String(t), '÷', String(d), '=', { text: String(w), fresh: true }, 'with', { text: String(r), fresh: true }, 'left over'), note: true,
      },
      { say: `Write ${w} as the whole number. The ${r} left over goes on top, and the bottom number stays ${d}.`, line: [frac(r, d, { text: String(w), fresh: true })] },
      { say: `${t}/${d} = ${w} ${r}/${d}.` },
    ],
  }
}
