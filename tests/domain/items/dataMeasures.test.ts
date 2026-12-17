import { describe, expect, test } from 'vitest'
import { isCorrect } from '../../../src/domain/answers'
import { classifyError } from '../../../src/domain/errors/classify'
import { classifyData } from '../../../src/domain/errors/data'
import { registerAllTemplates } from '../../../src/domain/items'
import { assertDrawable } from '../../../src/domain/items/data/drawable'
import { measureKey, measureWrongs, meanSlips, medianSlips, modeSlips, padAnswer, padText, rangeSlips } from '../../../src/domain/items/data/measuresCommon'
import type { MeasurePad } from '../../../src/domain/items/data/measuresCommon'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { DATA_ENTRIES } from '../../../src/domain/skillmap/data'
import type { Item, VisualSpec } from '../../../src/domain/types'
import { readNumber } from '../../helpers/pictureCues'
import { expectSpeakClean } from '../../helpers/speakClean'

registerAllTemplates()

const M_SKILLS = ['mode-range', 'median', 'mean']
const templates: ItemTemplate[] = M_SKILLS.flatMap(id => templatesFor(id))
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
const keyOf = (item: Item): string => (item.answer as { choiceId: string }).choiceId
const hund = (x: number): number => Math.round(x * 100)
type DotPlot = Extract<VisualSpec, { kind: 'dotPlot' }>

/** The key as a number: a typed answer's value, or the key choice's label read. */
function keyValue(item: Item): number {
  const a = item.answer
  if (a.kind === 'number') return a.value
  if (a.kind === 'money') return a.cents / 100
  if (a.kind === 'decimal') return a.units / 10 ** a.places
  if (a.kind === 'choice') return readNumber(item.choices!.find(c => c.id === a.choiceId)!.label)!
  throw new Error(a.kind)
}

/** Each template's typed pad, from 500 seeds (Review Focus #5: one kind per template). */
function padKinds(t: ItemTemplate): Set<string> {
  const kinds = new Set<string>()
  for (const n of [2, 3, 4] as const) for (let seed = 1; seed <= 500; seed++) {
    const it = build(t, seed, n)
    if (it.answer.kind !== 'choice') kinds.add(it.answer.kind)
  }
  return kinds
}

describe('Data skills mode-range, median and mean (spec §7.1)', () => {
  test('ids, names, prerequisites, formats; calculator on for mean only; no formula sheet', () => {
    const table: [string, string, string[], string[], boolean][] = [
      ['mode-range', 'Mode and range', ['compare-order', 'sub-multidigit'], ['visual', 'symbolic', 'word'], false],
      ['median', 'Median', ['mode-range', 'dec-add-sub'], ['visual', 'symbolic', 'word', 'spotMistake'], false],
      ['mean', 'Mean (average)', ['median', 'add-multidigit', 'dec-divide'], ['symbolic', 'word', 'spotMistake'], true],
    ]
    for (const [id, name, prereqs, formats, calculator] of table) {
      const s = SKILLS.find(x => x.id === id)!
      expect(s, id).toBeDefined()
      expect(s.strand, id).toBe('data')
      expect(s.name, id).toBe(name)
      expect(s.prereqs, id).toEqual(prereqs)
      expect(s.formats, id).toEqual(formats)
      expect(s.calculator, id).toBe(calculator)
      expect(s.formulaSheet, id).toBeUndefined()
      for (const p of prereqs) expect(SKILLS.some(x => x.id === p), p).toBe(true)
      for (const f of formats) expect([id, f, templatesFor(id).some(t => t.format === f)]).toEqual([id, f, true])
    }
  })
  test("DATA_ENTRIES is ['read-bar-graph', 'median']", () => {
    expect(DATA_ENTRIES).toEqual(['read-bar-graph', 'median'])
  })
})

