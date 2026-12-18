import { pctDec, show } from './amounts'
import { row } from './lines'
import type { LinesLesson, LinesStep } from './types'

/** Hundredths divided exactly, or an error: the lesson never rounds. */
const exact = (a: number, b: number): number => {
  if (a % b !== 0) throw new Error('every amount must come out in whole cents or hundredths')
  return a / b
}

/**
 * p% of a whole (in hundredths) two ways (Michael, 2026-12-17: both). 'tens' builds it from 10% (divide by 10), with
 * 5% as half of 10% and 1% as 10% ÷ 10, or from 1% when p is under 10. 'decimal' changes the percent to a decimal and
 * multiplies.
 */
export function pctOfLesson(p: number, whole: number, isMoney: boolean, method: 'tens' | 'decimal'): LinesLesson {
  if (!Number.isInteger(p) || p < 1 || p > 99 || !Number.isInteger(whole) || whole < 1) throw new Error('a whole percent from 1 to 99')
  const $ = (h: number): string => show(h, isMoney)
  const W = $(whole)
  const answer = exact(whole * p, 100)
  const A = $(answer)
  const title = `${p}% of ${W}`
  const steps: LinesStep[] = []
  const side = (say: string, ...parts: (string | { text: string; fresh: true })[]): void => { steps.push({ say, line: row(...parts), note: true }) }
  const f = (h: number) => ({ text: $(h), fresh: true as const })
  if (method === 'decimal') {
    const d = pctDec(p)
    steps.push(
      { say: `Find ${title}. Change the percent to a decimal, then multiply.`, line: row(`${p}%`, 'of', W) },
      { say: `${p}% = ${d}, so ${title} is ${d} × ${W}.`, line: row(d, '×', W) },
      { say: `${d} × ${W} = ${A}.`, line: [f(answer)] },
      { say: `${title} = ${A}.` },
    )
    return { board: 'lines', skillId: 'pct-of-number', title, steps }
  }
  steps.push({ say: `Find ${title}. Build it from ${p < 10 ? '1%' : '10%'}, which is easy to find.`, line: row(`${p}%`, 'of', W) })
  /** r lots of 1%, after 1% is known. */
  const ones = (r: number, one: number): number => {
    if (r > 1) side(`${r}% is ${r} lots of 1%. ${r} × ${$(one)} = ${$(r * one)}.`, `${r}%`, '=', String(r), '×', $(one), '=', f(r * one))
    return r * one
  }
  if (p < 10) {
    const one = exact(whole, 100)
    side(`1% is 1/100. To find 1%, divide by 100: ${W} ÷ 100 = ${$(one)}.`, '1%', '=', W, '÷', '100', '=', f(one))
    ones(p, one)
  } else {
    const ten = exact(whole, 10)
    side(`10% is 1/10. To find 10%, divide by 10: ${W} ÷ 10 = ${$(ten)}.`, '10%', '=', W, '÷', '10', '=', f(ten))
    const [k, r] = [Math.floor(p / 10), p % 10]
    const tens = k * ten
    if (k > 1) side(`${k * 10}% is ${k} lots of 10%. ${k} × ${$(ten)} = ${$(tens)}.`, `${k * 10}%`, '=', String(k), '×', $(ten), '=', f(tens))
    if (r > 0) {
      let rest: number
      if (r === 5) {
        rest = exact(ten, 2)
        side(`5% is half of 10%. Half of ${$(ten)} is ${$(rest)}.`, '5%', '=', $(ten), '÷', '2', '=', f(rest))
      } else {
        const one = exact(ten, 10)
        side(`1% is 10% ÷ 10. ${$(ten)} ÷ 10 = ${$(one)}.`, '1%', '=', $(ten), '÷', '10', '=', f(one))
        rest = ones(r, one)
      }
      side(`${p}% is ${k * 10}% + ${r}%. ${$(tens)} + ${$(rest)} = ${A}.`, `${p}%`, '=', $(tens), '+', $(rest), '=', f(answer))
    }
  }
  steps.push({ say: `So ${title} is ${A}.`, line: [f(answer)] }, { say: `${title} = ${A}.` })
  return { board: 'lines', skillId: 'pct-of-number', title, steps }
}
