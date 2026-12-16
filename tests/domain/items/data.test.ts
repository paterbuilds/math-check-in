import { describe, expect, test } from 'vitest'
import { isCorrect } from '../../../src/domain/answers'
import { classifyError } from '../../../src/domain/errors/classify'
import { classifyData } from '../../../src/domain/errors/data'
import { registerAllTemplates } from '../../../src/domain/items'
import { differenceSlips, gridlineSlip, totalSlips, wrongCell } from '../../../src/domain/items/data/dataCommon'
import { assertDrawable } from '../../../src/domain/items/data/drawable'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { toWords } from '../../../src/domain/items/numberSense'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { DATA_ENTRIES } from '../../../src/domain/skillmap/data'
import { speakMath } from '../../../src/domain/speakMath'
import type { DataVisual, Item, VisualSpec } from '../../../src/domain/types'
import { printedNumbers } from '../../helpers/pictureCues'
import { expectSpeakClean } from '../../helpers/speakClean'

registerAllTemplates()

/** The Data skills with templates so far (D2: tables and bar graphs; D3: line graphs and pie charts). */
const D_SKILLS = ['read-table', 'read-bar-graph', 'read-line-graph', 'read-pie-chart']
const templates: ItemTemplate[] = D_SKILLS.flatMap(id => templatesFor(id))
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)

const DATA_KINDS = ['dataTable', 'barGraph', 'lineGraph', 'pieChart', 'dotPlot']
const isData = (v: VisualSpec | undefined): v is DataVisual => v !== undefined && DATA_KINDS.includes(v.kind)
/** "$1,250" -> 1250; "35" -> 35; null when not one whole number. */
const labelValue = (label: string): number | null => (/^\$?\d[\d,]*$/.test(label) ? Number(label.replace(/[$,]/g, '')) : null)
const keyOf = (item: Item): string => (item.answer as { choiceId: string }).choiceId
const numbersIn = (text: string): number[] => (text.match(/\d[\d,]*/g) ?? []).map(s => Number(s.replace(/,/g, '')))

describe('Data skills read-table, read-bar-graph, read-line-graph and read-pie-chart (spec §7.1)', () => {
  test('ids, names, prerequisites, formats, no calculator, no formula sheet', () => {
    const table: [string, string, string[]][] = [
      ['read-table', 'Read a table', ['compare-order', 'add-multidigit']],
      ['read-bar-graph', 'Read a bar graph', ['read-table', 'number-line']],
      ['read-line-graph', 'Read a line graph', ['read-bar-graph', 'sub-multidigit']],
      ['read-pie-chart', 'Read a pie chart', ['read-table', 'pct-of-number']],
    ]
    for (const [id, name, prereqs] of table) {
      const s = SKILLS.find(x => x.id === id)!
      expect(s, id).toBeDefined()
      expect(s.strand, id).toBe('data')
      expect(s.name, id).toBe(name)
      expect(s.prereqs, id).toEqual(prereqs)
      expect(s.formats, id).toEqual(['visual', 'word', 'spotMistake'])
      expect(s.calculator, id).toBe(false)
      expect(s.formulaSheet, id).toBeUndefined()
      for (const p of prereqs) expect(SKILLS.some(x => x.id === p), p).toBe(true)
    }
  })
  test('DATA_ENTRIES is read-bar-graph and median (median joined in D4)', () => {
    expect(DATA_ENTRIES).toEqual(['read-bar-graph', 'median'])
  })
  test('every format of each skill has a template', () => {
    for (const id of D_SKILLS) {
      const s = SKILLS.find(x => x.id === id)!
      for (const f of s.formats) expect([id, f, templatesFor(id).some(t => t.format === f)]).toEqual([id, f, true])
    }
  })
})

