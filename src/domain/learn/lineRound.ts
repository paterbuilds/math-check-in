import { num } from './numberline'
import type { NumberLineLesson } from './types'

/** Rounding to 10^e: how the place is named as "the nearest …", as the round numbers either side, and as a place. */
const PLACES: Record<number, { nearest: string; sides: string; place: string }> = {
  3: { nearest: 'thousand', sides: 'thousands', place: 'thousands' },
  2: { nearest: 'hundred', sides: 'hundreds', place: 'hundreds' },
  1: { nearest: 'ten', sides: 'tens', place: 'tens' },
  0: { nearest: 'whole number', sides: 'whole numbers', place: 'ones' },
  [-1]: { nearest: 'tenth', sides: 'tenths', place: 'tenths' },
  [-2]: { nearest: 'hundredth', sides: 'hundredths', place: 'hundredths' },
}

/**
 * Rounding on a number line (Michael, 2026-12-17): the two round numbers either side, the halfway mark between them,
 * which side the number is on, and then the digit rule as the shortcut. n is a string so "0.845" keeps its digits;
 * e is the power of ten rounded to (3 thousands … 0 whole numbers, −1 tenths, −2 hundredths). Exactly halfway rounds up.
 */
export function roundLesson(n: string, e: number, skillId = e >= 1 ? 'rounding' : 'dec-round'): NumberLineLesson {
  const names = PLACES[e]
  if (!names || !/^\d+(\.\d+)?$/.test(n)) throw new Error('needs a positive number and a place from thousands to hundredths')
  const given = (n.split('.')[1] ?? '').length
  // Work in whole numbers of the smallest place in play, so no step depends on binary fractions.
  const dp = Math.max(given, 1 - e, 0)
  const scale = 10 ** dp
  const N = Math.round(Number(n) * scale)
  const U = 10 ** (e + dp)
  const lower = Math.floor(N / U) * U
  if (N === lower) throw new Error('the number is already round')
  const [half, upper] = [lower + U / 2, lower + U]
  const up = N >= half
  const result = up ? upper : lower
  const digit = Math.floor(N / (U / 10)) % 10
  const round = (v: number): string => num(v / scale, Math.max(0, -e))
  const tickDp = Math.max(0, 1 - e)
  const shown = num(N / scale, given)
  const [lo, hi] = [round(lower), round(upper)]
  return {
    board: 'numberline', skillId, title: `Round ${shown} to the nearest ${names.nearest}`,
    min: lower / scale, max: upper / scale, tick: U / 10 / scale, labelEvery: 5, decimals: tickDp,
    steps: [
      { say: `Round ${shown} to the nearest ${names.nearest}. First find the ${names.sides} on each side of it: ${lo} and ${hi}.` },
      { say: `Halfway between ${lo} and ${hi} is ${num(half / scale, tickDp)}. Mark it.`, mark: { at: half / scale, label: 'halfway' } },
      {
        say: `Put ${shown} on the line. ${N === half
          ? 'It is right on the halfway mark. A number exactly halfway rounds up.'
          : `It is ${up ? 'past' : 'before'} the halfway mark, so it is closer to ${up ? hi : lo}.`}`,
        points: [{ at: N / scale, label: shown }],
      },
      {
        say: `The shortcut gives the same answer. The digit after the ${names.place} place is ${digit}. It is ${digit >= 5 ? '5 or more, so round up' : '4 or less, so round down'}.`,
        hops: [{ from: N / scale, to: result / scale, label: up ? 'rounds up' : 'rounds down' }],
        points: [{ at: result / scale, label: round(result), answer: true }],
      },
      { say: `${shown} rounded to the nearest ${names.nearest} is ${round(result)}.` },
    ],
  }
}