describe('measure keys and tagged builders', () => {
  test('measureKey: mode, range, median (odd, even, x.5), mean', () => {
    expect(measureKey('mode', [7, 3, 9, 7, 4])).toBe(7)
    expect(() => measureKey('mode', [7, 3, 7, 3])).toThrow()
    expect(measureKey('range', [12, 5, 9, 7, 3])).toBe(9)
    expect(measureKey('median', [12, 5, 9, 7, 3])).toBe(7)
    expect(measureKey('median', [12, 4, 9, 7])).toBe(8)
    expect(measureKey('median', [9, 3, 6, 4])).toBe(5)
    expect(measureKey('median', [8, 3, 5, 4])).toBe(4.5)
    expect(measureKey('mean', [82.4, 95.1, 78.25, 90.25])).toBe(86.5)
    expect(measureKey('mean', [12, 15, 9, 20])).toBe(14)
  })
  test('median: the middle of the unsorted list is concept; the mean is formula; one middle number alone (even) is concept', () => {
    const odd = medianSlips([12, 5, 9, 7, 3])
    expect(odd).toContainEqual({ value: 9, error: 'concept' })
    expect(odd).toContainEqual({ value: 7.2, error: 'formula' })
    const even = medianSlips([12, 4, 9, 7])
    expect(even).toContainEqual({ value: 6.5, error: 'concept' }) // (4 + 9) ÷ 2, the list as shown
    expect(even).toContainEqual({ value: 7, error: 'concept' })
    expect(even).toContainEqual({ value: 9, error: 'concept' })
  })
  test('mean: the sum is formula; dividing by n − 1 or n + 1 is concept; the median is formula', () => {
    const s = meanSlips([10, 14, 18, 22])
    expect(s).toContainEqual({ value: 64, error: 'formula' })
    expect(s).toContainEqual({ value: 12.8, error: 'concept' }) // 64 ÷ 5
    expect(s.some(x => x.error === 'concept' && Math.abs(x.value - 64 / 3) < 1e-9)).toBe(false) // 21.33… is never offered
    const m = meanSlips([10, 12, 20])
    expect(m).toContainEqual({ value: 12, error: 'formula' }) // the median
    expect(m).toContainEqual({ value: 21, error: 'concept' }) // 42 ÷ 2
  })
  test('range: the largest value is concept; the largest minus a wrong value is misread', () => {
    const s = rangeSlips([12, 5, 9, 7, 3])
    expect(s[0]).toEqual({ value: 12, error: 'concept' })
    expect(s).toContainEqual({ value: 7, error: 'misread' }) // 12 − 5, the second smallest
  })
  test('mode: how many times it comes up, and the largest value, are concept', () => {
    const s = modeSlips([7, 3, 9, 7, 4])
    expect(s).toContainEqual({ value: 2, error: 'concept' })
    expect(s).toContainEqual({ value: 9, error: 'concept' })
  })
  test('measureWrongs: distinct, never the key, never 0, at most 2 places, whole for mode and range', () => {
    const item = (ask: string, values: number[]): Pick<Item, 'visual' | 'dataOperands'> => ({ dataOperands: { ask, values } })
    for (const [ask, values] of [['mode', [7, 3, 9, 7, 4, 3, 7]], ['range', [12, 5, 9, 7, 3]], ['median', [8, 3, 5, 4]], ['mean', [82.4, 95.1, 78.25, 90.25]]] as const) {
      const ws = measureWrongs(item(ask, [...values]))
      const key = measureKey(ask, [...values])
      expect(ws.length, ask).toBeGreaterThanOrEqual(3)
      expect(new Set(ws.map(x => hund(x.value))).size, ask).toBe(ws.length)
      for (const x of ws) {
        expect(hund(x.value), ask).not.toBe(hund(key))
        expect(x.value, ask).toBeGreaterThan(0)
        expect(Math.abs(x.value * 100 - hund(x.value)), ask).toBeLessThan(1e-6)
        if (ask === 'mode' || ask === 'range') expect(Number.isInteger(x.value), ask).toBe(true)
      }
    }
  })
})

