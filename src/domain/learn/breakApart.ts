import { digits, PLACES } from './addition'
import { row } from './lines'
import { num } from './numberline'
import type { LinesLesson, LinesStep, Span } from './types'

/** "40 and 6", "300, 20 and 7". */
const listed = (xs: string[]): string => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
/** Adding a row of numbers one at a time: "500 + 110 is 610, and 610 + 15 is 625." */
const running = (xs: number[]): string => {
  let total = xs[0]
  const parts = xs.slice(1).map(x => { const said = `${num(total)} + ${num(x)} is ${num(total + x)}`; total += x; return said })
  return parts.length < 3 ? parts.join(', and ') : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`
}
/** The parts of a line joined with "+": each part is one or more pieces. */
const plus = (parts: (string | Span)[][]): Span[] => row(...parts.flatMap((p, i) => (i > 0 ? ['+', ...p] : p)))

/**
 * Multiplying by one digit by breaking the big number apart (Michael, 2026-12-17: a second method beside the
 * columns): 46 × 8 is 40 × 8 plus 6 × 8. Each part is worked out in the line, then the parts are added. A 0 digit
 * gives no part; the number must have at least two parts.
 */
export function breakApartMultiplyLesson(a: number, b: number): LinesLesson {
  const parts = Number.isInteger(a) && a > 0 ? digits(a).map((d, i) => d * 10 ** i).filter(p => p > 0).reverse() : []
  if (!Number.isInteger(b) || b < 2 || b > 9 || parts.length < 2) throw new Error('break apart needs a number with two or more parts times one digit')
  const title = `${num(a)} × ${b}`
  const n = parts.length
  /** The line once the first `done` parts are worked out; the newest product is bold. */
  const line = (done: number): Span[] => plus(parts.map((p, i) => (i < done ? [{ text: num(p * b), ...(i === done - 1 ? { fresh: true as const } : {}) }] : [num(p), '×', String(b)])))
  const steps: LinesStep[] = [
    { say: `Write the problem. ${num(a)} is ${listed(parts.map(p => num(p)))}, so you can multiply each part by ${b} and add the answers.`, line: row(num(a), '×', String(b)) },
    { say: `Break ${num(a)} apart. Write ${parts.map(p => `${num(p)} × ${b}`).join(' plus ')}.`, line: line(0) },
    ...parts.map((p, i): LinesStep => {
      const lead = Number(String(p)[0])
      return {
        say: p < 10 ? `Work out ${p} × ${b}. That is ${p * b}.` : `Work out ${num(p)} × ${b}. ${lead} × ${b} is ${lead * b}, so ${num(p)} × ${b} is ${num(p * b)}.`,
        line: line(i + 1), under: [4 * i, 4 * i + 4],
      }
    }),
    { say: `Add the parts. ${parts.map(p => num(p * b)).join(' + ')} is ${num(a * b)}.`, line: [{ text: num(a * b), fresh: true }], under: [0, 4 * n - 4] },
    { say: `${title} is ${num(a * b)}.` },
  ]
  return { board: 'lines', skillId: 'mul-multidigit', title, steps }
}

/**
 * Adding by places (Michael, 2026-12-17: a second method beside carrying): add the hundreds, the tens and the ones
 * each on a side line, biggest first, then add the totals. Both numbers must have the same number of digits (2 to 4).
 */
export function placesAddLesson(a: number, b: number): LinesLesson {
  const [da, db] = [a, b].map(n => (Number.isInteger(n) && n > 0 ? digits(n) : []))
  if (da.length !== db.length || da.length < 2 || da.length > 4) throw new Error('adding by places needs two numbers with the same number of digits, 2 to 4')
  const title = `${num(a)} + ${num(b)}`
  const places = da.map((d, i) => ({ name: PLACES[i], x: d * 10 ** i, y: db[i] * 10 ** i })).reverse()
  const totals = places.map(p => p.x + p.y)
  const steps: LinesStep[] = [
    { say: 'Write the problem. Add each place on its own, biggest first. Then join the totals.', line: row(num(a), '+', num(b)) },
    ...places.map((p): LinesStep => ({
      say: `Add the ${p.name}. ${num(p.x)} + ${num(p.y)} is ${num(p.x + p.y)}.`,
      line: row(num(p.x), '+', num(p.y), '=', { text: num(p.x + p.y), fresh: true }), note: true,
    })),
    { say: 'Write the totals in a row.', line: plus(totals.map(t => [num(t)])) },
    { say: `Add them. ${running(totals)}.`, line: [{ text: num(a + b), fresh: true }] },
    { say: `${title} is ${num(a + b)}.` },
  ]
  return { board: 'lines', skillId: 'add-multidigit', title, steps }
}
