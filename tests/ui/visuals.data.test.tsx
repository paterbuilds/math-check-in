// @vitest-environment jsdom
import { render } from '@testing-library/preact'
import { renderDataVisual } from '../../src/ui/student/visuals/data'
import { assertDrawable, percentToFraction } from '../../src/domain/items/data/drawable'
import type { DataVisual } from '../../src/domain/types'
import { percentFraction, printedNumbers } from '../helpers/pictureCues'
import { contrastRatio } from '../../src/ui/blocks/Block'
// @ts-expect-error -- node types are not installed (as the fixture generators); readFileSync is all this file uses
import { readFileSync } from 'node:fs'

type Bar = Extract<DataVisual, { kind: 'barGraph' }>
type Line = Extract<DataVisual, { kind: 'lineGraph' }>
type Pie = Extract<DataVisual, { kind: 'pieChart' }>
type Dots = Extract<DataVisual, { kind: 'dotPlot' }>
type Table = Extract<DataVisual, { kind: 'dataTable' }>

const table: Table = {
  kind: 'dataTable', title: 'Monthly bills',
  columns: ['Bill', 'Jan', 'Feb', 'Mar', 'Apr'],
  rows: [['Rent', '$1,200', '$1,200', '$1,250', '$1,250'], ['Phone', '$45', '$45', '$50', '$50'], ['Gas', '$80', '$95', '$70', '$65'],
    ['Water', '$30', '$32', '$28', '$31'], ['Bus pass', '$60', '$60', '$60', '$60'], ['Internet', '$55', '$55', '$55', '$55']],
}
const bar: Bar = {
  kind: 'barGraph', title: 'Hours worked', valueLabel: 'Hours',
  categories: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], values: [35, 20, 40, 5, 0, 15, 25], max: 40, step: 10,
}
const hbar: Bar = { ...bar, title: 'Store sales', valueLabel: 'Sales in dollars', categories: ['Groceries', 'Hardware', 'Clothing'], values: [350, 200, 50], max: 400, step: 100, horizontal: true }
const line: Line = {
  kind: 'lineGraph', title: 'Gas prices', valueLabel: 'Dollars per gallon',
  categories: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  series: [{ label: 'Store A', values: [3, 3.25, 3.5, 4, 3.75, 3.5, 3, 2.75, 2.5, 3, 3.25, 3.5] },
    { label: 'Store B', values: [2.5, 2.75, 3, 3, 3.25, 3.5, 3.5, 3.25, 3, 2.75, 2.5, 2.5] }],
  min: 2, max: 4, step: 0.5,
}
const weeks: Line = { kind: 'lineGraph', title: 'Cars sold', valueLabel: 'Cars', categories: ['Week 1', 'Week 2', 'Week 3', 'Week 4'], series: [{ label: 'Lot A', values: [4, 6, 5, 8] }], min: 0, max: 10, step: 2 }
const pie: Pie = { kind: 'pieChart', title: 'Monthly budget', slices: [{ label: 'Rent', percent: 40 }, { label: 'Food', percent: 25 }, { label: 'Bus', percent: 5 }, { label: 'Phone', percent: 5 }, { label: 'Savings', percent: 15 }, { label: 'Other', percent: 10 }], total: { value: 2400, unit: '$' } }
const fractionPie: Pie = { kind: 'pieChart', title: 'Time at work', slices: [{ label: 'Register', percent: 50 }, { label: 'Stocking', percent: 25 }, { label: 'Cleaning', percent: 12.5 }, { label: 'Break', percent: 12.5 }], show: 'fraction', total: { value: 8, unit: 'hours' } }
const dots: Dots = { kind: 'dotPlot', label: 'Shifts worked each week', min: 0, max: 7, values: [3, 4, 4, 5, 5, 5, 2, 7] }
const tallDots: Dots = { kind: 'dotPlot', label: 'Days late', min: 0, max: 20, values: Array.from({ length: 20 }, () => 6) }

/** data.css as written (vitest empties CSS imports, even ?raw; jsdom's import.meta.url is not a file URL). */
const dataCss = readFileSync('src/ui/student/visuals/data.css', 'utf8') // vitest runs from the project root

