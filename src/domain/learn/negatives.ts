import { formatNumber as fmt } from '../items/distractors'
import { row } from './lines'
import type { LinesLesson } from './types'

const WORD = { '×': 'times', '÷': 'divided by' } as const
const signed = (n: number): string => (n < 0 ? `−${fmt(-n)}` : fmt(n))

/**
 * Multiplying or dividing with negative numbers: the sizes first, on a side line with no signs, then the sign rule
 * (different signs, negative; same signs, positive), then the answer. A negative second number is written in
 * parentheses, as the questions write it: "−8 × (−5)".
 */
export function negMulDivLesson(a: number, op: '×' | '÷', b: number): LinesLesson {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a === 0 || b === 0 || (a > 0 && b > 0)) throw new Error('needs two whole numbers, not 0, at least one negative')
  if (op === '÷' && a % b !== 0) throw new Error('the division must come out even')
  const [x, y] = [Math.abs(a), Math.abs(b)]
  const size = op === '×' ? x * y : x / y
  const negative = a < 0 !== b < 0
  const answer = signed(negative ? -size : size)
  const problem = [signed(a), op, b < 0 ? `(${signed(b)})` : signed(b)]
  const title = problem.join(' ')
  return {
    board: 'lines', skillId: 'neg-mul-div', title,
    steps: [
      { say: 'Write the problem. Work out the size first, then the sign.', line: row(...problem) },
      {
        say: `Leave the signs off for now. ${fmt(x)} ${WORD[op]} ${fmt(y)} is ${fmt(size)}.`,
        line: row(fmt(x), op, fmt(y), '=', { text: fmt(size), fresh: true }), note: true,
      },
      {
        say: negative
          ? 'Now the sign. One number is negative and one is positive. The signs are different, so the answer is negative.'
          : 'Now the sign. Both numbers are negative. The signs are the same, so the answer is positive.',
      },
      {
        say: negative ? `Put the negative sign on ${fmt(size)}. Write ${answer}.` : `A positive answer needs no sign. Write ${answer}.`,
        line: [{ text: answer, fresh: true }],
      },
      { say: `${title} is ${answer}.` },
    ],
  }
}
