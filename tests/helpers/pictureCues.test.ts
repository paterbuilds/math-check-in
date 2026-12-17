import type { Item, VisualSpec } from '../../src/domain/types'
import { cueBound } from './cueBattery'
import { graphValues, pictureCueRates, printedNumbers } from './pictureCues'

const bar: VisualSpec = { kind: 'barGraph', title: 'Hours worked', valueLabel: 'Hours', categories: ['Mon', 'Tue', 'Wed'], values: [15, 25, 10], max: 30, step: 10 }

describe('printedNumbers and graphValues (F3)', () => {
  const cases: [VisualSpec, number[], { label: string; value: number }[] | null][] = [
    [{ kind: 'dataTable', title: 'Bills in 2025', columns: ['Bill', 'Jan', 'Feb'], rows: [['Rent', '$1,200', '$1,200'], ['Phone', '$45.50', '—']] },
      [2025, 1200, 45.5],
      [{ label: 'Rent', value: 1200 }, { label: 'Rent', value: 1200 }, { label: 'Phone', value: 45.5 }]],
    [bar, [0, 10, 20, 30], [{ label: 'Mon', value: 15 }, { label: 'Tue', value: 25 }, { label: 'Wed', value: 10 }]],
    [{ kind: 'lineGraph', title: 'Sales', valueLabel: 'Cars', categories: ['Week 1', 'Week 2'], series: [{ label: 'Lot A', values: [4, 6] }, { label: 'Lot B', values: [5, 3] }], min: 2, max: 8, step: 2 },
      [1, 2, 4, 6, 8],
      [{ label: 'Week 1', value: 4 }, { label: 'Week 2', value: 6 }, { label: 'Week 1', value: 5 }, { label: 'Week 2', value: 3 }]],
    [{ kind: 'pieChart', title: 'Budget', slices: [{ label: 'Food', percent: 25 }, { label: 'Rent', percent: 75 }], total: { value: 2000, unit: 'dollars' } },
      [25, 75, 2000],
      [{ label: 'Food', value: 25 }, { label: 'Rent', value: 75 }]],
    [{ kind: 'dotPlot', label: 'Shifts per week', min: 0, max: 3, values: [1, 1, 3] }, [0, 1, 2, 3], [{ label: '', value: 1 }, { label: '', value: 1 }, { label: '', value: 3 }]],
    [{ kind: 'shape2d', shape: 'rectangle', labels: { width: '12 ft', height: '?' } }, [12], null],
    [{ kind: 'shape2d', shape: 'lShape', labels: { a: '8 m', b: '2.5 m', c: '?' }, notToScale: true }, [8, 2.5], null],
    [{ kind: 'circle', show: 'radius', label: '7 in', part: 'half' }, [7], null],
    [{ kind: 'solid', solid: 'box', labels: { length: '10 cm', width: '4 cm', height: '3 cm' } }, [10, 4, 3], null],
    [{ kind: 'unitGrid', cols: 4, rows: 3, layers: 2 }, [], null],
    [{ kind: 'clock', hours: 3, minutes: 15 }, [], null],
  ]
  for (const [v, printed, graph] of cases) {
    it(`reads a ${v.kind}`, () => {
      expect(printedNumbers(v)).toEqual(printed)
      expect(graphValues(v)).toEqual(graph)
    })
  }
})

const item = (labels: string[], key: number, visual: VisualSpec = bar): Item => ({
  id: 'x', skillId: 'read-bar-graph', format: 'visual', prompt: 'How many hours?', visual,
  choices: labels.map((label, i) => ({ id: `c${i}`, label })),
  answer: { kind: 'choice', choiceId: `c${key}` },
  seed: 1, templateId: 't',
} as Item)

