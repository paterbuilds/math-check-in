import type { Rng } from '../../rng'
import { speakMath } from '../../speakMath'
import { decNorm } from '../../decimals'
import type { Answer, Choice, ErrorType, Item, VisualSpec } from '../../types'
import type { ChoiceCount } from '../generator'
import type { Made } from '../wholeOpsCommon'
import { fairDataPick } from './dataCommon'
import type { DataBase, DataGrid, DataWrong, ExtraRules } from './dataCommon'

/**
 * Task D4: the measures (mode, range, median, mean). The one source of a measure item's tagged wrong answers, for its
 * wrong choices and for classifyData (errors/data.ts), and the measure item builder.
 *
 * dataOperands vocabulary (adds to dataCommon's): ask 'mode' | 'range' | 'median' | 'mean'; values = the list as the
 * prompt shows it (its order kept: the unsorted-middle slip reads it), or a dot plot's values; no labels.
 *
 * Every value has at most 2 decimal places; sums and quotients are worked in whole hundredths, so nothing is a float
 * compare.
 */

export const MEASURE_ASKS = ['mode', 'range', 'median', 'mean'] as const
export type MeasureAsk = (typeof MEASURE_ASKS)[number]
export const isMeasureAsk = (ask: string): ask is MeasureAsk => (MEASURE_ASKS as readonly string[]).includes(ask)

/** A value in whole hundredths (82.4 -> 8240). */
const hund = (x: number): number => Math.round(x * 100)
/** Has at most 2 decimal places. */
const exact2 = (x: number): boolean => Math.abs(x * 100 - hund(x)) < 1e-6
/** n hundredths ÷ d as a value, or null when it does not end within 2 places. */
const quotient = (n: number, d: number): number | null => (d > 0 && n % d === 0 ? n / d / 100 : null)

const sorted = (vs: number[]): number[] => [...vs].sort((a, b) => a - b)
const sumH = (vs: number[]): number => vs.reduce((a, v) => a + hund(v), 0)

/** How many times each value comes up. */
function counts(vs: number[]): Map<number, number> {
  const m = new Map<number, number>()
  for (const v of vs) m.set(v, (m.get(v) ?? 0) + 1)
  return m
}

/** The one value that comes up most often, or null when two or more tie. */
export function modeOf(vs: number[]): number | null {
  const c = counts(vs)
  const most = Math.max(...c.values())
  const tops = [...c.keys()].filter(v => c.get(v) === most)
  return tops.length === 1 ? tops[0] : null
}

/** The median, or null when it does not end within 2 places. */
export function medianOf(vs: number[]): number | null {
  const s = sorted(vs), n = s.length
  if (n % 2 === 1) return s[(n - 1) / 2]
  return quotient(hund(s[n / 2 - 1]) + hund(s[n / 2]), 2)
}

/** The mean, or null when it does not end within 2 places. */
export const meanOf = (vs: number[]): number | null => quotient(sumH(vs), vs.length)

export const rangeOf = (vs: number[]): number => (hund(Math.max(...vs)) - hund(Math.min(...vs))) / 100

/** The key of a measure item from its values. Throws when the measure has no exact single answer. */
export function measureKey(ask: MeasureAsk, vs: number[]): number {
  const k = ask === 'mode' ? modeOf(vs) : ask === 'range' ? rangeOf(vs) : ask === 'median' ? medianOf(vs) : meanOf(vs)
  if (k === null) throw new Error(`no exact ${ask} of ${vs.join(', ')}`)
  return k
}

type DotPlot = Extract<VisualSpec, { kind: 'dotPlot' }>
const w = (value: number | null, error: ErrorType): DataWrong[] => (value === null ? [] : [{ value, error }])

/**
 * Mode: the number of times the mode comes up (concept: "how many times", not "which value"); the largest value
 * (concept: "most" read as the biggest); the median or the mean (formula: another measure); a value that repeats, but
 * second most often (lostTrack: a stack or the repeats counted wrongly; a value that comes up once is no miscount); the
 * range (formula).
 */
export function modeSlips(vs: number[]): DataWrong[] {
  const c = counts(vs)
  const mode = modeOf(vs)
  const most = Math.max(...c.values())
  const next = Math.max(0, ...[...c.values()].filter(x => x < most))
  return [
    ...w(most, 'concept'), ...w(Math.max(...vs), 'concept'), ...w(medianOf(vs), 'formula'),
    ...[...c.keys()].filter(v => v !== mode && next >= 2 && c.get(v) === next).map(v => ({ value: v, error: 'lostTrack' as const })),
    ...w(meanOf(vs), 'formula'), ...w(rangeOf(vs), 'formula'),
  ]
}

