import type { Rng } from '../rng'
import type { Item } from '../types'
import { buildChoices, choiceIdFor } from './distractors'
import type { Wrong } from './distractors'
import type { ChoiceCount } from './generator'
import { toWords } from './numberSense'

export type Made = Omit<Item, 'id' | 'seed' | 'templateId'>

/** Operator as shown on screen (a real minus sign) and as spoken. */
export const SYMBOL = { '+': '+', '-': '−', '×': '×', '÷': '÷' } as const
export const SPOKEN = { '+': 'plus', '-': 'minus', '×': 'times', '÷': 'divided by' } as const

const SPEECH_SYMBOLS: Record<string, string> = { '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divided by', '=': 'equals', '(': 'open parenthesis', ')': 'close parenthesis' }

const spokenNumber = (digits: string): string => {
  const n = Number(digits.replace(/,/g, ''))
  return n <= 999_999_999 ? toWords(n) : digits
}

/** Prompt text as it should be read aloud: numbers become words, symbols become words. A comma after a number stays. */
export function speakText(text: string): string {
  return text
    .replace(/(\$)?(\d(?:[\d,]*\d)?)|[+−×÷=()]/g, (m, dollar: string | undefined, digits: string | undefined) =>
      digits !== undefined ? `${spokenNumber(digits)}${dollar ? ' dollars' : ''}` : ` ${SPEECH_SYMBOLS[m]} `)
    .replace(/\s+/g, ' ').replace(/\s+([?.,:])/g, '$1').trim()
}

/**
 * "1. Start: 47 + 38" -> "Line one. Start: forty-seven plus thirty-eight." `speak` reads each line's text: Stage 4 lines
 * with powers pass a speakMath reader (speakText would leave the superscripts unread).
 */
export const speakLines = (lines: string[], speak: (text: string) => string = speakText): string =>
  lines.map(l => {
    const m = l.match(/^(\d+)\. (.*)$/)!
    return `Line ${speakText(m[1])}. ${speak(m[2]).replace(/\.$/, '')}.`
  }).join(' ')

export const parseNum = (s: string): number => Number(s.replace(/,/g, '').replace(/^\$/, ''))
/** Every whole number in a text (commas and dollar signs ignored). */
export const numbersIn = (text: string): number[] => (text.match(/\d[\d,]*/g) ?? []).map(parseNum)
export const plural = (n: number, noun: string): string => (n === 1 ? noun : `${noun}s`)

/** A typed-number item. */
export function typedMade(skillId: string, format: Made['format'], prompt: string, speak: string, value: number, extra: Partial<Made> = {}): Made {
  return { skillId, format, prompt, speak, answer: { kind: 'number', value }, ...extra }
}

export function choiceMade(
  base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Pick<Made, 'speak' | 'visual' | 'factKey' | 'rungId'>>,
  rng: Rng, correct: number, wrongs: Wrong[], n: ChoiceCount,
): Made {
  const { speak, ...rest } = base
  return { ...rest, speak: speak ?? speakText(base.prompt), answer: { kind: 'choice', choiceId: choiceIdFor(correct) }, choices: buildChoices(rng, correct, wrongs, n) }
}

const SUPER_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹'
/** A whole number as superscript digits: 4 -> "⁴", 10 -> "¹⁰" (the power encoding, Stage 4 spec §8.3). */
export const superscript = (n: number): string => [...String(n)].map(d => SUPER_DIGITS[Number(d)]).join('')
const isPower = (t: string | undefined): t is string => t !== undefined && /^[⁰¹²³⁴⁵⁶⁷⁸⁹]+$/.test(t)
const powerValue = (t: string): number => Number([...t].map(c => SUPER_DIGITS.indexOf(c)).join(''))

/**
 * Independent evaluator for "3 + 4 × 5 − (6 ÷ 2)" style text, with precedence and parentheses. A superscript run is a
 * power of the number or bracket before it, done before × and ÷: "2 + 3²" is 11, "(2 + 3)²" is 25 (Stage 4).
 */
export function evalExpr(src: string): number {
  const toks = src.replace(/,/g, '').match(/\d+|[⁰¹²³⁴⁵⁶⁷⁸⁹]+|[+\-−×÷()]/g)
  if (!toks) throw new Error(`cannot read "${src}"`)
  let i = 0
  const primary = (): number => {
    const t = toks[i++]
    if (t === '(') { const v = sum(); if (toks[i++] !== ')') throw new Error('missing )'); return v }
    const n = Number(t)
    if (Number.isNaN(n)) throw new Error(`unexpected "${t}" in "${src}"`)
    return n
  }
  const power = (): number => {
    let v = primary()
    while (isPower(toks[i])) v = v ** powerValue(toks[i++])
    return v
  }
  const product = (): number => {
    let v = power()
    while (toks[i] === '×' || toks[i] === '÷') { const o = toks[i++]; const r = power(); v = o === '×' ? v * r : v / r }
    return v
  }
  const sum = (): number => {
    let v = product()
    while (toks[i] === '+' || toks[i] === '-' || toks[i] === '−') { const o = toks[i++]; const r = product(); v = o === '+' ? v + r : v - r }
    return v
  }
  const v = sum()
  if (i !== toks.length) throw new Error(`leftover text in "${src}"`)
  return v
}

/**
 * Worked-lines spot-the-mistake: lines "k. Label: lhs = rhs" are checkable; every other line is context.
 * Returns the first line whose lhs does not evaluate to its rhs.
 */
export function firstFalseLine(lines: string[]): string {
  for (const line of lines) {
    const m = line.match(/^(\d+)\. (?:[^:=]+: )?(.+?) = (.+)$/)
    if (!m) continue
    if (evalExpr(m[2]) !== evalExpr(m[3])) return `line${m[1]}`
  }
  throw new Error('no mistake found')
}
