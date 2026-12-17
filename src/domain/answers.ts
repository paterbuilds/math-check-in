import type { Answer, Dec, Frac, Item } from './types'
import { fracText, fracValueEq, isSimplest } from './fractions'
import { decEq, decNorm, decText } from './decimals'
import { sEq, sText } from './signedDec'
import type { SDec } from './signedDec'

/** Parse a typed number: ignores one leading dollar sign, commas, spaces and one trailing period. Returns null if not a whole number. */
export function normalizeNumber(raw: string): number | null {
  const s = raw.trim().replace(/^\$/, '').replace(/[,\s]/g, '').replace(/\.$/, '')
  if (!/^-?\d+$/.test(s)) return null
  return Number(s)
}

/** "3/4", "1 3/4" or "2" (spaces around the slash allowed). Null for a zero denominator, negatives or any other characters. */
export function parseFraction(raw: string): Frac | null {
  const s = raw.trim()
  let m = /^(\d{1,9})$/.exec(s)
  if (m) return { whole: Number(m[1]), num: 0, den: 1 }
  m = /^(?:(\d{1,9})\s+)?(\d{1,9})\s*\/\s*(\d{1,9})$/.exec(s)
  if (!m) return null
  const den = Number(m[3])
  if (den === 0) return null
  return { whole: m[1] === undefined ? 0 : Number(m[1]), num: Number(m[2]), den }
}

/** Dollars typed loosely ("5", "5.0", "$5.00", ".75", "1,250.00") to whole cents; null for 3+ decimal places or junk. */
export function parseMoney(raw: string): number | null {
  const s = raw.trim().replace(/^\$/, '').replace(/[,\s]/g, '')
  const m = /^(\d{0,9})(?:\.(\d{0,2}))?$/.exec(s)
  if (!m || (m[1] === '' && !m[2])) return null
  return Number(m[1] || '0') * 100 + Number((m[2] ?? '').padEnd(2, '0'))
}

/**
 * A typed decimal: digits with at most one point ("0.5", ".5", "5", "5.", "007.5"), commas only in correct thousands
 * groups ("1,250.75"), at most 6 places, and on percent items an optional trailing "%". No signs, spaces or letters
 * inside. Normalized (no trailing zeros); null for anything else.
 */
export function parseDecimal(raw: string, percent?: boolean): Dec | null {
  let s = raw.trim()
  if (percent) s = s.replace(/\s*%$/, '')
  const m = /^(\d+|\d{1,3}(?:,\d{3})+)?(?:\.(\d{0,6}))?$/.exec(s)
  if (!m || (m[1] === undefined && !m[2])) return null
  const digits = (m[1] ?? '').replace(/,/g, '') + (m[2] ?? '')
  const units = Number(digits || '0')
  if (!Number.isSafeInteger(units)) return null
  return decNorm({ units, places: (m[2] ?? '').length })
}

/**
 * Signed items only (spec §8.1): one leading "-" or "−" with no space after it, then text the unsigned parser reads.
 * A sign anywhere else (also "$−5"), a second sign or "+" is refused. Returns the sign and the unsigned rest, or null.
 */
function splitSign(raw: string): { neg: boolean; rest: string } | null {
  const s = raw.trim()
  const neg = s.startsWith('-') || s.startsWith('−')
  const rest = neg ? s.slice(1) : s
  if (/^\s/.test(rest) || /[-−+]/.test(rest)) return null
  return { neg, rest }
}

/** A typed whole number on a signed item: "-5", "−1,250", "−0" (0). Null for "$−5", "5−", "−−5", "+5", "- 5". */
export function parseSignedNumber(raw: string): number | null {
  const sp = splitSign(raw)
  if (!sp) return null
  const n = normalizeNumber(sp.rest)
  if (n === null || !Number.isSafeInteger(n)) return null
  return sp.neg && n !== 0 ? -n : n
}

/** Dollars on a signed item: "-$42.50", "−42.5", "−$0.00" ({ cents: 0, neg: false }). Null for "$−5" and the like. */
export function parseSignedMoney(raw: string): { cents: number; neg: boolean } | null {
  const sp = splitSign(raw)
  if (!sp) return null
  const cents = parseMoney(sp.rest)
  if (cents === null) return null
  return { cents, neg: sp.neg && cents !== 0 }
}

/** A typed decimal on a signed item: "-1.50" (−1.5, normalized), "−0.0" (0, not negative). Never a percent. */
export function parseSignedDecimal(raw: string): SDec | null {
  const sp = splitSign(raw)
  if (!sp) return null
  const d = parseDecimal(sp.rest)
  if (d === null) return null
  return { neg: sp.neg && d.units !== 0, d }
}

