import type { Frac } from './types'
import { toWords } from './items/numberSense'
import { speakText } from './items/wholeOpsCommon'

const IRREGULAR: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' }

/** 3 -> "third", 20 -> "twentieth", 21 -> "twenty-first". */
function ordinal(n: number): string {
  const words = toWords(n)
  const m = /^(.*?)([a-z]+)$/.exec(words)!
  const last = m[2]
  const ord = IRREGULAR[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`)
  return m[1] + ord
}

/** Denominator as a word: "half"/"halves", "fourth"/"fourths". */
export function speakDen(den: number, plural: boolean): string {
  if (den === 2) return plural ? 'halves' : 'half'
  return plural ? `${ordinal(den)}s` : ordinal(den)
}

/** "one half", "three fourths", "one and three eighths", "one and a half", "two". */
export function speakFrac(f: Frac): string {
  if (f.num === 0) return toWords(f.whole)
  if (f.whole > 0 && f.num === 1 && f.den === 2) return `${toWords(f.whole)} and a half`
  const part = f.den === 1 ? `${toWords(f.num)} over one` : `${toWords(f.num)} ${speakDen(f.den, f.num !== 1)}`
  return f.whole > 0 ? `${toWords(f.whole)} and ${part}` : part
}

const unit = (n: number, one: string, many: string): string => `${toWords(n)} ${n === 1 ? one : many}`

function speakMoney(dollars: number, cents: number): string {
  const parts = [dollars > 0 ? unit(dollars, 'dollar', 'dollars') : '', cents > 0 ? unit(cents, 'cent', 'cents') : ''].filter(Boolean)
  return parts.length ? parts.join(' and ') : 'zero dollars'
}

function speakClock(h: number, m: number): string {
  if (m === 0) return `${toWords(h)} o'clock`
  return `${toWords(h)} ${m < 10 ? 'oh ' : ''}${toWords(m)}`
}

/**
 * Text as it should be read aloud: "$5.50" -> "five dollars and fifty cents", "2:05" -> "two oh five",
 * "1 3/8" -> "one and three eighths", "3/4" -> "three fourths"; then numbers and symbols as speakText reads them.
 */
export function speakMath(text: string): string {
  return speakText(text
    .replace(/\$(\d[\d,]*)\.(\d{2})\b/g, (_m, d: string, c: string) => speakMoney(Number(d.replace(/,/g, '')), Number(c)))
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_m, h: string, mm: string) => speakClock(Number(h), Number(mm)))
    .replace(/\b(?:(\d+) )?(\d+)\/(\d+)\b/g, (m, w: string | undefined, n: string, d: string) =>
      (Number(d) === 0 ? m : speakFrac({ whole: w === undefined ? 0 : Number(w), num: Number(n), den: Number(d) }))))
}
