import type { Rng } from '../../rng'
import { speakMath } from '../../speakMath'
import type { Item } from '../../types'
import { lineChoices } from '../distractors'
import { speakLines } from '../wholeOpsCommon'
import type { Made } from '../wholeOpsCommon'
import { amountText, cellValue } from './dataCommon'

/** Spot-the-mistake helpers shared by the Data templates (moved out of dataCommon.ts by Ruling D12). */

// ---------- spot-the-mistake: two copied readings and one sum or difference ----------

/** A short slip in a written-out sum or difference (worked lines only, never a choice). */
const arithSlip = (x: number): number => x + (x >= 20 ? 10 : 1)

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1)

/**
 * The worked lines of a data spot-the-mistake item: 1. A: a, 2. B: b, 3. a − b = r (or a + b). One line is wrong: a
 * reading copied wrongly (`wrongs`: a neighbouring row, a gridline either side, gridlines counted), or the sum done for a
 * difference (or the other way round), or a slip in the sum. Later lines carry the wrong reading forward, so the first
 * wrong line is the mistake. Every line is a choice (U-1209c). null when the draw must be repeated (a negative line).
 * `bad`: the wrong line, when the caller drew it first (Task D6: graphs make a misread line read a bar or point that is
 * halfway between gridlines, never one the prompt prints).
 * `swapShare`: how often a wrong line 3 is the sum done for a difference (or the other way round) rather than a slip; 0.5
 * unless the caller says (Ruling D23: a line graph's swapped line is always a sum, so always the largest number shown).
 */
export function spotMade(rng: Rng, skillId: string, prompt: string, r: { labels: [string, string]; values: [number, number]; wrongs: [number, number]; ask: 'difference' | 'total'; money: boolean; bad?: 1 | 2 | 3; swapShare?: number }): Made | null {
  const bad = r.bad ?? rng.int(1, 3)
  const a = bad === 1 ? r.wrongs[0] : r.values[0]
  const b = bad === 2 ? r.wrongs[1] : r.values[1]
  let op: '+' | '−' = r.ask === 'difference' ? '−' : '+'
  let result = op === '−' ? a - b : a + b
  if (bad === 3) {
    const swapped = op === '−' ? a + b : a - b
    if (rng.next() < (r.swapShare ?? 0.5) && swapped >= 0) { op = op === '−' ? '+' : '−'; result = swapped } else result = arithSlip(result)
  }
  if (result < 0 || (bad === 1 && a === r.values[0]) || (bad === 2 && b === r.values[1])) return null
  const t = (v: number): string => amountText(v, r.money)
  const lines = [`1. ${cap(r.labels[0])}: ${t(a)}`, `2. ${cap(r.labels[1])}: ${t(b)}`, `3. ${t(a)} ${op} ${t(b)} = ${t(result)}`]
  return workedMade(skillId, prompt, lines, bad)
}

/**
 * A spot-the-mistake item from its numbered worked lines ("1. …") and the wrong line's number: every line is a choice
 * (U-1209c); the read-aloud reads the prompt, then each line in words.
 */
export function workedMade(skillId: string, prompt: string, lines: string[], bad: number): Made {
  return {
    skillId, format: 'spotMistake', prompt,
    speak: `${speakMath(prompt)} ${speakLines(lines, t => cap(speakMath(t)))}`,
    answer: { kind: 'choice', choiceId: `line${bad}` },
    choices: lineChoices(lines.length, bad),
    visual: { kind: 'worked', lines },
  }
}

/**
 * solve() for spotMade's lines: the first line that is not true, given each label's true reading and the ask: a difference
 * when `difference` says so, else when the prompt asks "how many (or much) more".
 */
export function spotSolve(item: Item, truth: (label: string) => number, difference = /how (many|much) more/.test(item.prompt)): string {
  if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
  const [l1, l2, l3] = item.visual.lines
  const read = (line: string): [string, number] => { const m = /^\d\. (.+): (\$?[\d,]+)$/.exec(line)!; return [m[1], cellValue(m[2])] }
  const [la, a] = read(l1), [lb, b] = read(l2)
  const ta = truth(la.toLowerCase()), tb = truth(lb.toLowerCase())
  if (a !== ta) return 'line1'
  if (b !== tb) return 'line2'
  const m = /^3\. (\$?[\d,]+) ([+−]) (\$?[\d,]+) = (\$?[\d,]+)$/.exec(l3)!
  const ok = cellValue(m[1]) === ta && cellValue(m[3]) === tb && m[2] === (difference ? '−' : '+') && cellValue(m[4]) === (difference ? ta - tb : ta + tb)
  if (!ok) return 'line3'
  throw new Error('no mistake found')
}
