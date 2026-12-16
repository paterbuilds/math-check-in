import { describe, expect, test } from 'vitest'
import { registerAllTemplates } from '../../../src/domain/items'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { createRng } from '../../../src/domain/rng'
import type { Item, VisualSpec } from '../../../src/domain/types'

registerAllTemplates()

/**
 * Task D6 Step 1 (the teacher's-eye sample review of every Data template): one regression per class of problem found by
 * reading real items, each a property over seeds and choice counts.
 */

const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
const template = (skill: string, format: string): ItemTemplate => templatesFor(skill).find(t => t.format === format)!
const all = (skill: string, format: string, seeds = 600): Item[] =>
  [2, 3, 4].flatMap(n => Array.from({ length: seeds }, (_, i) => build(template(skill, format), i + 1, n as 2 | 3 | 4)))
const keyOf = (item: Item): string => (item.answer as { choiceId: string }).choiceId
const lines = (item: Item): string[] => (item.visual?.kind === 'worked' ? item.visual.lines : [])

describe('spot-the-mistake on graphs: a misread line reads a value the student has to work out, never one the prompt prints', () => {
  /** The label a worked line reads ("1. Monday: 60" -> Monday). */
  const lineLabel = (line: string): string => /^\d\. ([^:]+):/.exec(line)![1]
  const cases: [string, RegExp][] = [
    ['read-bar-graph', /([A-Z][a-z]+)'s bar ends (at|halfway)/g],
    ['read-line-graph', /([A-Z][a-z]+) is (at|halfway)/g],
  ]
  for (const [skill, where] of cases) {
    test(`${skill}: every bar or point is "halfway between" gridlines (Ruling D22; before: "ends at 250" copied as 5, then "pick the halfway line" 49%)`, () => {
      for (const item of all(skill, 'spotMistake')) {
        const how = [...item.prompt.matchAll(where)]
        expect(how.length, item.prompt).toBe(2)
        for (const m of how) expect(m[2], item.prompt).toBe('halfway')
        // So the misread line always reads a halfway value, and no line is marked out by how its bar is described.
        const bad = Number(keyOf(item).replace('line', ''))
        if (bad < 3) expect(how.map(m => m[1]), item.prompt).toContain(lineLabel(lines(item)[bad - 1]))
      }
    })
    test(`${skill}: the wrong line is line 1, 2 or 3 about equally often`, () => {
      const its = all(skill, 'spotMistake', 1000)
      for (const k of ['line1', 'line2', 'line3']) {
        const share = its.filter(i => keyOf(i) === k).length / its.length
        expect([k, share > 0.27 && share < 0.4], `${k}: ${share}`).toEqual([k, true])
      }
    })
  }
  test('read-bar-graph: a difference names what is counted (before: "how many more Wednesday had than Thursday")', () => {
    for (const item of all('read-bar-graph', 'spotMistake')) {
      if (!/more/.test(item.prompt)) continue
      expect(item.prompt).toMatch(/how many more (meals|orders|calls|cars) /)
      expect(item.prompt).not.toMatch(/how many more [A-Z]/)
    }
  })
  test('read-line-graph: a cafe spot item never describes fewer than 20 customers (before: "Friday is at 10")', () => {
    let seen = 0
    for (const item of all('read-line-graph', 'spotMistake')) {
      if (!/cafe customers/.test(item.prompt)) continue
      seen++
      for (const m of item.prompt.matchAll(/halfway between (\d+) and/g)) expect(Number(m[1]), item.prompt).toBeGreaterThanOrEqual(20)
    }
    expect(seen).toBeGreaterThan(100)
  })
  test('one word for the hotline across the strand (before: pictures "Help line calls", spot items "hotline")', () => {
    for (const f of ['visual', 'word', 'spotMistake']) {
      for (const item of all('read-bar-graph', f, 300)) {
        expect(item.prompt).not.toMatch(/help line/i)
        expect(JSON.stringify(item.visual ?? {})).not.toMatch(/help line/i)
      }
    }
  })
  test('read-line-graph: the change names what changed (before: "found how much it went up")', () => {
    for (const item of all('read-line-graph', 'spotMistake')) {
      expect(item.prompt).not.toMatch(/\bit went\b/)
      expect(item.prompt).toMatch(/found how much (the bill|sales|the customer count) went (up|down)\./)
    }
  })
})

describe('read-table: every bills table holds bills of one size (before: a $975 rent row offered for a $95 internet bill)', () => {
  test('no Monthly bills table has a Rent row, and every bill is under $200', () => {
    let seen = 0
    for (const item of [...all('read-table', 'visual'), ...all('read-table', 'word')]) {
      const v = item.visual
      if (v?.kind !== 'dataTable' || v.title !== 'Monthly bills') continue
      seen++
      expect(v.rows.map(r => r[0])).not.toContain('Rent')
      for (const r of v.rows) for (const c of r.slice(1)) expect(Number(c.replace(/[$,]/g, '')), `${r[0]} ${c}`).toBeLessThan(200)
    }
    expect(seen).toBeGreaterThan(100)
  })
})

describe('read-line-graph: wording and numbers read as a teacher would have them', () => {
  const its = (): Item[] => [...all('read-line-graph', 'visual'), ...all('read-line-graph', 'word')]
  test('"the biggest rise" is asked plainly (before: "How many customers was the biggest rise", "How many hours was …")', () => {
    for (const item of its()) expect(item.prompt).not.toMatch(/How many (customers|hours) was/)
  })
  test('Dee is not called part time while her hours run past 40 (before: "Dee works part time" with 55 hours)', () => {
    for (const item of its()) expect(item.prompt).not.toMatch(/part time/)
  })
  test('a cafe has at least 20 customers a day (before: 5 customers on a Monday)', () => {
    for (const item of its()) {
      const v = item.visual
      if (v?.kind !== 'lineGraph' || v.title !== 'Customers each day') continue
      for (const s of v.series) for (const x of s.values) expect(x, item.prompt).toBeGreaterThanOrEqual(20)
    }
  })
})

describe('read-pie-chart: budget and paycheck slices fit their names (before: rent 10%, utilities 50%; savings 50%, rent 12.5%)', () => {
  /** The share each budget line can take, in percent. */
  const FITS: Record<string, Record<string, [number, number]>> = {
    'Monthly budget': { Rent: [25, 50], Food: [10, 30], Gas: [5, 15], Utilities: [5, 20], Savings: [5, 20], Clothes: [5, 15] },
    'Where the paycheck goes': { Rent: [25, 50], 'Car payment': [10, 25], Groceries: [10, 30], Bills: [10, 30], Savings: [5, 20], 'Fun money': [5, 15] },
  }
  test('every slice of a budget or paycheck pie is within its range', () => {
    let seen = 0
    for (const item of [...all('read-pie-chart', 'visual'), ...all('read-pie-chart', 'word')]) {
      const v = item.visual as Extract<VisualSpec, { kind: 'pieChart' }>
      const fit = FITS[v.title]
      if (!fit) continue
      seen++
      for (const s of v.slices) {
        const [lo, hi] = fit[s.label]
        expect(s.percent >= lo && s.percent <= hi, `${v.title}: ${s.label} ${s.percent}%`).toBe(true)
      }
    }
    expect(seen).toBeGreaterThan(200)
  })
  test('"which part is the largest" never uses a budget or paycheck (rent would be the answer without reading the pie)', () => {
    for (const item of all('read-pie-chart', 'visual')) {
      if (item.dataOperands?.ask !== 'largest') continue
      expect(Object.keys(FITS)).not.toContain((item.visual as Extract<VisualSpec, { kind: 'pieChart' }>).title)
    }
  })
})

describe('probability: plain US words (before: "the rota", a word the students do not use)', () => {
  test('no prompt or picture says "rota"', () => {
    for (const f of ['visual', 'word', 'symbolic']) {
      for (const item of all('probability', f)) {
        expect(item.prompt).not.toMatch(/\brota\b/i)
        expect(JSON.stringify(item.visual ?? {})).not.toMatch(/\brota\b/i)
      }
    }
  })
})
