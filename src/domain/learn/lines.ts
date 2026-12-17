import type { Span } from './types'

const SUPER_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹'

/** A power as superscript characters, the way prompts print it: '4' -> "⁴", '-4' -> "⁻⁴". */
export const superText = (sup: string): string => [...sup].map(c => (c === '-' || c === '−' ? '⁻' : SUPER_DIGITS[Number(c)])).join('')

/** A span as plain text, powers as superscript characters, so speakMath can read it. */
export const spanText = (s: Span): string => s.text + (s.sup === undefined ? '' : superText(s.sup))

/** A line as plain text: "18 − 2 × 7", "3⁴". */
export const lineText = (line: Span[]): string => line.map(spanText).join('')

/**
 * A line from its parts, with a space between each: row('3', '×', { text: '3', fresh: true }). Part n is span 2n,
 * which is what `under` counts.
 */
export const row = (...parts: (string | Span)[]): Span[] =>
  parts.flatMap((p, i) => [...(i > 0 ? [{ text: ' ' }] : []), typeof p === 'string' ? { text: p } : p])
