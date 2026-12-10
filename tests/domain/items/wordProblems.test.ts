import { describe, expect, test } from 'vitest'
import { answerText, isCorrect } from '../../../src/domain/answers'
import { fracText } from '../../../src/domain/fractions'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import { FRACTION_WORD_TEMPLATES } from '../../../src/domain/items/fractionWords'
import { MEASUREMENT_WORD_TEMPLATES } from '../../../src/domain/items/measurementWords'
import { WORD_TEMPLATES as STAGE1_WORD_TEMPLATES } from '../../../src/domain/items/wordProblems'
import type { Item } from '../../../src/domain/types'

registerAllTemplates()
const WORD_TEMPLATES = [...STAGE1_WORD_TEMPLATES, ...FRACTION_WORD_TEMPLATES, ...MEASUREMENT_WORD_TEMPLATES]
const MEASURABLE = SKILLS.filter(s => !s.teacherCheckOnly && s.formats.includes('word') && WORD_TEMPLATES.some(t => t.skillId === s.id))
const build = (t: (typeof WORD_TEMPLATES)[number], seed: number): Item => instantiate(t, createRng(seed), seed, (((seed % 3) + 2) as 2 | 3 | 4))
const BANNED = ['candy', 'toy', 'cookie jar', 'teacher said', 'recess', 'sticker', 'puppy', 'cookie', 'school', 'cartoon']
const words = (s: string): number => s.trim().split(/\s+/).length

describe('word problem coverage', () => {
  test('each measurable skill with word templates has >= 3 distinct word stories', () => {
    expect(MEASURABLE.length).toBe(35)
    expect(MEASURABLE.filter(s => s.strand === 'fractions')).toHaveLength(11)
    expect(MEASURABLE.filter(s => s.strand === 'measurement')).toHaveLength(9)
    for (const s of MEASURABLE) {
      const own = WORD_TEMPLATES.filter(t => t.skillId === s.id)
      const stories = new Set(own.map(t => (t.rungId ? t.id.slice(0, -(t.rungId.length + 1)) : t.id)))
      expect(stories.size, s.id).toBeGreaterThanOrEqual(3)
      for (const t of own) {
        expect(t.format).toBe('word')
        expect(t.id).toContain(`${s.id}.story.`)
      }
      for (const r of s.ladder ?? []) {
        expect(own.filter(t => t.rungId === r.id).length, `${s.id}/${r.id}`).toBeGreaterThanOrEqual(3)
      }
    }
  })
  test('ids are unique, distinct from existing word templates, and registered', () => {
    const ids = WORD_TEMPLATES.map(t => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const s of MEASURABLE) expect(templatesFor(s.id).some(t => t.format === 'word'), s.id).toBe(true)
    for (const t of WORD_TEMPLATES) expect(templatesFor(t.skillId, t.rungId).some(x => x.id === t.id), t.id).toBe(true)
  })
})

describe.each(WORD_TEMPLATES.map(t => [t.id, t] as const))('word template %s', (_id, t) => {
  test('answer key matches independent solve, 500 seeds; reading load and wording', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      expect(it.skillId).toBe(t.skillId)
      expect(it.format).toBe('word')
      expect(it.templateId).toBe(t.id)
      if (t.rungId) expect(it.rungId).toBe(t.rungId)
      expect(isCorrect(it, t.solve(it)), `${it.id}: ${it.prompt}`).toBe(true)
      expect(words(it.prompt), it.prompt).toBeLessThanOrEqual(40)
      expect(it.prompt + it.speak).not.toMatch(/!/)
      expect(it.speak).not.toMatch(/[×÷−+=$]/)
      const lower = it.prompt.toLowerCase()
      for (const b of BANNED) expect(lower, `${it.id} mentions ${b}`).not.toContain(b)
      if (it.choices) {
        const n = (seed % 3) + 2
        expect(it.choices).toHaveLength(n)
        expect(new Set(it.choices.map(c => c.label)).size).toBe(n)
        for (const c of it.choices.filter(c => !isCorrect(it, c.id))) {
          expect(c.error, `${it.id} ${c.label}`).toBeDefined()
          const swapped: Item = { ...it, answer: { kind: 'choice', choiceId: c.id } }
          expect(isCorrect(swapped, t.solve(swapped)), `${it.id} wrong choice ${c.label}`).toBe(false)
        }
      }
    }
  })
})

test('compare stories never name more accounts than the choices shown', () => {
  const counts = ['two', 'three', 'four']
  for (const t of WORD_TEMPLATES.filter(x => x.skillId === 'compare-order')) {
    for (const n of [2, 3, 4] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        const item = instantiate(t, createRng(seed), seed, n)
        for (const w of counts.filter((_, i) => i + 2 !== item.choices!.length)) expect(item.prompt.split(/\W+/), t.id).not.toContain(w)
      }
    }
  }
})

test('fraction word answers are fractions or whole numbers, never decimals', () => {
  for (const t of FRACTION_WORD_TEMPLATES) {
    for (let seed = 1; seed <= 200; seed++) {
      const it = build(t, seed)
      expect(['fraction', 'number']).toContain(it.answer.kind)
      expect(answerText(it), it.id).toMatch(/^\d+(?: \d+\/\d+|\/\d+)?$/)
      expect(it.prompt, it.id).not.toMatch(/\d\.\d/)
    }
  }
})

test('a count never sits next to a fraction unless it is an intended mixed number', () => {
  for (const t of FRACTION_WORD_TEMPLATES) {
    for (let seed = 1; seed <= 200; seed++) {
      const it = build(t, seed)
      const mixed = it.prompt.match(/\d+ \d+\/\d+/g) ?? []
      const intended: string[] = []
      for (const f of [it.fracOperands?.a, it.fracOperands?.b]) if (f && f.whole > 0 && f.num > 0) intended.push(fracText(f))
      // A to-improper story shows one mixed number (the answer is its improper form).
      if (it.answer.kind === 'fraction' && it.answer.form === 'improper') intended.push(fracText({ ...it.answer.value, whole: Math.floor(it.answer.value.num / it.answer.value.den), num: it.answer.value.num % it.answer.value.den }))

      expect([...mixed].sort(), `${it.id}: ${it.prompt}`).toEqual([...intended].sort())
    }
  }
})

describe('measurement word problems', () => {
  test('speech has no digits, no picture is needed, and only money uses decimals', () => {
    for (const t of MEASUREMENT_WORD_TEMPLATES) {
      for (let seed = 1; seed <= 200; seed++) {
        const it = build(t, seed)
        expect(it.speak, `${it.id}: ${it.speak}`).not.toMatch(/\d/)
        expect(it.visual, it.id).toBeUndefined()
        if (!it.skillId.startsWith('money-')) expect(answerText(it), it.id).not.toMatch(/\d\.\d/)
        expect(it.prompt.replace(/\$\d[\d,]*\.\d{2}/g, ''), `${it.id}: ${it.prompt}`).not.toMatch(/\d\.\d/)
      }
    }
  })
  test('a count never sits next to a fraction unless it is the amount being converted', () => {
    for (const t of MEASUREMENT_WORD_TEMPLATES) {
      for (let seed = 1; seed <= 200; seed++) {
        const it = build(t, seed)
        const mixed = it.prompt.match(/\d+ \d+\/\d+/g) ?? []
        const a = it.fracOperands?.a
        const intended = a && a.whole > 0 && a.num > 0 ? [fracText(a)] : []
        expect(mixed, `${it.id}: ${it.prompt}`).toEqual(intended)
      }
    }
  })
})