describe('tagged builders (dataCommon)', () => {
  test('wrongCell: the neighbouring values, misread, never the key value', () => {
    expect(wrongCell([30, 35, 60], 1)).toEqual([{ value: 30, error: 'misread' }, { value: 60, error: 'misread' }])
    expect(wrongCell([30, 35, 60], 0)).toEqual([{ value: 35, error: 'misread' }])
    expect(wrongCell([35, 35, 60], 0)).toEqual([])
  })
  test('gridlineSlip: gridlines counted as units', () => {
    expect(gridlineSlip(60, 10)).toEqual({ value: 6, error: 'misread' })
    expect(gridlineSlip(250, 50)).toEqual({ value: 5, error: 'misread' })
  })
  test('differenceSlips: the sum (concept) and a wrong pair (misread)', () => {
    expect(differenceSlips(60, 35, [], [30, 40])).toEqual([
      { value: 95, error: 'concept' }, { value: 30, error: 'misread' }, { value: 20, error: 'misread' },
    ])
    expect(differenceSlips(60, 35, [50])).toEqual([{ value: 95, error: 'concept' }, { value: 15, error: 'misread' }])
  })
  test('totalSlips: the difference (concept) and a wrong pair (misread)', () => {
    expect(totalSlips(60, 35, [], [30])).toEqual([{ value: 25, error: 'concept' }, { value: 90, error: 'misread' }])
  })
})

