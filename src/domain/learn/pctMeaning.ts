import { money } from './amounts'
import { frac, row } from './lines'
import type { ChartLesson, LinesLesson } from './types'

const SKILL = 'pct-meaning'

/** A percent on the chart board's hundred grid: k of 100 small squares shaded, a column at a time. */
export function pctGridLesson(k: number): ChartLesson {
  if (!Number.isInteger(k) || k < 1 || k > 100) throw new Error('1 to 100 squares')
  return {
    board: 'chart', skillId: SKILL, title: `${k}% on a hundred grid`,
    steps: [
      { say: 'A percent is a number out of 100. The square is one whole, cut into 100 small squares.', grid: 0 },
      { say: `Shade ${k} small square${k === 1 ? '' : 's'}, one column at a time.`, grid: k },
      { say: `${k} out of 100 squares ${k === 1 ? 'is' : 'are'} shaded. Percent means out of 100, so that is ${k}%.`, note: `${k} out of 100 = ${k}%` },
      { say: `${k}% of the square is shaded.` },
    ],
  }
}

/** A shaded part of a bar (2, 4, 5 or 10 parts) as a fraction, then over 100, then a percent. */
export function pctBarLesson(shaded: number, parts: number): LinesLesson {
  if (![2, 4, 5, 10].includes(parts) || !Number.isInteger(shaded) || shaded < 1 || shaded >= parts) throw new Error('2, 4, 5 or 10 parts, some but not all shaded')
  const m = 100 / parts
  const t = shaded * m
  const f = `${shaded}/${parts}`
  return {
    board: 'lines', skillId: SKILL, title: `${f} of a bar as a percent`,
    steps: [
      { say: `The bar is cut into ${parts} equal parts and ${shaded} ${shaded === 1 ? 'is' : 'are'} shaded. As a fraction, that is ${f} of the bar.`, line: [frac(shaded, parts)], bars: [{ parts, shaded }] },
      { say: `A percent is out of 100, so make the bottom number 100. ${parts} × ${m} = 100, so multiply the top and bottom by ${m}.`, line: [frac(`${shaded} × ${m}`, `${parts} × ${m}`)] },
      { say: `${shaded} × ${m} = ${t}. So ${f} is the same as ${t}/100, ${t} out of 100.`, line: [frac(t, 100, { fresh: true })] },
      { say: `${t} out of 100 is ${t}%.`, line: [{ text: `${t}%`, fresh: true }] },
      { say: `${f} of the bar is shaded. That is ${t}%.` },
    ],
  }
}

/** What p% sales tax means in money: p cents on every dollar, then on a whole number of dollars. */
export function pctMoneyLesson(p: number, dollars: number): LinesLesson {
  if (![p, dollars].every(n => Number.isInteger(n) && n >= 2 && n < 100)) throw new Error('a percent and dollars from 2 to 99')
  const [d, tax] = [money(dollars * 100), money(p * dollars)]
  return {
    board: 'lines', skillId: SKILL, title: `What ${p}% sales tax means`,
    steps: [
      { say: `What does ${p}% sales tax mean? Percent means out of 100, so ${p}% means ${p} out of every 100.`, line: [{ text: `${p}%` }] },
      { say: `A dollar is 100 cents. So ${p}% tax is ${p} cents on every $1.00 you spend.`, line: row(`${p} cents`, 'on every', '$1.00'), note: true },
      { say: `On ${d}, that is ${dollars} × ${p} cents = ${p * dollars} cents, which is ${tax}.`, line: row(String(dollars), '×', `${p} cents`, '=', { text: tax, fresh: true }), note: true },
      { say: `${p}% sales tax means ${p} cents on every dollar. On ${d}, the tax is ${tax}.` },
    ],
  }
}
