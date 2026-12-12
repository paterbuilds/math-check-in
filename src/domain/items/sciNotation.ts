import type { Rng } from '../rng'
import type { Choice, Dec, ErrorType } from '../types'
import { decCmp, decEq, decLabel, decShift, decText } from '../decimals'
import { parseDecimal } from '../answers'
import type { ChoiceCount, ItemTemplate } from './generator'
import { speakPrompt, workedMade } from './exponentCommon'
import { superscript } from './wholeOpsCommon'
import type { Made } from './wholeOpsCommon'

/**
 * Scientific notation (Stage 4 spec §7.2, §8): standard → scientific (choices), scientific → standard (typed), which of
 * two is larger or smaller (choices), and spot the mistake. Exponents 3–8 for large numbers, −1 to −5 for small ones,
 * with the mantissa's places plus the exponent's size ≤ 6. Every value is exact (Dec, BigInt underneath), never a float.
 */

const SCI = 'sci-notation'

/** m × 10^exp, m a Dec (normalised: 1 ≤ m < 10; a wrong choice may not be). */
export interface Sci { mantissa: Dec; exp: number }
export interface SciWrong extends Sci { error: ErrorType }

/** "⁶", "⁻⁴". */
const supSigned = (n: number): string => (n < 0 ? `⁻${superscript(-n)}` : superscript(n))

/** "4.5 × 10⁶", "3.2 × 10⁻⁴", "45 × 10⁵". */
export const sciText = (s: Sci): string => `${decText(s.mantissa)} × 10${supSigned(s.exp)}`

/** The exact value m × 10^exp: 4.5 × 10⁶ -> 4,500,000; 3.2 × 10⁻⁴ -> 0.00032. */
export const sciValue = (s: Sci): Dec => decShift(s.mantissa, s.exp)

/** The value written out: "4,500,000", "0.00032". */
export const standardText = (s: Sci): string => decLabel(sciValue(s))

/** 1 ≤ m < 10. */
export const isNormalised = (m: Dec): boolean => decCmp(m, { units: 1, places: 0 }) >= 0 && decCmp(m, { units: 10, places: 0 }) < 0

/** A choice id from the mantissa and exponent: 4.5 × 10⁶ -> "s45_1e6", 3.2 × 10⁻⁴ -> "s32_1e-4". Unique per label. */
export const sciId = (s: Sci): string => `s${s.mantissa.units}_${s.mantissa.places}e${s.exp}`

// ---------- tagged distractor builders (spec §10; Task 10 classifies typed answers with them) ----------

/** The exponent's sign ignored: 3.2 × 10⁻⁴ read as 3.2 × 10⁴ = 32,000 (concept). */
export const exponentSignIgnored = (s: Sci): SciWrong => ({ mantissa: s.mantissa, exp: -s.exp, error: 'concept' })

/** The point moved one place too few or too many: 4.5 × 10⁶ -> 450,000 (10⁵) or 45,000,000 (10⁷) (placeValue). */
export const pointMovedWrong = (s: Sci): SciWrong[] => [
  { mantissa: s.mantissa, exp: s.exp - 1, error: 'placeValue' },
  { mantissa: s.mantissa, exp: s.exp + 1, error: 'placeValue' },
]

/**
 * The right value, not in scientific form (concept): side −1 moves a place into the mantissa (4,500,000 as 45 × 10⁵);
 * side +1 moves one out of it (0.45 × 10⁷).
 */
export const notNormalised = (s: Sci, side: 1 | -1): SciWrong => ({ mantissa: decShift(s.mantissa, -side), exp: s.exp + side, error: 'concept' })

// ---------- drawing numbers ----------

const inRange = (large: boolean, e: number): boolean => (large ? e >= 3 && e <= 8 : e >= -5 && e <= -1)

/**
 * A number in scientific notation: large (exponent 3–8, a whole number) or small (−1 to −5). The mantissa has 0–2 places
 * (one place most often, as in 4.5), its last digit not 0; for a small number, places + |exponent| ≤ 6.
 */
export function drawSci(rng: Rng, large: boolean): Sci {
  const exp = large ? rng.int(3, 8) : -rng.int(1, 5)
  const maxPlaces = large ? 2 : Math.min(2, 6 + exp)
  const roll = rng.next()
  const places = Math.min(maxPlaces, roll < 0.25 ? 0 : roll < 0.75 ? 1 : 2)
  let digits = String(rng.int(1, 9))
  for (let k = 0; k < places; k++) digits += String(k === places - 1 ? rng.int(1, 9) : rng.int(0, 9))
  return { mantissa: { units: Number(digits), places }, exp }
}

/**
 * Read-aloud: speakMath as a sentence. speakMath reads every power of ten after a "×" the same way ("ten to the third
 * power", not "ten cubed"), so a screen reader hears choices and worked lines as Read aloud says them (sample review).
 */
export const sciSpeak = (text: string): string => speakPrompt(text)

const choiceOf = (s: Sci, error?: ErrorType): Choice => ({ id: sciId(s), label: sciText(s), ...(error ? { error } : {}) })