describe('answer keys (every template × choice count 2–4 × 500 seeds)', () => {
  test.each(templates.map(t => [t.id, t] as const))('%s', (_id, t) => {
    for (const n of [2, 3, 4] as const) {
      for (let seed = 1; seed <= 500; seed++) {
        const item = build(t, seed, n)
        const where = `${t.id} n=${n} seed=${seed}: ${item.prompt}`
        expect(item.skillId, where).toBe(t.skillId)
        expect(item.format, where).toBe(t.format)
        expect(isCorrect(item, t.solve(item)), where).toBe(true)
        // Wording: ≤ 40 words, no "!", sentence case, read-aloud is words only.
        expect(item.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
        expect(item.prompt, where).not.toMatch(/!/)
        expect(item.prompt, where).toMatch(/^[A-Z]/)
        expect(item.prompt, where).not.toMatch(/\b(test|score|grade|candy|toy|game)s?\b/i)
        expectSpeakClean(item.speak)
        expect(item.speak, where).not.toMatch(/[0-9+−×÷=$%|√]/)
        expect(item.speak, where).toMatch(/^[A-Z]/)
        if (item.answer.kind !== 'choice') expect(item.answer.kind, where).toBe('number')
        if (item.format === 'spotMistake') {
          // U-1209c: every worked line is a choice, whatever n.
          expect(item.visual?.kind, where).toBe('worked')
          const lines = (item.visual as { lines: string[] }).lines
          expect(item.choices!.map(c => c.id), where).toEqual(lines.map((_, i) => `line${i + 1}`))
          expect(new Set(lines).size, where).toBe(lines.length)
          continue
        }
        expect(isData(item.visual), where).toBe(true)
        expect(() => assertDrawable(item.visual as DataVisual), where).not.toThrow()
        expect(item.dataOperands, where).toBeDefined()
        if (item.choices) {
          expect(item.choices.length, where).toBeGreaterThanOrEqual(2)
          expect(item.choices.length, where).toBeLessThanOrEqual(n)
          expect(new Set(item.choices.map(c => c.id)).size, where).toBe(item.choices.length)
          expect(new Set(item.choices.map(c => c.label)).size, where).toBe(item.choices.length)
          const untagged = item.choices.filter(c => c.error === undefined)
          expect(untagged.map(c => c.id), where).toEqual([keyOf(item)])
          // Every distractor is wrong: its label is not the key's, and it carries a data tag.
          for (const c of item.choices) if (c.error) expect(['misread', 'concept', 'placeValue'], where).toContain(c.error)
        }
      }
    }
  }, 120_000)
})

describe('read-bar-graph pictures (Review Focus #1)', () => {
  const bars = (): Item[] => templatesFor('read-bar-graph').filter(t => t.format !== 'spotMistake')
    .flatMap(t => [2, 3, 4].flatMap(n => Array.from({ length: 300 }, (_, i) => build(t, i + 1, n as 2 | 3 | 4))))
  const index = (v: Extract<VisualSpec, { kind: 'barGraph' }>, label: string): number => {
    const i = v.categories.indexOf(label)
    expect(i, label).toBeGreaterThanOrEqual(0)
    return i
  }
  /** The key worked from the drawn bars the question reads. */
  const drawnKey = (item: Item): number => {
    const v = item.visual as Extract<VisualSpec, { kind: 'barGraph' }>
    const ops = item.dataOperands!
    const read = ops.labels!.map(l => v.values[index(v, l)])
    expect(read, item.prompt).toEqual(ops.values)
    if (ops.ask === 'cell') return read[0]
    if (ops.ask === 'difference') return Math.abs(read[0] - read[1])
    if (ops.ask === 'total') return read[0] + read[1]
    throw new Error(`ask ${ops.ask}`)
  }
  test('every bar item reads a bar graph; its key equals the drawn bar value(s)', () => {
    for (const item of bars()) {
      expect(item.visual?.kind, item.prompt).toBe('barGraph')
      const key = drawnKey(item)
      const given = item.answer.kind === 'choice' ? item.choices!.find(c => c.id === keyOf(item))!.label : String(key)
      expect(labelValue(given), item.prompt).toBe(key)
      expect(isCorrect(item, item.answer.kind === 'choice' ? keyOf(item) : String(key)), item.prompt).toBe(true)
    }
  })
  test('scales count by 1s, 2s, 5s, 10s, 50s and 100s, and each scale is used', () => {
    const steps = new Set(bars().map(i => (i.visual as { step: number }).step))
    expect([...steps].sort((a, b) => a - b)).toEqual([1, 2, 5, 10, 50, 100])
  })
  test('at least 30% of bar items read a bar between gridlines (a half step)', () => {
    const items = bars()
    const half = items.filter(i => i.dataOperands!.values.some(x => x % (i.visual as { step: number }).step !== 0))
    expect(half.length / items.length).toBeGreaterThanOrEqual(0.3)
  })
  test('a key on a half step shows the gridline below or above it as a misread choice (30 or 40 for 35)', () => {
    let items = 0
    for (const item of bars()) {
      if (!item.choices || item.dataOperands!.ask !== 'cell') continue
      const step = (item.visual as { step: number }).step
      const key = item.dataOperands!.values[0]
      if (key % step === 0) continue
      const below = Math.floor(key / step) * step, above = below + step
      const near = item.choices.filter(c => [below, above].includes(labelValue(c.label)!))
      expect(near.length, item.prompt).toBeGreaterThan(0)
      for (const c of near) expect(c.error, item.prompt).toBe('misread')
      items++
    }
    expect(items).toBeGreaterThan(10)
  })
})

describe('spot the mistake: the wrong line is not given away by its place', () => {
  test.each(templates.filter(t => t.format === 'spotMistake').map(t => [t.id, t] as const))('%s: each line is the mistake 20–47% of the time', (_id, t) => {
    const its = Array.from({ length: 1000 }, (_, i) => build(t, i + 1, 4))
    for (const k of [1, 2, 3]) {
      const share = its.filter(i => keyOf(i) === `line${k}`).length / its.length
      expect([k, share >= 0.2 && share <= 0.47], `line ${k}: ${share}`).toEqual([k, true])
    }
  })
})

describe('read-aloud never gives away the picture (Review Focus #3)', () => {
  test('speak reads only the prompt; neither restates a value printed on the picture or drawn in it', () => {
    let checked = 0
    // Task D4: the dot plot items of mode-range and median too (their symbolic and word items print their list).
    const dotPlots = ['mode-range', 'median'].flatMap(id => templatesFor(id)).filter(t => t.format === 'visual')
    expect(dotPlots.length).toBe(2)
    // Task D5: probability's tables and pies (its word and symbolic items have no picture).
    const probability = templatesFor('probability').filter(t => t.format === 'visual')
    expect(probability.length).toBe(1)
    for (const t of [...templates.filter(x => x.format !== 'spotMistake'), ...dotPlots, ...probability]) {
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 300; seed++) {
          const item = build(t, seed, n)
          const where = `${t.id} n=${n} seed=${seed}: ${item.prompt}`
          expect(item.speak, where).toBe(speakMath(item.prompt))
          const printed = printedNumbers(item.visual!)
          const inPrompt = numbersIn(item.prompt)
          // No number printed on the picture is spoken unless the prompt prints it too, and spoken words name none of them.
          for (const p of printed) {
            if (inPrompt.includes(p) || p < 2) continue
            expect(` ${item.speak.toLowerCase().replace(/[^a-z-]+/g, ' ')} `, `${where} speaks ${p}`).not.toContain(` ${toWords(p)} `)
          }
          // Read-a-graph prompts do not restate the values the question reads.
          for (const v of item.dataOperands!.values) expect(inPrompt, where).not.toContain(v)
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(1000)
  }, 30_000)
})

describe('classifyData (spec §10): each tag on hand-built items', () => {
  const bar: VisualSpec = { kind: 'barGraph', title: 'Meals sold', valueLabel: 'Meals', categories: ['Friday', 'Saturday', 'Sunday'], values: [30, 35, 60], max: 80, step: 10 }
  const barItem = (ask: string, labels: string[], values: number[], key: number): Item => ({
    id: 'x', seed: 1, templateId: 'x', skillId: 'read-bar-graph', format: 'visual', prompt: '', speak: '',
    answer: { kind: 'number', value: key }, visual: bar, dataOperands: { ask, values, labels },
  })
  test('a bar between gridlines read at the gridline below or above, or a neighbouring bar: misread', () => {
    const it = barItem('cell', ['Saturday'], [35], 35)
    expect(classifyData(it, '30')).toBe('misread')
    expect(classifyData(it, '40')).toBe('misread')
    expect(classifyData(it, '60')).toBe('misread')
    expect(classifyError(it, '40')).toBe('misread')
    expect(classifyData(it, '35')).toBeNull()
    expect(classifyData(it, '777')).toBeNull()
  })
  test('gridlines counted as units: misread', () => {
    expect(classifyData(barItem('cell', ['Sunday'], [60], 60), '6')).toBe('misread')
  })
  test('the sum for a difference, the difference for a total: concept; a wrong pair: misread', () => {
    const diff = barItem('difference', ['Sunday', 'Saturday'], [60, 35], 25)
    expect(classifyData(diff, '95')).toBe('concept')
    expect(classifyData(diff, '20')).toBe('misread') // Saturday read at 40
    const total = barItem('total', ['Sunday', 'Saturday'], [60, 35], 95)
    expect(classifyData(total, '25')).toBe('concept')
    expect(classifyData(total, '90')).toBe('misread') // Saturday read at 30
  })
  test('a table: the cell in a neighbouring row or column is misread', () => {
    const table: VisualSpec = { kind: 'dataTable', title: 'Hours worked', columns: ['Name', 'Monday', 'Tuesday'], rows: [['Ana', '6', '8'], ['Ben', '4', '9'], ['Cal', '7', '3']] }
    const it: Item = {
      id: 'x', seed: 1, templateId: 'x', skillId: 'read-table', format: 'visual', prompt: '', speak: '',
      answer: { kind: 'number', value: 4 }, visual: table, dataOperands: { ask: 'cell', values: [4], labels: ['Ben|Monday'] },
    }
    expect(classifyData(it, '6')).toBe('misread')
    expect(classifyData(it, '7')).toBe('misread')
    expect(classifyData(it, '9')).toBe('misread')
    expect(classifyData(it, '8')).toBeNull()
  })
  test('every tagged numeric distractor, typed, classifies to its own tag', () => {
    let checked = 0
    for (const t of templates.filter(x => x.format !== 'spotMistake')) {
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 300; seed++) {
          const item = build(t, seed, n)
          if (!item.choices) continue
          const key = labelValue(item.choices.find(c => c.id === keyOf(item))!.label)
          if (key === null) continue
          const typed: Item = { ...item, answer: { kind: 'number', value: key }, choices: undefined }
          for (const c of item.choices) {
            if (!c.error) continue
            expect([t.id, seed, c.label, classifyError(typed, c.label.replace(/[$,]/g, ''))]).toEqual([t.id, seed, c.label, c.error])
            checked++
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000)
  }, 30_000)
})
