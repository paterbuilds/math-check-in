import { digits, PLACES } from './addition'
import { row } from './lines'
import { num } from './numberline'
import type { LinesLesson, LinesStep } from './types'

/**
 * Long division by partial quotients (Michael, 2026-12-17: a second method beside bring-down): take the divisor
 * away in easy chunks, the biggest place first (200 of them, then 30, then 4), writing what is left each time, then
 * add the chunks. The division must come out even, as the questions do, and need two or three chunks.
 */
export function partialQuotientsLesson(a: number, b: number): LinesLesson {
  const even = Number.isInteger(a) && Number.isInteger(b) && b >= 2 && a > 0 && a % b === 0
  const chunks = even ? digits(a / b).map((d, i) => ({ c: d * 10 ** i, place: PLACES[i], one: 10 ** i })).filter(k => k.c > 0).reverse() : []
  if (chunks.length < 2 || chunks.length > 3) throw new Error(`partialQuotientsLesson: ${a} ÷ ${b} must come out even in two or three chunks`)
  const title = `${num(a)} ÷ ${num(b)}`
  const steps: LinesStep[] = [{ say: `Write the problem. We are finding how many ${num(b)}s are in ${num(a)}. Take them away in easy chunks.`, line: row(num(a), '÷', num(b)) }]
  let left = a
  for (const { c, place, one } of chunks) {
    const took = c * b
    const more = c + one
    steps.push({
      say: took === left
        ? `Try ${place}. ${num(c)} × ${num(b)} is ${num(took)}, which is all of it.`
        : `Try ${place}. ${num(c)} × ${num(b)} is ${num(took)}, which fits in ${num(left)}. ${num(more)} × ${num(b)} is ${num(more * b)}, which is too big.`,
      line: row(num(c), '×', num(b), '=', { text: num(took), fresh: true }), note: true,
    })
    steps.push({
      say: `Take the ${num(took)} away. ${num(left)} − ${num(took)} is ${num(left - took)}. ${left === took ? 'Nothing is left.' : 'That is what is left.'}`,
      line: row(num(left), '−', num(took), '=', { text: num(left - took), fresh: true }), note: true,
    })
    left -= took
  }
  const sum = chunks.map(k => num(k.c)).join(' + ')
  steps.push({ say: `Add up how many ${num(b)}s you took away: ${sum}.`, line: row(...chunks.flatMap((k, i) => (i > 0 ? ['+', num(k.c)] : [num(k.c)]))) })
  steps.push({ say: `${sum} is ${num(a / b)}.`, line: [{ text: num(a / b), fresh: true }] })
  steps.push({ say: `${title} is ${num(a / b)}.` })
  return { board: 'lines', skillId: 'div-long', title, steps }
}