const SAMPLES: [string, DataVisual][] = [
  ['table', table], ['bar graph', bar], ['horizontal bar graph', hbar], ['line graph (two series)', line], ['line graph (weeks)', weeks],
  ['pie chart', pie], ['fraction pie chart', fractionPie], ['dot plot', dots], ['tall dot plot', tallDots],
]

function draw(v: DataVisual) {
  const r = render(renderDataVisual(v))
  return { el: r.container, unmount: r.unmount }
}

/** Every text node on the picture, as drawn (tspans and cells separately). */
function textNodes(root: Element): string[] {
  const out: string[] = []
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { const t = n.textContent!.trim(); if (t) out.push(t) }
  return out
}

/** The numbers a student reads in the drawn text, read the way pictureCues reads display text; "1/4" gives 1, 4 and 0.25. */
function readNumbers(root: Element): number[] {
  return textNodes(root).flatMap(t => {
    const f = /^(\d+)\/(\d+)$/.exec(t)
    if (f) return [Number(f[1]), Number(f[2]), Number(f[1]) / Number(f[2])]
    return [...t.matchAll(/(?:^|(?<=[\s($]))[-−]?\$?\d[\d,]*(?:\.\d+)?/g)].map(m => Number(m[0].replace(/[$,]/g, '').replace('−', '-')))
  })
}

const sorted = (ns: number[]): number[] => [...new Set(ns.map(n => Number(n.toFixed(9))))].sort((a, b) => a - b)
const num = (el: Element, attr: string): number => Number(el.getAttribute(attr))

describe('data pictures (Stage 5 §8.6, Task D1)', () => {
  for (const [name, v] of SAMPLES) {
    describe(name, () => {
      it('is a drawable picture', () => expect(() => assertDrawable(v)).not.toThrow())

      it('is a figure with a generic, digit-free label', () => {
        const { el, unmount } = draw(v)
        const fig = el.querySelector('figure')!
        expect(fig.getAttribute('role')).toBe('img')
        expect(fig.getAttribute('aria-label')).toMatch(/^[A-Z][a-z ]+$/)
        unmount()
      })

      it('prints exactly the numbers pictureCues counts (Ruling F2)', () => {
        const { el, unmount } = draw(v)
        expect(sorted(readNumbers(el))).toEqual(sorted(printedNumbers(v)))
        unmount()
      })

      it('renders all its printed labels', () => {
        const { el, unmount } = draw(v)
        const texts = textNodes(el)
        const labels = v.kind === 'dataTable' ? [v.title ?? '', ...v.columns, ...v.rows.flat()]
          : v.kind === 'barGraph' ? [v.title, v.valueLabel, ...v.categories]
            : v.kind === 'lineGraph' ? [v.title, v.valueLabel, ...v.categories, ...v.series.map(s => s.label)]
              : v.kind === 'pieChart' ? [v.title, ...v.slices.map(s => s.label)]
                : [v.label]
        // A long label may wrap onto two lines; its words are all there, in order.
        const words = texts.join(' ')
        for (const l of labels.filter(Boolean)) expect(words, l).toContain(l)
        expect(words).not.toMatch(/!/)
        unmount()
      })

      it('draws only in currentColor, keeps the height bound and never uses colour alone', () => {
        const { el, unmount } = draw(v)
        for (const e of el.querySelectorAll('[fill], [stroke]')) {
          for (const a of ['fill', 'stroke']) {
            const val = e.getAttribute(a)
            if (val !== null) expect(val, `${e.tagName} ${a}`).toMatch(/^(currentColor|none|url\(#[\w-]+\))$/)
          }
        }
        const svg = el.querySelector('svg')
        if (v.kind === 'dataTable') {
          expect(svg).toBeNull()
          expect(el.querySelector('table')).not.toBeNull()
        } else {
          expect(svg!.classList.contains('data-svg')).toBe(true)
          const [, , w, h] = svg!.getAttribute('viewBox')!.split(' ').map(Number)
          // Drawn at most 36rem (720 px) wide at the normal text size, so at most 432 px tall.
          expect(h / w).toBeLessThanOrEqual(0.6)
        }
        unmount()
      })
    })
  }

  it('bounds every picture at 450 px tall in data.css, at the normal text size and in high contrast', () => {
    const rule = /\.data-svg\s*\{[^}]*\}/.exec(dataCss)?.[0] ?? ''
    expect(rule).toMatch(/max-width:\s*36rem/)
    expect(rule).toMatch(/max-height:\s*(450px|min\([^)]*450px[^)]*\))/)
    // High contrast changes only pattern and gridline strength, never a size.
    for (const hc of dataCss.match(/body\.contrast-high[^{]*\{[^}]*\}/g) ?? []) expect(hc).not.toMatch(/width|height|font-size|padding/)
  })
})

describe('bar graphs', () => {
  it('gives every bar its own pattern fill, defined in the picture', () => {
    for (const v of [bar, hbar]) {
      const { el, unmount } = draw(v)
      const bars = [...el.querySelectorAll('[data-bar]')]
      expect(bars).toHaveLength(v.categories.length)
      const fills = bars.map(b => b.getAttribute('fill')!)
      for (const f of fills) {
        expect(f).toMatch(/^url\(#[\w-]+\)$/)
        const pat = el.querySelector(`pattern#${f.slice(5, -1)}`)
        expect(pat).not.toBeNull()
      }
      expect(new Set(fills).size).toBe(bars.length)
      unmount()
    }
  })

  it('draws a bar between gridlines exactly at its value', () => {
    const { el, unmount } = draw(bar)
    const grid = (value: number): number => num(el.querySelector(`[data-gridline="${value}"]`)!, 'y1')
    const bars = [...el.querySelectorAll('[data-bar]')]
    const top = (i: number): number => num(bars[i], 'y')
    const base = (i: number): number => num(bars[i], 'y') + num(bars[i], 'height')
    // Mon is 35: halfway between the 30 and 40 gridlines.
    expect(top(0)).toBeCloseTo((grid(30) + grid(40)) / 2, 6)
    expect(top(2)).toBeCloseTo(grid(40), 6)
    expect(top(3)).toBeCloseTo((grid(0) + grid(10)) / 2, 6)
    for (let i = 0; i < bars.length; i++) expect(base(i)).toBeCloseTo(grid(0), 6)
    expect(num(bars[4], 'height')).toBe(0)
    unmount()
  })

  it('draws a horizontal bar exactly at its value', () => {
    const { el, unmount } = draw(hbar)
    const grid = (value: number): number => num(el.querySelector(`[data-gridline="${value}"]`)!, 'x1')
    const bars = [...el.querySelectorAll('[data-bar]')]
    expect(num(bars[0], 'x')).toBeCloseTo(grid(0), 6)
    expect(num(bars[0], 'x') + num(bars[0], 'width')).toBeCloseTo((grid(300) + grid(400)) / 2, 6)
    expect(num(bars[2], 'x') + num(bars[2], 'width')).toBeCloseTo((grid(0) + grid(100)) / 2, 6)
    unmount()
  })

  it('labels every gridline from 0 to max by step', () => {
    const { el, unmount } = draw(bar)
    expect([...el.querySelectorAll('[data-tick-label]')].map(t => t.textContent)).toEqual(['0', '10', '20', '30', '40'])
    unmount()
  })
})

describe('line graphs', () => {
  it('draws each series with its own dash and marker, and a legend', () => {
    const { el, unmount } = draw(line)
    const series = [...el.querySelectorAll('[data-series]')]
    expect(series).toHaveLength(2)
    const dashes = series.map(s => s.getAttribute('stroke-dasharray'))
    expect(dashes.every(d => d !== null)).toBe(true)
    expect(new Set(dashes).size).toBe(2)
    const markers = [0, 1].map(i => [...el.querySelectorAll(`[data-point][data-series-index="${i}"]`)])
    expect(markers.map(m => m.length)).toEqual([12, 12])
    expect(markers[0][0].tagName).not.toBe(markers[1][0].tagName)
    expect(el.querySelectorAll('[data-legend]')).toHaveLength(2)
    unmount()
  })

  it('puts a point on a half step exactly between gridlines', () => {
    const { el, unmount } = draw(line)
    const grid = (value: number): number => num(el.querySelector(`[data-gridline="${value}"]`)!, 'y1')
    const pointY = (s: number, i: number): number => {
      const p = el.querySelectorAll(`[data-point][data-series-index="${s}"]`)[i]
      return p.tagName === 'circle' ? num(p, 'cy') : num(p, 'y') + num(p, 'height') / 2
    }
    expect(pointY(0, 1)).toBeCloseTo((grid(3) + grid(3.5)) / 2, 6) // 3.25
    expect(pointY(0, 3)).toBeCloseTo(grid(4), 6)
    expect(pointY(1, 0)).toBeCloseTo(grid(2.5), 6)
    expect(pointY(1, 1)).toBeCloseTo((grid(2.5) + grid(3)) / 2, 6) // 2.75
    expect([...el.querySelectorAll('[data-tick-label]')].map(t => t.textContent)).toEqual(['2', '2.5', '3', '3.5', '4'])
    unmount()
  })
})

describe('pie charts', () => {
  const angle = (x: number, y: number, cx: number, cy: number): number => {
    const a = (Math.atan2(y - cy, x - cx) * 180) / Math.PI + 90 // 0 at the top, clockwise
    return (a + 360) % 360
  }

  it('gives every slice its own pattern and a size true to its percent', () => {
    for (const v of [pie, fractionPie]) {
      const { el, unmount } = draw(v)
      const slices = [...el.querySelectorAll('[data-slice]')]
      expect(slices).toHaveLength(v.slices.length)
      const fills = slices.map(s => s.getAttribute('fill')!)
      for (const f of fills) expect(el.querySelector(`pattern#${f.slice(5, -1)}`)).not.toBeNull()
      expect(new Set(fills).size).toBe(slices.length)
      slices.forEach((s, i) => expect(num(s, 'data-end') - num(s, 'data-start')).toBeCloseTo(v.slices[i].percent * 3.6, 6))
      expect(num(slices[slices.length - 1], 'data-end')).toBeCloseTo(360, 6)
      unmount()
    }
  })

  it('puts each label on or next to its slice', () => {
    for (const v of [pie, fractionPie]) {
      const { el, unmount } = draw(v)
      const svg = el.querySelector('svg')!
      const cx = num(svg, 'data-cx'), cy = num(svg, 'data-cy'), r = num(svg, 'data-r')
      const slices = [...el.querySelectorAll('[data-slice]')]
      const labels = [...el.querySelectorAll('[data-slice-label]')]
      expect(labels).toHaveLength(v.slices.length)
      labels.forEach((l, i) => {
        const x = num(l, 'x'), y = num(l, 'y')
        const start = num(slices[i], 'data-start'), end = num(slices[i], 'data-end')
        const a = angle(x, y, cx, cy)
        const mid = ((start + end) / 2 - 90) * (Math.PI / 180)
        const edge = [cx + r * Math.cos(mid), cy + r * Math.sin(mid)]
        const near = Math.hypot(x - edge[0], y - edge[1]) <= 70
        expect(a >= start - 1e-6 && a <= end + 1e-6 || near, `${v.slices[i].label}`).toBe(true)
        expect(l.textContent).toContain(v.slices[i].label)
      })
      unmount()
    }
  })

  it('shows percents, or simplified fractions on a fraction pie, and the total', () => {
    const p = draw(pie)
    expect(textNodes(p.el)).toEqual(expect.arrayContaining(['40%', '25%', '5%', '15%', '10%', 'Total: $2,400']))
    p.unmount()
    const f = draw(fractionPie)
    const want = fractionPie.slices.map(s => percentFraction(s.percent).join('/'))
    expect(want).toEqual(['1/2', '1/4', '1/8', '1/8'])
    expect([...f.el.querySelectorAll('[data-slice-value]')].map(t => t.textContent)).toEqual(want)
    expect(textNodes(f.el).join(' ')).not.toMatch(/%/)
    expect(textNodes(f.el)).toContain('Total: 8 hours')
    f.unmount()
  })

  it('prints the same fraction percentToFraction gives, which is pictureCues percentFraction', () => {
    for (const p of [50, 25, 75, 20, 40, 60, 80, 10, 30, 70, 90, 12.5, 37.5, 62.5, 87.5, 5, 15, 35, 45, 55, 65, 85, 95]) {
      expect(percentToFraction(p), String(p)).toEqual(percentFraction(p))
    }
  })

  /** A generous box for drawn text (0.6 em a character at 16, as the renderer allows; 15 above the baseline, 5 below). */
  type Box = { x0: number; x1: number; y0: number; y1: number; name: string }
  const textBox = (t: Element, lines: string[], name: string): Box => {
    const x = num(t, 'x'), y = num(t, 'y')
    const w = Math.max(...lines.map(l => l.length)) * 9.6
    const anchor = t.getAttribute('text-anchor')
    const x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x
    return { x0, x1: x0 + w, y0: y - 15, y1: y + 5 + (lines.length - 1) * 18, name }
  }
  const overlap = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
  const crowded: [string, Pie][] = [
    ['four small slices bunched before the total (review case)', { kind: 'pieChart', title: 'Monthly budget', slices: [44, 2, 2, 2, 2, 48].map((percent, i) => ({ label: ['Rent', 'Phone', 'Water', 'Gas', 'Bus', 'Other'][i], percent })), total: { value: 2400, unit: '$' } }],
    ['four small slices at the bottom right', { kind: 'pieChart', title: 'Spending', slices: [40, 3, 3, 3, 3, 48].map((percent, i) => ({ label: ['Rent', 'Phone plan', 'Internet', 'Electric', 'Water', 'Food'][i], percent })), total: { value: 40, unit: 'people' } }],
    ['four small slices at the top', { kind: 'pieChart', title: 'Spending', slices: [2, 2, 2, 2, 92].map((percent, i) => ({ label: ['Phone', 'Water', 'Gas', 'Bus', 'Rent'][i], percent })) }],
    ['long labels', { kind: 'pieChart', title: 'Monthly costs', slices: [{ label: 'Transportation', percent: 12.5 }, { label: 'Phone and online', percent: 12.5 }, { label: 'Rent and utilities', percent: 50 }, { label: 'Food and household', percent: 25 }].map(s => ({ ...s, label: s.label.slice(0, 16) })), total: { value: 1600, unit: '$' } }],
    ['long labels on a fraction pie', { kind: 'pieChart', title: 'Shift time', slices: [{ label: 'Customer service', percent: 37.5 }, { label: 'Stocking shelves', percent: 12.5 }, { label: 'Running register', percent: 25 }, { label: 'Cleaning the van', percent: 12.5 }, { label: 'Unloading trucks', percent: 12.5 }], show: 'fraction' }],
    ['the budget pie', pie], ['the fraction pie', fractionPie],
  ]
  for (const [name, v] of crowded) {
    it(`keeps every label inside the picture, clear of the title, the total and each other: ${name}`, () => {
      expect(() => assertDrawable(v)).not.toThrow()
      const { el, unmount } = draw(v)
      const svg = el.querySelector('svg')!
      const [, , W, H] = svg.getAttribute('viewBox')!.split(' ').map(Number)
      const boxes = [...el.querySelectorAll('[data-slice-label]')].map((t, i) => {
        const value = t.querySelector('[data-slice-value]')!
        const lines = value.hasAttribute('dy') ? [v.slices[i].label, value.textContent!] : [`${v.slices[i].label} ${value.textContent}`]
        return textBox(t, lines, v.slices[i].label)
      })
      const title = textBox(el.querySelector('[data-title]')!, [v.title], 'title')
      const totalEl = el.querySelector('[data-total]')
      const others = totalEl ? [title, textBox(totalEl, [totalEl.textContent!], 'total')] : [title]
      for (const b of boxes) {
        expect(b.x0 >= 0 && b.x1 <= W && b.y0 >= 0 && b.y1 <= H, `${b.name} inside ${JSON.stringify(b)}`).toBe(true)
        for (const o of [...others, ...boxes.filter(c => c !== b)]) expect(overlap(b, o), `${b.name} clear of ${o.name}`).toBe(false)
      }
      unmount()
    })
  }
})

describe('dot plots', () => {
  it('labels every whole number and stacks one dot per value over its number', () => {
    const { el, unmount } = draw(dots)
    const ticks = [...el.querySelectorAll('[data-tick-label]')]
    expect(ticks.map(t => t.textContent)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7'])
    const dotEls = [...el.querySelectorAll('[data-dot]')]
    expect(dotEls).toHaveLength(dots.values.length)
    for (const d of dotEls) {
      const value = num(d, 'data-dot')
      expect(num(d, 'cx')).toBeCloseTo(num(ticks[value], 'x'), 6)
    }
    const fives = dotEls.filter(d => num(d, 'data-dot') === 5).map(d => num(d, 'cy'))
    expect(new Set(fives).size).toBe(3)
    unmount()
  })
})

describe('tables', () => {
  it('is a real table with header cells scoped by column and row', () => {
    const { el, unmount } = draw(table)
    const t = el.querySelector('table')!
    expect(t.querySelector('caption')?.textContent).toBe('Monthly bills')
    expect([...t.querySelectorAll('thead th')].map(th => [th.textContent, th.getAttribute('scope')]))
      .toEqual(table.columns.map(c => [c, 'col']))
    const rows = [...t.querySelectorAll('tbody tr')]
    expect(rows).toHaveLength(6)
    for (const [i, r] of rows.entries()) {
      expect(r.querySelector('th')!.getAttribute('scope')).toBe('row')
      expect([...r.children].map(c => c.textContent)).toEqual(table.rows[i])
    }
    unmount()
  })

  it('leaves the caption out when there is no title', () => {
    const { el, unmount } = draw({ ...table, title: undefined })
    expect(el.querySelector('caption')).toBeNull()
    unmount()
  })
})

describe('assertDrawable (Ruling D1)', () => {
  const bad: [string, DataVisual, RegExp][] = [
    ['a bar off the half step', { ...bar, values: [33, 20, 40, 5, 0, 15, 25] }, /Hours worked/],
    ['a bar above max', { ...bar, values: [45, 20, 40, 5, 0, 15, 25] }, /Hours worked/],
    ['a negative bar', { ...bar, values: [-5, 20, 40, 5, 0, 15, 25] }, /Hours worked/],
    ['bar values and categories of different lengths', { ...bar, values: [35, 20] }, /Hours worked/],
    ['eight bars', { ...bar, categories: [...bar.categories, 'Extra'], values: [...bar.values, 10] }, /Hours worked/],
    ['a bar axis whose max is not on a step', { ...bar, max: 45 }, /Hours worked/],
    ['a line point off the half step', { ...weeks, series: [{ label: 'Lot A', values: [4, 6, 5.5, 8] }] }, /Cars sold/],
    ['a line point below min', { ...line, series: [line.series[0], { label: 'Store B', values: [...line.series[1].values.slice(0, 11), 1.5] }] }, /Gas prices/],
    ['a line point counted from 0, not from min', { ...weeks, min: 1, max: 9, step: 4 }, /Cars sold/],
    ['a series of the wrong length', { ...weeks, series: [{ label: 'Lot A', values: [4, 6, 5] }] }, /Cars sold/],
    ['three series', { ...weeks, series: [weeks.series[0], weeks.series[0], weeks.series[0]] }, /Cars sold/],
    ['thirteen points', { ...weeks, categories: Array.from({ length: 13 }, (_, i) => `W${i}`), series: [{ label: 'Lot A', values: Array(13).fill(4) }] }, /Cars sold/],
    ['a dot plot value that is not whole', { ...dots, values: [3, 4.5] }, /Shifts worked/],
    ['a dot plot value out of range', { ...dots, values: [3, 8] }, /Shifts worked/],
    ['twenty-one dots', { ...dots, values: Array(21).fill(3) }, /Shifts worked/],
    ['pie percents that do not sum to 100', { ...pie, slices: [{ label: 'Rent', percent: 60 }, { label: 'Food', percent: 30 }] }, /Monthly budget/],
    ['a zero slice', { ...pie, slices: [{ label: 'Rent', percent: 100 }, { label: 'Food', percent: 0 }] }, /Monthly budget/],
    ['one slice', { ...pie, slices: [{ label: 'Rent', percent: 100 }] }, /Monthly budget/],
    ['seven slices', { ...pie, slices: [...pie.slices, { label: 'More', percent: 0 }].map((s, i) => ({ ...s, percent: i < 3 ? 20 : 10 })) }, /Monthly budget/],
    ['a fraction pie with a percent that is no simple fraction', { ...fractionPie, slices: [{ label: 'A', percent: 33 }, { label: 'B', percent: 67 }] }, /Time at work/],
    ['a slice label longer than 16 characters', { ...pie, slices: [{ label: 'Rent and utilities', percent: 60 }, { label: 'Food', percent: 40 }] }, /Monthly budget/],
    ['seven table rows', { ...table, rows: [...table.rows, ['Heat', '$1', '$2', '$3', '$4']] }, /Monthly bills/],
    ['six table columns', { ...table, columns: [...table.columns, 'May'], rows: table.rows.map(r => [...r, '$1']) }, /Monthly bills/],
    ['a row narrower than the header', { ...table, rows: [['Rent', '$1,200']] }, /Monthly bills/],
  ]
  for (const [name, v, msg] of bad) it(`rejects ${name}`, () => expect(() => assertDrawable(v)).toThrow(msg))

  it('accepts bars on half steps, both ends of the scale and lines counted from min', () => {
    expect(() => assertDrawable({ ...bar, values: [0, 5, 15, 40, 25, 35, 10] })).not.toThrow()
    expect(() => assertDrawable({ ...weeks, min: 10, max: 20, step: 2, series: [{ label: 'Lot A', values: [10, 11, 13, 20] }] })).not.toThrow()
    expect(() => assertDrawable({ ...dots, values: Array(20).fill(0) })).not.toThrow()
  })
})

describe('gridline contrast (final review item 1)', () => {
  const themeCss = readFileSync('src/ui/theme.css', 'utf8')
  /** A colour variable from the theme block that starts with `selector`. */
  const themeVar = (selector: string, name: string): string => {
    const block = new RegExp(`${selector.replace(/[.]/g, '\\.')}\\s*\\{[^}]*\\}`).exec(themeCss)![0]
    return new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block)![1]
  }
  const rgb = (hex: string): number[] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const hex = (c: number[]): string => `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`
  /** The colour a stroke of `fg` at `alpha` shows over `bg`. */
  const blend = (fg: string, bg: string, alpha: number): string => hex(rgb(fg).map((v, i) => alpha * v + (1 - alpha) * rgb(bg)[i]))

  it('draws every gridline at least 3:1 against the page in normal contrast', () => {
    const text = themeVar(':root', 'text')
    for (const v of [bar, hbar, line]) {
      const { el, unmount } = draw(v)
      const grids = [...el.querySelectorAll('.dv-grid')]
      expect(grids.length).toBeGreaterThan(0)
      for (const g of grids) {
        const alpha = Number(g.getAttribute('stroke-opacity'))
        for (const bg of [themeVar(':root', 'bg'), themeVar(':root', 'surface')]) {
          expect(contrastRatio(blend(text, bg, alpha), bg)).toBeGreaterThanOrEqual(3)
        }
      }
      unmount()
    }
  })

  it('keeps gridlines in high contrast at least as strong as before (0.7, about 8.4:1)', () => {
    const alpha = Number(/body\.contrast-high[^{]*\.dv-grid\s*\{\s*stroke-opacity:\s*([\d.]+)/.exec(dataCss)![1])
    expect(alpha).toBeGreaterThanOrEqual(0.7)
    const bg = themeVar('body.contrast-high', 'bg')
    expect(contrastRatio(blend(themeVar('body.contrast-high', 'text'), bg, alpha), bg)).toBeGreaterThanOrEqual(8.4)
  })
})
