import { gcd } from './fracSimplify'
import { frac } from './lines'
import type { Hops, LinesLesson, LinesStep } from './types'

const SKILL = 'pct-convert'

/** Digits with the point after `pos` of them, as the number is written: spare 0s off both ends. */
const written = (digits: string, pos: number): string => {
  const whole = digits.slice(0, pos).replace(/^0+(?=\d)/, '') || '0'
  const part = digits.slice(pos).replace(/0+$/, '')
  return whole + (part ? `.${part}` : '')
}

/** "Write a 0 ..." for the 0s a hop writes in: none, the one in front of the point, or empty places too. */
const zeroWords = (empty: number, front: boolean): string => {
  if (empty === 0) return front ? ' Write a 0 in front of the point.' : ''
  const places = empty === 1 ? 'a 0 in the empty place' : 'a 0 in each empty place'
  return front ? ` Write ${places} and one in front of the point.` : ` Write ${places}.`
}

/**
 * A percent ("35", "12.5") divided by 100: the point hops 2 places left, with 0s written in front when there are not
 * enough digits. Returns the hops and the decimal as written.
 */
export function pctToDecHops(pct: string): { hops: Hops; dec: string; zeros: string } {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(pct)
  if (!m) throw new Error(`cannot read "${pct}"`)
  let digits = m[1] + (m[2] ?? '')
  let from = m[1].length
  const pad = Math.max(0, 1 - (from - 2))
  digits = '0'.repeat(pad) + digits
  from += pad
  const hops: Hops = { digits, from, to: from - 2, ...(pad > 0 ? { zeros: [0, pad - 1] as [number, number] } : {}) }
  return { hops, dec: written(digits, from - 2), zeros: zeroWords(Math.max(0, pad - 1), pad > 0) }
}

/** A decimal ("0.6") times 100: the point hops 2 places right, with 0s written in empty places. */
export function decToPctHops(dec: string): { hops: Hops; pct: string; zeros: string } {
  const m = /^(\d+)\.(\d+)$/.exec(dec)
  if (!m) throw new Error(`"${dec}" is not a decimal with a point`)
  const from = m[1].length
  let digits = m[1] + m[2]
  const empty = Math.max(0, from + 2 - digits.length)
  digits = digits.padEnd(from + 2, '0')
  const hops: Hops = { digits, from, to: from + 2, ...(empty > 0 ? { zeros: [digits.length - empty, digits.length - 1] as [number, number] } : {}) }
  return { hops, pct: written(digits, from + 2), zeros: zeroWords(empty, false) }
}

/** A percent as a decimal: divide by 100, so the point hops 2 places to the left. */
export function pctToDecLesson(pct: string): LinesLesson {
  const { hops, dec, zeros } = pctToDecHops(pct)
  const start = pct.includes('.') ? '' : `The point of ${pct} is at its end. `
  return {
    board: 'lines', skillId: SKILL, title: `${pct}% as a decimal`,
    steps: [
      { say: `Write ${pct}% as a decimal. Percent means out of 100, so divide by 100 and drop the % sign.`, line: [{ text: `${pct}%` }] },
      { say: `${start}Dividing by 100 moves ${start ? 'it' : 'the point'} 2 places to the left. Hop it 2 places.${zeros}`, hops },
      { say: `The point has moved 2 places. ${pct}% = ${dec}.`, line: [{ text: dec, fresh: true }] },
      { say: `${pct}% = ${dec}.` },
    ],
  }
}

/** A decimal as a percent: multiply by 100, so the point hops 2 places to the right. */
export function decToPctLesson(dec: string): LinesLesson {
  const { hops, pct, zeros } = decToPctHops(dec)
  const end = pct.includes('.') ? '' : 'The point is now at the end, so it is not written. '
  return {
    board: 'lines', skillId: SKILL, title: `${dec} as a percent`,
    steps: [
      { say: `Write ${dec} as a percent. A percent is out of 100, so multiply by 100 and write the % sign.`, line: [{ text: dec }] },
      { say: `Multiplying by 100 moves the point 2 places to the right. Hop it 2 places.${zeros}`, hops },
      { say: `${end}${dec} = ${pct}%.`, line: [{ text: `${pct}%`, fresh: true }] },
      { say: `${dec} = ${pct}%.` },
    ],
  }
}

/** A whole percent (1 to 99) as a fraction: over 100, then simplest form in one step. */
export function pctToFracLesson(p: number): LinesLesson {
  if (!Number.isInteger(p) || p < 1 || p > 99) throw new Error('a whole percent from 1 to 99')
  const g = gcd(p, 100)
  const steps: LinesStep[] = [
    { say: `Write ${p}% as a fraction. Percent means out of 100.`, line: [{ text: `${p}%` }] },
    { say: `So ${p}% is ${p} out of 100. Write ${p} on top and 100 on the bottom.`, line: [frac(p, 100, { fresh: true })] },
  ]
  if (g > 1) steps.push({ say: `${g} goes into both ${p} and 100. Divide both by ${g} to get the simplest form.`, line: [frac(p / g, 100 / g, { fresh: true })] })
  steps.push({ say: `${p}% = ${p / g}/${100 / g}.` })
  return { board: 'lines', skillId: SKILL, title: `${p}% as a fraction`, steps }
}

/** A fraction under 1 whose bottom number goes into 100, as a percent: make the bottom 100. */
export function fracToPctLesson(n: number, d: number): LinesLesson {
  if (!Number.isInteger(n) || !Number.isInteger(d) || n < 1 || n >= d || 100 % d !== 0) throw new Error('a fraction under 1 whose bottom number goes into 100')
  const k = 100 / d
  const t = n * k
  const steps: LinesStep[] = [{ say: `Write ${n}/${d} as a percent. Percent means out of 100, so make the bottom number 100.`, line: [frac(n, d)] }]
  if (k > 1) steps.push({ say: `100 is ${d} × ${k}, so multiply the top and bottom by ${k}. ${n} × ${k} = ${t} and ${d} × ${k} = 100.`, line: [frac(t, 100, { fresh: true })] })
  steps.push(
    { say: `${t}/100 is ${t} out of 100, which is ${t}%.`, line: [{ text: `${t}%`, fresh: true }] },
    { say: `${n}/${d} = ${t}%.` },
  )
  return { board: 'lines', skillId: SKILL, title: `${n}/${d} as a percent`, steps }
}
