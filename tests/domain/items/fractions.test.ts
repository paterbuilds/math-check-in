import { describe, expect, test } from 'vitest'
import fc from 'fast-check'
import { isCorrect, parseFraction } from '../../../src/domain/answers'
import { fracValueEq } from '../../../src/domain/fractions'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { generateItem, instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates, registerFractions } from '../../../src/domain/items'
import {
  addAcross, biggerDenBigger, buildFracChoices, flipWrong, fracChoiceId, numOnlyScaled, numOnlyTimesWhole,
} from '../../../src/domain/items/fractionCommon'
import type { Frac, Item } from '../../../src/domain/types'

registerAllTemplates()

const f = (whole: number, num: number, den: number): Frac => ({ whole, num, den })
const BASIC = ['frac-meaning', 'frac-of-amount', 'frac-equivalent', 'frac-simplify', 'frac-compare']
const skills = SKILLS.filter(s => BASIC.includes(s.id))
const allTemplates: ItemTemplate[] = skills.flatMap(s => templatesFor(s.id))
const build = (t: ItemTemplate, seed: number): Item => instantiate(t, createRng(seed), seed, ((seed % 3) + 2) as 2 | 3 | 4)

describe('registration and coverage', () => {
  test('every non-word format of the five basic skills has a template, and only declared formats are used', () => {
    for (const s of skills) {
      for (const fmt of s.formats.filter(x => x !== 'word')) expect(templatesFor(s.id).some(t => t.format === fmt), `${s.id}/${fmt}`).toBe(true)
      for (const t of templatesFor(s.id)) expect(s.formats, t.id).toContain(t.format)
    }
  })
  test('is idempotent', () => {
    const before = allTemplates.length
    registerFractions(); registerAllTemplates()
    expect(skills.flatMap(s => templatesFor(s.id)).length).toBe(before)
  })
})

describe('distractor builders', () => {
  test('addAcross adds tops and bottoms', () => {
    expect(addAcross(f(0, 1, 2), f(0, 1, 3))).toEqual({ value: f(0, 2, 5), error: 'wholeNumberThinking' })
  })
  test('biggerDenBigger picks the larger denominator as larger', () => {
    expect(biggerDenBigger(f(0, 3, 5), f(0, 3, 8))).toEqual({ value: f(0, 3, 8), error: 'wholeNumberThinking' })
    expect(biggerDenBigger(f(0, 1, 12), f(0, 2, 3))).toEqual({ value: f(0, 1, 12), error: 'wholeNumberThinking' })
  })
  test('numOnlyScaled scales only the numerator', () => {
    expect(numOnlyScaled(f(0, 3, 4), 2)).toEqual({ value: f(0, 6, 4), error: 'wholeNumberThinking' })
  })
  test('flipWrong inverts the dividend instead of the divisor', () => {
    // 2/3 ÷ 4/5 done as 3/2 × 4/5 = 12/10
    expect(fracValueEq(flipWrong(f(0, 2, 3), f(0, 4, 5)).value, f(0, 6, 5))).toBe(true)
    expect(flipWrong(f(0, 2, 3), f(0, 4, 5)).error).toBe('concept')
  })
  test('numOnlyTimesWhole multiplies top and bottom by the whole number', () => {
    expect(numOnlyTimesWhole(f(0, 2, 3), 4)).toEqual({ value: f(0, 8, 12), error: 'wholeNumberThinking' })
  })
})

describe('buildFracChoices', () => {
  const arbFrac = fc.record({ whole: fc.constant(0), num: fc.integer({ min: 0, max: 15 }), den: fc.integer({ min: 1, max: 12 }) })
  test('exactly n choices, no two equal in value, correct present once', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 10_000 }), arbFrac, fc.array(arbFrac, { maxLength: 6 }), fc.constantFrom(2, 3, 4),
      (seed, correct, wrongs, n) => {
        const cs = buildFracChoices(createRng(seed), correct, wrongs.map(value => ({ value, error: 'concept' as const })), n as 2 | 3 | 4)
        expect(cs).toHaveLength(n)
        const values = cs.map(c => parseFraction(c.label)!)
        for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) expect(fracValueEq(values[i], values[j])).toBe(false)
        expect(cs.filter(c => c.id === fracChoiceId(correct))).toHaveLength(1)
        expect(cs.filter(c => fracValueEq(parseFraction(c.label)!, correct))).toHaveLength(1)
        for (const c of cs) if (c.id !== fracChoiceId(correct)) expect(c.error).toBeDefined()
      }))
  })
  test('2/4 is never a wrong choice when 1/2 is correct', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const cs = buildFracChoices(createRng(seed), f(0, 1, 2), [{ value: f(0, 2, 4), error: 'concept' }, { value: f(0, 1, 4), error: 'concept' }], 4)
      expect(cs.map(c => c.label)).not.toContain('2/4')
    }
  })
  test('fracChoiceId spells out the shape', () => {
    expect(fracChoiceId(f(1, 3, 4))).toBe('f1-3-4')
  })
})

