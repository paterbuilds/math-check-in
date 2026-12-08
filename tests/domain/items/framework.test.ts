import fc from 'fast-check'
import { beforeAll, describe, expect, test } from 'vitest'
import { createRng } from '../../../src/domain/rng'
import { buildChoices, choiceIdFor, formatNumber } from '../../../src/domain/items/distractors'
import { generateItem, registerTemplates, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import type { ErrorType } from '../../../src/domain/types'

const wrongArb = fc.array(fc.record({ value: fc.integer({ min: 0, max: 200000 }), error: fc.constantFrom<ErrorType>('placeValue', 'concept', 'lostTrack') }), { maxLength: 8 })

describe('buildChoices', () => {
  test('never contains the correct value twice and has exactly n choices', () => {
    fc.assert(fc.property(fc.integer(), fc.integer({ min: 0, max: 200000 }), wrongArb, fc.constantFrom<2 | 3 | 4>(2, 3, 4), (seed, correct, wrongs, n) => {
      const cs = buildChoices(createRng(seed), correct, wrongs, n)
      expect(cs).toHaveLength(n)
      expect(cs.filter(c => c.id === choiceIdFor(correct))).toHaveLength(1)
      expect(new Set(cs.map(c => c.id)).size).toBe(n)
      expect(new Set(cs.map(c => c.label)).size).toBe(n)
      expect(cs.find(c => c.id === choiceIdFor(correct))!.error).toBeUndefined()
      for (const c of cs) if (c.id !== choiceIdFor(correct)) expect(c.error).toBeDefined()
    }), { numRuns: 300 })
  })
  test('fills short lists with near-miss numbers tagged unknown', () => {
    const cs = buildChoices(createRng(1), 500, [], 4)
    expect(cs).toHaveLength(4)
    expect(cs.filter(c => c.error === 'unknown')).toHaveLength(3)
  })
  test('keeps the error tag of a wrong value and drops wrongs equal to correct', () => {
    const cs = buildChoices(createRng(2), 70, [{ value: 70, error: 'concept' }, { value: 7, error: 'placeValue' }], 2)
    expect(cs.map(c => c.label).sort()).toEqual(['7', '70'])
    expect(cs.find(c => c.label === '7')!.error).toBe('placeValue')
  })
  test('formats labels with commas', () => {
    expect(formatNumber(1234567)).toBe('1,234,567')
    const cs = buildChoices(createRng(3), 40006, [{ value: 4006, error: 'placeValue' }], 2)
    expect(cs.map(c => c.label).sort()).toEqual(['4,006', '40,006'])
  })
})

describe('generator', () => {
  const mk = (id: string, format: ItemTemplate['format'], rungId?: string): ItemTemplate => ({
    id, skillId: 'fw-skill', format, rungId,
    make: rng => ({ skillId: 'fw-skill', format, prompt: `q ${rng.int(1, 1000)}`, speak: 'q', answer: { kind: 'digits', value: '1' } }),
    solve: () => '1',
  })
  beforeAll(() => {
    registerTemplates([mk('fw.a', 'symbolic'), mk('fw.b', 'word'), mk('fw.c', 'symbolic', 'r2')])
    registerTemplates([mk('fw.a', 'symbolic')]) // idempotent: same id replaces
  })
  test('registration is idempotent', () => {
    expect(templatesFor('fw-skill').map(t => t.id)).toEqual(['fw.a', 'fw.b', 'fw.c'])
  })
  test('templatesFor filters by rung (unrung templates match any rung)', () => {
    expect(templatesFor('fw-skill', 'r1').map(t => t.id)).toEqual(['fw.a', 'fw.b'])
    expect(templatesFor('fw-skill', 'r2').map(t => t.id)).toEqual(['fw.a', 'fw.b', 'fw.c'])
  })
  test('generateItem is deterministic for a seed', () => {
    fc.assert(fc.property(fc.integer(), seed => {
      const a = generateItem('fw-skill', { seed, choices: 3 }), b = generateItem('fw-skill', { seed, choices: 3 })
      expect(a).toEqual(b)
      expect(a.id).toBe(`${a.templateId}:${seed}`)
      expect(a.seed).toBe(seed)
    }))
  })
  test('excluded templates are never used', () => {
    for (let seed = 0; seed < 200; seed++) {
      const it = generateItem('fw-skill', { seed, choices: 2, exclude: new Set(['fw.a']) })
      expect(it.templateId).not.toBe('fw.a')
    }
  })
  test('format filter is honoured and a rung is stamped on the item', () => {
    for (let seed = 0; seed < 50; seed++) {
      const it = generateItem('fw-skill', { seed, choices: 2, format: 'word', rungId: 'r1' })
      expect(it.format).toBe('word')
      expect(it.rungId).toBe('r1')
    }
  })
  test('throws a clear error when no template remains', () => {
    expect(() => generateItem('fw-skill', { seed: 1, choices: 2, exclude: new Set(['fw.a', 'fw.b', 'fw.c']) })).toThrow(/fw-skill/)
    expect(() => generateItem('nope', { seed: 1, choices: 2 })).toThrow(/nope/)
    expect(() => generateItem('fw-skill', { seed: 1, choices: 2, format: 'visual' })).toThrow(/visual/)
  })
})
