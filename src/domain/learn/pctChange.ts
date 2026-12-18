import { money, pctDec } from './amounts'
import { row } from './lines'
import type { LinesLesson } from './types'

const SKILL = 'pct-change'

/** Percent increase or decrease: the change divided by the amount it started at (not the new one), as a percent. */
export function changePctLesson(from: number, to: number, what: string): LinesLesson {
  if (from === to || from < 1 || to < 1) throw new Error('two different amounts')
  const up = to > from
  const change = Math.abs(to - from)
  if ((change * 100) % from !== 0) throw new Error('the percent must be a whole number')
  const p = (change * 100) / from
  const [F, T, C, q] = [money(from), money(to), money(change), pctDec(p)]
  const [big, small] = up ? [T, F] : [F, T]
  const dir = up ? 'up' : 'down'
  return {
    board: 'lines', skillId: SKILL, title: `${F} to ${T}: percent ${up ? 'increase' : 'decrease'}`,
    steps: [
      { say: `${what} goes from ${F} to ${T}. Find the percent ${up ? 'increase' : 'decrease'}. First find how much it went ${dir}.`, line: row(F, 'to', T), note: true },
      { say: `It went ${dir} by ${big} − ${small} = ${C}.`, line: row(big, '−', small, '=', { text: C, fresh: true }), note: true },
      { say: `Divide the change by the amount it started at, ${F}, not the new amount. ${C} ÷ ${F} = ${q}.`, line: row(C, '÷', F, '=', { text: q, fresh: true }), note: true },
      { say: `Change ${q} to a percent: multiply by 100. ${q} = ${p}%.`, line: row(q, '=', { text: `${p}%`, fresh: true }), note: true },
      { say: `${what} went ${dir} ${p}%.` },
    ],
  }
}

/** The new amount after going up or down p%: find p% of it, then add it or take it away. */
export function newAmountLesson(from: number, p: number, up: boolean, what: string): LinesLesson {
  if (!Number.isInteger(p) || p < 1 || p > 99 || (from * p) % 100 !== 0) throw new Error('a whole percent from 1 to 99, in whole cents')
  const amount = (from * p) / 100
  const [F, A, N, d] = [money(from), money(amount), money(up ? from + amount : from - amount), pctDec(p)]
  const dir = up ? 'up' : 'down'
  return {
    board: 'lines', skillId: SKILL, title: `${F} ${dir} ${p}%`,
    steps: [
      { say: `${what} is ${F}. It goes ${dir} ${p}%. Find the new amount. First find ${p}% of ${F}.`, line: row(F, dir, `${p}%`), note: true },
      { say: `${p}% of ${F} = ${d} × ${F} = ${A}.`, line: row(`${p}%`, 'of', F, '=', d, '×', F, '=', { text: A, fresh: true }), note: true },
      {
        say: up ? `It goes up, so add. ${F} + ${A} = ${N}.` : `It goes down, so take away. ${F} − ${A} = ${N}.`,
        line: row(F, up ? '+' : '−', A, '=', { text: N, fresh: true }), note: true,
      },
      { say: `The new amount is ${N}.` },
    ],
  }
}
