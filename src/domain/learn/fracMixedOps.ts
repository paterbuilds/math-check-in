import type { Pair } from './fracCompare'
import { gcd } from './fracSimplify'
import { changeStep, commonBottom, findSay } from './fracUnlike'
import { frac, row, spanText } from './lines'
import type { FracBar, LinesLesson, LinesStep, Span } from './types'

/** A mixed number as [whole, top, bottom]: 2 3/5 is [2, 3, 5]. */
export type Mixed = [number, number, number]

const mtxt = ([w, n, d]: Mixed): string => `${w} ${n}/${d}`
/** A whole number, a fraction or a mixed number, as one span. */
const msp = (w: number, n: number, d: number, more: Partial<Span> = {}): Span =>
  n === 0 ? { text: String(w), ...more } : frac(n, d, { text: w === 0 ? '' : String(w), ...more })

const check = ([w, n, d]: Mixed): void => {
  if (![w, n, d].every(Number.isInteger) || w < 1 || d < 2 || n < 1 || n >= d) throw new Error('a mixed number needs a whole number and a fraction under 1')
}

/** Narrow bars for the regrouping picture: the wholes, then the fraction part. cut: the last whole is cut into parts. */
const wholes = (w: number, n: number, d: number, cut: boolean): FracBar[] => [
  ...Array.from({ length: w }, (_v, i): FracBar => (cut && i === w - 1 ? { parts: d, shaded: d, narrow: true } : { parts: 1, shaded: 1, narrow: true })),
  { parts: d, shaded: n, narrow: true },
]

/** Simplest form for w r/d when r/d is under 1 and can be simplified, then the result as a sentence. */
function finish(w: number, r: number, d: number, title: string): LinesStep[] {
  const g = gcd(r, d)
  const steps: LinesStep[] = []
  let answer = msp(w, r, d)
  if (r > 0 && g > 1) {
    answer = msp(w, r / g, d / g)
    steps.push({ say: `${g} goes into both ${r} and ${d}. Divide both by ${g} to get the simplest form.`, line: [{ ...answer, fresh: true }] })
  }
  return [...steps, { say: `${title} = ${spanText(answer)}.` }]
}

/**
 * The end of a lesson whose answer is the improper fraction r/d: whole numbers by dividing when it is 1 whole or more,
 * then the simplest form, then the result as a sentence.
 */
export function mixedThenSimplest(r: number, d: number, title: string): LinesStep[] {
  const [q, rem] = [Math.floor(r / d), r % d]
  const steps: LinesStep[] = []
  if (r >= d) {
    steps.push(rem === 0
      ? { say: `${r}/${d} is ${r} ÷ ${d} = ${q} ${q === 1 ? 'whole' : 'wholes'}.`, line: [{ text: String(q), fresh: true }] }
      : { say: `${r}/${d} is more than 1 whole. ${r} ÷ ${d} = ${q} with ${rem} left over, so it is ${q} ${rem}/${d}.`, line: [msp(q, rem, d, { fresh: true })] })
  }
  return [...steps, ...finish(q, rem, d, title)]
}

/**
 * Adding or subtracting mixed numbers. method 'apart': the whole numbers and the fractions are worked on apart, after
 * matching the bottom numbers; a sum of fractions over 1 whole adds 1 to the wholes, and a fraction too small to
 * subtract from takes 1 whole from the first number (with a picture when it is small enough). method 'improper': both
 * are changed to improper fractions first (same bottom numbers only).
 */
