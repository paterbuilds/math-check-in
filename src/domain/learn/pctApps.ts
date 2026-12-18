import { money, pctDec } from './amounts'
import { row } from './lines'
import type { LinesLesson, LinesStep } from './types'

const SKILL = 'pct-applications'

const exactCents = (h: number, p: number): number => {
  if ((h * p) % 100 !== 0) throw new Error('the amount must come out in whole cents')
  return (h * p) / 100
}

const checkRate = (p: number): void => {
  if (!Number.isInteger(p) || p < 1 || p > 99) throw new Error('a whole percent from 1 to 99')
}

/** p% of the price, written as a side line: "25% of $48.00 = 0.25 × $48.00 = $12.00". */
const findStep = (p: number, price: number, what: string): LinesStep => {
  const [d, P, a] = [pctDec(p), money(price), money(exactCents(price, p))]
  return { say: `${p}% of ${P} = ${d} × ${P} = ${a}. That is ${what}.`, line: row(`${p}%`, 'of', P, '=', d, '×', P, '=', { text: a, fresh: true }), note: true }
}

/**
 * Discount, sales tax and simple interest in two steps (Michael, 2026-12-17): find the amount, then take it away or
 * add it. Interest is found for 1 year, then times the years (2 or more).
 */
export function appLesson(kind: 'discount' | 'tax' | 'interest', p: number, price: number, years = 1): LinesLesson {
  checkRate(p)
  const P = money(price)
  const amount = exactCents(price, p)
  const A = money(amount)
  const side = (say: string, ...parts: (string | { text: string; fresh: true })[]): LinesStep => ({ say, line: row(...parts), note: true })
  if (kind === 'discount') {
    const sale = money(price - amount)
    return {
      board: 'lines', skillId: SKILL, title: `Sale price: ${p}% off ${P}`,
      steps: [
        side(`Find the sale price: ${p}% off ${P}. First find the discount, then take it away from the price.`, `${p}%`, 'off', P),
        findStep(p, price, 'the discount'),
        side(`Take the discount away from the price. ${P} − ${A} = ${sale}.`, P, '−', A, '=', { text: sale, fresh: true }),
        { say: `The sale price is ${sale}.` },
      ],
    }
  }
  if (kind === 'tax') {
    const total = money(price + amount)
    return {
      board: 'lines', skillId: SKILL, title: `Total with ${p}% sales tax on ${P}`,
      steps: [
        side(`Find the total with ${p}% sales tax on ${P}. First find the tax, then add it to the price.`, `${p}%`, 'sales tax on', P),
        findStep(p, price, 'the tax'),
        side(`Add the tax to the price. ${P} + ${A} = ${total}.`, P, '+', A, '=', { text: total, fresh: true }),
        { say: `The total is ${total}. A tip works the same way: find it, then add it to the bill.` },
      ],
    }
  }
  if (!Number.isInteger(years) || years < 2) throw new Error('interest for 2 years or more')
  const [I, back] = [money(amount * years), money(price + amount * years)]
  return {
    board: 'lines', skillId: SKILL, title: `Simple interest: ${P} at ${p}% for ${years} years`,
    steps: [
      side(`Find the simple interest on ${P} at ${p}% a year for ${years} years. Find 1 year of interest, then multiply by the years.`, `${p}%`, 'a year on', P, 'for', `${years} years`),
      findStep(p, price, 'the interest for 1 year'),
      side(`For ${years} years: ${years} × ${A} = ${I}.`, String(years), '×', A, '=', { text: I, fresh: true }),
      side(`To find what you pay back, add the interest to the amount. ${P} + ${I} = ${back}.`, P, '+', I, '=', { text: back, fresh: true }),
      { say: `The simple interest is ${I}, so you pay back ${back}.` },
    ],
  }
}

/** A sale price in one step: pay 100% − p% of the price. */
export function saleOneStepLesson(p: number, price: number): LinesLesson {
  checkRate(p)
  const P = money(price)
  const left = 100 - p
  const d = pctDec(left)
  const sale = money(exactCents(price, left))
  return {
    board: 'lines', skillId: SKILL, title: `Sale price in one step: ${p}% off ${P}`,
    steps: [
      { say: `Find the sale price: ${p}% off ${P}, in one step.`, line: row(`${p}%`, 'off', P), note: true },
      { say: `You pay what is left after the discount: 100% − ${p}% = ${left}% of the price.`, line: row('100%', '−', `${p}%`, '=', { text: `${left}%`, fresh: true }), note: true },
      { say: `${left}% = ${d}. ${d} × ${P} = ${sale}.`, line: row(d, '×', P, '=', { text: sale, fresh: true }), note: true },
      { say: `The sale price is ${sale}. Taking ${p}% off is the same as paying ${left}%.` },
    ],
  }
}
