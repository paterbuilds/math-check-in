import type { Rng } from '../../rng'
import { speakMath } from '../../speakMath'
import type { Choice, ErrorType, Item, VisualSpec } from '../../types'
import { formatNumber, lineChoices } from '../distractors'
import { fairTarget, keyScores, minimaxMix } from '../fairChoices'
import type { ChoiceCount } from '../generator'
import { speakLines } from '../wholeOpsCommon'
import type { Made } from '../wholeOpsCommon'

/**
 * Shared by the Data templates (D2–D5) and by classifyData (errors/data.ts): the tagged wrong readings of a table or
 * graph (spec §10), how an item names what it reads (`dataOperands`), and the choice-or-typed item builders.
 *
 * dataOperands vocabulary (owned here and by errors/data.ts):
 * - ask: 'cell' (one value), 'difference' (how many more: the first minus the second), 'total' (the two together),
 *   'largest' or 'smallest' (which row or category; a choice of names);
 * - values: the values the question reads, in that order (for largest/smallest: every value compared);
 * - labels: what each value is, as the picture names it: a bar's category, a table row's label when the table has one
 *   column of numbers, else "row|column".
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
export function gridNeighbours(value: number, step: number, max: number): Misread[] {
  const below = value % step === 0 ? value - step : Math.floor(value / step) * step
  const above = value % step === 0 ? value + step : below + step
  return [below, above].filter(v => v > 0 && v <= max).map(misread)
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

/** A table or bar graph as rows × columns of numbers (a bar graph: one column); step and max for a graph's scale. */
export interface DataGrid { rows: string[]; cols: string[]; cells: number[][]; scale?: { step: number; max: number } }

/** "$1,250" -> 1250, "42" -> 42. */
export const cellValue = (text: string): number => Number(text.replace(/[$,]/g, ''))

export function gridOf(v: VisualSpec | undefined): DataGrid | null {
  if (v?.kind === 'dataTable') return { rows: v.rows.map(r => r[0]), cols: v.columns.slice(1), cells: v.rows.map(r => r.slice(1).map(cellValue)) }
  if (v?.kind === 'barGraph') return { rows: v.categories, cols: [v.valueLabel], cells: v.values.map(x => [x]), scale: { step: v.step, max: v.max } }
  return null
}

/** How dataOperands names cell (r, c): the row alone when there is one column of numbers, else "row|column". */
export const readingLabel = (g: DataGrid, r: number, c: number): string => (g.cols.length === 1 ? g.rows[r] : `${g.rows[r]}|${g.cols[c]}`)

export function findReading(g: DataGrid, label: string): [number, number] | null {
  for (let r = 0; r < g.rows.length; r++) for (let c = 0; c < g.cols.length; c++) if (readingLabel(g, r, c) === label) return [r, c]
  return null
}

/** Every other entry of a row or column, nearest to keyIndex first (a wrong row or column farther off). */
const fartherCells = (values: number[], keyIndex: number): Misread[] =>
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
    const { step, max } = g.scale
    out.push(...gridNeighbours(v, step, max))
    if (step > 1) out.push(gridlineSlip(v, step))
    // A bar between gridlines read one gridline off (35 on a scale of 10: 25 or 45).
    if (v % step !== 0) out.push(...[v - step, v + step].filter(x => x > 0 && x <= max).map(misread))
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
  return new Set(g.scale ? Array.from({ length: g.scale.max / g.scale.step + 1 }, (_, i) => i * g.scale!.step) : g.cells.flat())
}

/**
 * keyScores (the generic rules) plus the printed-value rule and its opposite, for the set [key, ...wrongs]. The opposite
 * (pick a value NOT printed: a bar between gridlines is often the one asked about) cannot be held down for a key between
 * gridlines that must show its gridlines (Review Focus #1: the key is then the only unprinted value but for the other
 * wrongs), so `unprintedFree` leaves it out for those items; they show 4 choices or are typed, and the keys on gridlines
 * balance them across items. The battery checks both rules over every template.
 */
function setScores(key: number, wrongs: number[], printed: Set<number>, unprintedFree: boolean): Map<string, number> {
  const opts = [key, ...wrongs]
  const out = keyScores(opts.map(v => ({ v })))
  const add = (rule: string, set: number[]): void => { const s = set.length ? set : opts; out.set(rule, s.includes(key) ? 1 / s.length : 0) }
  add('printed', opts.filter(v => printed.has(v)))
  if (!unprintedFree) add('not printed', opts.filter(v => !printed.has(v)))
  return out
}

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
 * values, and it shows 4 choices or none (typed).
 */
