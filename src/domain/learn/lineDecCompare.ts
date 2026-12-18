import type { LineSpec } from './lineCompare'
import type { NumberLineLesson, NumberLineStep, Span } from './types'

const WHOLE = ['ones', 'tens', 'hundreds']
const PARTS = ['tenths', 'hundredths', 'thousandths']

/** "ones", "ones and tenths", "ones, tenths and hundredths". */
const listed = (xs: string[]): string => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/**
 * Comparing two decimals (Michael, 2026-12-17): line them up at the point, write 0s so both are the same length,
 * compare place by place from the left, then check on the number line. a and b are strings so "0.5" keeps its length.
 * The whole parts must be the same length, so lining up at the point needs no gaps in front.
 */
export function decCompareLesson(a: string, b: string, line: LineSpec): NumberLineLesson {
  const ok = (s: string): boolean => /^\d{1,3}\.\d{1,3}$/.test(s)
  if (!ok(a) || !ok(b) || Number(a) === Number(b) || a.indexOf('.') !== b.indexOf('.')) throw new Error('needs two different decimals with whole parts of the same length')
  const point = a.indexOf('.')
  const places = Math.max(a.length, b.length) - point - 1
  const pad = (s: string): string => s.padEnd(point + 1 + places, '0')
  const [pa, pb] = [pad(a), pad(b)]
  const cells = (s: string, given: number): Span[] => [...s].map((c, i): Span => (i < given ? { text: c } : { text: c, fresh: true }))
  const short = a.length < b.length ? a : b
  const zeros = Math.abs(a.length - b.length)
  const placeName = (i: number): string => (i < point ? WHOLE[point - 1 - i] : PARTS[i - point - 1])
  const diff = [...pa].findIndex((c, i) => c !== pb[i])
  const same = [...pa].map((_c, i) => i).filter(i => i < diff && i !== point)
  const [da, db] = [Number(pa[diff]), Number(pb[diff])]
  const aLarger = da > db
  const [small, large, smallP, largeP] = aLarger ? [b, a, pb, pa] : [a, b, pa, pb]
  const sameSay = same.length === 0 ? '' : same.length === 1 ? ` The ${placeName(same[0])} are both ${pa[same[0]]}.` : ` The ${listed(same.map(placeName))} are the same.`
  const padStep: NumberLineStep[] = zeros === 0 ? [] : [{
    say: `Write ${zeros === 1 ? 'a 0' : `${zeros} 0s`} after ${short} so both have ${places} places. ${short} and ${pad(short)} are the same amount.`,
    stack: { rows: [cells(pa, a.length), cells(pb, b.length)] },
  }]
  return {
    board: 'numberline', skillId: 'dec-compare', title: `Compare ${a} and ${b}`, ...line, decimals: places,
    steps: [
      { say: `Compare ${a} and ${b}. Line the numbers up at the point.`, stack: { rows: [cells(a, a.length), cells(b, b.length)] } },
      ...padStep,
      {
        say: `Compare from the left.${sameSay} The ${placeName(diff)} are ${da} and ${db}. ${Math.max(da, db)} is more, so ${largeP} is the larger number.`,
        stack: { rows: [cells(pa, a.length), cells(pb, b.length)], box: diff, caption: `${Math.max(da, db)} is more than ${Math.min(da, db)}` },
      },
      {
        say: `Check on the line. ${smallP} is to the left of ${largeP}, so it is smaller.`,
        points: [{ at: Number(small), label: smallP }, { at: Number(large), label: largeP, answer: true }],
      },
      { say: `${small} is less than ${large}.` },
    ],
  }
}
