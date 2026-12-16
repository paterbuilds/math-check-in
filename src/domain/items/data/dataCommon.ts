import type { Rng } from '../../rng'
import { speakMath } from '../../speakMath'
import type { Choice, ErrorType, Item, VisualSpec } from '../../types'
import { formatNumber } from '../distractors'
import { percentToFraction } from './drawable'
import { fairTarget, keyScores, minimaxMix } from '../fairChoices'
import type { ChoiceCount } from '../generator'
import type { Made } from '../wholeOpsCommon'

/**
 * Shared by the Data templates (D2–D5) and by classifyData (errors/data.ts): the tagged wrong readings of a table or
 * graph (spec §10), how an item names what it reads (`dataOperands`), and the choice-or-typed item builders.
 *
 * dataOperands vocabulary (owned here and by errors/data.ts):
 * - ask: 'cell' (one value), 'difference' (how many more: the first minus the second; on a line graph the change
 *   between two points, the larger first), 'total' (the two together), 'largest' or 'smallest' (which row, category or
 *   slice; a choice of names), 'amount' (a pie slice's amount: values [percent, total]), 'rise' or 'drop' (the biggest
 *   rise or drop between neighbouring points of a line: values = the line's points in order), 'trend' (a line's trend
 *   as a choice of words: values = the line's points);
 * - values: the values the question reads, in that order (for largest/smallest: every value compared);
 * - labels: what each value is, as the picture names it: a bar's category, a pie slice, a table row's label when the
 *   table has one column of numbers, a line point's category when the graph has one line, else "row|column" (a line
 *   point: "category|line"); for rise, drop and trend the categories in order.
 */

export type Misread = { value: number; error: 'misread' }
export interface DataWrong { value: number; error: ErrorType }

const misread = (value: number): Misread => ({ value, error: 'misread' })

/** The value of a neighbouring row or column (the entries either side of keyIndex in the key's row or column). */
export function wrongCell(values: number[], keyIndex: number): Misread[] {
  return [keyIndex - 1, keyIndex + 1].filter(i => i >= 0 && i < values.length && values[i] !== values[keyIndex]).map(i => misread(values[i]))
}

/** Gridlines counted as units: a bar at 60 on a scale counting by 10s read as 6. Callers keep it only when whole. */
export function gridlineSlip(value: number, step: number): Misread {
  return misread(value / step)
}

/**
 * The gridlines a reading is confused with (Review Focus #1): a bar between gridlines read at the gridline below or above
 * (35 on a scale of 10: 30, 40); a bar on a gridline read one gridline off (40: 30, 50). Kept within 0..max.
 */
export function gridNeighbours(value: number, step: number, max: number, min = 0): Misread[] {
  const below = value % step === 0 ? value - step : Math.floor(value / step) * step
  const above = value % step === 0 ? value + step : below + step
  return [below, above].filter(v => v > 0 && v >= min && v <= max).map(misread)
}

/** A pie slice's percent read as its amount (30% of $2,400 answered as 30). */
export const percentAsAmount = (percent: number): Misread => misread(percent)

/** An amount worked out ten times too small or too large (a place-value slip in percent × total). */
export const tenfoldSlips = (amount: number): DataWrong[] =>
  [amount / 10, amount * 10].map(value => ({ value, error: 'placeValue' as const }))

/** A slice's amount: percent × total ÷ 100. */
export const sliceAmount = (percent: number, total: number): number => Math.round(percent * total * 1e6) / 1e8

/** The change between each pair of neighbouring points, signed so the asked direction is positive. */
const signedChanges = (values: number[], dir: 'rise' | 'drop'): number[] =>
  values.slice(1).map((x, i) => (dir === 'rise' ? x - values[i] : values[i] - x))

/**
 * "The biggest rise (or drop) from one point to the next": a neighbouring pair's change (misread: the wrong pair), the
 * biggest value on the line instead of the biggest change (concept), the key pair's points added (concept) or one of them
 * read a gridline off (misread, when step is given), then pairs farther off (misread). Most likely first.
 */