/**
 * Range: the largest value alone (concept, spec §10); the largest minus the second smallest, or the second largest minus
 * the smallest (misread: a wrong value taken as an end); on a list as shown, the last minus the first (concept: not put
 * in order); on a dot plot, the axis's ends (misread: the number line read instead of the dots); the largest plus the
 * smallest (concept).
 */
export function rangeSlips(vs: number[], plot?: DotPlot): DataWrong[] {
  const s = sorted(vs), n = s.length
  const max = s[n - 1], min = s[0]
  return [
    ...w(max, 'concept'), ...w(max - s[1], 'misread'), ...w(s[n - 2] - min, 'misread'),
    ...(plot ? w(plot.max - plot.min, 'misread') : w(Math.abs(vs[n - 1] - vs[0]), 'concept')),
    ...w(max + min, 'concept'),
  ]
}

/**
 * Median: on a list as shown, the middle of the list without putting it in order (concept, spec §10); for an even count,
 * one of the two middle numbers alone (concept: no mean of the two) and the two added without halving (concept); the
 * mean or the mode (formula: another measure); a number next to the middle (lostTrack: counted to the wrong place, or the
 * pair next to the middle two); on a dot plot, the middle of the number line (misread: the axis read instead of the dots).
 */
export function medianSlips(vs: number[], plot?: DotPlot): DataWrong[] {
  const s = sorted(vs), n = s.length
  const out: DataWrong[] = []
  if (n % 2 === 1) {
    const m = (n - 1) / 2
    if (!plot) out.push(...w(vs[m], 'concept'))
    out.push(...w(meanOf(vs), 'formula'), ...w(s[m - 1], 'lostTrack'), ...w(s[m + 1], 'lostTrack'))
  } else {
    const lo = n / 2 - 1, hi = n / 2
    if (!plot) out.push(...w(quotient(hund(vs[lo]) + hund(vs[hi]), 2), 'concept'))
    out.push(...w(s[lo], 'concept'), ...w(s[hi], 'concept'), ...w(meanOf(vs), 'formula'))
    if (lo > 0) out.push(...w(quotient(hund(s[lo - 1]) + hund(s[lo]), 2), 'lostTrack'))
    if (hi < n - 1) out.push(...w(quotient(hund(s[hi]) + hund(s[hi + 1]), 2), 'lostTrack'))
    out.push(...w((hund(s[lo]) + hund(s[hi])) / 100, 'concept'))
  }
  out.push(...w(modeOf(vs), 'formula'))
  if (plot) out.push(...w(quotient(hund(plot.min) + hund(plot.max), 2), 'misread'))
  return out
}

/**
 * Mean: the sum not divided (formula); the sum divided by one fewer or one more than the count (concept); the median
 * (formula: another measure); halfway between the smallest and largest (concept); the mean with one value left out of
 * the sum (lostTrack); the decimal point one place off (placeValue). Each only when it ends within 2 places.
 */
export function meanSlips(vs: number[]): DataWrong[] {
  const S = sumH(vs), n = vs.length
  const key = meanOf(vs)
  const s = sorted(vs)
  return [
    ...w(S / 100, 'formula'), ...w(quotient(S, n - 1), 'concept'), ...w(quotient(S, n + 1), 'concept'),
    ...w(medianOf(vs), 'formula'), ...w(quotient(hund(s[0]) + hund(s[n - 1]), 2), 'concept'),
    ...vs.flatMap(v => w(quotient(S - hund(v), n), 'lostTrack')),
    ...(key === null ? [] : [...w(key * 10, 'placeValue'), ...w(quotient(hund(key), 10), 'placeValue')]),
  ]
}

/**
 * The tagged wrong answers of a measure item, most diagnostic first, each value once (its first tag kept), never the key,
 * never 0 or below, never past 2 decimal places; whole only for mode and range (answered on the number pad). The one
 * source for an item's wrong choices and for classifyData.
 */
