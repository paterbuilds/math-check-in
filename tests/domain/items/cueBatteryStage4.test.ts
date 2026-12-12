import { describe, expect, test } from 'vitest'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import { registerAllTemplates } from '../../../src/domain/items'
import type { Item } from '../../../src/domain/types'
import { ORDER_IS_THE_SKILL, SHAPE_SIGN, cueBound, cueRates, promptShape } from '../../helpers/cueBattery'

registerAllTemplates()

/** Every Stage 4 template that can show choices: all formats but spot-the-mistake (its choices are the worked lines). */
const STAGE4 = [...new Map(SKILLS.filter(s => s.strand === 'negatives' || s.strand === 'exponents')
  .flatMap(s => templatesFor(s.id)).filter(t => t.format !== 'spotMistake').map(t => [t.id, t])).values()]

const choiceItem = (id: string, labels: string[], key = 0): Item => ({
  id, seed: 1, templateId: id, skillId: 'x', format: 'symbolic', prompt: '', speak: '',
  answer: { kind: 'choice', choiceId: `c${key}` }, choices: labels.map((label, i) => ({ id: `c${i}`, label })),
}) as Item

describe('Ruling T7 cue battery: how labels are read (T7 sweep)', () => {
  test('signed numbers, money, temperatures and feet are read as their values', () => {
    const r = cueRates([choiceItem('a', ['−8°F', '8°F', '−$2.50', '−40 feet'])])
    expect(r['rank 2 of 4']).toBe(1)
    expect(r['negative']).toBeCloseTo(1 / 3)
    expect(r['± pair']).toBe(0.5)
  })
  test('the only positive, the odd sign out, and the largest and smallest size', () => {
    const r = cueRates([choiceItem('a', ['5', '−3', '−11'])])
    expect(r['positive']).toBe(1)
    expect(r['odd sign out']).toBe(1)
    expect(r['smallest size']).toBe(0)
    expect(r['largest size']).toBe(0)
  })
  test('expressions are read as their value, term count and form', () => {
    const r = cueRates([choiceItem('a', ['3 × 3 × 3 × 3', '3 × 4', '4 × 4 × 4', '3 + 3 + 3 + 3'])])
    expect(r['rank 4 of 4']).toBe(1)
    expect(r['most terms']).toBe(0.5)
    expect(r['shares a term count']).toBe(0.5)
    expect(r['odd form out']).toBe(0)
  })
  test('a pair "7 and 8" is read as its smaller number; a list by its places', () => {
    expect(cueRates([choiceItem('a', ['7 and 8', '6 and 7', '8 and 9'])])['middle']).toBe(1)
    const lists = cueRates([choiceItem('a', ['−10, −3, 2, 5', '−3, −10, 2, 5', '−10, −3, 5, 2', '5, 2, −3, −10'])])
    expect(lists['list most like the others']).toBe(1)
    expect(lists['list least like the others']).toBe(0)
  })
  test('the sign by prompt shape (Ruling T8): numbers taken out, brackets kept; the better sign per shape', () => {
    expect(promptShape('What is −3 − (−8.25)?')).toBe('What is # − (#)?')
    expect(promptShape('It was −$4 at noon.')).toBe('It was # at noon.')
    const colder = (k: number, v: number): Item => ({ ...choiceItem('a', [String(v), String(-v)]), prompt: `It was ${k}. It got colder.` })
    const warmer = (k: number, v: number): Item => ({ ...choiceItem('a', [String(v), String(-v)]), prompt: `It was ${k}. It got warmer.` })
    // 20 "colder" items with negative keys and 20 "warmer" items with positive keys: the shape finds every key.
    const fixed = [...Array.from({ length: 20 }, (_, i) => colder(i, -3)), ...Array.from({ length: 20 }, (_, i) => warmer(i, 3))]
    expect(cueRates(fixed)[SHAPE_SIGN]).toBe(1)
    expect(cueRates(fixed)['positive']).toBe(0.5)
    // Shapes seen fewer than 20 times are pooled.
    expect(cueRates([colder(1, -3), warmer(1, 3)])[SHAPE_SIGN]).toBe(0.5)
  })
  test('ORDER_IS_THE_SKILL leaves out rank and sign rules, keeps size rules', () => {
    const r = cueRates([choiceItem('a', ['5', '−3', '−11'])], ORDER_IS_THE_SKILL)
    expect(Object.keys(r).filter(k => /rank|positive|negative|middle|odd sign/.test(k))).toEqual([])
    expect(r['largest size']).toBe(0)
  })
})

