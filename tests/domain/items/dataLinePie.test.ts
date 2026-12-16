import { describe, expect, test } from 'vitest'
import { classifyError } from '../../../src/domain/errors/classify'
import { classifyData } from '../../../src/domain/errors/data'
import { registerAllTemplates } from '../../../src/domain/items'
import { biggestChangeSlips, dataKey, gridNeighbours, percentAsAmount, tenfoldSlips } from '../../../src/domain/items/data/dataCommon'
import { TREND_LABELS, trendOf } from '../../../src/domain/items/data/lineGraphs'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { createRng } from '../../../src/domain/rng'
import type { Item, VisualSpec } from '../../../src/domain/types'

registerAllTemplates()

type Line = Extract<VisualSpec, { kind: 'lineGraph' }>
type Pie = Extract<VisualSpec, { kind: 'pieChart' }>

const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
const keyOf = (item: Item): string => (item.answer as { choiceId: string }).choiceId
/** "$1,250" -> 1250; "45%" -> 45; "35" -> 35; null when not one whole number. */
const labelValue = (label: string): number | null => (/^\$?\d[\d,]*%?$/.test(label) ? Number(label.replace(/[$,%]/g, '')) : null)
const keyValue = (item: Item): number =>
  (item.answer.kind === 'number' ? item.answer.value : labelValue(item.choices!.find(c => c.id === keyOf(item))!.label)!)

const items = (skill: string, format: 'visual' | 'word', seeds = 400): Item[] => {
  const t = templatesFor(skill).find(x => x.format === format)!
  return [2, 3, 4].flatMap(n => Array.from({ length: seeds }, (_, i) => build(t, i + 1, n as 2 | 3 | 4)))
}
const lineItems = (): Item[] => [...items('read-line-graph', 'visual'), ...items('read-line-graph', 'word')]
const pieItems = (): Item[] => [...items('read-pie-chart', 'visual'), ...items('read-pie-chart', 'word')]

/** The value of a line point named as dataOperands names it: "May" (one series) or "May|Uptown". */
function pointValue(v: Line, label: string): number {
  const [cat, series] = label.split('|')
  const i = v.categories.indexOf(cat)
  expect(i, label).toBeGreaterThanOrEqual(0)
  const s = series === undefined ? v.series[0] : v.series.find(x => x.label === series)!
  expect(s, label).toBeDefined()
  return s.values[i]
}

describe('tagged builders for line graphs and pie charts', () => {
  test('gridNeighbours on an axis starting above 0 keeps gridlines within min..max', () => {
    expect(gridNeighbours(45, 10, 80, 40)).toEqual([{ value: 40, error: 'misread' }, { value: 50, error: 'misread' }])
    expect(gridNeighbours(40, 10, 80, 40)).toEqual([{ value: 50, error: 'misread' }])
  })
  test('dataKey: a slice amount is percent × total; the biggest rise or drop between neighbouring points', () => {
    expect(dataKey('amount', [30, 2400])).toBe(720)
    expect(dataKey('amount', [12.5, 2400])).toBe(300)
    expect(dataKey('rise', [40, 60, 55, 90, 85])).toBe(35)
    expect(dataKey('drop', [40, 60, 55, 90, 85])).toBe(5)
  })
  test('percentAsAmount: the slice percent read as the amount is misread', () => {
    expect(percentAsAmount(30)).toEqual({ value: 30, error: 'misread' })
  })
  test('tenfoldSlips: an amount ten times too small or too large is placeValue', () => {
    expect(tenfoldSlips(720)).toEqual([{ value: 72, error: 'placeValue' }, { value: 7200, error: 'placeValue' }])
  })
  test('biggestChangeSlips: neighbouring pairs misread, the biggest value concept, the pair added concept', () => {
    // Changes: +20, −5, +35, −5. Biggest rise 35 (55 -> 90): neighbours 5 and 5; biggest value 90; the pair's sum 145.
    const w = biggestChangeSlips([40, 60, 55, 90, 85], 'rise')
    expect(w).toContainEqual({ value: 5, error: 'misread' })
    expect(w).toContainEqual({ value: 90, error: 'concept' })
    expect(w).toContainEqual({ value: 145, error: 'concept' })
    expect(w).toContainEqual({ value: 20, error: 'misread' })
    expect(w.findIndex(x => x.value === 5)).toBeLessThan(w.findIndex(x => x.value === 20))
  })
  test('trendOf: up or down by more than a step, else about the same', () => {
    expect(trendOf([40, 50, 45, 70], 10)).toBe('up')
    expect(trendOf([70, 50, 55, 40], 10)).toBe('down')
    expect(trendOf([50, 55, 45, 55], 10)).toBe('same')
  })
})