export function biggestChangeSlips(values: number[], dir: 'rise' | 'drop', scale?: { step: number; max: number; min: number }): DataWrong[] {
  const ch = signedChanges(values, dir)
  const k = ch.indexOf(Math.max(...ch))
  const size = (i: number): Misread => misread(Math.abs(ch[i]))
  const [hi, lo] = dir === 'rise' ? [values[k + 1], values[k]] : [values[k], values[k + 1]]
  const near = (v: number): number[] => (scale ? gridNeighbours(v, scale.step, scale.max, scale.min).map(w => w.value) : [])
  return [
    ...[k - 1, k + 1].filter(i => i >= 0 && i < ch.length).map(size),
    { value: Math.max(...values), error: 'concept' },
    ...differenceSlips(hi, lo, near(hi), near(lo)),
    ...ch.map((_, i) => i).filter(i => Math.abs(i - k) > 1).sort((a, b) => Math.abs(a - k) - Math.abs(b - k)).map(size),
  ]
}

/** "How many more": the sum instead of the difference (concept), and a wrong pair (one value misread: misread). */
export function differenceSlips(a: number, b: number, misreadA: number[] = [], misreadB: number[] = []): DataWrong[] {
  return [
    { value: a + b, error: 'concept' },
    ...misreadA.map(m => misread(Math.abs(m - b))),
    ...misreadB.map(m => misread(Math.abs(a - m))),
  ]
}

/** "Together": the difference instead of the sum (concept), and a wrong pair (one value misread: misread). */
export function totalSlips(a: number, b: number, misreadA: number[] = [], misreadB: number[] = []): DataWrong[] {
  return [
    { value: Math.abs(a - b), error: 'concept' },
    ...misreadA.map(m => misread(m + b)),
    ...misreadB.map(m => misread(a + m)),
  ]
}

// ---------- reading a picture as a grid ----------

/**
 * A table, bar graph, line graph or pie as rows × columns of numbers (a bar graph or pie: one column; a line graph: a
 * row per category, a column per line); step, max and min for a graph's scale; `printed`: every number printed on the
 * picture, when it is not just the scale's ticks or the cells.
 */
export interface DataGrid { rows: string[]; cols: string[]; cells: number[][]; scale?: { step: number; max: number; min: number }; printed?: number[] }

