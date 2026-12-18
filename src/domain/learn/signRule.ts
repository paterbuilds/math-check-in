import { row } from './lines'
import { num } from './numberline'
import type { LinesLesson } from './types'

/**
 * Adding signed numbers too big to hop (Michael, 2026-12-17: a second method for neg-add): same signs, add the sizes
 * and keep the sign; different signs, subtract the smaller size from the bigger and take the bigger one's sign.
 * The sizes are worked out on a side line with no signs, as in negMulDivLesson.
 */
export function signRuleAddLesson(a: number, b: number): LinesLesson {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a === 0 || b === 0 || (a > 0 && b > 0) || a === -b) throw new Error('needs two whole numbers, not 0, at least one negative, that do not add to 0')
  const [x, y] = [Math.abs(a), Math.abs(b)]
  const [big, small] = [Math.max(x, y), Math.min(x, y)]
  const same = a < 0 === b < 0
  const size = same ? x + y : big - small
  const answer = num(a + b)
  const problem = [num(a), '+', b < 0 ? `(${num(b)})` : num(b)]
  const title = problem.join(' ')
  const bigSign = (x > y ? a : b) < 0 ? 'negative' : 'positive'
  return {
    board: 'lines', skillId: 'neg-add', title,
    steps: [
      { say: 'Write the problem. These numbers are too big to hop one place at a time, so use their sizes and their signs.', line: row(...problem) },
      same
        ? { say: `Both numbers are negative, so add their sizes. ${num(x)} + ${num(y)} is ${num(size)}.`, line: row(num(x), '+', num(y), '=', { text: num(size), fresh: true }), note: true }
        : {
            say: `The signs are different, so subtract the smaller size from the bigger one. ${num(big)} − ${num(small)} is ${num(size)}.`,
            line: row(num(big), '−', num(small), '=', { text: num(size), fresh: true }), note: true,
          },
      {
        say: same
          ? `Both numbers were negative, so the answer is negative too. Write ${answer}.`
          : `The answer takes the sign of the number with the bigger size. ${num(big)} is bigger than ${num(small)}, and the ${num(big)} is ${bigSign}. Write ${answer}.`,
        line: [{ text: answer, fresh: true }],
      },
      { say: `${title} is ${answer}.` },
    ],
  }
}
