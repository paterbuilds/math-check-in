import { CUSTOMARY, METRIC } from '../items/units'
import { formatNumber } from '../items/distractors'
import { gcd } from '../math'
import { frac, row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

const fmt = formatNumber
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1)
const fresh = (s: Span): Span => ({ ...s, fresh: true })

/**
 * n ÷ f written out: a whole answer, or a mixed number from what is left over, then simplified when it can be.
 * prefix: what the step says first. head: what the line starts with ("? =" in a proportion).
 */
function divideSteps(n: number, f: number, prefix: string, head: string[]): FigureStep[] {
  const q = Math.floor(n / f), r = n % f
  if (r === 0) return [{ say: `${prefix}${fmt(n)} ÷ ${fmt(f)} = ${fmt(q)}.`, line: row(...head, fmt(n), '÷', fmt(f), '=', fresh({ text: fmt(q) })), note: true }]
  const g = gcd(r, f)
  const mixed = frac(r, f, { text: q > 0 ? String(q) : '' })
  const said = `${q > 0 ? `${q} ` : ''}${r}/${f}`
  const first: FigureStep = {
    say: q > 0 ? `${prefix}${f} goes into ${n} ${q} times with ${r} left over, so ${n} ÷ ${f} = ${said}.` : `${prefix}${n} ÷ ${f} = ${said}.`,
    line: row(...head, fmt(n), '÷', fmt(f), '=', g === 1 ? fresh(mixed) : mixed), note: true,
  }
  if (g === 1) return [first]
  return [first, { say: `Simplify the fraction: ${r} and ${f} can both be divided by ${g}. ${r}/${f} = ${r / g}/${f / g}.`, line: [fresh(frac(r / g, f / g, { text: q > 0 ? String(q) : '' }))] }]
}

/** "2 1/2", "1/2", "20". */
const amountText = (n: number, f: number): string => {
  const q = Math.floor(n / f), r = n % f, g = gcd(r, f)
  return r === 0 ? fmt(q) : `${q > 0 ? `${q} ` : ''}${r / g}/${f / g}`
}

/**
 * Changing units (`units-customary`, `units-metric`), from a whole amount. fact: find the fact, then multiply when
 * the new unit is smaller and divide when it is bigger (a metric 10, 100 or 1,000 by writing or taking off 0s).
 * proportion: the fact on the left, the question on the right, cross-multiply, then divide.
 */
export function convertLesson(n: number, from: string, to: string, method: 'fact' | 'proportion'): FigureLesson {
  const c = [...CUSTOMARY, ...METRIC].find(x => (x.big[1] === from && x.small[1] === to) || (x.small[1] === from && x.big[1] === to))
  if (!c) throw new Error(`no conversion from ${from} to ${to}`)
  const metric = METRIC.includes(c)
  const toSmall = c.big[1] === from
  const f = c.factor
  const name = (v: number, u: [string, string]): string => (v > 1 ? u[1] : u[0])
  const [fromU, toU] = toSmall ? [c.big, c.small] : [c.small, c.big]
  const answer = toSmall ? fmt(n * f) : amountText(n, f)
  const answerValue = toSmall ? n * f : n / f
  const fact = `1 ${c.big[0]} = ${fmt(f)} ${c.small[1]}`
  const zeros = metric ? Math.round(Math.log10(f)) : 0
  const steps: FigureStep[] = [
    { say: `Change ${fmt(n)} ${name(n, fromU)} to ${to}.`, line: row(`${fmt(n)} ${name(n, fromU)}`, '=', '?', to) },
    { say: `Find the fact that links the two units: ${fact}.`, line: row(fact), note: true },
  ]
  if (method === 'fact') {
    if (toSmall) {
      const tip = zeros ? `Multiply by ${fmt(f)}: write ${zeros} ${zeros === 1 ? 'zero' : 'zeros'} on the end.` : `Multiply by ${fmt(f)}:`
      steps.push({ say: `${cap(to)} are smaller than ${from}, so there will be more of them. ${tip} ${fmt(n)} × ${fmt(f)} = ${fmt(n * f)}.`, line: row(fmt(n), '×', fmt(f), '=', fresh({ text: fmt(n * f) })), note: true })
    } else {
      const tip = zeros ? `Divide by ${fmt(f)}: take ${zeros} ${zeros === 1 ? 'zero' : 'zeros'} off the end. ` : `Divide by ${fmt(f)}. `
      steps.push(...divideSteps(n, f, `${cap(to)} are bigger than ${from}, so there will be fewer of them. ${tip}`, []))
    }
  } else {
    const [bigN, smallN] = toSmall ? [fmt(n), '?'] : ['?', fmt(n)]
    steps.push({
      say: `Set up a proportion with ${c.big[1]} on top and ${c.small[1]} on the bottom. The fact goes on the left, and ${fmt(n)} ${name(n, fromU)} on the right.`,
      line: row(frac(1, fmt(f)), '=', frac(bigN, smallN)), note: true,
    })
    if (toSmall) {
      steps.push({
        say: `Cross-multiply: 1 times the missing number equals ${fmt(f)} × ${fmt(n)}, which is ${fmt(n * f)}. So the missing number is ${fmt(n * f)}.`,
        line: row('1', '×', '?', '=', fmt(f), '×', fmt(n), '=', fresh({ text: fmt(n * f) })), note: true,
      })
    } else {
      steps.push({ say: `Cross-multiply: ${fmt(f)} times the missing number equals 1 × ${fmt(n)}, which is ${fmt(n)}.`, line: row(fmt(f), '×', '?', '=', '1', '×', fmt(n), '=', fmt(n)), note: true })
      steps.push(...divideSteps(n, f, `Divide by ${fmt(f)} to find the missing number. `, ['?', '=']))
    }
  }
  steps.push({ say: `So ${fmt(n)} ${name(n, fromU)} = ${answer} ${name(answerValue, toU)}.` })
  return { board: 'figure', skillId: metric ? 'units-metric' : 'units-customary', title: `Change ${fmt(n)} ${name(n, fromU)} to ${to}.`, steps }
}
