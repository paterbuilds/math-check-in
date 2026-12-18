import { checkParts } from './fracMeaning'
import { gcd } from './fracSimplify'
import { frac, row, spanText } from './lines'
import type { FracBar, LinesLesson, LinesStep, Span } from './types'

/**
 * Adding or subtracting fractions with the same bottom number: work on the tops, keep the bottom. A bar shows it when
 * the answer fits in one whole: parts being added are striped, parts being taken away are crossed out. An answer over
 * one whole is then written as a mixed number, and an answer that can be simplified is simplified.
 */
export function fracLikeLesson(n1: number, n2: number, d: number, op: '+' | '−'): LinesLesson {
  checkParts(n1, d)
  checkParts(n2, d)
  const r = op === '+' ? n1 + n2 : n1 - n2
  if (n1 >= d || n2 >= d || r < 1) throw new Error('a like-fractions lesson needs two fractions under 1 and an answer above 0')
  const picture = r <= d
  const bar = (b: Omit<FracBar, 'parts'>): { bars?: FracBar[] } => (picture ? { bars: [{ parts: d, ...b }] } : {})
  const title = `${n1}/${d} ${op} ${n2}/${d}`
  const steps: LinesStep[] = [
    { say: `Write the problem. Both bottom numbers are ${d}, so the parts are the same size.`, line: row(frac(n1, d), op, frac(n2, d)), ...bar({ shaded: n1 }) },
    op === '+'
      ? { say: `Add the top numbers. ${n1} + ${n2} = ${r}.`, line: [frac(`${n1} + ${n2}`, d)], ...bar({ shaded: n1, striped: n2 }) }
      : { say: `Subtract the top numbers. ${n1} − ${n2} = ${r}.`, line: [frac(`${n1} − ${n2}`, d)], ...bar({ shaded: n1, crossed: n2 }) },
    {
      say: `Write ${r} on top. The bottom number stays ${d}: the parts are the same size, there are just ${op === '+' ? 'more' : 'fewer'} of them.`,
      line: [frac(r, d, { fresh: true })], ...bar({ shaded: r }),
    },
  ]
  steps.push(...tidySteps(r, d, title))
  return { board: 'lines', skillId: 'frac-add-sub-like', title, steps }
}

/**
 * The end of a fraction sum or difference r/d (r under 2d): 1 when it is d/d, a mixed number when it is over one
 * whole, then the simplest form, then the result as a sentence: "title = answer."
 */
export function tidySteps(r: number, d: number, title: string): LinesStep[] {
  const steps: LinesStep[] = []
  let answer: Span = frac(r, d)
  if (r === d) {
    answer = { text: '1' }
    steps.push({ say: `${d}/${d} is all the parts of one whole, so it is 1.`, line: [{ text: '1', fresh: true }] })
  } else if (r > d) {
    answer = frac(r - d, d, { text: '1' })
    steps.push({ say: `${r}/${d} is more than 1 whole. ${d}/${d} make 1 whole, and ${r} − ${d} = ${r - d} more are left.`, line: [{ ...answer, fresh: true }] })
  }
  const rest = r % d
  const g = gcd(rest, d)
  if (rest > 0 && g > 1) {
    answer = frac(rest / g, d / g, { text: r > d ? '1' : '' })
    steps.push({ say: `${g} goes into both ${rest} and ${d}. Divide both by ${g} to get the simplest form.`, line: [{ ...answer, fresh: true }] })
  }
  steps.push({ say: `${title} = ${spanText(answer)}.` })
  return steps
}
