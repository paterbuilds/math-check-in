import { frac, row } from './lines'
import type { LinesLesson, LinesStep } from './types'

export const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

/** The smallest number above 1 that divides both. */
const smallest = (a: number, b: number): number => {
  for (let k = 2; ; k++) if (a % k === 0 && b % k === 0) return k
}

/**
 * Simplest form. With no `by`, small steps: divide top and bottom by the smallest number that goes into both, and
 * repeat until only 1 does. `by` gives the numbers to divide by instead, in order: [the biggest common factor] is the
 * one-step method. The divisions must end in simplest form.
 */
export function fracSimplifyLesson(n: number, d: number, by?: number[]): LinesLesson {
  if (!Number.isInteger(n) || !Number.isInteger(d) || n < 1 || n >= d || gcd(n, d) === 1) throw new Error('a simplify lesson needs a fraction under 1 that is not yet in simplest form')
  const steps: LinesStep[] = [{ say: `Write the fraction. Look for a number that divides both ${n} and ${d} with nothing left over.`, line: [frac(n, d)] }]
  let [a, b] = [n, d]
  for (let i = 0; gcd(a, b) > 1; i++) {
    const k = by ? by[i] : smallest(a, b)
    if (!Number.isInteger(k) || k < 2 || a % k !== 0 || b % k !== 0) throw new Error('each number must divide both the top and the bottom')
    const lead = by && k === gcd(a, b) && k > smallest(a, b)
      ? `The biggest number that goes into both ${a} and ${b} is ${k}, so divide both by ${k}.`
      : k === 2 ? `Both ${a} and ${b} are even, so divide both by 2.` : `${k} goes into both ${a} and ${b}, so divide both by ${k}.`
    steps.push({
      say: `${i > 0 ? 'Keep going. ' : ''}${lead} ${a} ÷ ${k} = ${a / k} and ${b} ÷ ${k} = ${b / k}.`,
      line: row(frac(`${a} ÷ ${k}`, `${b} ÷ ${k}`), '=', frac(a / k, b / k, { fresh: true })),
    })
    a /= k
    b /= k
  }
  steps.push({ say: `Only 1 goes into both ${a} and ${b}, so stop. ${n}/${d} in simplest form is ${a}/${b}.` })
  return { board: 'lines', skillId: 'frac-simplify', title: `${n}/${d} in simplest form`, steps }
}
