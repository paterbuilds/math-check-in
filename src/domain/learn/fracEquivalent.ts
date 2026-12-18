import { checkParts } from './fracMeaning'
import { frac, row } from './lines'
import type { FracBar, LinesLesson } from './types'

/**
 * An equal fraction with a given bottom number ("3/4 = ?/12"): find what the bottom was multiplied by, do the same to
 * the top. Two bars the same length show it when the new bottom number is 12 or less: each part is cut into smaller
 * parts, and the shading does not move.
 */
export function fracEquivalentLesson(n: number, d: number, newDen: number): LinesLesson {
  checkParts(n, d)
  const k = newDen / d
  if (n >= d || !Number.isInteger(k) || k < 2) throw new Error('the new bottom number must be the old one times a whole number')
  const m = n * k
  const picture = newDen <= 12
  const bars = (shaded: number): { bars?: FracBar[] } => (picture
    ? { bars: [{ parts: d, shaded: n, label: frac(n, d) }, { parts: newDen, shaded, label: frac(shaded > 0 ? m : '?', newDen) }] }
    : {})
  return {
    board: 'lines', skillId: 'frac-equivalent', title: `${n}/${d} = ?/${newDen}`,
    steps: [
      { say: 'Write the problem. The two fractions must be the same amount. Find the missing top number.', line: row(frac(n, d), '=', frac('?', newDen)), ...bars(0) },
      {
        say: `Look at the bottom numbers. ${d} times what is ${newDen}? ${d} × ${k} = ${newDen}, so the bottom was multiplied by ${k}.`,
        line: row(String(d), '×', { text: String(k), fresh: true }, '=', String(newDen)), note: true,
      },
      {
        say: `Do the same to the top, so the amount stays the same. ${n} × ${k} = ${m}.`,
        line: row(String(n), '×', String(k), '=', { text: String(m), fresh: true }), note: true, ...bars(m),
      },
      {
        say: `Write ${m} on top. Top and bottom were both multiplied by ${k}.`,
        line: row(frac(n, d), '=', frac(`${n} × ${k}`, `${d} × ${k}`), '=', frac(m, newDen, { fresh: true })), note: true,
      },
      { say: `${n}/${d} = ${m}/${newDen}. Multiply the top and the bottom by the same number and the amount does not change.` },
    ],
  }
}
