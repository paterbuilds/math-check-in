import type { Span } from './types'

const SUPER_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹'

/** A power as superscript characters, the way prompts print it: '4' -> "⁴", '-4' -> "⁻⁴". */
export const superText = (sup: string): string => [...sup].map(c => (c === '-' || c === '−' ? '⁻' : SUPER_DIGITS[Number(c)])).join('')

const WHOLE = /^\d[\d,]*$/

/**
 * A span as plain text, so speakMath can read it: powers as superscript characters, a fraction as "3/4" and a mixed
 * number as "2 3/4" (read "three fourths", "two and three fourths"). A fraction whose top or bottom is a piece of
 * working is written "2 × 5 over 3 × 5".
 */
export const spanText = (s: Span): string => {
  if (s.num === undefined || s.den === undefined) return s.text + (s.sup === undefined ? '' : superText(s.sup))
  return WHOLE.test(s.num) && WHOLE.test(s.den) ? `${s.text === '' ? '' : `${s.text} `}${s.num}/${s.den}` : `${s.num} over ${s.den}`
}

/** A fraction span: frac(3, 4), frac('2 × 5', '3 × 5'), a mixed number frac(3, 4, { text: '2' }), frac(3, 4, { fresh: true }). */
export const frac = (num: string | number, den: string | number, more: Partial<Span> = {}): Span =>
  ({ text: '', num: String(num), den: String(den), ...more })

/** A line as plain text: "18 − 2 × 7", "3⁴". */
export const lineText = (line: Span[]): string => line.map(spanText).join('')

/**
 * A line from its parts, with a space between each: row('3', '×', { text: '3', fresh: true }). Part n is span 2n,
 * which is what `under` counts.
 */
export const row = (...parts: (string | Span)[]): Span[] =>
  parts.flatMap((p, i) => [...(i > 0 ? [{ text: ' ' }] : []), typeof p === 'string' ? { text: p } : p])
