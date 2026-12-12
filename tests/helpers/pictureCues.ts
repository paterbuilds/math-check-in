import type { Item, VisualSpec } from '../../src/domain/types'
import { signedNumber } from './cueBattery'
import type { CueRates } from './cueBattery'

/**
 * Picture cue rules (Stage 5 spec §12, §13.1 item 14): how often a student who never reads the graph picks the key by one
 * rule about the picture. Each rule names a set of choices; the student guesses evenly within it (score 1/size when the
 * key is in it), or among all the choices when the set is empty, and rates are averaged over the items given — exactly as
 * cueBattery.ts does, and held to the same cueBound.
 *
 * Rules (graph rules only when the picture has graph values; the printed rule only when it prints numbers):
 * - tallest: the key is the tallest bar, largest slice, highest point or largest table number;
 * - shortest: the smallest of these;
 * - first category, last category: the first or last category in the picture's order (a bar, slice, x label or table
 *   row; not for a dot plot, whose values have no categories);
 * - printed value: the key is a number printed on the picture (axis labels, cells, side labels, titles).
 * A choice matches a graph rule by its number (read as cueBattery reads plain numbers) or by naming the category.
 * Items whose picture has no values are left out.
 */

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

/** Every number a student can read on the picture, each once, in reading order. */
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
      nums.push(...v.slices.map(s => s.percent))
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
        const n = signedNumber(cell)
        return n === null ? [] : [{ label: r[0], value: n }]
      }))
    case 'barGraph':
      return v.categories.map((label, i) => ({ label, value: v.values[i] }))
    case 'lineGraph':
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
    const graph = graphValues(it.visual)
    const printed = printedNumbers(it.visual)
    if (!graph?.length && !printed.length) continue
    const keyId = (it.answer as { choiceId?: string }).choiceId
    const opts = it.choices.map(c => ({ label: c.label.trim(), v: signedNumber(c.label), key: c.id === keyId }))
    const add = (rule: string, set: typeof opts): void => {
      const s = set.length ? set : opts
      sum[rule] = (sum[rule] ?? 0) + (s.some(o => o.key) ? 1 / s.length : 0)
      count[rule] = (count[rule] ?? 0) + 1
    }
    /** The choices naming one of these graph entries, by number or by category. */
    const matching = (entries: { label: string; value: number }[]): typeof opts =>
      opts.filter(o => entries.some(e => (o.v !== null && o.v === e.value) || (e.label !== '' && o.label === e.label)))
    if (graph?.length) {
      const values = graph.map(e => e.value)
      add('tallest', matching(graph.filter(e => e.value === Math.max(...values))))
      add('shortest', matching(graph.filter(e => e.value === Math.min(...values))))
      // A dot plot's values have no categories (and no order), so it has no first or last.
      if (graph[0].label !== '') {
        add('first category', matching(graph.filter(e => e.label === graph[0].label)))
        add('last category', matching(graph.filter(e => e.label === graph[graph.length - 1].label)))
      }
    }
    if (printed.length) add('printed value', opts.filter(o => o.v !== null && printed.includes(o.v)))
  }
  const out: CueRates = {}
  for (const k of Object.keys(sum)) out[k] = sum[k] / count[k]
  return out
}