export function mixedAddSubLesson(a: Mixed, op: '+' | '−', b: Mixed, method: 'apart' | 'improper' = 'apart'): LinesLesson {
  check(a)
  check(b)
  if (op === '−' && a[0] + a[1] / a[2] <= b[0] + b[1] / b[2]) throw new Error('the answer must be above 0')
  const title = `${mtxt(a)} ${op} ${mtxt(b)}`
  const verb = op === '+' ? 'Add' : 'Subtract'
  const problem = row(msp(a[0], a[1], a[2]), op, msp(b[0], b[1], b[2]))
  const base = { board: 'lines' as const, skillId: 'frac-add-sub-mixed', title }

  if (method === 'improper') {
    const d = a[2]
    if (b[2] !== d) throw new Error('the improper-fraction way is shown with matching bottom numbers')
    const [t1, t2] = [a[0] * d + a[1], b[0] * d + b[1]]
    const r = op === '+' ? t1 + t2 : t1 - t2
    const steps: LinesStep[] = [
      { say: `What is ${title}? Another way: change both to improper fractions first.`, line: problem },
      {
        say: `Change ${mtxt(a)}. Multiply the whole number by the bottom number, then add the top. ${a[0]} × ${d} + ${a[1]} = ${t1}, so it is ${t1}/${d}.`,
        line: row(msp(a[0], a[1], d), '=', frac(t1, d, { fresh: true })), note: true,
      },
      { say: `Now ${mtxt(b)}. ${b[0]} × ${d} + ${b[1]} = ${t2}, so it is ${t2}/${d}.`, line: row(msp(b[0], b[1], d), '=', frac(t2, d, { fresh: true })), note: true },
      { say: 'Write the problem again with the improper fractions.', line: row(frac(t1, d), op, frac(t2, d)) },
      { say: `The bottom numbers match. ${verb} the top numbers. ${t1} ${op} ${t2} = ${r}. The bottom number stays ${d}.`, line: [frac(r, d, { fresh: true })] },
    ]
    return { ...base, steps: [...steps, ...mixedThenSimplest(r, d, title)] }
  }

  const D = a[2] === b[2] ? a[2] : commonBottom(a[2], b[2])
  let [wa, na] = [a[0], (a[1] * D) / a[2]]
  const [wb, nb] = [b[0], (b[1] * D) / b[2]]
  const regroup = op === '−' && na < nb
  const picture = regroup && a[2] === b[2] && wa <= 2 && D <= 5
  const steps: LinesStep[] = [{
    say: `What is ${title}? Work on the whole numbers and the fractions apart.${a[2] === b[2] ? '' : ' The bottom numbers are different, so make them match first.'}`,
    line: problem, ...(picture ? { bars: wholes(wa, na, D, false) } : {}),
  }]
  if (a[2] !== b[2]) {
    const changing = [a, b].filter(m => m[2] !== D).map(m => [m[1], m[2]] as Pair)
    steps.push({ say: findSay(a[2], b[2], D) })
    changing.forEach((f, i) => steps.push(changeStep(f, D, changing.length === 1 ? `Only ${f[0]}/${f[1]} has to change.` : i === 0 ? `Change ${f[0]}/${f[1]}.` : `Now ${f[0]}/${f[1]}.`)))
    const [ma, mb] = [`${wa} ${na}/${D}`, `${wb} ${nb}/${D}`]
    steps.push({
      say: changing.length === 2 ? `Write the problem again with ${ma} and ${mb}.` : a[2] === D ? `Write the problem again with ${mb} in place of ${mtxt(b)}.` : `Write the problem again with ${ma} in place of ${mtxt(a)}.`,
      line: row(msp(wa, na, D), op, msp(wb, nb, D)),
    })
  }
  if (regroup) {
    steps.push({
      say: `${na}/${D} is less than ${nb}/${D}, so take 1 whole from the ${wa}. 1 whole is ${D}/${D}, and ${D}/${D} + ${na}/${D} = ${na + D}/${D}. So ${wa} ${na}/${D} = ${wa - 1} ${na + D}/${D}.`,
      line: row(msp(wa, na, D), '=', msp(wa - 1, na + D, D, { fresh: true })), note: true,
      ...(picture ? { bars: wholes(wa, na, D, true) } : {}),
    })
    ;[wa, na] = [wa - 1, na + D]
  }
  let W = op === '+' ? wa + wb : wa - wb
  let r = op === '+' ? na + nb : na - nb
  steps.push({
    say: `${verb} the whole numbers: ${wa} ${op} ${wb} = ${W}. ${verb} the fractions: ${na}/${D} ${op} ${nb}/${D} = ${r === 0 ? '0' : `${r}/${D}`}.`,
    line: [msp(W, r, D, { fresh: true })],
  })
  if (r === D) {
    steps.push({ say: `${D}/${D} is 1 whole, so ${W} ${D}/${D} = ${W + 1}.`, line: [{ text: String(W + 1), fresh: true }] })
    ;[W, r] = [W + 1, 0]
  } else if (r > D) {
    steps.push({ say: `${r}/${D} is more than 1 whole. ${D}/${D} make 1 whole, so ${W} ${r}/${D} = ${W + 1} ${r - D}/${D}.`, line: [msp(W + 1, r - D, D, { fresh: true })] })
    ;[W, r] = [W + 1, r - D]
  }
  return { ...base, steps: [...steps, ...finish(W, r, D, title)] }
}