/** Every whole or decimal number in a piece of display text ("Week 3" 3, "$1,200" 1200). */
const numbersInText = (text: string): number[] => (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(t => Number(t.replace(/,/g, '')))

/** "$1,250" -> 1250, "42" -> 42. */
export const cellValue = (text: string): number => Number(text.replace(/[$,]/g, ''))

export function gridOf(v: VisualSpec | undefined): DataGrid | null {
  if (v?.kind === 'dataTable') return { rows: v.rows.map(r => r[0]), cols: v.columns.slice(1), cells: v.rows.map(r => r.slice(1).map(cellValue)) }
  if (v?.kind === 'barGraph') return { rows: v.categories, cols: [v.valueLabel], cells: v.values.map(x => [x]), scale: { step: v.step, max: v.max, min: 0 } }
  if (v?.kind === 'lineGraph') {
    const ticks = Array.from({ length: Math.round((v.max - v.min) / v.step) + 1 }, (_, i) => v.min + i * v.step)
    const texts = [v.title, v.valueLabel, ...v.categories, ...v.series.map(s => s.label)]
    return {
      rows: v.categories, cols: v.series.map(s => s.label), cells: v.categories.map((_, r) => v.series.map(s => s.values[r])),
      scale: { step: v.step, max: v.max, min: v.min }, printed: [...ticks, ...texts.flatMap(numbersInText)],
    }
  }
  if (v?.kind === 'pieChart') {
    const shown = v.slices.flatMap(s => {
      if (v.show !== 'fraction') return [s.percent]
      const [n, d] = percentToFraction(s.percent)
      return [n, d, n / d]
    })
    const texts = [v.title, ...v.slices.map(s => s.label)]
    return {
      rows: v.slices.map(s => s.label), cols: ['Percent'], cells: v.slices.map(s => [s.percent]),
      printed: [...shown, ...(v.total ? [v.total.value] : []), ...texts.flatMap(numbersInText)],
    }
  }
  return null
}

/** How dataOperands names cell (r, c): the row alone when there is one column of numbers, else "row|column". */
export const readingLabel = (g: DataGrid, r: number, c: number): string => (g.cols.length === 1 ? g.rows[r] : `${g.rows[r]}|${g.cols[c]}`)

export function findReading(g: DataGrid, label: string): [number, number] | null {
  for (let r = 0; r < g.rows.length; r++) for (let c = 0; c < g.cols.length; c++) if (readingLabel(g, r, c) === label) return [r, c]
  return null
}

/** Every other entry of a row or column, nearest to keyIndex first (a wrong row or column farther off). */
export const fartherCells = (values: number[], keyIndex: number): Misread[] =>
  values.map((v, i) => ({ v, d: Math.abs(i - keyIndex) })).filter(x => x.d > 1).sort((x, y) => x.d - y.d).map(x => misread(x.v))

/**
 * The wrong readings of cell (r, c), most likely first: a neighbouring row or column, the gridlines either side, the
 * gridlines counted, a bar between gridlines read one gridline off, then a row or column farther off.
 */
export function readingMisreads(g: DataGrid, r: number, c: number): Misread[] {
  const v = g.cells[r][c]
  const column = g.cells.map(row => row[c]), row = g.cells[r]
  const out = [...wrongCell(column, r), ...(g.cols.length > 1 ? wrongCell(row, c) : [])]
  if (g.scale) {
    const { step, max, min } = g.scale
    out.push(...gridNeighbours(v, step, max, min))
    // Gridlines counted as units: only on an axis from 0 (on a line graph from 40, the count is not the value).
    if (step > 1 && min === 0) out.push(gridlineSlip(v, step))
    // A bar or point between gridlines read one gridline off (35 on a scale of 10: 25 or 45).
    if ((v - min) % step !== 0) out.push(...[v - step, v + step].filter(x => x > 0 && x >= min && x <= max).map(misread))
  }
  out.push(...fartherCells(column, r), ...(g.cols.length > 1 ? fartherCells(row, c) : []))
  return out.filter(w => w.value !== v)
}

// ---------- fair choice sets, picture rules included ----------

/**
 * The values printed on a picture (every tick of a graph's axis, every table cell): the cue battery's printed-value rule
 * (spec §12; tests/helpers/pictureCues.ts stays the judge). The other picture rules (tallest, shortest, first and last
 * category) need no care per item: a choice set can only find the key by them when the key is that bar or row, which
 * the random choice of the bar asked about balances across items.
 */
function printedOf(g: DataGrid): Set<number> {
  if (g.printed) return new Set(g.printed)
  return new Set(g.scale ? Array.from({ length: (g.scale.max - g.scale.min) / g.scale.step + 1 }, (_, i) => g.scale!.min + i * g.scale!.step) : g.cells.flat())
}

/**
 * keyScores (the generic rules) plus the printed-value rule and its opposite, for the set [key, ...wrongs]. The opposite
 * (pick a value NOT printed: a bar between gridlines is often the one asked about) cannot be held down for a key between
 * gridlines that must show its gridlines (Review Focus #1: the key is then the only unprinted value but for the other
 * wrongs), so `unprintedFree` leaves it out for those items; they show 4 choices or are typed, and the keys on gridlines
 * balance them across items. The battery checks both rules over every template.
 */
function setScores(key: number, wrongs: number[], printed: Set<number>, unprintedFree: boolean, points: boolean, extra?: ExtraRules): Map<string, number> {
  const opts = [key, ...wrongs]
  const out = keyScores(opts.map(v => ({ v })))
  const add = (rule: string, set: number[]): void => { const s = set.length ? set : opts; out.set(rule, s.includes(key) ? 1 / s.length : 0) }
  add('printed', opts.filter(v => printed.has(v)))
  if (!unprintedFree) add('not printed', opts.filter(v => !printed.has(v)))
  // Task D4: on decimal and money pads, the choices with a decimal point (7.5 among whole numbers), and the whole ones.
  if (points) {
    add('point', opts.filter(v => !Number.isInteger(v)))
    add('whole', opts.filter(v => Number.isInteger(v)))
  }
  // Task D5 (Ruling D19): rules on what a choice shows beyond its value (a fraction's denominator), from the caller.
  if (extra) for (const [rule, set] of extra(opts)) add(rule, set)
  return out
}

/**
 * Extra guessing rules for one choice set (Task D5, Ruling D19): given the set's values (the key first), each rule and the
 * values it picks; scored like the printed-value rule (empty: a guess among all).
 */
export type ExtraRules = (opts: number[]) => [string, number[]][]

const subsets = <T>(xs: T[], k: number): T[][] =>
  (k === 0 ? [[]] : xs.flatMap((x, i) => subsets(xs.slice(i + 1), k - 1).map(rest => [x, ...rest])))

/**
 * Ruling D6: a copy of the selection loop of `fairPick` in src/domain/items/fairChoices.ts (not this part's file to
 * edit). It differs in: the printed-value score and its opposite "not printed" added to keyScores (setScores); the pool
 * capped at 9, not 8; no filter keeping only sets that hold a tagged wrong (every data wrong is tagged); at least 4
 * choices when `required` is set. The controller may replace it with a hook in fairPick at integration.
 *
 * fairPick with the printed-value rules added: the mixture of wrong sets that keeps every rule's chance of
 * finding the key within chance + 6 points, with fewer choices when n cannot be fair; null when even 2 cannot. The pool
 * is used in order, capped at 9. With `required` (a key between gridlines), every set shown holds at least one of those
 * values, and it shows 4 choices or none (typed). With `points` (Task D4: measure items on a decimal or money pad), the
 * choices with a decimal point, and the whole ones, are scored as rules too. With `extra` (Task D5: a fraction's
 * denominators), the caller's own rules are scored too.
 */
export function fairDataPick(rng: Rng, key: number, pool: DataWrong[], n: number, g: DataGrid, required: number[] = [], points = false, extra?: ExtraRules): DataWrong[] | null {
  const cands = pool.filter((w, i) => w.value !== key && !pool.slice(0, i).some(o => o.value === w.value)).slice(0, 9)
  const printed = printedOf(g)
  for (let c = n; c >= (required.length ? 4 : 2); c--) {
    const sets = subsets(cands, c - 1).filter(set => !required.length || set.some(w => required.includes(w.value)))
    if (!sets.length) continue
    const scores = sets.map(s => setScores(key, s.map(w => w.value), printed, required.length > 0, points, extra))
    const rules = [...new Set(scores.flatMap(m => [...m.keys()]))]
    const M = rules.map(r => scores.map(m => m.get(r) ?? 0))
    const { value, p: best } = minimaxMix(M)
    if (value > fairTarget(c) + 1e-6) continue
    // As fairPick: blend the minimax mix with every set as evenly as the target allows, so every honest slip is shown.
    let p = best
    for (let w = 0; w <= 20; w++) {
      const lam = w / 20
      const mix = best.map(b => lam * b + (1 - lam) / sets.length)
      if (M.every(row => row.reduce((a, x, j) => a + x * mix[j], 0) <= fairTarget(c) + 1e-6)) { p = mix; break }
    }
    let x = rng.next(), j = 0
    while (j < p.length - 1 && x >= p[j]) { x -= p[j]; j++ }
    return sets[j]
  }
  return null
}

/** The asks answered by a number (the rest are a choice of names or words). */
export const NUMERIC_ASKS = ['cell', 'difference', 'total', 'amount', 'rise', 'drop']

/** The key of a numeric ask from the values read. */
export function dataKey(ask: string, values: number[]): number {
  switch (ask) {
    case 'cell': return values[0]
    case 'difference': return values[0] - values[1]
    case 'total': return values[0] + values[1]
    case 'amount': return sliceAmount(values[0], values[1])
    case 'rise': case 'drop': return Math.max(...signedChanges(values, ask))
    default: throw new Error(`no number answers "${ask}"`)
  }
}

/**
 * The tagged wrong answers of a numeric data item, most diagnostic first, each value once (its first tag kept), never the
 * key, never a value below 1 or not whole. The one source for an item's wrong choices and for classifyData.
 */
export function dataWrongs(item: Pick<Item, 'visual' | 'dataOperands'>): DataWrong[] {
  const g = gridOf(item.visual)
  const ops = item.dataOperands
  if (!g || !ops || !ops.labels || !NUMERIC_ASKS.includes(ops.ask)) return []
  if (ops.ask === 'amount' || ops.ask === 'rise' || ops.ask === 'drop') return keep(dataKey(ops.ask, ops.values), ops.ask === 'amount' ? amountWrongs(item, g) : biggestChangeSlips(ops.values, ops.ask, g.scale))
  const at = ops.labels.map(l => findReading(g, l))
  if (at.some(x => x === null)) return []
  const mis = at.map(x => readingMisreads(g, x![0], x![1]).map(w => w.value))
  const key = dataKey(ops.ask, ops.values)
  const [a, b] = ops.values
  const raw: DataWrong[] = ops.ask === 'cell'
    ? readingMisreads(g, at[0]![0], at[0]![1])
    : ops.ask === 'difference' ? differenceSlips(a, b, mis[0], mis[1]) : totalSlips(a, b, mis[0], mis[1])
  // The answer counted in gridlines (a difference of 25 on a scale of 5s read as 5).
  if (ops.ask !== 'cell' && g.scale && g.scale.step > 1) raw.push(gridlineSlip(key, g.scale.step))
  return keep(key, raw)
}

/** Each value once (its first tag kept), never the key, never below 1 or not whole. */
function keep(key: number, raw: DataWrong[]): DataWrong[] {
  const out: DataWrong[] = []
  for (const w of raw) {
    if (w.value === key || w.value < 1 || !Number.isInteger(w.value) || out.some(o => o.value === w.value)) continue
    out.push(w)
  }
  return out
}

/**
 * A pie slice's amount: the slice's percent read as the amount (percent pies only: a fraction pie prints no percent), then
 * a neighbouring slice's amount (misread: the wrong slice), the amount ten times too small or too large (placeValue:
 * 10% of $2,400 found as $24 or $2,400, as the spot-the-mistake items show; ten times too large only when it is not more
 * than the whole pie, which a student would rule out unread: Ruling D13), then slices farther off (misread).
 */
function amountWrongs(item: Pick<Item, 'visual' | 'dataOperands'>, g: DataGrid): DataWrong[] {
  const [percent, total] = item.dataOperands!.values
  const r = g.rows.indexOf(item.dataOperands!.labels![0])
  if (r < 0) return []
  const percents = g.cells.map(row => row[0])
  const amounts = (ws: Misread[]): Misread[] => ws.map(w => misread(sliceAmount(w.value, total)))
  const fraction = item.visual?.kind === 'pieChart' && item.visual.show === 'fraction'
  const key = sliceAmount(percent, total)
  return [
    ...(fraction ? [] : [percentAsAmount(percent)]), ...amounts(wrongCell(percents, r)), ...tenfoldSlips(key).filter(w => w.value <= total), ...amounts(fartherCells(percents, r)),
  ]
}

// ---------- item builders ----------

export type DataBase = Pick<Made, 'skillId' | 'format' | 'prompt' | 'visual'> & { dataOperands: NonNullable<Item['dataOperands']> }

/** Display text for a number in a context: "$1,250" for money, else "1,250". */
export const amountText = (v: number, money: boolean): string => (money ? `$${formatNumber(v)}` : formatNumber(v))

/** How a numeric item writes its choices: money (true), a plain number (false), or a function ("45%"). */
export type ChoiceText = boolean | ((v: number) => string)
const textOf = (fmt: ChoiceText): ((v: number) => string) => (typeof fmt === 'function' ? fmt : v => amountText(v, fmt))

/**
 * A numeric data item: typed `typedShare` of the time, otherwise a choice of the key and its tagged wrongs (dataWrongs)
 * drawn by fairDataPick, so that no generic guessing rule, nor a printed-value rule, finds the key more than chance + 6 points;
 * typed when no set is fair. The read-aloud is the prompt only (spec §4: never a value on the picture).
 */
export function numericDataItem(rng: Rng, base: DataBase, n: ChoiceCount, money: ChoiceText, typedShare: number): Made {
  const text = textOf(money)
  const key = dataKey(base.dataOperands.ask, base.dataOperands.values)
  const made = { ...base, speak: speakMath(base.prompt) }
  if (rng.next() >= typedShare) {
    const wrongs = dataWrongs(base)
    const g = gridOf(base.visual)!
    // Review Focus #1: a bar read between gridlines always shows a gridline either side among its wrong choices.
    const required = base.dataOperands.ask === 'cell' && g.scale && (key - g.scale.min) % g.scale.step !== 0 ? gridNeighbours(key, g.scale.step, g.scale.max, g.scale.min).map(w => w.value) : []
    const picked = fairDataPick(rng, key, wrongs, n, g, required)
    if (picked) {
      const choices: Choice[] = rng.shuffle([
        { id: `v${key}`, label: text(key) },
        ...picked.map(w => ({ id: `v${w.value}`, label: text(w.value), error: w.error })),
      ])
      return { ...made, answer: { kind: 'choice', choiceId: `v${key}` }, choices }
    }
  }
  return { ...made, answer: { kind: 'number', value: key } }
}

/**
 * "Which … is largest/smallest": a choice of row or category names, the key and n − 1 others drawn at random (each a
 * misread). The values compared must be distinct.
 */
export function namedChoiceItem(rng: Rng, base: DataBase, n: ChoiceCount): Made {
  const { ask, values, labels } = base.dataOperands
  const target = ask === 'largest' ? Math.max(...values) : Math.min(...values)
  const keyIndex = values.indexOf(target)
  const others = rng.shuffle(labels!.map((_, i) => i).filter(i => i !== keyIndex)).slice(0, n - 1)
  const choices: Choice[] = rng.shuffle([
    { id: `c${keyIndex}`, label: labels![keyIndex] },
    ...others.map(i => ({ id: `c${i}`, label: labels![i], error: 'misread' as const })),
  ])
  return { ...base, speak: speakMath(base.prompt), answer: { kind: 'choice', choiceId: `c${keyIndex}` }, choices }
}

/** solve() for a numeric data item: the key worked from the picture itself (not from dataOperands' values). */
export function solveNumeric(item: Item, money: ChoiceText): string {
  const g = gridOf(item.visual)
  const ops = item.dataOperands
  if (!g || !ops?.labels) throw new Error(`${item.id}: no picture to read`)
  const read = ops.labels.map(l => { const at = findReading(g, l); if (!at) throw new Error(`no ${l}`); return g.cells[at[0]][at[1]] })
  const key = dataKey(ops.ask, read)
  if (item.answer.kind !== 'choice') return String(key)
  const c = item.choices!.find(x => x.label === textOf(money)(key))
  if (!c) throw new Error(`${item.id}: no choice worth ${key}`)
  return c.id
}

/** solve() for largest/smallest: the row or category whose value is largest or smallest on the picture. */
export function solveNamed(item: Item): string {
  const g = gridOf(item.visual)!
  const ops = item.dataOperands!
  const vals = ops.labels!.map(l => { const [r, c] = findReading(g, l)!; return g.cells[r][c] })
  const target = ops.ask === 'largest' ? Math.max(...vals) : Math.min(...vals)
  const label = ops.labels![vals.indexOf(target)]
  return item.choices!.find(c => c.label === label)!.id
}