/** Every "m × 10ⁿ" in a text, in order. */
export function scisIn(text: string): Sci[] {
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
  return [...text.matchAll(/(\d+(?:\.\d+)?) × 10(⁻?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g)].map(m => ({
    mantissa: parseDecimal(m[1])!,
    exp: (m[2] ? -1 : 1) * Number([...m[3]].map(c => SUP.indexOf(c)).join('')),
  }))
}

// ---------- standard → scientific (choices) ----------

/**
 * "Write 4,500,000 in scientific notation." Every choice is written as m × 10ⁿ and exactly one is normalised and right.
 * No two choices share an exponent (so the key is never the odd one out), and no choice, normalised or not, has 10ᵉ⁻¹
 * when another has 10ᵉ⁺¹ (so the key never sits visually between them; R13, Task 9 review). On a random side s, kept
 * in range, the point moved one and two places (10ᵉ⁺ˢ, 10ᵉ⁺²ˢ; placeValue), and then one of:
 * - a sign flip (half the items; concept): the key's own (10⁻ᵉ), or half the time the one-place-off choice's
 *   (10⁻⁽ᵉ⁺ˢ⁾), so a ±pair of exponents does not point at the key;
 * - the point moved three places (10ᵉ⁺³ˢ, in range; placeValue): the key then ends a run, so it is not always inside;
 * - the same value not normalised two places the other way (450 × 10⁴ beside 4.5 × 10⁷, 4.5 × 10⁸; concept).
 * Fewer choices: a random subset of those wrongs.
 */
function toScientific(rng: Rng, n: ChoiceCount): Made {
  const large = rng.next() < 0.55
  const s = drawSci(rng, large)
  const prompt = `Write ${standardText(s)} in scientific notation.`
  return {
    skillId: SCI, format: 'symbolic', prompt, speak: sciSpeak(prompt), expOperands: { mantissa: s.mantissa, exp: s.exp },
    answer: { kind: 'choice', choiceId: sciId(s) }, choices: sciChoices(rng, s, n),
  }
}

/** The choices of a standard -> scientific item for s, as toScientific describes: the key and n − 1 tagged wrongs. */
export function sciChoices(rng: Rng, s: Sci, n: ChoiceCount): Choice[] {
  const large = s.exp > 0
  const sides = ([1, -1] as const).filter(d => inRange(large, s.exp + 2 * d))
  let side: 1 | -1 = sides[rng.int(0, sides.length - 1)]
  const moved = (k: number): SciWrong => ({ mantissa: s.mantissa, exp: s.exp + k * side, error: 'placeValue' })
  const roll = rng.next()
  const flipKey = rng.next() < 0.5
  let third: 'flip' | 'run' | 'unnorm' = roll < 0.5 ? 'flip' : roll < 0.75 ? 'run' : 'unnorm'
  if (third === 'run') {
    const ok = sides.filter(d => inRange(large, s.exp + 3 * d))
    if (ok.length === 0) third = 'flip'
    else if (!ok.includes(side)) side = ok[0]
  }
  const unnorm = notNormalised(notNormalised(s, side === 1 ? -1 : 1), side === 1 ? -1 : 1)
  if (third === 'unnorm' && (unnorm.exp === 0 || Math.abs(unnorm.exp) > 9)) third = 'flip'
  const flipped: SciWrong = flipKey ? exponentSignIgnored(s) : { ...exponentSignIgnored(moved(1)), error: 'concept' }
  const extra = third === 'flip' ? flipped : third === 'run' ? moved(3) : unnorm
  const picked = rng.shuffle([moved(1), moved(2), extra]).slice(0, n - 1)
  return rng.shuffle([choiceOf(s), ...picked.map(w => choiceOf(w, w.error))])
}

// ---------- scientific → standard (typed) ----------

/**
 * "Write 4.5 × 10⁶ as a regular number." Large values are typed on the whole-number pad (a `number` answer); small ones
 * on the decimal pad with 6 places (`padPlaces: 6`, fixed for the skill, so it never hints at the answer's length).
 */
function toStandard(rng: Rng): Made {
  const large = rng.next() < 0.5
  const s = drawSci(rng, large)
  const prompt = `Write ${sciText(s)} as a regular number.`
  return { skillId: SCI, format: 'symbolic', prompt, speak: sciSpeak(prompt), ...standardAnswer(s) }
}

/** The typed answer for s as a regular number: the whole-number pad when large, the 6-place decimal pad when small. */
export function standardAnswer(s: Sci): Pick<Made, 'answer' | 'expOperands' | 'padPlaces'> {
  const v = sciValue(s)
  const expOperands = { mantissa: s.mantissa, exp: s.exp }
  return s.exp > 0
    ? { expOperands, answer: { kind: 'number', value: v.units } }
    : { expOperands, answer: { kind: 'decimal', units: v.units, places: v.places }, padPlaces: 6 }
}

// ---------- which is larger or smaller (choices) ----------

/**
 * "Which is larger, 3.2 × 10⁵ or 8 × 10⁴?" Two times in three the wrong one has the larger mantissa (for "larger"; the
 * smaller for "smaller") and the other exponent, so comparing the front numbers alone, or reading 10⁻⁴ as more than
 * 10⁻³, picks it (concept). The other time the front numbers and the powers agree (5.2 × 10⁶ or 3 × 10⁵), so "pick the
 * other front number" is not a rule that works. For large numbers that wrong is tagged unknown; for small ones it is still
 * concept, since reading 10⁻² as more than 10⁻¹ (the exponent's sign ignored) picks it. Both numbers are large or
 * both small; the order in the prompt is random. Two choices: the two numbers.
 */
function compare(rng: Rng): Made {
  for (;;) {
    const large = rng.next() < 0.6
    const a = drawSci(rng, large), b = drawSci(rng, large)
    if (a.exp === b.exp || decCmp(a.mantissa, b.mantissa) === 0) continue
    // hi: the larger exponent. A trap: its mantissa is the smaller one, so the front numbers point the wrong way.
    const [hi, lo] = a.exp > b.exp ? [a, b] : [b, a]
    const trap = decCmp(hi.mantissa, lo.mantissa) < 0
    if (trap !== rng.next() < 2 / 3) continue
    const larger = rng.next() < 0.5
    const key = larger ? hi : lo
    const wrong = larger ? lo : hi
    const [first, second] = rng.next() < 0.5 ? [key, wrong] : [wrong, key]
    const prompt = `Which is ${larger ? 'larger' : 'smaller'}, ${sciText(first)} or ${sciText(second)}?`
    return {
      skillId: SCI, format: 'symbolic', prompt, speak: sciSpeak(prompt), expOperands: { mantissa: key.mantissa, exp: key.exp },
      answer: { kind: 'choice', choiceId: sciId(key) },
      choices: rng.shuffle([choiceOf(key), choiceOf(wrong, trap || !large ? 'concept' : 'unknown')]),
    }
  }
}

// ---------- spot the mistake ----------

/** "2. 0.00032 = 3.2 × 10⁻⁴" holds? Exact. */
export function sciLineHolds(line: string): boolean {
  const m = /^\d+\. ([\d,.]+) = (.+)$/.exec(line)
  if (!m) throw new Error(`not a scientific-notation line: "${line}"`)
  const [s] = scisIn(m[2])
  return decEq(parseDecimal(m[1])!, sciValue(s))
}

/** The first line that does not hold, as a choice id. */
export function firstFalseSciLine(lines: string[]): string {
  const k = lines.findIndex(l => !sciLineHolds(l))
  if (k < 0) throw new Error('every line holds')
  return `line${k + 1}`
}

/**
 * Three numbers written in scientific notation by a coworker, one with a mistake: the point moved one place too few or
 * too many, or the exponent's sign flipped. (A form that is not normalised still holds, so it is never the mistake.)
 * The mistake's exponent stays within the item ranges (3–8 or −1 to −5), so no line reads 10⁰ or 10⁹.
 */
function spot(rng: Rng): Made {
  for (;;) {
    const ss = [drawSci(rng, rng.next() < 0.5), drawSci(rng, rng.next() < 0.5), drawSci(rng, rng.next() < 0.5)]
    if (new Set(ss.map(standardText)).size < 3) continue
    const bad = rng.int(1, 3)
    const s = ss[bad - 1]
    const wrongs = [...pointMovedWrong(s), exponentSignIgnored(s)].filter(w => inRange(w.exp > 0, w.exp))
    const wrong = rng.pick(wrongs)
    const lines = ss.map((q, k) => `${k + 1}. ${standardText(q)} = ${sciText(k === bad - 1 ? wrong : q)}`)
    const made = workedMade(SCI, 'A coworker wrote three numbers in scientific notation. Which line has a mistake?', lines, bad,
      { expOperands: { mantissa: s.mantissa, exp: s.exp } })
    return { ...made, speak: sciSpeak(made.speak) }
  }
}

export const SCI_TEMPLATES: ItemTemplate[] = [
  {
    id: `${SCI}.toScientific`, skillId: SCI, format: 'symbolic',
    make: (rng, { choices }) => toScientific(rng, choices),
    solve: item => {
      const std = parseDecimal(/^Write ([\d,.]+) in/.exec(item.prompt)![1])!
      return item.choices!.find(c => { const [s] = scisIn(c.label); return isNormalised(s.mantissa) && decEq(sciValue(s), std) })!.id
    },
  },
  {
    id: `${SCI}.toStandard`, skillId: SCI, format: 'symbolic',
    make: rng => toStandard(rng),
    solve: item => decText(sciValue(scisIn(item.prompt)[0])),
  },
  {
    id: `${SCI}.compare`, skillId: SCI, format: 'symbolic',
    make: rng => compare(rng),
    solve: item => {
      const [x, y] = scisIn(item.prompt)
      const larger = /larger/.test(item.prompt)
      const pick = (decCmp(sciValue(x), sciValue(y)) > 0) === larger ? x : y
      return sciId(pick)
    },
  },
  {
    id: `${SCI}.spotMistake`, skillId: SCI, format: 'spotMistake',
    make: rng => spot(rng),
    solve: item => firstFalseSciLine((item.visual as { lines: string[] }).lines),
  },
]
