import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { isCorrect } from '../../../src/domain/answers'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import { fromWords, registerNumberSense, toWords } from '../../../src/domain/items/numberSense'
import type { Item } from '../../../src/domain/types'

registerAllTemplates()
const NS = SKILLS.filter(s => s.strand === 'numberSense' && !s.teacherCheckOnly)
const allTemplates = NS.flatMap(s => templatesFor(s.id))
const build = (t: (typeof allTemplates)[number], seed: number): Item => instantiate(t, createRng(seed), seed, ((seed % 3) + 2) as 2 | 3 | 4)

describe('toWords', () => {
  test('spoken numbers render words correctly', () => {
    expect(toWords(40006)).toBe('forty thousand six')
    expect(toWords(0)).toBe('zero')
    expect(toWords(207)).toBe('two hundred seven')
    expect(toWords(3050)).toBe('three thousand fifty')
    expect(toWords(21)).toBe('twenty-one')
    expect(toWords(100000)).toBe('one hundred thousand')
    expect(toWords(1200400)).toBe('one million two hundred thousand four hundred')
    expect(toWords(999999999)).toBe('nine hundred ninety-nine million nine hundred ninety-nine thousand nine hundred ninety-nine')
  })
  test('round-trips through fromWords', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 999999999 }), n => fromWords(toWords(n)) === n && !/\s{2}|^\s|\s$/.test(toWords(n))))
  })
  test('rejects out-of-range input', () => {
    expect(() => toWords(-1)).toThrow()
    expect(() => toWords(1e9)).toThrow()
    expect(() => toWords(1.5)).toThrow()
  })
})

describe('registration', () => {
  test('is idempotent', () => {
    const before = allTemplates.length
    registerNumberSense(); registerNumberSense(); registerAllTemplates()
    expect(NS.flatMap(s => templatesFor(s.id)).length).toBe(before)
  })
  test('every declared format of every measurable number-sense skill has a template', () => {
    for (const s of NS) for (const f of s.formats) {
      expect(templatesFor(s.id).some(t => t.format === f), `${s.id} / ${f}`).toBe(true)
    }
    for (const s of NS) expect(new Set(templatesFor(s.id).map(t => t.format)).size, s.id).toBeGreaterThanOrEqual(3)
  })
  test('templates only use formats their skill declares', () => {
    for (const s of NS) for (const t of templatesFor(s.id)) expect(s.formats, t.id).toContain(t.format)
  })
})

describe.each(allTemplates.map(t => [t.id, t] as const))('template %s', (_id, t) => {
  test('solve agrees with the answer and every wrong choice is wrong (500 seeds)', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      expect(it.skillId).toBe(t.skillId)
      expect(it.format).toBe(t.format)
      expect(it.templateId).toBe(t.id)
      expect(it.id).toBe(`${t.id}:${seed}`)
      expect(it.prompt.length).toBeGreaterThan(0)
      expect(it.speak.length).toBeGreaterThan(0)
      expect(it.prompt + it.speak).not.toMatch(/!/)
      expect(isCorrect(it, t.solve(it)), `${it.id}: ${it.prompt}`).toBe(true)
      if (it.choices) {
        const n = it.visual?.kind === 'worked' && it.format === 'spotMistake' ? it.visual.lines.length : (seed % 3) + 2 // spot-the-mistake offers every line
        expect(it.choices).toHaveLength(n)
        expect(new Set(it.choices.map(c => c.id)).size).toBe(n)
        expect(new Set(it.choices.map(c => c.label)).size, it.prompt).toBe(n)
        const wrong = it.choices.filter(c => !isCorrect(it, c.id))
        expect(wrong).toHaveLength(n - 1)
        for (const c of wrong) {
          expect(c.error, `${it.id} ${c.label}`).toBeDefined()
          // Substituting a wrong choice as the answer must disagree with the independently recomputed answer.
          const swapped: Item = { ...it, answer: { kind: 'choice', choiceId: c.id } }
          expect(isCorrect(swapped, t.solve(swapped)), `${it.id} wrong choice ${c.label}`).toBe(false)
        }
        expect(it.answer.kind).toBe('choice')
      }
    }
  })
  test('is deterministic per seed', () => {
    for (let seed = 1; seed <= 30; seed++) expect(build(t, seed)).toEqual(build(t, seed))
  })
})

const byId = (id: string) => allTemplates.find(t => t.id === id)!