export function fairDataPick(rng: Rng, key: number, pool: DataWrong[], n: number, g: DataGrid, required: number[] = []): DataWrong[] | null {
  const cands = pool.filter((w, i) => w.value !== key && !pool.slice(0, i).some(o => o.value === w.value)).slice(0, 9)
  const printed = printedOf(g)
  for (let c = n; c >= (required.length ? 4 : 2); c--) {
    const sets = subsets(cands, c - 1).filter(set => !required.length || set.some(w => required.includes(w.value)))
    if (!sets.length) continue
    const scores = sets.map(s => setScores(key, s.map(w => w.value), printed, required.length > 0))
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

/** The key of a numeric ask from the values read. */
export function dataKey(ask: string, values: number[]): number {
  switch (ask) {
    case 'cell': return values[0]
    case 'difference': return values[0] - values[1]
    case 'total': return values[0] + values[1]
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
  if (!g || !ops || !ops.labels || !['cell', 'difference', 'total'].includes(ops.ask)) return []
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
  const out: DataWrong[] = []
  for (const w of raw) {
    if (w.value === key || w.value < 1 || !Number.isInteger(w.value) || out.some(o => o.value === w.value)) continue
    out.push(w)
  }
  return out
}

// ---------- item builders ----------

export type DataBase = Pick<Made, 'skillId' | 'format' | 'prompt' | 'visual'> & { dataOperands: NonNullable<Item['dataOperands']> }

/** Display text for a number in a context: "$1,250" for money, else "1,250". */
export const amountText = (v: number, money: boolean): string => (money ? `$${formatNumber(v)}` : formatNumber(v))

/**
 * A numeric data item: typed `typedShare` of the time, otherwise a choice of the key and its tagged wrongs (dataWrongs)
 * drawn by fairDataPick, so that no generic guessing rule, nor a printed-value rule, finds the key more than chance + 6 points;
 * typed when no set is fair. The read-aloud is the prompt only (spec §4: never a value on the picture).
 */
export function numericDataItem(rng: Rng, base: DataBase, n: ChoiceCount, money: boolean, typedShare: number): Made {
  const key = dataKey(base.dataOperands.ask, base.dataOperands.values)
  const made = { ...base, speak: speakMath(base.prompt) }
  if (rng.next() >= typedShare) {
    const wrongs = dataWrongs(base)
    const g = gridOf(base.visual)!
    // Review Focus #1: a bar read between gridlines always shows a gridline either side among its wrong choices.
    const required = base.dataOperands.ask === 'cell' && g.scale && key % g.scale.step !== 0 ? gridNeighbours(key, g.scale.step, g.scale.max).map(w => w.value) : []
    const picked = fairDataPick(rng, key, wrongs, n, g, required)
    if (picked) {
      const choices: Choice[] = rng.shuffle([
        { id: `v${key}`, label: amountText(key, money) },
        ...picked.map(w => ({ id: `v${w.value}`, label: amountText(w.value, money), error: w.error })),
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
export function solveNumeric(item: Item, money: boolean): string {
  const g = gridOf(item.visual)
  const ops = item.dataOperands
  if (!g || !ops?.labels) throw new Error(`${item.id}: no picture to read`)
  const read = ops.labels.map(l => { const at = findReading(g, l); if (!at) throw new Error(`no ${l}`); return g.cells[at[0]][at[1]] })
  const key = dataKey(ops.ask, read)
  if (item.answer.kind !== 'choice') return String(key)
  const c = item.choices!.find(x => x.label === amountText(key, money))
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

// ---------- spot-the-mistake: two copied readings and one sum or difference ----------

/** A short slip in a written-out sum or difference (worked lines only, never a choice). */
const arithSlip = (x: number): number => x + (x >= 20 ? 10 : 1)

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1)

/**
 * The worked lines of a data spot-the-mistake item: 1. A: a, 2. B: b, 3. a − b = r (or a + b). One line is wrong: a
 * reading copied wrongly (`wrongs`: a neighbouring row, a gridline either side, gridlines counted), or the sum done for a
 * difference (or the other way round), or a slip in the sum. Later lines carry the wrong reading forward, so the first
 * wrong line is the mistake. Every line is a choice (U-1209c). null when the draw must be repeated (a negative line).
 */
export function spotMade(rng: Rng, skillId: string, prompt: string, r: { labels: [string, string]; values: [number, number]; wrongs: [number, number]; ask: 'difference' | 'total'; money: boolean }): Made | null {
  const bad = rng.int(1, 3)
  const a = bad === 1 ? r.wrongs[0] : r.values[0]
  const b = bad === 2 ? r.wrongs[1] : r.values[1]
  let op: '+' | '−' = r.ask === 'difference' ? '−' : '+'
  let result = op === '−' ? a - b : a + b
  if (bad === 3) {
    const swapped = op === '−' ? a + b : a - b
    if (rng.next() < 0.5 && swapped >= 0) { op = op === '−' ? '+' : '−'; result = swapped } else result = arithSlip(result)
  }
  if (result < 0 || (bad === 1 && a === r.values[0]) || (bad === 2 && b === r.values[1])) return null
  const t = (v: number): string => amountText(v, r.money)
  const lines = [`1. ${cap(r.labels[0])}: ${t(a)}`, `2. ${cap(r.labels[1])}: ${t(b)}`, `3. ${t(a)} ${op} ${t(b)} = ${t(result)}`]
  return {
    skillId, format: 'spotMistake', prompt,
    speak: `${speakMath(prompt)} ${speakLines(lines, t => cap(speakMath(t)))}`,
    answer: { kind: 'choice', choiceId: `line${bad}` },
    choices: lineChoices(lines.length, bad),
    visual: { kind: 'worked', lines },
  }
}

/** solve() for spotMade's lines: the first line that is not true, given each label's true reading and the prompt's ask. */
export function spotSolve(item: Item, truth: (label: string) => number): string {
  if (item.visual?.kind !== 'worked') throw new Error('no worked lines')
  const [l1, l2, l3] = item.visual.lines
  const read = (line: string): [string, number] => { const m = /^\d\. (.+): (\$?[\d,]+)$/.exec(line)!; return [m[1], cellValue(m[2])] }
  const [la, a] = read(l1), [lb, b] = read(l2)
  const ta = truth(la.toLowerCase()), tb = truth(lb.toLowerCase())
  if (a !== ta) return 'line1'
  if (b !== tb) return 'line2'
  const m = /^3\. (\$?[\d,]+) ([+−]) (\$?[\d,]+) = (\$?[\d,]+)$/.exec(l3)!
  const difference = /how (many|much) more/.test(item.prompt)
  const ok = cellValue(m[1]) === ta && cellValue(m[3]) === tb && m[2] === (difference ? '−' : '+') && cellValue(m[4]) === (difference ? ta - tb : ta + tb)
  if (!ok) return 'line3'
  throw new Error('no mistake found')
}
