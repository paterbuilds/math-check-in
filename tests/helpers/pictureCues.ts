import type { Item, VisualSpec } from '../../src/domain/types'
import type { CueRates } from './cueBattery'

/**
 * Picture cue rules (Stage 5 spec §12, §13.1 item 14): how often a student who never reads the graph picks the key by one
 * rule about the picture. Each rule names a set of choices; the student guesses evenly within it (score 1/size when the
 * key is in it), or among all the choices when the set is empty, and rates are averaged over the items given — exactly as
 * cueBattery.ts does, and held to the same cueBound.
 *
 * Rules (graph rules only when the picture has graph values; the printed rule only when it prints numbers):
 * - tallest: the key is the tallest bar, largest slice, highest point or largest table number; for a dot plot, the
 *   largest value (not the tallest stack, which is its own rule);
 * - shortest: the smallest of these;
 * - tallestStack (dot plots only): the value with the most dots (ties: every tied value);
 * - first category, last category: the first or last category in the picture's order (a bar, slice, x label or table
 *   row; not for a dot plot, whose values have no categories);
 * - printed value: the key is a number printed on the picture (axis labels, cells, side labels, titles).
 *
 * A choice or table cell is read by readNumber: one number, with an optional sign, "$", "%", "°F"/"°C" or trailing unit
 * words ("25%", "60 sq ft", "−$4.50"), or a fraction "1/4". A choice matches a graph rule by its number or by naming the
 * category; on a fraction pie a fraction choice matches the slice whose percent it equals (1/4 and 25). An item is left
 * out of a rule it cannot be read for (as cueBattery leaves unreadable items out): of the graph rules when no choice is
 * readable and none names a category, of the printed rule when no choice is readable. Items whose picture has no values
 * are left out.
 */

/** "25%", "60 sq ft", "$1,200", "−$4.50", "7.5 in", "−8°F", "1/4" -> a number; null when not one number. */
export function readNumber(label: string): number | null {
  const t = label.trim()
  const frac = /^(\d+)\/(\d+)$/.exec(t)
  if (frac) return Number(frac[1]) / Number(frac[2])
  const m = /^([-−]?)\$?(\d[\d,]*(?:\.\d+)?)\s*(?:%|°[FC]|[A-Za-z][A-Za-z. ]*)?$/.exec(t)
  if (!m) return null
  const n = Number(m[2].replace(/,/g, ''))
  return m[1] ? -n : n
}

