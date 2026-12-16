import { describe, expect, test } from 'vitest'
import { answerNote, isCorrect, parseFraction } from '../../../src/domain/answers'
import { classifyError } from '../../../src/domain/errors/classify'
import { classifyData } from '../../../src/domain/errors/data'
import { fracValueEq } from '../../../src/domain/fractions'
import { registerAllTemplates } from '../../../src/domain/items'
import { assertDrawable } from '../../../src/domain/items/data/drawable'
import { probWrongs } from '../../../src/domain/items/data/probability'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import type { DataVisual, Frac, Item, VisualSpec } from '../../../src/domain/types'
import { expectSpeakClean } from '../../helpers/speakClean'

registerAllTemplates()

const SKILL = 'probability'
const templates: ItemTemplate[] = templatesFor(SKILL)
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
const keyOf = (item: Item): string => (item.answer as { choiceId: string }).choiceId

/** A choice label's form and value: "3/8" fraction, "0.375" decimal, "37.5%" percent (the value as a probability). */
function readChoice(raw: string): { form: 'fraction' | 'decimal' | 'percent'; value: number } {
  const label = raw.replace(/,/g, '')
  let m = /^(\d+)\/(\d+)$/.exec(label)
  if (m) return { form: 'fraction', value: Number(m[1]) / Number(m[2]) }
  m = /^(\d+(?:\.\d+)?)%$/.exec(label)
  if (m) return { form: 'percent', value: Number(m[1]) / 100 }
  m = /^(\d+(?:\.\d+)?)$/.exec(label)
  if (m) return { form: label.includes('.') ? 'decimal' : 'fraction', value: Number(m[1]) }
  throw new Error(`unreadable choice "${label}"`)
}

/** The key's value, worked from the picture or the prompt (not from dataOperands). */
function keyValue(item: Item): number {
  const a = item.answer
  if (a.kind === 'fraction') return (a.value.whole * a.value.den + a.value.num) / a.value.den
  return readChoice(item.choices!.find(c => c.id === keyOf(item))!.label).value
}

const all = (n: 2 | 3 | 4, count = 500): Item[] => templates.flatMap(t => Array.from({ length: count }, (_, i) => build(t, i + 1, n)))

describe('Skill probability (spec §7.1)', () => {
  test('id, name, prerequisites, formats, calculator off, no formula sheet', () => {
    const s = SKILLS.find(x => x.id === SKILL)!
    expect(s).toBeDefined()
    expect(s.strand).toBe('data')
    expect(s.name).toBe('Probability of one event')
    expect(s.prereqs).toEqual(['read-table', 'frac-simplify', 'pct-convert'])
    expect(s.formats).toEqual(['visual', 'symbolic', 'word'])
    expect(s.calculator).toBe(false)
    expect(s.formulaSheet).toBeUndefined()
    for (const p of s.prereqs) expect(SKILLS.some(x => x.id === p), p).toBe(true)
    for (const f of s.formats) expect([f, templates.some(t => t.format === f)]).toEqual([f, true])
  })
})

