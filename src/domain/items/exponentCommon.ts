import type { Rng } from '../rng'
import type { Choice, ErrorType } from '../types'
import { speakMath } from '../speakMath'
import { formatNumber, lineChoices } from './distractors'
import { fairPick } from './fairChoices'
import type { Wrong } from './distractors'
import type { ChoiceCount } from './generator'
import { applyAt, leftmostIndex, nextOpIndex, reduce } from './orderOfOps'
import type { Tok } from './orderOfOps'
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

/**
 * The tagged wrongs for b^e, in order (the first tag wins for a value listed twice): base × exponent and swapped
 * (concept), a zero off for powers of 10 (placeValue), b(b + 1) for a square in the times table (fact; b ≤ 12, not 10).
 * Choice items add one factor too many or too few ('unknown'); the classifier matches typed answers against this list.
 */
export const powerWrongs = (b: number, e: number): Wrong[] => [
  baseTimesExp(b, e), swappedPower(b, e), ...(b === 10 ? powerZeros(e) : []),
  ...(e === 2 && b <= 12 && b !== 10 ? [{ value: b * (b + 1), error: 'fact' as const }] : []),
]

/**
 * The tagged wrongs for √n (n = k²), in order: halved and the number itself, the root not taken (concept); for 10, 20,
 * 30, 50 and 100 a zero too many or too few (placeValue; k × 10 only when it is not n ÷ 2 or n, as for √400 -> 200,
 * which is halved). Choice items add one neighbouring root ('unknown').
 */
export const rootWrongList = (n: number, k: number): Wrong[] => [
  halvedRoot(n), { value: n, error: 'concept' },
  ...(k % 10 === 0 && k * 10 !== n / 2 && k * 10 !== n ? [{ value: k * 10, error: 'placeValue' as const }] : []),
  ...(k % 10 === 0 ? [{ value: k / 10, error: 'placeValue' as const }] : []),
]

// ---------- expressions with powers (exp-order-of-ops) ----------

/** An expression as written ("5 × 6² + 40", "(2 + 3)²") as tokens; a superscript run is '^' and its exponent. */
export function tokensOf(text: string): Tok[] {
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹'
  return (text.match(/\d[\d,]*|[⁰¹²³⁴⁵⁶⁷⁸⁹]+|[+\-−×÷()]/g) ?? []).flatMap((t): Tok[] => {
    if (/^\d/.test(t)) return [Number(t.replace(/,/g, ''))]
    if (sup.includes(t[0])) return ['^', Number([...t].map(c => sup.indexOf(c)).join(''))]
    return [t === '−' ? '-' : (t as Tok)]
  })
}

/** The value worked strictly left to right, ignoring which operation comes first (brackets still first). */
function leftToRight(t: Tok[]): number | null {
  try {
    let cur = t
    while (cur.length > 1) { const i = leftmostIndex(cur); cur = applyAt(cur, i < 0 ? nextOpIndex(cur) : i) }
    return cur[0] as number
  } catch { return null }
}

/** The value with every power b^e worked as b × e. */
const powersAsTimes = (t: Tok[]): number | null => reduce(t.map(x => (x === '^' ? '×' : x)))

/** The whole expression's value when tokens lo..hi (inclusive) are worked to the wrong value w. */
function firstStepWrong(t: Tok[], lo: number, hi: number, w: Wrong): Wrong | null {
  const v = reduce([...t.slice(0, lo), w.value, ...t.slice(hi + 1)])
  return v === null ? null : { value: v, error: w.error }
}

/**
 * Tagged wrongs (concept) for an expression with powers, first tag wins: the operation done before the power, the power
 * taken of each bracketed number first, every power worked as base × exponent, and the whole expression worked left
 * to right. Each is the whole expression's value with that slip.
 */