export function measureWrongs(item: Pick<Item, 'visual' | 'dataOperands'>): DataWrong[] {
  const ops = item.dataOperands
  if (!ops || !isMeasureAsk(ops.ask)) return []
  const vs = ops.values
  const plot = item.visual?.kind === 'dotPlot' ? item.visual : undefined
  const key = measureKey(ops.ask, vs)
  const raw = ops.ask === 'mode' ? modeSlips(vs) : ops.ask === 'range' ? rangeSlips(vs, plot) : ops.ask === 'median' ? medianSlips(vs, plot) : meanSlips(vs)
  const whole = ops.ask === 'mode' || ops.ask === 'range'
  const out: DataWrong[] = []
  for (const x of raw) {
    if (x.value <= 0 || !exact2(x.value) || hund(x.value) === hund(key) || (whole && !Number.isInteger(x.value))) continue
    if (out.some(o => hund(o.value) === hund(x.value))) continue
    out.push({ value: hund(x.value) / 100, error: x.error })
  }
  return out
}

// ---------- items ----------

/**
 * The pad a measure template types on, fixed per template (Review Focus #5): mode and range of whole numbers are whole
 * ('number'); a median, or a mean of plain numbers, could have places ('decimal'); a mean of money is to the cent ('money').
 */
export type MeasurePad = 'number' | 'decimal' | 'money'

/** The typed answer for value v on the template's pad. */
export function padAnswer(pad: MeasurePad, v: number): Answer {
  if (pad === 'number') return { kind: 'number', value: v }
  if (pad === 'money') return { kind: 'money', cents: hund(v) }
  const d = decNorm({ units: hund(v), places: 2 })
  return { kind: 'decimal', units: d.units, places: d.places }
}

/** The text a student types for v on the pad ("8", "4.5", "86.50"). */
export function padText(pad: MeasurePad, v: number): string {
  const c = hund(v)
  if (pad === 'money') return `${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')}`
  if (pad === 'number') return String(v)
  const d = decNorm({ units: c, places: 2 })
  const digits = String(d.units).padStart(d.places + 1, '0')
  return d.places ? `${digits.slice(0, -d.places)}.${digits.slice(-d.places)}` : digits
}

/** The fair-choice grid of a measure item: the numbers a student sees (a dot plot's axis, or the list in the prompt). */
function measureGrid(base: DataBase): DataGrid {
  const v = base.visual
  if (v?.kind === 'dotPlot') return { rows: [], cols: [], cells: [], printed: Array.from({ length: v.max - v.min + 1 }, (_, i) => v.min + i) }
  return { rows: [], cols: [], cells: [], printed: base.dataOperands.values }
}

/**
 * Task D6: on a dot plot (every ask but the mode, whose key is the stack), picking a value on the tallest stack and never
 * picking one are judged as rules: a median is never drawn on the tallest stack, so a mode wrong there could be ruled out
 * unread (measured 67% at 2 choices before this rule, bound 65%; the battery's "not tallest stack").
 */
function stackRules(base: DataBase): ExtraRules | undefined {
  const v = base.visual
  if (v?.kind !== 'dotPlot' || base.dataOperands.ask === 'mode') return undefined
  const dots = (x: number): number => v.values.filter(y => y === x).length
  const most = Math.max(...v.values.map(dots))
  return opts => [['tallest stack', opts.filter(x => dots(x) === most)], ['not tallest stack', opts.filter(x => dots(x) !== most)]]
}

/**
 * A measure item: typed `typedShare` of the time on the template's pad, otherwise a choice of the key and its tagged
 * wrongs (measureWrongs) drawn by fairDataPick, scored also on the values the student sees (a dot plot's axis, the
 * list) and, on decimal and money pads, on which choices have a decimal point (so a median of 7.5 among whole wrongs is
 * not found by its point); typed when no set is fair. The read-aloud is the prompt only.
 */
export function measureItem(rng: Rng, base: DataBase, n: ChoiceCount, pad: MeasurePad, label: (v: number) => string, typedShare: number): Made {
  const ask = base.dataOperands.ask as MeasureAsk
  const key = measureKey(ask, base.dataOperands.values)
  const made = { ...base, speak: speakMath(base.prompt) }
  if (rng.next() >= typedShare) {
    const picked = fairDataPick(rng, key, measureWrongs(base), n, measureGrid(base), [], pad !== 'number', stackRules(base))
    if (picked) {
      const choices: Choice[] = rng.shuffle([
        { id: `v${key}`, label: label(key) },
        ...picked.map(x => ({ id: `v${x.value}`, label: label(x.value), error: x.error })),
      ])
      return { ...made, answer: { kind: 'choice', choiceId: `v${key}` }, choices }
    }
  }
  return { ...made, answer: padAnswer(pad, key) }
}
