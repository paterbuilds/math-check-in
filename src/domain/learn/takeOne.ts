import { digits, PLACES } from './addition'
import { row } from './lines'
import { num } from './numberline'
import type { LinesLesson } from './types'

const cap = (s: string): string => s[0].toUpperCase() + s.slice(1)

/**
 * Subtracting from a number that ends in 0s without borrowing (Michael, 2026-12-17: a second method for
 * sub-across-zeros): take 1 off both numbers, so 700 − 438 becomes 699 − 437, and every column can be subtracted as
 * it stands. Refused when a column would still need borrowing.
 */
export function takeOneLesson(a: number, b: number): LinesLesson {
  const [da, db] = [digits(a - 1), digits(b - 1)]
  if (!Number.isInteger(a) || !Number.isInteger(b) || b < 2 || a <= b || a % 100 !== 0 || db.some((d, i) => d > da[i])) throw new Error('taking 1 off both needs a top number ending in 0s and no borrowing afterwards')
  const title = `${num(a)} − ${num(b)}`
  const places = da.map((d, i) => `${cap(PLACES[i])}: ${db[i] === undefined ? `only ${d}` : `${d} − ${db[i]} is ${d - db[i]}`}.`)
  return {
    board: 'lines', skillId: 'sub-across-zeros', title,
    steps: [
      { say: `Write the problem. ${num(a)} ends in 0s, so taking away in columns means a lot of borrowing. There is a way round it.`, line: row(num(a), '−', num(b)) },
      { say: `Take 1 off the top number. ${num(a)} − 1 is ${num(a - 1)}.`, line: row(num(a), '−', '1', '=', { text: num(a - 1), fresh: true }), note: true },
      {
        say: `Take 1 off the bottom number too. ${num(b)} − 1 is ${num(b - 1)}. Both numbers moved down by 1, so the gap between them is the same.`,
        line: row(num(b), '−', '1', '=', { text: num(b - 1), fresh: true }), note: true,
      },
      { say: `So ${title} is the same as ${num(a - 1)} − ${num(b - 1)}.`, line: row(num(a - 1), '−', num(b - 1)) },
      { say: `Subtract each place. No borrowing is needed. ${places.join(' ')}`, line: [{ text: num(a - b), fresh: true }] },
      { say: `${title} is ${num(a - b)}.` },
    ],
  }
}