describe('pictureCueRates (F3)', () => {
  it('scores "key is the tallest" at 100% when the key is always the tallest bar', () => {
    const rates = pictureCueRates([item(['25', '15', '10'], 0), item(['10', '25', '15'], 1)])
    expect(rates['tallest']).toBe(1)
    expect(rates['tallest']).toBeGreaterThan(cueBound(3))
  })

  it('scores each rule at 1/n on a balanced set', () => {
    // The key is each bar in turn; every choice is a bar value, the first is Mon (15), the last is Wed (10).
    const items = [0, 1, 2].map(k => item(['15', '25', '10'], k))
    const rates = pictureCueRates(items)
    for (const rule of ['tallest', 'shortest', 'first category', 'last category']) expect(rates[rule], rule).toBeCloseTo(1 / 3)
    // Of the choices only 10 is printed (a gridline label), so the printed rule picks it and finds the key once in three.
    expect(rates['printed value']).toBeCloseTo(1 / 3)
  })

  it('matches a choice by category name as well as by value', () => {
    const rates = pictureCueRates([item(['Mon', 'Tue', 'Wed'], 1)])
    expect(rates['tallest']).toBe(1)
    expect(rates['first category']).toBe(0)
  })

  it('gives a dot plot no first or last category', () => {
    const rates = pictureCueRates([item(['3', '1', '2'], 0, { kind: 'dotPlot', label: 'Shifts', min: 0, max: 5, values: [1, 1, 3] })])
    expect(Object.keys(rates).sort()).toEqual(['printed value', 'shortest', 'tallest', 'tallestStack'])
    expect(rates['tallest']).toBe(1)
  })

  it('reads printed side labels on a geometry picture, and skips items without values', () => {
    const shape: VisualSpec = { kind: 'shape2d', shape: 'rectangle', labels: { width: '12 ft', height: '5 ft' } }
    const rates = pictureCueRates([item(['12', '60', '34'], 0, shape), item(['3', '4'], 0, { kind: 'unitGrid', cols: 3, rows: 4 })])
    expect(rates).toEqual({ 'printed value': 1 })
  })
})

describe('pictureCues fix round 1: unit labels, fraction pies, dot-plot stacks', () => {
  const pie: VisualSpec = { kind: 'pieChart', title: 'Budget', slices: [{ label: 'Food', percent: 25 }, { label: 'Rent', percent: 50 }, { label: 'Other', percent: 25 }] }

  it('reads "%" choices: key = largest slice scores 1', () => {
    const rates = pictureCueRates([item(['25%', '50%', '75%'], 1, pie), item(['50%', '30%', '20%'], 0, pie)])
    expect(rates['tallest']).toBe(1)
  })

  it('reads "ft" choices against printed side labels', () => {
    const shape: VisualSpec = { kind: 'shape2d', shape: 'rectangle', labels: { width: '12 ft', height: '5 ft' } }
    expect(pictureCueRates([item(['12 ft', '60 sq ft', '34 ft'], 0, shape)])).toEqual({ 'printed value': 1 })
  })

  it('reads table cells with units', () => {
    const table: VisualSpec = { kind: 'dataTable', columns: ['Job', 'Raise', 'Break'], rows: [['Cook', '25%', '45 min'], ['Driver', '10%', 'none']] }
    expect(graphValues(table)).toEqual([{ label: 'Cook', value: 25 }, { label: 'Cook', value: 45 }, { label: 'Driver', value: 10 }])
  })

  it('leaves out items whose choices cannot be read and name no category', () => {
    expect(pictureCueRates([item(['A lot more', 'A little more'], 0)])).toEqual({})
  })

  it('prints a fraction pie as fractions and matches fraction choices to slices', () => {
    const fpie: VisualSpec = { ...pie, show: 'fraction' } as VisualSpec
    expect(printedNumbers(fpie)).toEqual([1, 4, 0.25, 2, 0.5])
    expect(printedNumbers({ ...fpie, slices: [{ label: 'A', percent: 12.5 }, { label: 'B', percent: 87.5 }] } as VisualSpec)).toEqual([1, 8, 0.125, 7, 0.875])
    const rates = pictureCueRates([item(['1/4', '1/2', '3/4'], 1, fpie)])
    expect(rates['tallest']).toBe(1)
    expect(rates['printed value']).toBe(0.5)
  })

  it('throws when bar or line values and categories differ in length', () => {
    expect(() => graphValues({ ...bar, values: [1, 2] } as VisualSpec)).toThrow(/2 values for 3 categories/)
    expect(() => graphValues({ kind: 'lineGraph', title: 'Sales', valueLabel: 'Cars', categories: ['A', 'B'], series: [{ label: 'Lot A', values: [1] }], min: 0, max: 4, step: 1 })).toThrow(/Lot A/)
  })

  it('scores the tallest stack of a dot plot, ties included', () => {
    const plot: VisualSpec = { kind: 'dotPlot', label: 'Shifts', min: 0, max: 5, values: [1, 1, 3, 4, 4, 2] }
    const rates = pictureCueRates([item(['1', '2', '3'], 0, plot), item(['4', '2', '3'], 0, plot)])
    expect(rates['tallestStack']).toBe(1)
    // Largest value (4) is "tallest", not the tallest stack.
    expect(rates['tallest']).toBeCloseTo((1 / 3 + 1) / 2)
  })
})