describe('type-spoken-numbers', () => {
  test('spokenToTyped uses digits, speaks the words, and often has internal zeros', () => {
    const t = byId('type-spoken-numbers.spokenToTyped')
    let zeros = 0
    for (let seed = 1; seed <= 200; seed++) {
      const it = build(t, seed)
      expect(it.answer.kind).toBe('digits')
      expect(it.choices).toBeUndefined()
      const v = (it.answer as { value: string }).value
      expect(it.speak).toContain(toWords(Number(v)))
      expect(it.prompt).not.toMatch(/\d/)
      if (/^.+0.+$/.test(v)) zeros++
    }
    expect(zeros).toBeGreaterThan(110)
  })
  test('writtenToSpoken shows digits, labels are phrasings, wrongs are place-value errors, speech does not leak', () => {
    const t = byId('type-spoken-numbers.writtenToSpoken')
    for (let seed = 1; seed <= 200; seed++) {
      const it = build(t, seed)
      expect(it.prompt).toMatch(/\d/)
      expect(it.speak).not.toMatch(/\d/)
      const n = Number(it.prompt.match(/[\d,]+/)![0].replace(/,/g, ''))
      for (const c of it.choices!) {
        expect(c.label).toBe(c.error ? c.label : toWords(n))
        if (c.error) expect(c.error).toBe('placeValue')
        expect(c.label).toMatch(/^[a-z -]+$/)
      }
    }
  })
  test('word format answers with digits', () => {
    const it = build(byId('type-spoken-numbers.word'), 7)
    expect(it.answer.kind).toBe('digits')
    expect(it.format).toBe('word')
  })
})

describe('spot-the-mistake items', () => {
  test.each(['place-value.spotMistake', 'rounding.spotMistake'])('%s uses a worked visual, choices name lines, exactly one line is wrong', id => {
    const t = byId(id)
    const seen = new Set<string>()
    for (let seed = 1; seed <= 200; seed++) {
      const it = build(t, seed)
      expect(it.visual?.kind).toBe('worked')
      const lines = (it.visual as { lines: string[] }).lines
      expect(lines.length).toBeGreaterThanOrEqual(4)
      for (const c of it.choices!) expect(c.label).toMatch(/^Line \d$/)
      expect(it.answer.kind).toBe('choice')
      seen.add((it.answer as { choiceId: string }).choiceId)
    }
    expect(seen.size).toBeGreaterThan(1)
  })
})

describe('visuals', () => {
  test('number line marks lie within the line and not on the ends', () => {
    const t = byId('number-line.visual')
    for (let seed = 1; seed <= 200; seed++) {
      const v = build(t, seed).visual!
      if (v.kind !== 'numberLine') throw new Error('expected numberLine')
      expect(v.max).toBeGreaterThan(v.min)
      for (const m of v.marks) { expect(m).toBeGreaterThan(v.min); expect(m).toBeLessThan(v.max) }
    }
  })
  test('base-ten blocks use single-digit counts', () => {
    const t = byId('place-value.visual')
    for (let seed = 1; seed <= 100; seed++) {
      const v = build(t, seed).visual!
      if (v.kind !== 'baseTen') throw new Error('expected baseTen')
      for (const x of [v.hundreds, v.tens, v.ones]) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(9) }
    }
  })
})

describe('realistic dollar amounts', () => {
  const amounts = (it: Item) => it.choices!.map(c => Number(c.label.replace(/[$,]/g, '')))
  test('compare-order word amounts fit their context (500 seeds)', () => {
    const t = byId('compare-order.word')
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      const [lo, hi] = /rent/.test(it.prompt) ? [500, 2500] : [1200, 6000]
      for (const a of amounts(it)) { expect(a, `${it.id} ${it.prompt}`).toBeGreaterThanOrEqual(lo); expect(a).toBeLessThanOrEqual(hi) }
    }
  })
  test('two-choice comparisons use comparative wording', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const a = instantiate(byId('compare-order.symbolic'), createRng(seed), seed, 2)
      expect(a.prompt).toMatch(/^Which number is (greater|smaller)\?$/)
      expect(instantiate(byId('compare-order.word'), createRng(seed), seed, 2).prompt).toMatch(/higher|lower/)
    }
  })
  test('rounding word amounts fit their context and the story has no mile markers', () => {
    const t = byId('rounding.word')
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      const x = Number(it.prompt.match(/\$([\d,]+)/)![1].replace(/,/g, ''))
      const [lo, hi] = /paycheck/.test(it.prompt) ? [800, 4000] : /rent/.test(it.prompt) ? [500, 2500] : [150, 3500]
      expect(x, it.prompt).toBeGreaterThanOrEqual(lo); expect(x).toBeLessThanOrEqual(hi)
    }
    for (let seed = 1; seed <= 50; seed++) expect(build(byId('number-line.word'), seed).prompt).not.toMatch(/mile marker/i)
  })
  test('rounding spot-the-mistake can put the mistake on every line', () => {
    const lines = new Set<string>()
    for (let seed = 1; seed <= 300; seed++) lines.add((build(byId('rounding.spotMistake'), seed).answer as { choiceId: string }).choiceId)
    expect([...lines].sort()).toEqual(['line1', 'line2', 'line3', 'line4'])
  })
})
