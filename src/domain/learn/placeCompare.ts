import { PLACES } from './addition'
import type { LineSpec } from './lineCompare'
import { num } from './numberline'
import type { NumberLineLesson, Span } from './types'

/** "thousands and hundreds", "ten thousands, thousands and hundreds". */
const listed = (xs: string[]): string => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/**
 * Comparing two whole numbers place by place (Michael, 2026-12-17: a second method beside putting them on the line;
 * it is decCompareLesson's method for whole numbers): write one under the other with the ones lined up, then more
 * digits means larger, or else compare from the left until two digits differ. The number line is the check.
 */
export function placeCompareLesson(a: number, b: number, line: LineSpec): NumberLineLesson {
  if (![a, b].every(n => Number.isInteger(n) && n > line.min && n < line.max && n > 0 && n < 100000) || a === b) throw new Error('needs two different whole numbers inside the line')
  const [sa, sb] = [String(a), String(b)]
  const len = Math.max(sa.length, sb.length)
  const cells = (s: string): Span[] => [...s.padStart(len, ' ')].map(c => ({ text: c }))
  const rows = [cells(sa), cells(sb)]
  const [small, large] = a < b ? [a, b] : [b, a]
  const place = (i: number): string => PLACES[len - 1 - i]
  const diff = sa.length === sb.length ? [...sa].findIndex((c, i) => c !== sb[i]) : -1
  const [da, db] = [Number(sa[diff]), Number(sb[diff])]
  const same = Array.from({ length: Math.max(0, diff) }, (_v, i) => place(i))
  const sameSay = same.length === 0 ? '' : same.length === 1 ? ` The ${same[0]} are both ${sa[0]}.` : ` The ${listed(same)} are the same.`
  return {
    board: 'numberline', skillId: 'compare-order', title: `Compare ${num(a)} and ${num(b)}`, ...line,
    steps: [
      { say: `Compare ${num(a)} and ${num(b)}. Write one under the other, with the ones lined up.`, stack: { rows } },
      diff < 0
        ? { say: `${num(large)} has ${String(large).length} digits and ${num(small)} has only ${String(small).length}. With whole numbers, the one with more digits is larger.` }
        : {
            say: `Compare from the left.${sameSay} The ${place(diff)} are ${da} and ${db}. ${Math.max(da, db)} is more, so ${num(large)} is the larger number.`,
            stack: { rows, box: diff, caption: `${Math.max(da, db)} is more than ${Math.min(da, db)}` },
          },
      {
        say: `Check on the line. ${num(small)} is to the left of ${num(large)}, so it is smaller.`,
        points: [{ at: small, label: num(small) }, { at: large, label: num(large), answer: true }],
      },
      { say: `${num(small)} is less than ${num(large)}.` },
    ],
  }
}