/** Every number in a piece of display text ("$1,200" 1200, "Week 2" 2, "2.5 m" 2.5, "−4°F" −4). */
function numbersIn(text: string): number[] {
  return [...text.matchAll(/(?:^|(?<=[\s($]))[-−]?\$?\d[\d,]*(?:\.\d+)?/g)].map(m => Number(m[0].replace(/[$,]/g, '').replace('−', '-')))
}

/** min, min + step, …, max (rounded against floating-point drift). */
function ticks(min: number, max: number, step: number): number[] {
  const out: number[] = []
  for (let i = 0; min + i * step <= max + 1e-9; i++) out.push(Number((min + i * step).toFixed(9)))
  return out
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/** A percent as the simplified fraction a fraction pie shows (25 -> [1, 4], 12.5 -> [1, 8]). */
export function percentFraction(percent: number): [number, number] {
  let num = percent, den = 100
  while (!Number.isInteger(num)) { num = Number((num * 10).toFixed(9)); den *= 10 }
  const g = gcd(num, den)
  return [num / g, den / g]
}

/**
 * Every number a student can read on the picture, each once, in reading order. A fraction pie (show 'fraction') prints
 * each slice as a simplified fraction: its numerator, its denominator and the fraction's value (1/4: 1, 4 and 0.25), never
 * the percent.
 */
export function printedNumbers(v: VisualSpec): number[] {
  const texts: string[] = []
  const nums: number[] = []
  switch (v.kind) {
    case 'dataTable':
      texts.push(v.title ?? '', ...v.columns, ...v.rows.flat())
      break
    case 'barGraph':
      texts.push(v.title, v.valueLabel, ...v.categories)
      nums.push(...ticks(0, v.max, v.step))
      break
    case 'lineGraph':
      texts.push(v.title, v.valueLabel, ...v.categories, ...v.series.map(s => s.label))
      nums.push(...ticks(v.min, v.max, v.step))
      break
    case 'pieChart':
      texts.push(v.title, ...v.slices.map(s => s.label))
      for (const s of v.slices) {
        if (v.show === 'fraction') { const [n, d] = percentFraction(s.percent); nums.push(n, d, n / d) } else nums.push(s.percent)
      }
      if (v.total) nums.push(v.total.value)
      break
    case 'dotPlot':
      texts.push(v.label)
      nums.push(...ticks(v.min, v.max, 1))
      break
    case 'shape2d':
    case 'solid':
      texts.push(...Object.values(v.labels).filter((s): s is string => s !== undefined))
      break
    case 'circle':
      texts.push(v.label)
      break
    default:
      return []
  }
  return [...new Set([...texts.flatMap(numbersIn), ...nums])]
}

/** The values a graph shows, with their category: bars, slices (percent), points (all series), table numbers. */
export function graphValues(v: VisualSpec): { label: string; value: number }[] | null {
  switch (v.kind) {
    case 'dataTable':
      return v.rows.flatMap(r => r.slice(1).flatMap(cell => {
        const n = readNumber(cell)
        return n === null ? [] : [{ label: r[0], value: n }]
      }))
    case 'barGraph':
      if (v.values.length !== v.categories.length) throw new Error(`barGraph "${v.title}": ${v.values.length} values for ${v.categories.length} categories`)
      return v.categories.map((label, i) => ({ label, value: v.values[i] }))
    case 'lineGraph':
      for (const s of v.series) {
        if (s.values.length !== v.categories.length) throw new Error(`lineGraph "${v.title}", series "${s.label}": ${s.values.length} values for ${v.categories.length} categories`)
      }
      return v.series.flatMap(s => v.categories.map((label, i) => ({ label, value: s.values[i] })))
    case 'pieChart':
      return v.slices.map(s => ({ label: s.label, value: s.percent }))
    case 'dotPlot':
      return v.values.map(value => ({ label: '', value }))
    default:
      return null
  }
}

export function pictureCueRates(items: Item[]): CueRates {
  const sum: Record<string, number> = {}, count: Record<string, number> = {}
  for (const it of items) {
    if (!it.choices?.length || !it.visual) continue
    const v = it.visual
    const graph = graphValues(v)
    const printed = printedNumbers(v)
    if (!graph?.length && !printed.length) continue
    const keyId = (it.answer as { choiceId?: string }).choiceId
    const opts = it.choices.map(c => ({ label: c.label.trim(), v: readNumber(c.label), key: c.id === keyId }))
    const add = (rule: string, set: typeof opts): void => {
      const s = set.length ? set : opts
      sum[rule] = (sum[rule] ?? 0) + (s.some(o => o.key) ? 1 / s.length : 0)
      count[rule] = (count[rule] ?? 0) + 1
    }
    const fractionPie = v.kind === 'pieChart' && v.show === 'fraction'
    const sameValue = (n: number, value: number): boolean => n === value || (fractionPie && Math.abs(n * 100 - value) < 1e-9)
    /** The choices naming one of these graph entries, by number or by category. */
    const matching = (entries: { label: string; value: number }[]): typeof opts =>
      opts.filter(o => entries.some(e => (o.v !== null && sameValue(o.v, e.value)) || (e.label !== '' && o.label === e.label)))
    const readable = opts.some(o => o.v !== null)
    if (graph?.length && (readable || opts.some(o => graph.some(e => e.label !== '' && e.label === o.label)))) {
      const values = graph.map(e => e.value)
      add('tallest', matching(graph.filter(e => e.value === Math.max(...values))))
      add('shortest', matching(graph.filter(e => e.value === Math.min(...values))))
      if (v.kind === 'dotPlot') {
        const dots = (x: number): number => values.filter(y => y === x).length
        const most = Math.max(...values.map(dots))
        add('tallestStack', matching(graph.filter(e => dots(e.value) === most)))
      } else {
        add('first category', matching(graph.filter(e => e.label === graph[0].label)))
        add('last category', matching(graph.filter(e => e.label === graph[graph.length - 1].label)))
      }
    }
    if (printed.length && readable) add('printed value', opts.filter(o => o.v !== null && printed.some(p => Math.abs(p - o.v!) < 1e-9)))
  }
  const out: CueRates = {}
  for (const k of Object.keys(sum)) out[k] = sum[k] / count[k]
  return out
}