describe('probability answer keys (every template × choice count 2–4 × 500 seeds)', () => {
  test.each(templates.map(t => [t.id, t] as const))('%s', (_id, t) => {
    for (const n of [2, 3, 4] as const) {
      for (let seed = 1; seed <= 500; seed++) {
        const item = build(t, seed, n)
        const where = `${t.id} n=${n} seed=${seed}: ${item.prompt}`
        expect(item.skillId, where).toBe(SKILL)
        expect(item.format, where).toBe(t.format)
        expect(isCorrect(item, t.solve(item)), where).toBe(true)
        expect(item.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
        expect(item.prompt, where).not.toMatch(/!/)
        expect(item.prompt, where).toMatch(/^[A-Z]/)
        expect(item.prompt, where).not.toMatch(/\b(test|score|grade|candy|candies|marbles?|toys?|games?|dice|die|spinners?|coins?)\b/i)
        expectSpeakClean(item.speak)
        expect(item.speak, where).not.toMatch(/[0-9+−×÷=$%|√/]/)
        expect(item.dataOperands?.ask, where).toBe('probability')
        const key = keyValue(item)
        expect(key > 0 && key < 1, where).toBe(true)
        if (item.format === 'visual') {
          expect(['dataTable', 'pieChart'], where).toContain(item.visual?.kind)
          expect(() => assertDrawable(item.visual as DataVisual), where).not.toThrow()
        } else expect(item.visual, where).toBeUndefined()
        if (item.answer.kind === 'choice') {
          const cs = item.choices!
          expect(cs.length, where).toBeGreaterThanOrEqual(2)
          expect(cs.length, where).toBeLessThanOrEqual(n)
          expect(new Set(cs.map(c => c.id)).size, where).toBe(cs.length)
          expect(new Set(cs.map(c => c.label)).size, where).toBe(cs.length)
          expect(cs.filter(c => !c.error).map(c => c.id), where).toEqual([keyOf(item)])
          const read = cs.map(c => readChoice(c.label))
          // One form per set (a whole number such as "5" reads as any form, and only an upside-down wrong is whole).
          const forms = new Set(read.filter((r, i) => !(Number.isInteger(r.value) && cs[i].error)).map(r => r.form))
          expect(forms.size, `${where} | ${cs.map(c => c.label).join(' ')}`).toBe(1)
          expect(new Set(read.map(r => r.value)).size, where).toBe(cs.length)
          for (const c of cs) if (c.error) expect(['concept', 'misread', 'placeValue'], where).toContain(c.error)
          // The prompt never says "in simplest form" for a choice item.
          expect(item.prompt, where).not.toMatch(/simplest form/)
        } else {
          expect(item.answer.kind, where).toBe('fraction')
          const a = item.answer as Extract<Item['answer'], { kind: 'fraction' }>
          expect(a.mustSimplify === true, where).toBe(/in simplest form/.test(item.prompt))
          expect(a.form, where).toBeUndefined()
        }
      }
    }
  }, 120_000)
})

describe('the fraction pad: graded by value (2-R5)', () => {
  test('an unsimplified typed answer is correct with the note, unless the item says "in simplest form"', () => {
    let noted = 0, refused = 0
    for (const item of all(4)) {
      if (item.answer.kind !== 'fraction') continue
      const v = item.answer.value
      const doubled = `${v.num * 2}/${v.den * 2}`
      expect(isCorrect(item, `${v.num}/${v.den}`), item.prompt).toBe(true)
      expect(answerNote(item, `${v.num}/${v.den}`), item.prompt).toBeUndefined()
      if (item.answer.mustSimplify) {
        expect(isCorrect(item, doubled), item.prompt).toBe(false)
        refused++
      } else {
        expect(isCorrect(item, doubled), item.prompt).toBe(true)
        expect(answerNote(item, doubled), item.prompt).toBe('unsimplified')
        noted++
      }
    }
    expect(noted).toBeGreaterThan(200)
    expect(refused).toBeGreaterThan(50)
  })
  test('the typed key is stored in simplest form; "in simplest form" is asked only when the plain count fraction would not be', () => {
    for (const item of all(4)) {
      if (item.answer.kind !== 'fraction') continue
      const v = item.answer.value
      expect(parseFraction(`${v.num}/${v.den}`), item.prompt).not.toBeNull()
      const [f, t] = item.dataOperands!.values
      const g = (a: number, b: number): number => (b ? g(b, a % b) : a)
      expect(g(v.num, v.den), item.prompt).toBe(1)
      if (item.answer.mustSimplify) expect(g(f, t), item.prompt).toBeGreaterThan(1)
    }
  })
})

describe('choice forms: fraction, decimal and percent', () => {
  test('every form is shown, on more than one template; a pie never asks the percent it prints', () => {
    const seen = new Map<string, Set<string>>()
    for (const t of templates) {
      for (const n of [2, 3, 4] as const) for (let seed = 1; seed <= 500; seed++) {
        const item = build(t, seed, n)
        if (!item.choices) continue
        const form = readChoice(item.choices.find(c => c.id === keyOf(item))!.label).form
        if (!seen.has(form)) seen.set(form, new Set())
        seen.get(form)!.add(t.id)
        if (item.visual?.kind === 'pieChart') expect(form, item.prompt).not.toBe('percent')
      }
    }
    expect([...seen.keys()].sort()).toEqual(['decimal', 'fraction', 'percent'])
    for (const [form, ids] of seen) expect([form, ids.size >= 2]).toEqual([form, true])
  }, 30_000)
  test('the visual format uses dataTable and pieChart', () => {
    const kinds = new Set(templates.filter(t => t.format === 'visual').flatMap(t => Array.from({ length: 300 }, (_, i) => build(t, i + 1, 4).visual?.kind)))
    expect([...kinds].sort()).toEqual(['dataTable', 'pieChart'])
  })
  test('each template keeps a typed share and a choice share', () => {
    for (const t of templates) {
      const its = Array.from({ length: 500 }, (_, i) => build(t, i + 1, 4))
      const typed = its.filter(i => i.answer.kind === 'fraction').length / its.length
      expect([t.id, typed > 0.2 && typed < 0.8], `${t.id}: ${typed}`).toEqual([t.id, true])
    }
  })
})

describe('contexts (brief): raffle tickets, a deck of cards, bolts, a parking lot, socks, a shift rota', () => {
  test('every context is used; each prompt names one', () => {
    const CONTEXTS: [string, RegExp][] = [
      ['raffle', /raffle/i], ['cards', /\bcards?\b/i], ['bolts', /\bbolts?\b/i], ['parking lot', /parking lot|\bcars?\b/i],
      ['socks', /\bsocks?\b/i], ['rota', /\brota\b|\bshifts?\b/i],
    ]
    const used = new Set<string>()
    for (const t of templates.filter(x => x.format !== 'symbolic')) for (let seed = 1; seed <= 300; seed++) {
      const item = build(t, seed, 4)
      const hits = CONTEXTS.filter(([, re]) => re.test(item.prompt)).map(([name]) => name)
      expect(hits.length, item.prompt).toBeGreaterThan(0)
      hits.forEach(h => used.add(h))
    }
    expect([...used].sort()).toEqual(CONTEXTS.map(([n]) => n).sort())
  })
})

describe('tags (spec §10): odds and upside down are concept; a wrong count read from the table is misread', () => {
  const table: VisualSpec = { kind: 'dataTable', title: 'Cars in the parking lot', columns: ['Color', 'Cars'], rows: [['White', '6'], ['Black', '4'], ['Silver', '7'], ['Red', '3'], ['Total', '20']] }
  const typedItem = (visual: VisualSpec | undefined, values: number[], labels: string[] | undefined, value: Frac, format: Item['format'] = 'visual'): Item => ({
    id: 'x', seed: 1, templateId: 'x', skillId: SKILL, format, prompt: '', speak: '',
    answer: { kind: 'fraction', value }, visual, dataOperands: { ask: 'probability', values, ...(labels ? { labels } : {}) },
  })
  const black = typedItem(table, [4, 20], ['Black'], { whole: 0, num: 1, den: 5 })
  test('a table: odds (4/16) and upside down (20/4) concept; a neighbouring row (6/20, 7/20) or one farther off (3/20) misread', () => {
    expect(classifyData(black, '4/16')).toBe('concept')
    expect(classifyData(black, '1/4')).toBe('concept') // odds, simplified
    expect(classifyData(black, '20/4')).toBe('concept')
    expect(classifyData(black, '5')).toBe('concept')
    expect(classifyData(black, '6/20')).toBe('misread')
    expect(classifyData(black, '3/10')).toBe('misread') // 6/20 simplified
    expect(classifyData(black, '7/20')).toBe('misread')
    expect(classifyData(black, '3/20')).toBe('misread')
    expect(classifyError(black, '6/20')).toBe('misread')
    expect(classifyError(black, '4/16')).toBe('concept')
  })
  test('the right value is never an error; an unknown fraction is left to the generic rules', () => {
    expect(classifyData(black, '4/20')).toBeNull()
    expect(classifyData(black, '1/5')).toBeNull()
    expect(classifyData(black, '11/13')).toBeNull()
    expect(classifyData(black, 'abc')).toBeNull()
  })
  test('a pie: a neighbouring slice is misread; odds and upside down concept', () => {
    const pie: VisualSpec = { kind: 'pieChart', title: 'Shifts on the rota', slices: [{ label: 'Morning', percent: 40 }, { label: 'Day', percent: 25 }, { label: 'Night', percent: 35 }] }
    const it = typedItem(pie, [25, 100], ['Day'], { whole: 0, num: 1, den: 4 })
    expect(classifyData(it, '2/5')).toBe('misread')
    expect(classifyData(it, '7/20')).toBe('misread')
    expect(classifyData(it, '1/3')).toBe('concept') // 25 : 75
    expect(classifyData(it, '4')).toBe('concept')
  })
  test('a story or bare statement: odds, upside down and the other count are concept; the point one place off is placeValue', () => {
    const it = typedItem(undefined, [6, 20], undefined, { whole: 0, num: 3, den: 10 }, 'symbolic')
    expect(classifyData(it, '6/14')).toBe('concept')
    expect(classifyData(it, '20/6')).toBe('concept')
    expect(classifyData(it, '14/20')).toBe('concept')
    expect(classifyData(it, '3/100')).toBe('placeValue')
    expect(classifyData(it, '6/20')).toBeNull()
  })
  test('probWrongs never holds the key, holds each value once, and lists odds and upside down first', () => {
    const ws = probWrongs(black)
    expect(ws.slice(0, 2).map(w => w.error)).toEqual(['concept', 'concept'])
    expect(ws.some(w => fracValueEq(w.value, { whole: 0, num: 1, den: 5 }))).toBe(false)
    for (let i = 0; i < ws.length; i++) for (let j = 0; j < i; j++) expect(fracValueEq(ws[i].value, ws[j].value)).toBe(false)
  })
  test('every tagged choice, typed on the fraction pad (simplified or not), classifies to its own tag', () => {
    let checked = 0
    for (const t of templates) for (const n of [2, 3, 4] as const) for (let seed = 1; seed <= 500; seed++) {
      const item = build(t, seed, n)
      if (!item.choices) continue
      const [f, tot] = item.dataOperands!.values
      const g = (a: number, b: number): number => (b ? g(b, a % b) : a)
      const typed: Item = { ...item, answer: { kind: 'fraction', value: { whole: 0, num: f / g(f, tot), den: tot / g(f, tot) } }, choices: undefined }
      for (const c of item.choices) {
        if (!c.error) continue
        const w = probWrongs(item).find(x => Math.abs((x.value.num / x.value.den) - readChoice(c.label).value) < 1e-12)!
        expect([t.id, seed, c.label, w?.error]).toEqual([t.id, seed, c.label, c.error])
        for (const k of [1, 3]) {
          const text = `${w.value.num * k}/${w.value.den * k}`
          expect([t.id, seed, text, classifyError(typed, text)]).toEqual([t.id, seed, text, c.error])
        }
        checked++
      }
    }
    expect(checked).toBeGreaterThan(1000)
  }, 30_000)
})