describe('Review Focus #5: median of an even count, mean in money', () => {
  const typed = (ask: string, values: number[], pad: MeasurePad): Item => ({
    id: 'x', seed: 1, templateId: 'x', skillId: ask, format: 'symbolic', prompt: '', speak: '',
    answer: padAnswer(pad, measureKey(ask as 'median', values)), dataOperands: { ask, values },
  })
  test('median of 4, 7, 9, 12 types 8; of 3, 4, 6, 9 types 5; of 3, 4, 5, 8 types 4.5, on the decimal pad', () => {
    const a = typed('median', [4, 7, 9, 12], 'decimal')
    expect(a.answer.kind).toBe('decimal')
    expect(isCorrect(a, '8')).toBe(true)
    expect(isCorrect(a, '8.0')).toBe(true)
    expect(isCorrect(typed('median', [3, 4, 6, 9], 'decimal'), '5')).toBe(true)
    const c = typed('median', [3, 4, 5, 8], 'decimal')
    expect(isCorrect(c, '4.5')).toBe(true)
    expect(isCorrect(c, '4')).toBe(false)
    expect(isCorrect(c, '5')).toBe(false)
  })
  test('a mean of money amounts types to the cent on the money pad', () => {
    const m = typed('mean', [82.4, 95.1, 78.25, 90.25], 'money')
    expect(m.answer).toEqual({ kind: 'money', cents: 8650 })
    expect(isCorrect(m, '86.50')).toBe(true)
    expect(isCorrect(m, '86.5')).toBe(true)
    expect(isCorrect(m, '86')).toBe(false)
    expect(padText('money', 86.5)).toBe('86.50')
    expect(padText('decimal', 4.5)).toBe('4.5')
    expect(padText('decimal', 8)).toBe('8')
  })
  test('over 500 seeds each template types on one pad: number for mode and range, decimal for median and plain means, money for money means', () => {
    const want: Record<string, string> = {
      'mode-range.visual': 'number', 'mode-range.symbolic': 'number', 'mode-range.word': 'number',
      'median.visual': 'decimal', 'median.symbolic': 'decimal', 'median.word': 'decimal',
      'mean.symbolic': 'decimal', 'mean.word': 'money',
    }
    for (const t of templates.filter(x => x.format !== 'spotMistake')) {
      expect([t.id, [...padKinds(t)]]).toEqual([t.id, [want[t.id]]])
    }
  }, 60_000)
  test('the decimal pad is used for median keys that are whole and for ones that are not (the pad never says "this one is whole")', () => {
    for (const id of ['median.symbolic', 'median.word', 'median.visual']) {
      const t = templates.find(x => x.id === id)!
      const its = Array.from({ length: 500 }, (_, i) => build(t, i + 1, 4)).filter(i => i.answer.kind === 'decimal')
      expect(its.some(i => Number.isInteger(keyValue(i))), id).toBe(true)
      expect(its.some(i => !Number.isInteger(keyValue(i))), id).toBe(true)
    }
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
        expect(item.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
        expect(item.prompt, where).not.toMatch(/!/)
        expect(item.prompt, where).toMatch(/^[A-Z]/)
        expect(item.prompt, where).not.toMatch(/\b(test|score|grade|candy|toy|game)s?\b/i)
        expectSpeakClean(item.speak)
        expect(item.speak, where).not.toMatch(/[0-9+−×÷=$%|√]/)
        expect(item.speak, where).toMatch(/^[A-Z]/)
        if (item.format === 'spotMistake') {
          expect(item.visual?.kind, where).toBe('worked')
          const lines = (item.visual as { lines: string[] }).lines
          expect(item.choices!.map(c => c.id), where).toEqual(lines.map((_, i) => `line${i + 1}`))
          expect(new Set(lines).size, where).toBe(lines.length)
          continue
        }
        const ops = item.dataOperands!
        expect(ops, where).toBeDefined()
        expect(t.skillId === 'mode-range' ? ['mode', 'range'] : [t.skillId], where).toContain(ops.ask)
        if (t.format === 'visual') {
          // Dot plot items read their values off the dot plot.
          expect(item.visual?.kind, where).toBe('dotPlot')
          const v = item.visual as DotPlot
          expect(() => assertDrawable(v), where).not.toThrow()
          expect([...ops.values].sort((a, b) => a - b), where).toEqual([...v.values].sort((a, b) => a - b))
        } else expect(item.visual, where).toBeUndefined()
        const key = measureKey(ops.ask as 'mode', ops.values)
        expect(hund(keyValue(item)), where).toBe(hund(key))
        if (item.choices) {
          expect(item.choices.length, where).toBeGreaterThanOrEqual(2)
          expect(item.choices.length, where).toBeLessThanOrEqual(n)
          expect(new Set(item.choices.map(c => c.id)).size, where).toBe(item.choices.length)
          expect(new Set(item.choices.map(c => c.label)).size, where).toBe(item.choices.length)
          expect(item.choices.filter(c => c.error === undefined).map(c => c.id), where).toEqual([keyOf(item)])
          for (const c of item.choices) {
            if (!c.error) continue
            expect(['misread', 'concept', 'formula', 'lostTrack', 'placeValue'], where).toContain(c.error)
            expect(hund(readNumber(c.label)!), where).not.toBe(hund(key))
          }
        }
      }
    }
  }, 120_000)
})

