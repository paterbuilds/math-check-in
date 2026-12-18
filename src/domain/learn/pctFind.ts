import { pctDec, show } from './amounts'
import { frac, row } from './lines'
import { decToPctHops } from './pctConvert'
import type { LinesLesson, LinesStep } from './types'

const SKILL = 'pct-find'

const exact = (a: number, b: number): number => {
  if (a % b !== 0) throw new Error('every amount must come out exactly')
  return a / b
}

/**
 * What percent the part (in hundredths) is of the whole, a whole-number percent under 100. 'divide': part ÷ whole,
 * then the point hops 2 places right. 'hundred': part over whole with the bottom made 100 (the whole goes into 100).
 */
export function findPctLesson(part: number, whole: number, isMoney: boolean, method: 'divide' | 'hundred'): LinesLesson {
  if (!(part > 0 && part < whole)) throw new Error('the part must be less than the whole')
  const p = exact(part * 100, whole)
  const [P, W] = [show(part, isMoney), show(whole, isMoney)]
  const title = `What percent of ${W} is ${P}?`
  const steps: LinesStep[] = []
  if (method === 'divide') {
    const q = pctDec(p)
    const { hops, zeros } = decToPctHops(q)
    steps.push(
      { say: `${title} The part is ${P} and the whole is ${W}. Divide the part by the whole.`, line: row(P, '÷', W) },
      { say: `${P} ÷ ${W} = ${q}.`, line: [{ text: q, fresh: true }] },
      { say: `Change ${q} to a percent: multiply by 100, so the point hops 2 places to the right.${zeros}`, hops },
      { say: `${q} = ${p}%.`, line: [{ text: `${p}%`, fresh: true }] },
    )
  } else {
    const [t, b] = [exact(part, 100), exact(whole, 100)]
    const k = exact(100, b)
    steps.push(
      { say: `${title} Write the part over the whole: ${t}/${b}.`, line: [frac(t, b)] },
      { say: `Percent means out of 100, so make the bottom number 100. ${b} × ${k} = 100, so multiply the top and bottom by ${k}.`, line: [frac(`${t} × ${k}`, `${b} × ${k}`)] },
      { say: `${t} × ${k} = ${p}, so ${t}/${b} = ${p}/100.`, line: [frac(p, 100, { fresh: true })] },
      { say: `${p} out of 100 is ${p}%.`, line: [{ text: `${p}%`, fresh: true }] },
    )
  }
  steps.push({ say: `${P} is ${p}% of ${W}.` })
  return { board: 'lines', skillId: SKILL, title, steps }
}

/**
 * The whole when p% of it is known. 'back': work back to 10% (or 1% when p is under 10), then up to 100%.
 * 'divide': divide the part by the percent as a decimal, then check by multiplying.
 */
export function findWholeLesson(p: number, part: number, isMoney: boolean, noun: string, method: 'back' | 'divide'): LinesLesson {
  if (!Number.isInteger(p) || p < 1 || p > 99) throw new Error('a whole percent from 1 to 99')
  const $ = (h: number): string => show(h, isMoney)
  const P = $(part)
  const whole = exact(part * 100, p)
  const A = $(whole)
  const steps: LinesStep[] = [{ say: `${p}% of a ${noun} is ${P}. Find the whole ${noun}, which is 100%.`, line: row(`${p}%`, '=', P), note: true }]
  if (method === 'back') {
    if (p >= 10 && p % 10 !== 0) throw new Error('working back needs a percent under 10 or a multiple of 10')
    const b = p < 10 ? 1 : 10
    const n = p / b
    const base = exact(part, n)
    if (n > 1) steps.push({ say: `Work back to ${b}%. ${p}% is ${n} lots of ${b}%, so ${b}% is ${P} ÷ ${n} = ${$(base)}.`, line: row(`${b}%`, '=', P, '÷', String(n), '=', { text: $(base), fresh: true }), note: true })
    steps.push({ say: `100% is ${100 / b} lots of ${b}%. ${100 / b} × ${$(base)} = ${A}.`, line: row('100%', '=', String(100 / b), '×', $(base), '=', { text: A, fresh: true }), note: true })
  } else {
    const d = pctDec(p)
    steps.push(
      { say: `${p}% = ${d}. The part is ${d} times the whole, so divide the part by ${d} to find the whole.`, line: row(`${p}%`, '=', d), note: true },
      { say: `${P} ÷ ${d} = ${A}.`, line: row(P, '÷', d, '=', { text: A, fresh: true }), note: true },
      { say: `Check: ${d} × ${A} = ${P}.`, line: row(d, '×', A, '=', P), note: true },
    )
  }
  steps.push({ say: `The whole ${noun} is ${A}.` })
  return { board: 'lines', skillId: SKILL, title: `${p}% of a ${noun} is ${P}`, steps }
}
