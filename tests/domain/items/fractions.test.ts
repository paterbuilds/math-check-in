import { describe, expect, test } from 'vitest'
import fc from 'fast-check'
import { isCorrect, parseFraction } from '../../../src/domain/answers'
import { addF, divF, fracValueEq, isSimplest, mulF, subF } from '../../../src/domain/fractions'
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
const skills = SKILLS.filter(s => s.strand === 'fractions')
const allTemplates: ItemTemplate[] = skills.flatMap(s => templatesFor(s.id))
const build = (t: ItemTemplate, seed: number): Item => instantiate(t, createRng(seed), seed, ((seed % 3) + 2) as 2 | 3 | 4)

describe('registration and coverage', () => {
  test('every fraction skill has templates for every declared non-word format', () => {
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
    expect(flipWrong(f(0, 2, 3), f(0, 4, 5)).error).toBe('wholeNumberThinking')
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
        // frac-compare has three honest answers (R3); a worked item offers at most one choice per line.
        const expected = t.skillId === 'frac-compare' ? Math.min(n, 3) : it.visual?.kind === 'worked' ? Math.min(n, it.visual.lines.length) : n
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

// ---------- fraction operations (Task 4) ----------

const OP_SKILLS = ['frac-add-sub-like', 'frac-add-sub-unlike', 'frac-add-sub-mixed', 'frac-multiply', 'frac-divide']
const OPERAND = String.raw`\d+(?: \d+\/\d+|\/\d+)?`
const EXPR = new RegExp(`(${OPERAND}) ([+−×÷]) (${OPERAND})`)
const top = (x: Frac): number => x.whole * x.den + x.num
const fracPart = (x: Frac): Frac => f(0, x.num, x.den)
const compute = (a: Frac, b: Frac, op: string): Frac =>
  (op === '+' ? addF(a, b) : op === '-' || op === '−' ? subF(a, b) : op === '×' ? mulF(a, b) : divF(a, b))

/** The operation an item asks about, read from its prompt ("What is 3/4 + 1/6?", "worked out 6 ÷ 3/4 ..."). */
function opIn(it: Item): { a: Frac; b: Frac; op: string } | null {
  const m = EXPR.exec(it.prompt)
  return m ? { a: parseFraction(m[1])!, b: parseFraction(m[3])!, op: m[2] } : null
}

const itemsOf = (skillId: string, seeds: number, format?: Item['format']): Item[] =>
  Array.from({ length: seeds }, (_, i) => generateItem(skillId, { seed: i + 1, ...(format ? { format } : {}), choices: ((i % 3) + 2) as 2 | 3 | 4 }))

describe('fraction operations', () => {
  test('typed operation items set fracOperands that give the answer', () => {
    for (const s of OP_SKILLS) {
      for (const t of templatesFor(s)) {
        for (let seed = 1; seed <= 300; seed++) {
          const it = build(t, seed)
          if (it.answer.kind !== 'fraction') continue
          const where = `${it.id}: ${it.prompt}`
          expect(it.fracOperands, where).toBeDefined()
          const { a, b, op } = it.fracOperands!
          expect(fracValueEq(compute(a, b, op), it.answer.value), where).toBe(true)
        }
      }
    }
  })
  test('operations stay in range: no negative or zero result, no zero dividend, denominators at most 12', () => {
    for (const s of OP_SKILLS) {
      for (const t of templatesFor(s)) {
        for (let seed = 1; seed <= 300; seed++) {
          const it = build(t, seed)
          const written = opIn(it)
          for (const o of [written, it.fracOperands].filter(x => x != null)) {
            const where = `${it.id}: ${it.prompt}`
            expect(o.a.den, where).toBeLessThanOrEqual(12)
            expect(o.b.den, where).toBeLessThanOrEqual(12)
            expect(top(o.a), where).toBeGreaterThan(0)
            expect(top(o.b), where).toBeGreaterThan(0)
            if (o.op === '-' || o.op === '−') expect(top(o.a) * o.b.den, where).toBeGreaterThan(top(o.b) * o.a.den)
            // Written operands are in lowest terms, except same-denominator items (2/8 + 3/8 is natural there).
            if (s !== 'frac-add-sub-like' && o === written) for (const x of [o.a, o.b]) expect(x.num === 0 || isSimplest(fracPart(x)), where).toBe(true)
          }
        }
      }
    }
  })
  test('frac-mixed-improper items are typed and set the asked form', () => {
    for (const t of templatesFor('frac-mixed-improper')) {
      for (let seed = 1; seed <= 200; seed++) {
        const it = build(t, seed)
        expect(it.answer.kind).toBe('fraction')
        if (it.answer.kind !== 'fraction') continue
        expect(it.answer.form, it.prompt).toBe(/mixed number/.test(it.prompt) ? 'mixed' : 'improper')
        // The same value in the other form is wrong.
        const v = it.answer.value
        const other = it.answer.form === 'mixed' ? `${top(v)}/${v.den}` : `${Math.floor(top(v) / v.den)} ${top(v) % v.den}/${v.den}`
        expect(isCorrect(it, other), `${it.prompt} ${other}`).toBe(false)
      }
    }
  })
  test('unlike items cover both related and unrelated denominators within 200 seeds', () => {
    let related = 0, unrelated = 0
    for (const it of itemsOf('frac-add-sub-unlike', 200, 'symbolic')) {
      const o = opIn(it)!
      expect(o.a.den, it.prompt).not.toBe(o.b.den)
      const [lo, hi] = [Math.min(o.a.den, o.b.den), Math.max(o.a.den, o.b.den)]
      if (hi % lo === 0) related++
      else unrelated++
    }
    expect(related).toBeGreaterThan(0)
    expect(unrelated).toBeGreaterThan(0)
  })
  test('mixed subtraction includes a regrouping case within 200 seeds', () => {
    const regroup = itemsOf('frac-add-sub-mixed', 200, 'symbolic').filter(it => {
      const o = opIn(it)!
      return o.op === '−' && top(fracPart(o.a)) * o.b.den < top(fracPart(o.b)) * o.a.den
    })
    expect(regroup.length).toBeGreaterThan(0)
    expect(itemsOf('frac-add-sub-mixed', 200, 'symbolic').every(it => opIn(it)!.a.whole > 0 && opIn(it)!.b.whole > 0)).toBe(true)
  })
  test('addAcross distractor appears in unlike-denominator choice items and is tagged wholeNumberThinking', () => {
    let seen = 0
    for (const it of itemsOf('frac-add-sub-unlike', 200, 'symbolic')) {
      const o = opIn(it)!
      if (!it.choices || o.op !== '+') continue
      seen++
      const across = addAcross(o.a, o.b).value
      const c = it.choices.find(x => fracValueEq(parseFraction(x.label)!, across))
      expect(c, `${it.prompt} ${it.choices.map(x => x.label).join(', ')}`).toBeDefined()
      expect(c!.error).toBe('wholeNumberThinking')
    }
    expect(seen).toBeGreaterThan(10)
  })
  test('no worked line repeats the line before it, and a "Simplest form" line appears only when something simplifies', () => {
    let short = 0, long = 0
    for (const s of OP_SKILLS) {
      for (const t of templatesFor(s).filter(x => x.format === 'spotMistake')) {
        for (let seed = 1; seed <= 300; seed++) {
          const it = build(t, seed)
          if (it.visual?.kind !== 'worked') throw new Error('no worked lines')
          const values = it.visual.lines.map(l => /: (.+)$/.exec(l)![1])
          for (let i = 1; i < values.length; i++) expect(values[i], it.visual.lines.join(' / ')).not.toBe(values[i - 1])
          if (values.length === 4) long++
          else { expect(values).toHaveLength(3); short++ }
        }
      }
    }
    expect(short).toBeGreaterThan(0)
    expect(long).toBeGreaterThan(0)
  })
  test('frac-divide includes whole ÷ fraction and frac-multiply includes whole × fraction within 200 seeds', () => {
    expect(itemsOf('frac-divide', 200, 'symbolic').some(it => { const o = opIn(it)!; return o.a.num === 0 && o.b.num > 0 })).toBe(true)
    expect(itemsOf('frac-multiply', 200, 'symbolic').some(it => { const o = opIn(it)!; return (o.a.num === 0) !== (o.b.num === 0) })).toBe(true)
  })
})
