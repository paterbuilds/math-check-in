import { tidySteps } from './fracAddSub'
import type { Pair } from './fracCompare'
import { checkParts } from './fracMeaning'
import { gcd } from './fracSimplify'
import { frac, row } from './lines'
import type { FracBar, LinesLesson, LinesStep } from './types'

const txt = ([n, d]: Pair): string => `${n}/${d}`

/** The common bottom number: the smallest both go into, or the two multiplied. */
export const commonBottom = (d1: number, d2: number, method: 'lcd' | 'multiply' = 'lcd'): number =>
  method === 'multiply' ? d1 * d2 : (d1 * d2) / gcd(d1, d2)

/** How the common bottom number D was found: counting by the bigger bottom number, or multiplying the two. */
export function findSay(d1: number, d2: number, D: number, method: 'lcd' | 'multiply' = 'lcd'): string {
  const [big, small] = d1 > d2 ? [d1, d2] : [d2, d1]
  if (method === 'multiply') return `Another way that always works: multiply the two bottom numbers. ${d1} × ${d2} = ${D}. Use ${D} as the common bottom number.`
  if (D === big) return `Find the smallest number both bottom numbers go into. ${small} goes into ${big}, so the common bottom number is ${big}.`
  const count = Array.from({ length: D / big }, (_v, i) => big * (i + 1))
  const said = count.length > 4 ? `${count.slice(0, 3).join(', ')}, and so on up to ${D}` : count.join(', ')
  return `Find the smallest number both bottom numbers go into. Count by ${big}: ${said}. ${small} goes into ${D}, so the common bottom number is ${D}.`
}

/** A side line changing f to have the bottom number D: "3/4 = 3 × 2 over 4 × 2 = 6/8". lead starts the sentence. */
export function changeStep(f: Pair, D: number, lead: string): LinesStep {
  const k = D / f[1]
  return {
    say: `${lead} ${D} is ${f[1]} × ${k}, so multiply its top and bottom by ${k}. ${f[0]} × ${k} = ${f[0] * k} and ${f[1]} × ${k} = ${D}.`,
    line: row(frac(f[0], f[1]), '=', frac(`${f[0]} × ${k}`, `${f[1]} × ${k}`), '=', frac(f[0] * k, D, { fresh: true })), note: true,
  }
}

/** Bars are drawn when the common bottom number is at most this. */
const MAX_PARTS = 12

/**
 * Adding or subtracting fractions with different bottom numbers. method 'lcd': the smallest number both bottom numbers
 * go into, found by counting by the bigger one. method 'multiply': the two bottom numbers multiplied (always works,
 * then the answer needs simplifying more often). Then each fraction that has to change is rewritten, the problem is
 * written again, the tops are added or subtracted, and the answer is tidied as in fracLikeLesson.
 */
export function fracUnlikeLesson(a: Pair, op: '+' | '−', b: Pair, method: 'lcd' | 'multiply' = 'lcd'): LinesLesson {
  checkParts(a[0], a[1])
  checkParts(b[0], b[1])
  if (a[0] >= a[1] || b[0] >= b[1] || a[1] === b[1]) throw new Error('an unlike-fractions lesson needs two fractions under 1 with different bottom numbers')
  if (op === '−' && a[0] * b[1] <= b[0] * a[1]) throw new Error('the answer must be above 0')
  const D = commonBottom(a[1], b[1], method)
  const title = `${txt(a)} ${op} ${txt(b)}`
  const picture = D <= MAX_PARTS
  const pics = (fa: Pair, fb: Pair): { bars?: FracBar[] } => (picture ? { bars: [{ parts: fa[1], shaded: fa[0] }, { parts: fb[1], shaded: fb[0] }] } : {})

  const na: Pair = [(a[0] * D) / a[1], D]
  const nb: Pair = [(b[0] * D) / b[1], D]
  const changing = [a, b].filter(f => f[1] !== D)
  const change = (f: Pair, i: number, after: Pair, other: Pair): LinesStep => {
    const lead = changing.length === 1 ? `Only ${txt(f)} has to change.` : i === 0 ? `Change ${txt(f)}.` : `Now ${txt(f)}.`
    return { ...changeStep(f, D, lead), ...(f === a ? pics(after, other) : pics(other, after)) }
  }
  const changeSteps: LinesStep[] = []
  let [ca, cb] = [a, b]
  changing.forEach((f, i) => {
    if (f === a) ca = na
    else cb = nb
    changeSteps.push(change(f, i, f === a ? ca : cb, f === a ? cb : ca))
  })
  const again = changing.length === 1
    ? `Write the problem again with ${txt(changing[0] === a ? na : nb)} in place of ${txt(changing[0])}. It is the same amount.`
    : `Write the problem again with ${txt(na)} and ${txt(nb)}. They are the same amounts.`
  const r = op === '+' ? na[0] + nb[0] : na[0] - nb[0]
  const fits = picture && r <= D
  const work = op === '+'
    ? { say: `Now the bottom numbers match. Add the top numbers. ${na[0]} + ${nb[0]} = ${r}. The bottom number stays ${D}.`, ...(fits ? { bars: [{ parts: D, shaded: na[0], striped: nb[0] }] } : {}) }
    : { say: `Now the bottom numbers match. Subtract the top numbers. ${na[0]} − ${nb[0]} = ${r}. The bottom number stays ${D}.`, ...(fits ? { bars: [{ parts: D, shaded: na[0], crossed: nb[0] }] } : {}) }

  return {
    board: 'lines', skillId: 'frac-add-sub-unlike', title,
    steps: [
      { say: `What is ${title}? The bottom numbers are different, so the parts are different sizes. Make the bottom numbers match first.`, line: row(frac(a[0], a[1]), op, frac(b[0], b[1])), ...pics(a, b) },
      { say: findSay(a[1], b[1], D, method) },
      ...changeSteps,
      { say: again, line: row(frac(na[0], D), op, frac(nb[0], D)) },
      { ...work, line: [frac(r, D, { fresh: true })] },
      ...tidySteps(r, D, title),
    ],
  }
}