describe('read-line-graph items', () => {
  test('every numeric line item reads a line graph; its key is worked from the drawn points', () => {
    let n = 0
    for (const item of lineItems()) {
      const v = item.visual as Line
      expect(v.kind, item.prompt).toBe('lineGraph')
      const ops = item.dataOperands!
      if (ops.ask === 'trend') continue
      const read = ops.ask === 'rise' || ops.ask === 'drop' ? v.series[0].values : ops.labels!.map(l => pointValue(v, l))
      expect(read, item.prompt).toEqual(ops.values)
      const key = ops.ask === 'cell' ? read[0] : ops.ask === 'difference' ? read[0] - read[1] : dataKey(ops.ask, read)
      expect(keyValue(item), item.prompt).toBe(key)
      n++
    }
    expect(n).toBeGreaterThan(1000)
  })
  test('the visual format asks a value, a change, the biggest rise or drop, and the trend; the word format a change or the biggest rise or drop', () => {
    const asks = (its: Item[]): Set<string> => new Set(its.map(i => i.dataOperands!.ask))
    expect([...asks(items('read-line-graph', 'visual'))].sort()).toEqual(['cell', 'difference', 'drop', 'rise', 'trend'])
    expect([...asks(items('read-line-graph', 'word'))].sort()).toEqual(['difference', 'drop', 'rise'])
  })
  test('a change names its direction: "up" or "more" when the later point is higher, "down" or "fewer" when lower', () => {
    for (const item of lineItems().filter(i => i.dataOperands!.ask === 'difference')) {
      const v = item.visual as Line
      const [a, b] = item.dataOperands!.labels!.map(l => v.categories.indexOf(l.split('|')[0]))
      expect(item.dataOperands!.values[0], item.prompt).toBeGreaterThan(item.dataOperands!.values[1])
      // values are larger first: the larger is later for a rise, earlier for a drop.
      if (a > b) expect(item.prompt, item.prompt).toMatch(/ up | more /)
      else expect(item.prompt, item.prompt).toMatch(/ down | fewer | less /)
    }
  })
  test('the biggest rise or drop is one pair of neighbouring points (no tie)', () => {
    for (const item of lineItems().filter(i => ['rise', 'drop'].includes(i.dataOperands!.ask))) {
      const vs = item.dataOperands!.values
      const sign = item.dataOperands!.ask === 'rise' ? 1 : -1
      const changes = vs.slice(1).map((x, i) => sign * (x - vs[i]))
      const best = Math.max(...changes)
      expect(best, item.prompt).toBeGreaterThan(0)
      expect(changes.filter(c => c === best).length, item.prompt).toBe(1)
      expect(item.prompt, item.prompt).toMatch(item.dataOperands!.ask === 'rise' ? /\brise\b/ : /\bdrop\b/)
    }
  })
  test('a shown neighbouring pair is misread and the biggest value is concept', () => {
    let pairs = 0, biggest = 0
    for (const item of lineItems().filter(i => i.choices && ['rise', 'drop'].includes(i.dataOperands!.ask))) {
      const vs = item.dataOperands!.values
      const top = Math.max(...vs)
      for (const c of item.choices!) {
        if (c.error && labelValue(c.label) === top) { expect(c.error, item.prompt).toBe('concept'); biggest++ }
        else if (c.error === 'misread') pairs++
      }
    }
    expect(pairs).toBeGreaterThan(50)
    expect(biggest).toBeGreaterThan(10)
  })
  test('trend items: choices are trend words, the key is the drawn trend, each trend 25–42% of the time', () => {
    const trends = items('read-line-graph', 'visual', 1500).filter(i => i.dataOperands!.ask === 'trend')
    expect(trends.length).toBeGreaterThan(300)
    const labels = Object.values(TREND_LABELS)
    const seen: Record<string, number> = {}
    for (const item of trends) {
      const v = item.visual as Line
      expect(v.series.length, item.prompt).toBe(1)
      expect(item.choices, item.prompt).toBeDefined()
      for (const c of item.choices!) expect(labels, item.prompt).toContain(c.label)
      const want = TREND_LABELS[trendOf(v.series[0].values, v.step)]
      expect(item.choices!.find(c => c.id === keyOf(item))!.label, item.prompt).toBe(want)
      for (const c of item.choices!) if (c.id !== keyOf(item)) expect(c.error, item.prompt).toBe('misread')
      seen[want] = (seen[want] ?? 0) + 1
      // The question runs from the first point to the last.
      expect(item.prompt).toContain(`from ${v.categories[0]} to ${v.categories[v.categories.length - 1]}`)
    }
    for (const l of labels) expect([l, (seen[l] ?? 0) / trends.length >= 0.25 && (seen[l] ?? 0) / trends.length <= 0.42]).toEqual([l, true])
  })
  test('trend items show 2 choices at n = 2 and all 3 at n = 3 or 4', () => {
    const t = templatesFor('read-line-graph').find(x => x.format === 'visual')!
    for (const n of [2, 3, 4] as const) {
      for (let seed = 1; seed <= 600; seed++) {
        const item = build(t, seed, n)
        if (item.dataOperands!.ask !== 'trend') continue
        expect([n, item.choices!.length]).toEqual([n, n === 2 ? 2 : 3])
      }
    }
  })
  test('an up or down trend moves at least 3 steps first to last; about the same stays within one step of the first point', () => {
    for (const item of items('read-line-graph', 'visual', 800).filter(i => i.dataOperands!.ask === 'trend')) {
      const v = item.visual as Line
      const vs = v.series[0].values
      const t = trendOf(vs, v.step)
      if (t === 'same') for (const x of vs) expect(Math.abs(x - vs[0]), item.prompt).toBeLessThanOrEqual(v.step)
      else expect(Math.abs(vs[vs.length - 1] - vs[0]), item.prompt).toBeGreaterThanOrEqual(3 * v.step)
    }
  })
  test('points between gridlines: at least 30% of value and change items read one; two-line graphs appear', () => {
    const its = lineItems().filter(i => ['cell', 'difference'].includes(i.dataOperands!.ask))
    const half = its.filter(i => { const v = i.visual as Line; return i.dataOperands!.values.some(x => (x - v.min) % v.step !== 0) })
    expect(half.length / its.length).toBeGreaterThanOrEqual(0.3)
    expect(its.some(i => (i.visual as Line).series.length === 2)).toBe(true)
    expect(lineItems().some(i => (i.visual as Line).min > 0)).toBe(true)
  }, 30_000)
  test('a value read between gridlines shows a gridline either side as a misread choice', () => {
    let n = 0
    for (const item of lineItems()) {
      if (!item.choices || item.dataOperands!.ask !== 'cell') continue
      const v = item.visual as Line
      const key = item.dataOperands!.values[0]
      if ((key - v.min) % v.step === 0) continue
      const below = key - ((key - v.min) % v.step), above = below + v.step
      const near = item.choices.filter(c => [below, above].includes(labelValue(c.label)!))
      expect(near.length, item.prompt).toBeGreaterThan(0)
      for (const c of near) expect(c.error, item.prompt).toBe('misread')
      n++
    }
    expect(n).toBeGreaterThan(10)
  })
})

