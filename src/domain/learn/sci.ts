import { row, superText } from './lines'
import type { Hops, LinesLesson } from './types'

const places = (n: number): string => (n === 1 ? '1 place' : `${n} places`)
const hopsWord = (n: number): string => (n === 1 ? '1 hop' : `${n} hops`)

/** Digits with the point after `pos` of them, as the number is written: commas in, spare 0s off both ends. */
function written(digits: string, pos: number): string {
  const whole = digits.slice(0, pos).replace(/^0+(?=\d)/, '') || '0'
  const part = digits.slice(pos).replace(/0+$/, '')
  return whole.replace(/\B(?=(\d{3})+$)/g, ',') + (part ? `.${part}` : '')
}

/**
 * Scientific notation to a regular number, by hopping the point one place at a time (Michael, 2026-12-17: hops, not
 * "multiply by 1,000,000"). coef is a string from 1 up to 10 ("4.5"); exp is the power of 10, not 0.
 */
export function fromScientificLesson(coef: string, exp: number): LinesLesson {
  if (!/^[1-9](\.\d*[1-9])?$/.test(coef) || !Number.isInteger(exp) || exp === 0 || Math.abs(exp) > 12) throw new Error('needs a number from 1 up to 10 and a power of 10 that is not 0')
  const c = coef.replace('.', '')
  const n = Math.abs(exp)
  const hops: Hops = exp > 0
    ? { digits: c.padEnd(1 + n, '0'), from: 1, to: 1 + n, ...(1 + n > c.length ? { zeros: [c.length, n] as [number, number] } : {}) }
    : { digits: '0'.repeat(n) + c, from: 1 + n, to: 1, zeros: [0, n - 1] }
  const result = written(hops.digits, hops.to)
  const title = `${coef} × 10${superText(String(exp))}`
  const each = n > 1 ? ', one hop for each place' : ''
  return {
    board: 'lines', skillId: 'sci-notation', title,
    steps: [
      { say: 'Write the problem. The small number on the 10 says how many places the point moves.', line: row(coef, '×', { text: '10', sup: String(exp) }) },
      {
        say: exp > 0
          ? `The small number is ${n}, so the number gets bigger. Hop the point ${places(n)} to the right${each}.${hops.zeros ? ' Write a 0 in each empty place.' : ''}`
          : `The small number is negative ${n}, so the number gets smaller. Hop the point ${places(n)} to the left${each}. Write a 0 ${n > 1 ? 'in each empty place and one ' : ''}in front of the point.`,
        hops,
      },
      {
        say: result.includes('.') ? `Write the number with its point in the new place. It is ${result}.` : `The point is now at the end, so it is not written. The number is ${result}.`,
        line: [{ text: result, fresh: true }],
      },
      { say: `${title} is ${result}.` },
    ],
  }
}

/** A regular number ("4,500,000", "0.00032") into scientific notation: hop the point until one digit is in front of it. */
export function toScientificLesson(num: string): LinesLesson {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(num.replace(/,/g, ''))
  if (!m) throw new Error(`cannot read "${num}"`)
  const [whole, part] = [m[1].replace(/^0+(?=\d)/, ''), m[2] ?? '']
  const big = whole !== '0'
  if (big ? whole.length < 2 : !/[1-9]/.test(part)) throw new Error('needs a number of 10 or more, or one between 0 and 1')
  const digits = whole + part
  const first = digits.search(/[1-9]/)
  const hops: Hops = { digits, from: whole.length, to: first + 1 }
  const n = Math.abs(hops.to - hops.from)
  const exp = big ? n : -n
  const coef = written(digits.slice(first), 1)
  const spare = big ? /0$/.test(digits) : true
  return {
    board: 'lines', skillId: 'sci-notation', title: num,
    steps: [
      { say: 'Write the number. Scientific notation has one digit in front of the point, times a power of 10.', line: row(num) },
      {
        say: big
          ? `${part === '' ? 'The point of a whole number is at the end. ' : ''}Hop the point left until one digit is in front of it. That takes ${hopsWord(n)}.`
          : `Hop the point right until it is just after the first digit that is not 0. That takes ${hopsWord(n)}.`,
        hops,
      },
      {
        say: `${spare ? `Drop the 0s ${big ? 'at the end' : 'in front'}. ` : ''}The number is now ${coef}. The point hopped ${places(n)} ${big ? 'left' : 'right'}, so the small number on the 10 is ${big ? n : `−${n}`}.`,
        line: row({ text: coef, fresh: true }, '×', { text: '10', sup: String(exp), fresh: true }),
      },
      { say: `${num} is ${coef} × 10${superText(String(exp))}.` },
    ],
  }
}