export function exprWrongs(t: Tok[]): (Wrong | null)[] {
  const out: (Wrong | null)[] = []
  // "a op b^e" anywhere: (a op b)^e.
  for (let i = 3; i + 1 < t.length; i++) {
    if (t[i] !== '^' || typeof t[i - 1] !== 'number' || typeof t[i - 3] !== 'number' || t[i - 4] === '^') continue
    const op = t[i - 2]
    if (op !== '+' && op !== '-' && op !== '×') continue
    const w = addFirstWrong(t[i - 3] as number, op, t[i - 1] as number, t[i + 1] as number)
    if (w) out.push(firstStepWrong(t, i - 3, i + 1, w))
  }
  // "(a op b)^e": a^e op b^e.
  for (let i = 0; i + 6 < t.length; i++) {
    if (t[i] !== '(' || t[i + 4] !== ')' || t[i + 5] !== '^') continue
    const op = t[i + 2]
    if (op !== '+' && op !== '-') continue
    const w = powerFirstWrong(t[i + 1] as number, op, t[i + 3] as number, t[i + 6] as number)
    if (w) out.push(firstStepWrong(t, i, i + 6, w))
  }
  for (const v of [powersAsTimes(t), leftToRight(t)]) if (v !== null) out.push({ value: v, error: 'concept' })
  return out
}

/**
 * "a^e op b^e" (two powers, + or −) worked as (a op b)^e, the operation before the powers: 12² − 3² -> 9² = 81
 * (concept). Stories of two squares use it; the classifier checks it after exprWrongs. The first power must open the
 * expression or follow a "+": after a "−" (50 − 4² + 3²) the two powers are not added to each other.
 */
export function sumFirstWrongs(t: Tok[]): Wrong[] {
  const out: Wrong[] = []
  for (let i = 0; i + 6 < t.length; i++) {
    if (typeof t[i] !== 'number' || t[i + 1] !== '^' || typeof t[i + 4] !== 'number' || t[i + 5] !== '^' || t[i + 2] !== t[i + 6]) continue
    const op = t[i + 3]
    if ((op !== '+' && op !== '-') || (i > 0 && t[i - 1] !== '+') || (t[i + 7] !== undefined && t[i + 7] !== '+' && t[i + 7] !== '-' && t[i + 7] !== ')')) continue
    const inside = op === '+' ? (t[i] as number) + (t[i + 4] as number) : (t[i] as number) - (t[i + 4] as number)
    if (inside < 0) continue
    const w = firstStepWrong(t, i, i + 6, { value: inside ** (t[i + 2] as number), error: 'concept' })
    if (w && w.value !== reduce(t)) out.push(w)
  }
  return out
}

/**
 * Story slips on an expression with powers (order-of-operations stories only, where the expression is the student's
 * own set-up of the story), first tag wins:
 * - concept: a power dropped (5 × 6² + 40 worked as 5 × 6 + 40); one power of several worked as base × exponent
 *   (12² − 3² as 12² − 3 × 2); the leading number applied to everything after it (5 × (6² + 40): the price paid on the
 *   delivery fee too);
 * - lostTrack: a later term left out (the delivery fee, the island) or the number multiplying a power left out (the
 *   price, the count of rugs). These are reading or set-up omissions, not exponent misconceptions (fix round 2).
 * Values that are not whole, not above 0 or equal to the answer are left out.
 */
export function storyExprWrongs(t: Tok[]): Wrong[] {
  const right = reduce(t)
  const out: Wrong[] = []
  const push = (toks: Tok[], error: Wrong['error']): void => {
    const v = reduce(toks)
    if (v !== null && Number.isSafeInteger(v) && v > 0 && v !== right) out.push({ value: v, error })
  }
  const powers = t.flatMap((x, i) => (x === '^' ? [i] : []))
  for (const i of powers) push([...t.slice(0, i), ...t.slice(i + 2)], 'concept')
  if (powers.length > 1) for (const i of powers) push([...t.slice(0, i), '×', ...t.slice(i + 1)], 'concept')
  // Top-level terms (outside brackets), each with the + or − before it.
  const terms: Tok[][] = [[]]
  let depth = 0
  for (const x of t) {
    if (x === '(') depth++
    if (x === ')') depth--
    if (depth === 0 && (x === '+' || x === '-')) terms.push([x])
    else terms[terms.length - 1].push(x)
  }
  if (terms.length > 1 && typeof t[0] === 'number' && t[1] === '×') push([t[0], '×', '(', ...t.slice(2), ')'], 'concept')
  for (let j = 1; j < terms.length; j++) push(terms.filter((_, k) => k !== j).flat(), 'lostTrack')
  for (let i = 0; i + 3 < t.length; i++) {
    if (typeof t[i] !== 'number' || t[i + 1] !== '×' || typeof t[i + 2] !== 'number' || t[i + 3] !== '^') continue
    if (i > 0 && t[i - 1] !== '+' && t[i - 1] !== '-') continue
    push([...t.slice(0, i), ...t.slice(i + 2)], 'lostTrack')
  }
  return out
}