const centsText = (cents: number): string => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`

/**
 * The canonical Response.given for a signed item, ASCII hyphen-minus first: "-5" (number, no commas), "-1.25"
 * (decimal, no trailing zeros), "-42.50" (money, two places, no $). Zero never has a sign. Null when not readable.
 */
export function signedEntry(kind: 'number' | 'decimal' | 'money', typed: string): string | null {
  switch (kind) {
    case 'number': {
      const n = parseSignedNumber(typed)
      return n === null ? null : String(n)
    }
    case 'decimal': {
      const d = parseSignedDecimal(typed)
      return d === null ? null : sText(d)
    }
    case 'money': {
      const m = parseSignedMoney(typed)
      return m === null ? null : `${m.neg ? '-' : ''}${centsText(m.cents)}`
    }
  }
}

/** Clock "h:mm" (1-12, 0-59) or duration "Hh Mm" (minutes 0-59). */
export function parseTime(raw: string, mode: 'clock' | 'duration'): { hours: number; minutes: number } | null {
  const s = raw.trim()
  const m = mode === 'clock' ? /^(\d{1,2}):(\d{2})$/.exec(s) : /^(\d{1,3})\s*h\s+(\d{1,2})\s*m$/.exec(s)
  if (!m) return null
  const hours = Number(m[1])
  const minutes = Number(m[2])
  if (minutes > 59 || (mode === 'clock' && (hours < 1 || hours > 12))) return null
  return { hours, minutes }
}

/**
 * Value-equal answers are correct. Not the usual shape (unreduced, or improper where mixed is usual) is correct with
 * the 'unsimplified' note, except Simplify items (mustSimplify) and asked-form items (form), where it is wrong.
 */
function fractionVerdict(a: Extract<Answer, { kind: 'fraction' }>, given: string): { ok: boolean; unsimplified: boolean } {
  const g = parseFraction(given)
  const no = { ok: false, unsimplified: false }
  if (!g || !fracValueEq(g, a.value)) return no
  const improper = (f: Frac): boolean => f.whole === 0 && f.num >= f.den
  /** Fraction part of a whole or more: 7/4, and also 1 5/4 (a mixed number with an improper part). */
  const topHeavyPart = (f: Frac): boolean => f.num > 0 && f.num >= f.den
  // Judged against the expected value: a plain improper entry is fine when the expected answer is itself improper.
  // A mixed number with an improper part is never the usual shape.
  const oddShape = topHeavyPart(g) && (g.whole > 0 || !improper(a.value))
  const unsimplified = !isSimplest(g) || (a.form !== 'improper' && oddShape)
  if (a.mustSimplify && unsimplified) return no
  if (a.form === 'improper' && g.whole > 0) return no
  if (a.form === 'mixed' && topHeavyPart(g)) return no
  return { ok: true, unsimplified }
}

/** Signed items (spec §8.1): number, decimal and money answers compared exactly with their sign; null for other kinds. */
function signedVerdict(a: Answer, given: string): boolean | null {
  switch (a.kind) {
    case 'number':
      return parseSignedNumber(given) === a.value
    case 'decimal': {
      const d = parseSignedDecimal(given)
      return d !== null && sEq(d, { neg: a.negative === true, d: { units: a.units, places: a.places } })
    }
    case 'money': {
      const m = parseSignedMoney(given)
      return m !== null && m.cents === a.cents && (m.cents === 0 || m.neg === (a.negative === true))
    }
    default:
      return null
  }
}

export function isCorrect(item: Item, given: string): boolean {
  const a = item.answer
  if (item.signed) {
    const v = signedVerdict(a, given)
    if (v !== null) return v
  }
  switch (a.kind) {
    case 'number':
      return normalizeNumber(given) === a.value
    case 'digits':
      // Ruling R31: one leading $ and one trailing period are allowed; leading zeros still count ("04006" ≠ "4006").
      return given.trim().replace(/^\$/, '').replace(/[,\s]/g, '').replace(/\.$/, '') === a.value
    case 'choice':
      return given === a.choiceId
    case 'fraction':
      return fractionVerdict(a, given).ok
    case 'money':
      return parseMoney(given) === a.cents
    case 'time': {
      const t = parseTime(given, a.mode)
      return t !== null && t.hours === a.hours && t.minutes === a.minutes
    }
    case 'decimal': {
      // Exact value on scaled integers; trailing zeros never matter ("3.50" for 3.5), and no note is recorded.
      // Stage 5 rounded answers (spec §8.4): each alsoAccept value (the π = 3.14 rounding) is correct too.
      const d = parseDecimal(given, a.percent)
      return d !== null && [{ units: a.units, places: a.places }, ...(a.alsoAccept ?? [])].some(v => decEq(d, v))
    }
  }
}

/** 'unsimplified' when a fraction answer is correct but not in the usual simplest form. */
export function answerNote(item: Item, given: string): 'unsimplified' | undefined {
  const a = item.answer
  if (a.kind !== 'fraction') return undefined
  const v = fractionVerdict(a, given)
  return v.ok && v.unsimplified ? 'unsimplified' : undefined
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`

/** The correct answer as the student would write it (used by Preview). */
export function answerText(item: Item): string {
  const a = item.answer
  switch (a.kind) {
    case 'number': return a.value < 0 ? `−${-a.value}` : String(a.value)
    case 'digits': return a.value
    case 'choice': return item.choices?.find(c => c.id === a.choiceId)?.label ?? a.choiceId
    case 'fraction': return fracText(a.value)
    case 'money': return `${a.negative && a.cents !== 0 ? '−' : ''}$${centsText(a.cents)}`
    case 'time':
      return a.mode === 'clock'
        ? `${a.hours}:${String(a.minutes).padStart(2, '0')}`
        : `${plural(a.hours, 'hour')} ${plural(a.minutes, 'minute')}`
    case 'decimal': return `${a.negative && a.units !== 0 ? '−' : ''}${decText({ units: a.units, places: a.places })}${a.percent ? '%' : ''}`
  }
}