describe('read-pie-chart items', () => {
  test('pie amounts are whole: percent × total ÷ 100, from the drawn slice and total', () => {
    let n = 0
    for (const item of pieItems().filter(i => i.dataOperands!.ask === 'amount')) {
      const v = item.visual as Pie
      expect(v.kind).toBe('pieChart')
      expect(v.total, item.prompt).toBeDefined()
      const slice = v.slices.find(s => s.label === item.dataOperands!.labels![0])!
      const amount = (slice.percent * v.total!.value) / 100
      expect(Number.isInteger(amount), item.prompt).toBe(true)
      expect(item.dataOperands!.values, item.prompt).toEqual([slice.percent, v.total!.value])
      expect(keyValue(item), item.prompt).toBe(amount)
      n++
    }
    expect(n).toBeGreaterThan(1000)
  })
  test('the visual format asks the largest share and an amount; the word format an amount and two shares together', () => {
    const asks = (its: Item[]): string[] => [...new Set(its.map(i => i.dataOperands!.ask))].sort()
    expect(asks(items('read-pie-chart', 'visual'))).toEqual(['amount', 'largest'])
    expect(asks(items('read-pie-chart', 'word'))).toEqual(['amount', 'total'])
  })
  test('the slice percent read as the amount is a misread choice when shown (percent pies; fairness allows it in few sets)', () => {
    let n = 0
    // Task D6: budget and paycheck slices now fit their names, which leaves fewer fair sets holding this slip: more seeds.
    for (const item of [...items('read-pie-chart', 'visual', 1200), ...items('read-pie-chart', 'word', 1200)].filter(i => i.choices && i.dataOperands!.ask === 'amount')) {
      const p = item.dataOperands!.values[0]
      const c = item.choices!.find(x => labelValue(x.label) === p)
      if (!c) continue
      expect(c.error, item.prompt).toBe('misread')
      n++
    }
    expect(n).toBeGreaterThan(15)
  })
  test('"largest share" items: choices are slice labels, the key the one largest slice', () => {
    let n = 0
    for (const item of pieItems().filter(i => i.dataOperands!.ask === 'largest')) {
      const v = item.visual as Pie
      const top = Math.max(...v.slices.map(s => s.percent))
      expect(v.slices.filter(s => s.percent === top).length, item.prompt).toBe(1)
      const names = v.slices.map(s => s.label)
      for (const c of item.choices!) expect(names, item.prompt).toContain(c.label)
      expect(item.choices!.find(c => c.id === keyOf(item))!.label).toBe(v.slices.find(s => s.percent === top)!.label)
      n++
    }
    expect(n).toBeGreaterThan(200)
  })
  test('the largest slice is not always drawn first; fraction pies appear; totals carry "$" or a unit word', () => {
    const its = pieItems()
    const first = its.filter(i => { const s = (i.visual as Pie).slices; return s[0].percent === Math.max(...s.map(x => x.percent)) }).length
    expect(first / its.length).toBeLessThan(0.5)
    expect(its.some(i => (i.visual as Pie).show === 'fraction')).toBe(true)
    for (const i of its) {
      const t = (i.visual as Pie).total!
      expect(t.unit === '$' || /^[a-z]+$/.test(t.unit), t.unit).toBe(true)
    }
  })
  test('two shares together: the key is the two percents added', () => {
    for (const item of pieItems().filter(i => i.dataOperands!.ask === 'total')) {
      const v = item.visual as Pie
      expect(v.show ?? 'percent').toBe('percent')
      const [a, b] = item.dataOperands!.labels!.map(l => v.slices.find(s => s.label === l)!.percent)
      expect(keyValue(item), item.prompt).toBe(a + b)
      if (item.choices) for (const c of item.choices) expect(c.label, item.prompt).toMatch(/%$/)
    }
  })
})

