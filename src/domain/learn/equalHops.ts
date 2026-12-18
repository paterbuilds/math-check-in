import { num, unitHops } from './numberline'
import type { NumberLineLesson } from './types'

const small = (...ns: number[]): boolean => ns.every(n => Number.isInteger(n) && n >= 2 && n <= 9)
/** The numbers the hops land on: "−4, −8, −12". */
const landings = (size: number, n: number): string => Array.from({ length: n }, (_v, i) => num(size * (i + 1))).join(', ')

/**
 * A negative number times a positive one as equal hops left from 0 (Michael, 2026-12-17: a second method for
 * neg-mul-div, to show why the answer is negative): −4 × 5 is 5 lots of −4. Either number may be the negative one;
 * both are 2 to 9 in size.
 */
export function negTimesHopsLesson(a: number, b: number): NumberLineLesson {
  const [neg, n] = a < 0 ? [a, b] : [b, a]
  if (!small(-neg, n)) throw new Error('needs one negative and one positive whole number, each 2 to 9 in size')
  const size = -neg
  const end = neg * n
  const title = `${num(a)} × ${b < 0 ? `(${num(b)})` : num(b)}`
  return {
    board: 'numberline', skillId: 'neg-mul-div', title, min: end - size, max: size, tick: size, labelEvery: 1,
    steps: [
      { say: `Find ${title}. Multiplying by ${n} means ${n} lots of ${num(neg)} added together. Start at 0.`, points: [{ at: 0 }], note: title },
      {
        say: `Adding ${num(neg)} moves ${size} to the left. Hop ${size} to the left, ${n} times, and count: ${landings(neg, n)}.`,
        hops: unitHops(0, end, size), points: [{ at: end, label: num(end), answer: true }],
      },
      { say: `${n} hops of ${num(neg)} land on ${num(end)}. A negative number times a positive number is always negative.`, note: `${title} = ${num(end)}` },
      { say: `${title} is ${num(end)}.` },
    ],
  }
}

/**
 * A division fact by skip counting (Michael, 2026-12-17: a second picture for div-facts): hop the divisor at a time
 * from 0 until the total is reached, and count the hops.
 */
export function skipCountDivisionLesson(total: number, size: number): NumberLineLesson {
  const q = total / size
  if (!small(size, q)) throw new RangeError(`${total} ÷ ${size} is not a division fact`)
  const title = `${total} ÷ ${size}`
  return {
    board: 'numberline', skillId: 'div-facts', title, min: 0, max: total + size, tick: size, labelEvery: 1,
    steps: [
      { say: `Find ${title}. Ask how many ${size}s make ${total}. Start at 0 and count by ${size}s until you reach ${total}.`, points: [{ at: 0 }], note: title },
      { say: `Hop ${size} at a time and count the hops: ${landings(size, q)}. Stop at ${total}.`, hops: unitHops(0, total, size), points: [{ at: total }] },
      { say: `It took ${q} hops to reach ${total}. ${q} hops of ${size} make ${total}, so ${title} is ${q}.`, note: `${q} × ${size} = ${total}, so ${title} = ${q}` },
      { say: `${title} is ${q}.` },
    ],
  }
}