describe('lists and values (spec §7.1, design §8.5)', () => {
  const listItems = (skill: string, seeds = 400): Item[] => templatesFor(skill).filter(t => t.format === 'symbolic' || t.format === 'word')
    .flatMap(t => [2, 3, 4].flatMap(n => Array.from({ length: seeds }, (_, i) => build(t, i + 1, n as 2 | 3 | 4))))
  test('median: odd and even counts; even keys include x.5; ≥ 70% of list items are not in order', () => {
    const its = listItems('median')
    const vs = its.map(i => i.dataOperands!.values)
    expect(vs.some(v => v.length % 2 === 1)).toBe(true)
    expect(vs.some(v => v.length % 2 === 0)).toBe(true)
    expect(its.some(i => i.dataOperands!.values.length % 2 === 0 && !Number.isInteger(keyValue(i)))).toBe(true)
    const unsorted = vs.filter(v => v.some((x, k) => k > 0 && x < v[k - 1])).length
    expect(unsorted / vs.length).toBeGreaterThanOrEqual(0.7)
    const plots = templatesFor('median').filter(t => t.format === 'visual').flatMap(t => Array.from({ length: 400 }, (_, i) => build(t, i + 1, 4)))
    expect(plots.some(i => i.dataOperands!.values.length % 2 === 0)).toBe(true)
    expect(plots.some(i => i.dataOperands!.values.length % 2 === 1)).toBe(true)
  })
  test('mode: every mode item has exactly one mode', () => {
    for (const t of templatesFor('mode-range').filter(x => x.format !== 'spotMistake')) {
      for (let seed = 1; seed <= 500; seed++) {
        const it = build(t, seed, 4)
        if (it.dataOperands!.ask !== 'mode') continue
        const c = new Map<number, number>()
        for (const v of it.dataOperands!.values) c.set(v, (c.get(v) ?? 0) + 1)
        const most = Math.max(...c.values())
        expect([t.id, seed, [...c.values()].filter(x => x === most).length]).toEqual([t.id, seed, 1])
      }
    }
  })
  test('mode-range items ask for the mode and for the range', () => {
    for (const t of templatesFor('mode-range')) {
      const asks = new Set(Array.from({ length: 200 }, (_, i) => build(t, i + 1, 4).dataOperands!.ask))
      expect([t.id, [...asks].sort()]).toEqual([t.id, ['mode', 'range']])
    }
  })
  test('mean: 3–8 values, each at most 4 digits or money to the cent; the mean is exact to at most 2 places', () => {
    for (const t of templatesFor('mean').filter(x => x.format !== 'spotMistake')) {
      for (let seed = 1; seed <= 500; seed++) {
        const it = build(t, seed, 4)
        const vs = it.dataOperands!.values
        expect(vs.length).toBeGreaterThanOrEqual(3)
        expect(vs.length).toBeLessThanOrEqual(8)
        for (const v of vs) {
          expect(v).toBeGreaterThan(0)
          expect(Math.abs(v * 100 - hund(v))).toBeLessThan(1e-6)
          expect(Math.floor(v)).toBeLessThan(10000)
        }
        const sum = vs.reduce((a, v) => a + hund(v), 0)
        expect([t.id, seed, sum % vs.length]).toEqual([t.id, seed, 0])
      }
    }
  })
  test('dot plots: at most 20 whole values spanning at most 20; the median of a dot plot is never its tallest stack', () => {
    for (const t of [...templatesFor('mode-range'), ...templatesFor('median')].filter(x => x.format === 'visual')) {
      for (let seed = 1; seed <= 500; seed++) {
        const it = build(t, seed, 4)
        const v = it.visual as DotPlot
        expect(v.values.length).toBeLessThanOrEqual(20)
        expect(v.max - v.min).toBeLessThanOrEqual(20)
        if (it.dataOperands!.ask !== 'median') continue
        const c = new Map<number, number>()
        for (const x of v.values) c.set(x, (c.get(x) ?? 0) + 1)
        const most = Math.max(...c.values())
        expect(c.get(measureKey('median', v.values)) === most, `${t.id} ${seed}`).toBe(false)
      }
    }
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
  test('median spot items show the list as given in their prompt; odd and even counts both occur', () => {
    const t = templates.find(x => x.id === 'median.spotMistake')!
    const lens = new Set(Array.from({ length: 300 }, (_, i) => build(t, i + 1, 4)).map(i => (i.prompt.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).length % 2))
    expect([...lens].sort()).toEqual([0, 1])
  })
})

describe('classifyData on measures (spec §10)', () => {
  const item = (ask: string, values: number[], pad: MeasurePad, visual?: VisualSpec): Item => ({
    id: 'x', seed: 1, templateId: 'x', skillId: ask, format: 'symbolic', prompt: '', speak: '',
    answer: padAnswer(pad, measureKey(ask as 'mode', values)), dataOperands: { ask, values }, ...(visual ? { visual } : {}),
  })
  test('each tag on hand-built items', () => {
    const med = item('median', [12, 5, 9, 7, 3], 'decimal')
    expect(classifyData(med, '9')).toBe('concept') // the middle of the list as given
    expect(classifyData(med, '7.2')).toBe('formula') // the mean
    expect(classifyError(med, '9')).toBe('concept')
    expect(classifyData(med, '7')).toBeNull()
    const even = item('median', [3, 8, 5, 4], 'decimal')
    expect(classifyData(even, '4')).toBe('concept')
    expect(classifyData(even, '5')).toBe('concept')
    const mean = item('mean', [82.4, 95.1, 78.25, 90.25], 'money')
    expect(classifyData(mean, '346.00')).toBe('formula')
    expect(classifyData(mean, '$69.20')).toBe('concept') // ÷ 5
    expect(classifyData(mean, '86.50')).toBeNull()
    const range = item('range', [12, 5, 9, 7, 3], 'number')
    expect(classifyData(range, '12')).toBe('concept')
    expect(classifyData(range, '7')).toBe('misread')
    const plot: VisualSpec = { kind: 'dotPlot', label: 'Hours worked', min: 2, max: 14, values: [4, 5, 5, 6, 8, 9] }
    expect(classifyData(item('range', [4, 5, 5, 6, 8, 9], 'number', plot), '12')).toBe('misread') // the axis's ends
    const mode = item('mode', [7, 3, 9, 7, 4], 'number')
    expect(classifyData(mode, '2')).toBe('concept')
    expect(classifyData(mode, '777')).toBeNull()
  })
  test('every tagged choice, typed on its template\'s pad, classifies to its own tag', () => {
    let checked = 0
    for (const t of templates.filter(x => x.format !== 'spotMistake')) {
      const pad = [...padKinds(t)][0] as MeasurePad
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 300; seed++) {
          const it = build(t, seed, n)
          if (!it.choices) continue
          const typedItem: Item = { ...it, answer: padAnswer(pad, keyValue(it)), choices: undefined }
          for (const c of it.choices) {
            if (!c.error) continue
            const v = readNumber(c.label)!
            expect([t.id, seed, c.label, classifyError(typedItem, padText(pad, v))]).toEqual([t.id, seed, c.label, c.error])
            checked++
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000)
  }, 120_000)
})
