import { checkParts } from './fracMeaning'
import { frac, row } from './lines'
import type { FracBar, LinesLesson, Span } from './types'

/** A fraction as [top, bottom]. */
export type Pair = [number, number]

const txt = ([n, d]: Pair): string => `${n}/${d}`
const sp = ([n, d]: Pair, more: Partial<Span> = {}): Span => frac(n, d, more)

/** Checks the two fractions and gives them back as [greater, lesser]. */
function sorted(a: Pair, b: Pair): [Pair, Pair] {
  checkParts(a[0], a[1])
  checkParts(b[0], b[1])
  if (a[0] >= a[1] || b[0] >= b[1] || a[0] * b[1] === b[0] * a[1]) throw new Error('a compare lesson needs two fractions under 1 that are not equal')
  return a[0] * b[1] > b[0] * a[1] ? [a, b] : [b, a]
}

const head = (a: Pair, b: Pair) => ({ board: 'lines' as const, skillId: 'frac-compare', title: `${txt(a)} or ${txt(b)}` })
const verdict = (g: Pair, l: Pair): Span[] => row(sp(g, { fresh: true }), 'is greater than', sp(l))

/** Comparing with a picture: two bars the same length, one under the other. The longer shading is the greater fraction. */
export function compareBarsLesson(a: Pair, b: Pair): LinesLesson {
  const [g, l] = sorted(a, b)
  const bars = (cutA: boolean, cutB: boolean): FracBar[] => [
    { parts: cutA ? a[1] : 1, shaded: cutA ? a[0] : 0, label: sp(a) },
    { parts: cutB ? b[1] : 1, shaded: cutB ? b[0] : 0, label: sp(b) },
  ]
  return {
    ...head(a, b),
    steps: [
      { say: `Which is greater, ${txt(a)} or ${txt(b)}? Draw two bars the same length, one under the other.`, bars: bars(false, false) },
      { say: `Cut the first bar into ${a[1]} equal parts and shade ${a[0]}. That is ${txt(a)}.`, bars: bars(true, false) },
      { say: `Cut the second bar into ${b[1]} equal parts and shade ${b[0]}. That is ${txt(b)}.`, bars: bars(true, true) },
      { say: `Look where the shading ends. The shading for ${txt(g)} goes further.`, line: verdict(g, l) },
      { say: `${txt(g)} is greater than ${txt(l)}. With bars the same length, the longer shading is the greater fraction.` },
    ],
  }
}

/**
 * Comparing by a common denominator: change the fractions so the bottom numbers match, then compare the tops. When one
 * bottom number is the other times a whole number only that fraction changes; otherwise each is multiplied by the
 * other's bottom number.
 */
export function compareCommonLesson(a: Pair, b: Pair): LinesLesson {
  const [g, l] = sorted(a, b)
  if (a[1] === b[1]) throw new Error('the bottom numbers already match')
  const D = b[1] % a[1] === 0 ? b[1] : a[1] % b[1] === 0 ? a[1] : a[1] * b[1]
  const both = D === a[1] * b[1]
  const change = (f: Pair, first: boolean) => {
    const k = D / f[1]
    const why = both
      ? (first ? `Multiply the top and bottom of ${txt(f)} by ${k}, the other bottom number.` : `Now multiply the top and bottom of ${txt(f)} by ${k}.`)
      : `${D} is ${f[1]} × ${k}, so only ${txt(f)} has to change. Multiply its top and bottom by ${k}.`
    return {
      say: `${why} ${f[0]} × ${k} = ${f[0] * k} and ${f[1]} × ${k} = ${D}.`,
      line: row(sp(f), '=', frac(`${f[0]} × ${k}`, `${f[1]} × ${k}`), '=', frac(f[0] * k, D, { fresh: true })), note: true as const,
    }
  }
  const top = (f: Pair): number => (f[0] * D) / f[1]
  return {
    ...head(a, b),
    steps: [
      { say: `Which is greater, ${txt(a)} or ${txt(b)}? The bottom numbers are different, so the parts are different sizes. Make the bottom numbers match.`, line: row(sp(a), 'or', sp(b)) },
      ...(a[1] === D ? [] : [change(a, true)]),
      ...(b[1] === D ? [] : [change(b, a[1] === D)]),
      {
        say: `Both bottom numbers are ${D} now, so compare the tops. ${top(g)} is more than ${top(l)}.`,
        line: row(frac(top(g), D), 'is greater than', frac(top(l), D)), note: true,
      },
      { say: `${g[1] === D ? `So ${txt(g)} is the greater one.` : `${top(g)}/${D} is the same amount as ${txt(g)}.`} Write the answer with the fractions you started with.`, line: verdict(g, l), note: true },
      { say: `${txt(g)} is greater than ${txt(l)}. When the bottom numbers match, the bigger top number is the greater fraction.` },
    ],
  }
}

/** Comparing by cross-multiplying: each top times the other bottom. The bigger answer belongs to the greater fraction. */
export function compareCrossLesson(a: Pair, b: Pair): LinesLesson {
  const [g, l] = sorted(a, b)
  const [x, y] = [a[0] * b[1], b[0] * a[1]]
  const cross = (f: Pair, other: Pair, v: number): Span[] => [...row(String(f[0]), '×', String(other[1]), '=', { text: String(v), fresh: true }), { text: '   for ' }, sp(f)]
  return {
    ...head(a, b),
    steps: [
      { say: `Which is greater, ${txt(a)} or ${txt(b)}? A quick check is to multiply across.`, line: row(sp(a), 'or', sp(b)) },
      { say: `Multiply the top of ${txt(a)} by the bottom of ${txt(b)}. ${a[0]} × ${b[1]} = ${x}. This answer belongs to ${txt(a)}.`, line: cross(a, b, x), note: true },
      { say: `Multiply the top of ${txt(b)} by the bottom of ${txt(a)}. ${b[0]} × ${a[1]} = ${y}. This answer belongs to ${txt(b)}.`, line: cross(b, a, y), note: true },
      { say: `${Math.max(x, y)} is more than ${Math.min(x, y)}, and ${Math.max(x, y)} belongs to ${txt(g)}.`, line: verdict(g, l), note: true },
      { say: `${txt(g)} is greater than ${txt(l)}. The bigger answer belongs to the greater fraction.` },
    ],
  }
}