describe('classifyData on line and pie items (spec §10)', () => {
  const line: VisualSpec = { kind: 'lineGraph', title: 'Electric bill', valueLabel: 'Dollars', categories: ['March', 'April', 'May', 'June'], series: [{ label: 'Bill', values: [60, 75, 70, 90] }], min: 40, max: 100, step: 10 }
  const pie: VisualSpec = { kind: 'pieChart', title: 'Monthly budget', slices: [{ label: 'Rent', percent: 30 }, { label: 'Food', percent: 20 }, { label: 'Gas', percent: 50 }], total: { value: 2400, unit: '$' } }
  const it = (visual: VisualSpec, ask: string, values: number[], labels: string[], key: number): Item => ({
    id: 'x', seed: 1, templateId: 'x', skillId: 'read-line-graph', format: 'visual', prompt: '', speak: '',
    answer: { kind: 'number', value: key }, visual, dataOperands: { ask, values, labels },
  })
  test('a change between two points: the points added is concept; a wrong point is misread', () => {
    const up = it(line, 'difference', [90, 60], ['June', 'March'], 30)
    expect(classifyData(up, '150')).toBe('concept')
    expect(classifyData(up, '15')).toBe('misread') // April (75) for March
    expect(classifyData(up, '20')).toBe('misread') // May (70) for March
    expect(classifyError(up, '20')).toBe('misread')
    expect(classifyData(up, '30')).toBeNull()
  })
  test('a point between gridlines read at a gridline is misread', () => {
    expect(classifyData(it(line, 'cell', [75], ['April'], 75), '70')).toBe('misread')
    expect(classifyData(it(line, 'cell', [75], ['April'], 75), '80')).toBe('misread')
  })
  test('biggest rise: a neighbouring pair is misread; the biggest value is concept', () => {
    const rise = it(line, 'rise', [60, 75, 70, 90], ['March', 'April', 'May', 'June'], 20)
    expect(classifyData(rise, '5')).toBe('misread')
    expect(classifyData(rise, '90')).toBe('concept')
    expect(classifyData(rise, '20')).toBeNull()
  })
  test('a pie amount: the percent read as the amount, or another slice\'s amount, is misread', () => {
    const amt = { ...it(pie, 'amount', [30, 2400], ['Rent'], 720), skillId: 'read-pie-chart' }
    expect(classifyData(amt, '30')).toBe('misread')
    expect(classifyData(amt, '480')).toBe('misread')
    expect(classifyData(amt, '1,200')).toBe('misread')
    expect(classifyData(amt, '72')).toBe('placeValue')
    // Ten times too large is more than the $2,400 pie: not offered, not recognised (Ruling D13).
    expect(classifyData(amt, '7,200')).toBeNull()
    const small: VisualSpec = { kind: 'pieChart', title: 'Monthly budget', slices: [{ label: 'Phone', percent: 5 }, { label: 'Rent', percent: 55 }, { label: 'Food', percent: 40 }], total: { value: 2000, unit: '$' } }
    const phone = { ...it(small, 'amount', [5, 2000], ['Phone'], 100), skillId: 'read-pie-chart' }
    expect(classifyData(phone, '1,000')).toBe('placeValue')
    expect(classifyData(phone, '10')).toBe('placeValue')
    expect(classifyData(amt, '720')).toBeNull()
  })
  test('every tagged numeric distractor on a line or pie item, typed, classifies to its own tag', () => {
    let checked = 0
    for (const item of [...lineItems(), ...pieItems()]) {
      if (!item.choices) continue
      const key = labelValue(item.choices.find(c => c.id === keyOf(item))!.label)
      if (key === null) continue
      const typed: Item = { ...item, answer: { kind: 'number', value: key }, choices: undefined }
      for (const c of item.choices) {
        if (!c.error) continue
        expect([item.templateId, item.seed, c.label, classifyError(typed, c.label.replace(/[$,%]/g, ''))]).toEqual([item.templateId, item.seed, c.label, c.error])
        checked++
      }
    }
    expect(checked).toBeGreaterThan(1000)
  }, 30_000)
})

describe('pie choices and spot-the-mistake pies are possible pies', () => {
  test('no pie-amount choice is more than the whole pie (Ruling D13)', () => {
    let n = 0
    for (const item of pieItems().filter(i => i.choices && i.dataOperands!.ask === 'amount')) {
      const total = (item.visual as Pie).total!.value
      for (const c of item.choices!) expect(labelValue(c.label)!, `${item.prompt} ${c.label}`).toBeLessThanOrEqual(total)
      expect(item.choices!.length, item.prompt).toBeLessThanOrEqual(3)
      n++
    }
    expect(n).toBeGreaterThan(150)
  })
  test('spot-the-mistake: the two stated percents differ and add to at most 90%', () => {
    const t = templatesFor('read-pie-chart').find(x => x.format === 'spotMistake')!
    for (let seed = 1; seed <= 2000; seed++) {
      const item = build(t, seed, 4)
      const m = /shows (\d+)% for [a-z]+ and (\d+)% for [a-z]+\./.exec(item.prompt)
      expect(m, item.prompt).not.toBeNull()
      const [p, q] = [Number(m![1]), Number(m![2])]
      expect(p, item.prompt).not.toBe(q)
      expect(p + q, item.prompt).toBeLessThanOrEqual(90)
    }
  })
})