describe.each(allTemplates.map(t => [t.id, t] as const))('template %s', (_id, t) => {
  test('solve agrees with the answer, wrong choices are wrong, speech has words only (500 seeds)', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const it = build(t, seed)
      const where = `${it.id}: ${it.prompt} ${JSON.stringify(it.visual)}`
      expect(it.skillId).toBe(t.skillId)
      expect(it.format).toBe(t.format)
      expect(it.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
      expect(it.speak, where).not.toMatch(/\//)
      expect(it.speak, where).not.toMatch(/\d/)
      expect(it.speak).not.toMatch(/[×÷−+=]/)
      expect(isCorrect(it, t.solve(it)), where).toBe(true)
      if (it.choices) {
        const n = (seed % 3) + 2
        const expected = t.skillId === 'frac-compare' ? Math.min(n, 3) : n
        expect(it.choices, where).toHaveLength(expected)
        expect(new Set(it.choices.map(c => c.id)).size).toBe(expected)
        expect(new Set(it.choices.map(c => c.label)).size).toBe(expected)
        const wrong = it.choices.filter(c => !isCorrect(it, c.id))
        expect(wrong).toHaveLength(expected - 1)
        for (const c of wrong) {
          expect(c.error, `${where} ${c.label}`).toBeDefined()
          const swapped: Item = { ...it, answer: { kind: 'choice', choiceId: c.id } }
          expect(isCorrect(swapped, t.solve(swapped)), `${where} wrong choice ${c.label}`).toBe(false)
        }
      } else if (it.answer.kind === 'number') {
        const wrongItem: Item = { ...it, answer: { kind: 'number', value: it.answer.value + 1 } }
        expect(isCorrect(wrongItem, t.solve(wrongItem))).toBe(false)
      } else if (it.answer.kind === 'fraction') {
        const v = it.answer.value
        const wrongItem: Item = { ...it, answer: { ...it.answer, value: { ...v, num: v.num + 1 } } }
        expect(isCorrect(wrongItem, t.solve(wrongItem))).toBe(false)
      } else throw new Error(`unexpected answer kind ${it.answer.kind}`)
    }
  })
  test('picture specs are consistent', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const v = build(t, seed).visual
      if (!v) continue
      if (v.kind === 'fractionBar') { expect(v.shaded).toBeGreaterThanOrEqual(0); expect(v.shaded).toBeLessThanOrEqual(v.parts * (v.bars ?? 1)) }
      if (v.kind === 'fractionCircle') { expect(v.shaded).toBeGreaterThanOrEqual(0); expect(v.shaded).toBeLessThanOrEqual(v.parts * (v.circles ?? 1)) }
      if (v.kind === 'fractionLine') { expect(v.mark).toBeGreaterThanOrEqual(0); expect(v.mark).toBeLessThanOrEqual(v.parts * v.max) }
    }
  })
})

test('frac-simplify items must be simplified', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const it = generateItem('frac-simplify', { seed, format: 'symbolic', choices: 4 })
    expect(it.answer.kind === 'fraction' && it.answer.mustSimplify).toBe(true)
  }
})

test('frac-compare offers the two fractions and "They are equal"', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const it = generateItem('frac-compare', { seed, format: 'symbolic', choices: 4 })
    expect(it.choices!.map(c => c.label)).toContain('They are equal')
  }
})

test('generateItem is deterministic for a seed', () => {
  for (let seed = 1; seed <= 30; seed++) {
    expect(generateItem('frac-equivalent', { seed, choices: 3 })).toEqual(generateItem('frac-equivalent', { seed, choices: 3 }))
  }
})
