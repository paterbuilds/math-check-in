import type { Rng } from '../rng'
import type { Choice, ErrorType } from '../types'
import { speakMath } from '../speakMath'
import { formatNumber, lineChoices } from './distractors'
import type { Wrong } from './distractors'
import type { ChoiceCount } from './generator'
import { evalExpr, speakLines, superscript } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

// ---------- writing powers ----------

/** "3⁴", "10⁶", "2¹⁰". */
export const powerText = (base: number, exp: number): string => `${formatNumber(base)}${superscript(exp)}`

/** "3 × 3 × 3 × 3" (k factors of b). */
export const timesText = (b: number, k: number): string => Array.from({ length: k }, () => formatNumber(b)).join(' × ')

/** "3 + 3 + 3 + 3" (k terms of b). */
export const plusText = (b: number, k: number): string => Array.from({ length: k }, () => formatNumber(b)).join(' + ')

/** First letter capitalised: spoken lines read as sentences ("Line two. Five squared…"). */
const sentence = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1)

/** Read-aloud text for a prompt with powers and roots: speakMath, as a sentence. */
export const speakPrompt = (text: string): string => sentence(speakMath(text))

// ---------- tagged distractor builders (spec §10; Task 10 classifies typed answers with them) ----------

/** b^e worked as b × e: 3⁴ -> 12. */
export const baseTimesExp = (b: number, e: number): Wrong => ({ value: b * e, error: 'concept' })

/** b^e worked as e^b (base and exponent swapped): 3⁴ -> 64. */
export const swappedPower = (b: number, e: number): Wrong => ({ value: e ** b, error: 'concept' })

/** √n worked as n ÷ 2: √49 -> 24.5. */
export const halvedRoot = (n: number): Wrong => ({ value: n / 2, error: 'concept' })

/** 10^e with a zero too few or too many: 10⁴ -> 1,000 or 100,000. */
export const powerZeros = (e: number): Wrong[] => [{ value: 10 ** (e - 1), error: 'placeValue' }, { value: 10 ** (e + 1), error: 'placeValue' }]

const combine = (a: number, op: '+' | '-' | '×', b: number): number => (op === '+' ? a + b : op === '-' ? a - b : a * b)
const whole = (v: number): boolean => Number.isSafeInteger(v) && v >= 0

/**
 * (a op b)^e worked with the power first, on each number: (2 + 3)² -> 2² + 3² = 13. Null when it is not a mistake
 * (equal to the answer) or a step would go below zero.
 */
export function powerFirstWrong(a: number, op: '+' | '-', b: number, e: number): Wrong | null {
  const inside = combine(a, op, b)
  const v = combine(a ** e, op, b ** e)
  return whole(inside) && whole(v) && v !== inside ** e ? { value: v, error: 'concept' } : null
}

/** a op b^e worked with the operation before the power: 2 + 3² -> (2 + 3)² = 25. Null when it is not a mistake. */
export function addFirstWrong(a: number, op: '+' | '-' | '×', b: number, e: number): Wrong | null {
  const inside = combine(a, op, b)
  const v = inside ** e
  return whole(inside) && whole(v) && v !== combine(a, op, b ** e) ? { value: v, error: 'concept' } : null
}

// ---------- choices and worked lines ----------

/** A choice id from its label: "3 × 4" -> "x3t4", "3 + 3" -> "x3p3", "6³" -> "x6e3". Unique per label. */
export function exprId(label: string): string {
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹'
  return `x${label.replace(/,/g, '').replace(/ × /g, 't').replace(/ \+ /g, 'p')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => `e${[...m].map(c => sup.indexOf(c)).join('')}`)}`
}

export interface ExprWrong { label: string; error: ErrorType }

/**
 * A multiple-choice item whose choices are expressions ("3 × 3 × 3 × 3", "3⁴"). Wrongs worth the right value (4 × 4 for
 * 2⁴) are dropped, so every wrong choice is wrong, and no two wrongs shown are worth the same ("7 × 2" and "7 + 7": one
 * of them, at random); then n − 1 of them, shuffled with the right one.
 */
export function exprChoiceMade(base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Made>, rng: Rng, right: string, wrongs: ExprWrong[], n: ChoiceCount): Made {
  const value = evalExpr(right)
  const seen = new Set([value])
  const ok = rng.shuffle(wrongs).filter(w => { const v = evalExpr(w.label); if (seen.has(v)) return false; seen.add(v); return true })
  const picked = ok.slice(0, n - 1)
  const choices: Choice[] = rng.shuffle([{ id: exprId(right), label: right }, ...picked.map(w => ({ id: exprId(w.label), label: w.label, error: w.error }))])
  return { speak: speakPrompt(base.prompt), ...base, answer: { kind: 'choice', choiceId: exprId(right) }, choices }
}

/** Worked spot-the-mistake item: every line is a choice (U-1209c); prompt and lines read with speakMath, as sentences. */
export function workedMade(skillId: string, prompt: string, lines: string[], bad: number, extra: Partial<Made> = {}): Made {
  return {
    skillId, format: 'spotMistake', prompt,
    speak: `${speakPrompt(prompt)} ${speakLines(lines, speakPrompt)}`,
    answer: { kind: 'choice', choiceId: `line${bad}` },
    choices: lineChoices(lines.length, bad),
    visual: { kind: 'worked', lines },
    ...extra,
  }
}
