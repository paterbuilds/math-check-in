import { num } from './numberline'
import type { NumberLineLesson } from './types'

/**
 * Absolute value as a distance: put the number on the line, count the steps to 0 (a bracket under the line), and
 * the count is the answer. n is a whole number from −9 to 9, not 0.
 */
export function absLesson(n: number): NumberLineLesson {
  if (!Number.isInteger(n) || n === 0 || Math.abs(n) > 9) throw new Error('needs a whole number from −9 to 9, not 0')
  const size = Math.abs(n)
  const title = `|${num(n)}|`
  return {
    board: 'numberline', skillId: 'abs-value', title, min: -10, max: 10, tick: 1, labelEvery: 2,
    steps: [
      { say: `Find ${title}. The bars mean absolute value: how far the number is from 0.`, note: title },
      { say: `Put ${num(n)} on the line.`, points: [{ at: n, label: num(n) }] },
      {
        say: `Count the steps from ${num(n)} to 0. There ${size === 1 ? 'is 1' : `are ${size}`}.`,
        bracket: { from: Math.min(n, 0), to: Math.max(n, 0), label: `${size} ${size === 1 ? 'step' : 'steps'} from 0` },
      },
      {
        say: n < 0
          ? `A distance is never negative, so the absolute value is ${size}. Drop the sign.`
          : `${size} is already positive. It is ${size} ${size === 1 ? 'step' : 'steps'} from 0, so the absolute value is ${size}.`,
        note: `${title} = ${size}`,
      },
      { say: `${title} is ${size}.` },
    ],
  }
}
