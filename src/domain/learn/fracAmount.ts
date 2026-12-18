import { formatNumber as fmt } from '../items/distractors'
import { checkParts } from './fracMeaning'
import { frac, row } from './lines'
import type { FracBar, LinesLesson } from './types'

/**
 * A fraction of an amount: the bar stands for the amount. The bottom number cuts it into equal parts (divide), the top
 * number takes some of them (multiply). The amount must divide evenly by the bottom number, as the questions do.
 */
export function fracOfAmountLesson(n: number, d: number, total: number): LinesLesson {
  checkParts(n, d)
  if (n > d || !Number.isInteger(total) || total <= 0 || total % d !== 0) throw new Error('the amount must divide evenly by the bottom number')
  const q = total / d
  const [T, Q, A] = [fmt(total), fmt(q), fmt(n * q)]
  const bar = (shaded: number, cut: boolean): FracBar[] => [{ parts: cut ? d : 1, shaded, over: T, ...(cut ? { cells: Array<string>(d).fill(Q) } : {}) }]
  const title = `${n}/${d} of ${T}`
  return {
    board: 'lines', skillId: 'frac-of-amount', title,
    steps: [
      { say: `Write the problem. The whole bar stands for ${T}.`, line: row(frac(n, d), 'of', T), bars: bar(0, false) },
      {
        say: `The bottom number is ${d}, so cut ${T} into ${d} equal parts. ${T} ÷ ${d} = ${Q}. Each part is ${Q}.`,
        line: row(T, '÷', String(d), '=', { text: Q, fresh: true }), note: true, bars: bar(0, true),
      },
      {
        say: `The top number is ${n}, so take ${n} of the parts. ${n} × ${Q} = ${A}.`,
        line: row(String(n), '×', Q, '=', { text: A, fresh: true }), note: true, bars: bar(n, true),
      },
      { say: `${title} is ${A}. Divide by the bottom number, then multiply by the top number.` },
    ],
  }
}