describe('Ruling T7 cue battery over every Stage 4 choice template (T7 sweep)', () => {
  test('there are Stage 4 choice templates in both strands', () => {
    expect(STAGE4.filter(t => t.skillId.startsWith('neg') || t.skillId === 'abs-value').length).toBeGreaterThanOrEqual(19)
    expect(STAGE4.filter(t => t.skillId.startsWith('exp') || t.skillId === 'sqrt' || t.skillId === 'sci-notation').length).toBeGreaterThanOrEqual(17)
  })
  test('no single-rule guess beats chance + 15 points at n = 2, 3, 4 (1000 seeds per template, grouped by choice count)', () => {
    const bad: string[] = []
    for (const t of STAGE4) {
      const exempt = t.skillId === 'neg-compare' ? ORDER_IS_THE_SKILL : undefined
      for (const n of [2, 3, 4] as const) {
        const its = Array.from({ length: 1000 }, (_, i) => instantiate(t, createRng(i + 1), i + 1, n)).filter(i => i.choices)
        for (const size of [2, 3, 4]) {
          const group = its.filter(i => i.choices!.length === size)
          for (const [rule, v] of Object.entries(cueRates(group, exempt))) {
            if (v > cueBound(size) + 1e-9) bad.push(`${t.id} n=${n} (${size} choices, ${group.length} items): ${rule} ${(100 * v).toFixed(0)}%`)
          }
        }
      }
    }
    expect(bad).toEqual([])
  }, 300_000)
  /**
   * Templates that are always typed (T7 sweep and Ruling T8; their format kept). Every other template must keep a share
   * of choice items, so a template that goes fully typed by accident is caught here.
   */
  const ALWAYS_TYPED = [
    'neg-meaning.visual', 'neg-meaning.story.forecast', 'neg-meaning.story.sealevel', 'neg-meaning.story.overdraft',
    'abs-value.story.bill', 'neg-subtract.story.temperature', 'neg-subtract.story.elevation', 'neg-subtract.story.garage',
    // Final review I1: every neg-mul-div story shape fixes the answer's sign (times and share negative, how many and
    // cancelled fees positive), so the stories are typed.
    'neg-mul-div.story.temperature', 'neg-mul-div.story.diver', 'neg-mul-div.story.fees',
    'exp-evaluate.story.codes', 'exp-evaluate.story.crate', 'exp-evaluate.story.room', 'sqrt.visual', 'sqrt.story.garden',
    'sqrt.story.lot', 'sqrt.story.tiles', 'exp-order-of-ops.story.island', 'exp-order-of-ops.story.patio',
    'exp-order-of-ops.story.rugs', 'sci-notation.toStandard', 'sci-notation.story.population', 'sci-notation.story.storage',
    'sci-notation.story.sun', 'sci-notation.story.tiny',
  ]
  /** The least share of choice items at 4 choices (10%), but exp-evaluate.symbolic: only 10ᵉ has a fair set (about 1–2%). */
  const MIN_SHARE: Record<string, number> = { 'exp-evaluate.symbolic': 0.004 }
  test('always-typed templates are exactly the list; every other template keeps a share of choice items', () => {
    const seen: string[] = []
    for (const t of STAGE4) {
      const share = Array.from({ length: 500 }, (_, i) => instantiate(t, createRng(i + 1), i + 1, 4)).filter(i => i.choices).length / 500
      if (ALWAYS_TYPED.includes(t.id)) expect([t.id, share]).toEqual([t.id, 0])
      else expect([t.id, share >= (MIN_SHARE[t.id] ?? 0.1)], `${t.id}: ${share}`).toEqual([t.id, true])
      seen.push(t.id)
    }
    expect(ALWAYS_TYPED.filter(id => !seen.includes(id))).toEqual([])
  }, 60_000)
  test('× and ÷ choice sets always hold −key; the key is positive about half the time, overall and within each prompt shape (final review I1)', () => {
    for (const t of STAGE4.filter(x => x.skillId === 'neg-mul-div')) {
      const shapes = new Map<string, [number, number]>()
      let neg = 0, total = 0
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 1000; seed++) {
          const it = instantiate(t, createRng(seed), seed, n)
          if (!it.choices) continue
          const key = it.choices.find(c => c.id === (it.answer as { choiceId: string }).choiceId)!.label
          const minus = key.startsWith('−') ? key.slice(1) : `−${key}`
          expect(it.choices.map(c => c.label), it.prompt).toContain(minus)
          expect(it.choices.length, it.prompt).not.toBe(3)
          const isNeg = key.startsWith('−')
          neg += isNeg ? 1 : 0; total++
          const k = promptShape(it.prompt), g = shapes.get(k) ?? [0, 0]
          g[0] += isNeg ? 1 : 0; g[1]++; shapes.set(k, g)
        }
      }
      if (!total) continue
      expect([t.id, Math.abs(neg / total - 0.5) <= 0.05], `${t.id}: ${neg}/${total} negative`).toEqual([t.id, true])
      for (const [k, [ng, all]] of shapes) if (all >= 100) expect([k, Math.abs(ng / all - 0.5) <= 0.08], `${k}: ${ng}/${all}`).toEqual([k, true])
    }
  }, 60_000)
  test('every choice item of these templates is read by the battery (no label it cannot read)', () => {
    const unread: string[] = []
    for (const t of STAGE4) {
      for (let seed = 1; seed <= 200; seed++) {
        const it = instantiate(t, createRng(seed), seed, ((seed % 3) + 2) as 2 | 3 | 4)
        if (it.choices && Object.keys(cueRates([it])).length === 0) unread.push(`${t.id}: ${it.choices.map(c => c.label).join(' | ')}`)
      }
    }
    expect(unread.slice(0, 10)).toEqual([])
  })
})