/**
 * Story slips on a power read from a shape (concept; exp-evaluate stories only): a square room's distance around (4s)
 * for its area, and one face of a cube (b²) for its volume.
 */
export const storyPowerWrongs = (b: number, e: number): Wrong[] =>
  e === 2 ? [{ value: 4 * b, error: 'concept' }] : e === 3 ? [{ value: b * b, error: 'concept' }] : []

/**
 * Story slips on a root read from a shape (concept; sqrt stories only): the area shared among the four sides (n ÷ 4),
 * as if it were the distance around; and for an area ending in 00, the two zeros dropped with no root taken (2,500 ->
 * 25). Each is left out when not whole or equal to the root (√16, √10,000).
 */
export const storyRootWrongs = (n: number, k: number): Wrong[] => [
  ...(n % 4 === 0 && n / 4 !== k ? [{ value: n / 4, error: 'concept' as const }] : []),
  ...(n % 100 === 0 && n / 100 !== k ? [{ value: n / 100, error: 'concept' as const }] : []),
]

// ---------- choices and worked lines ----------

/** A choice id from its label: "3 × 4" -> "x3t4", "3 + 3" -> "x3p3", "6³" -> "x6e3". Unique per label. */
export function exprId(label: string): string {
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹'
  return `x${label.replace(/,/g, '').replace(/ × /g, 't').replace(/ \+ /g, 'p')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => `e${[...m].map(c => sup.indexOf(c)).join('')}`)}`
}

export interface ExprWrong { label: string; error: ErrorType }

/** An expression label as the cue rules read it: its value, its number of terms and its form (×, + or a power). */
function exprCue(label: string): { v: number; terms: number; form: string } {
  const times = label.split(' × '), plus = label.split(' + ')
  return times.length > 1 ? { v: evalExpr(label), terms: times.length, form: '×' }
    : plus.length > 1 ? { v: evalExpr(label), terms: plus.length, form: '+' } : { v: evalExpr(label), terms: 1, form: 'power' }
}

/**
 * A multiple-choice item whose choices are expressions ("3 × 3 × 3 × 3", "3⁴"). Wrongs worth the right value (4 × 4 for
 * 2⁴) are dropped, so every wrong choice is wrong, and no two wrongs shown are worth the same ("7 × 2" and "7 + 7": one
 * of them, at random). Ruling T7 sweep: the wrongs shown are the set fairPick draws (no rule on the values, the number
 * of terms or the form finds the key more than chance + 6 points), fewer than n when n cannot be fair; null when no set
 * is fair.
 */
export function exprChoiceMade(base: Pick<Made, 'skillId' | 'format' | 'prompt'> & Partial<Made>, rng: Rng, right: string, wrongs: ExprWrong[], n: ChoiceCount): Made | null {
  const value = evalExpr(right)
  const seen = new Set([value])
  const ok = rng.shuffle(wrongs).filter(w => { const v = evalExpr(w.label); if (seen.has(v)) return false; seen.add(v); return true })
  const picked = fairPick(rng, exprCue(right), ok.map(w => ({ opt: exprCue(w.label), tagged: w.error !== 'unknown', wrong: w })), n)
  if (!picked) return null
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
