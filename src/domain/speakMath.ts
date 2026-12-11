import type { Frac } from './types'
import { toWords } from './items/numberSense'
import { speakText } from './items/wholeOpsCommon'

const IRREGULAR: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' }

/** 3 -> "third", 20 -> "twentieth", 21 -> "twenty-first", 100 -> "hundredth" (not "one hundredth"). */
function ordinal(n: number): string {
  const words = n === 100 || n === 1000 ? toWords(n).replace(/^one /, '') : toWords(n)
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

/** Singular units a simple fraction can measure: "3/4 pound" reads "three fourths of a pound". */
const SINGLE_UNITS = new Set(['pound', 'inch', 'cup', 'hour', 'gallon', 'foot', 'yard', 'mile', 'ounce', 'pint', 'quart', 'teaspoon', 'tablespoon', 'liter', 'meter'])

const DIGIT_WORDS =['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']

/**
 * Text as it should be read aloud: "$5.50" -> "five dollars and fifty cents", "2:05" -> "two oh five",
 * "1 3/8" -> "one and three eighths", "3/4" -> "three fourths", "0.375" -> "zero point three seven five",
 * "12.5%" -> "twelve point five percent", "3 : 2" -> "three to two"; then numbers and symbols as speakText reads them.
 * Money, clock times and fractions are read first, so a decimal reading never touches them. A ratio needs the spaced
 * " : " (a clock time is "h:mm" with no spaces).
 */
export function speakMath(text: string): string {
  return speakText(text
    .replace(/\$(\d[\d,]*)\.(\d{2})\b/g, (_m, d: string, c: string) => speakMoney(Number(d.replace(/,/g, '')), Number(c)))
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_m, h: string, mm: string) => speakClock(Number(h), Number(mm)))
    .replace(/\b(?:(\d+) )?(\d+)\/(\d+)\b(?=(?: ([a-z]+)\b)?)/g, (m, w: string | undefined, n: string, d: string, next: string | undefined) => {
      if (Number(d) === 0) return m
      const spoken = speakFrac({ whole: w === undefined ? 0 : Number(w), num: Number(n), den: Number(d) })
      // "3/4 pound" is "three fourths of a pound"; mixed numbers ("2 3/5 hours") and plural units read as written.
      const ofA = w === undefined && Number(n) < Number(d) && next !== undefined && SINGLE_UNITS.has(next)
      return ofA ? `${spoken} of ${/^[aeiou]|^hour/.test(next!) ? 'an' : 'a'}` : spoken
    })
    .replace(/(\d) +: +(?=\d)/g, '$1 to ')
    .replace(/(\d)%/g, '$1 percent')
    // The whole part stays digits for speakText; the digits after the point are read one by one.
    .replace(/\b(\d[\d,]*)\.(\d+)\b/g, (_m, w: string, f: string) => `${w} point ${[...f].map(c => DIGIT_WORDS[Number(c)]).join(' ')}`))
}
