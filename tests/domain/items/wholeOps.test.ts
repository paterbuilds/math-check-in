import { describe, expect, test } from 'vitest'
import { isCorrect } from '../../../src/domain/answers'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates, registerWholeOps } from '../../../src/domain/items'
import { noCarry, shiftedPartial, factSlip, wrongOp, subtractSmallerFromLarger } from '../../../src/domain/items/distractors'
import type { Item } from '../../../src/domain/types'

registerAllTemplates()
const WO = SKILLS.filter(s => s.strand === 'wholeOps')
const allTemplates: ItemTemplate[] = WO.flatMap(s => templatesFor(s.id))
const build = (t: ItemTemplate, seed: number, choices?: 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, choices ?? (((seed % 3) + 2) as 2 | 3 | 4))
const nums = (s: string): number[] => (s.match(/\d[\d,]*/g) ?? []).map(x => Number(x.replace(/,/g, '')))
const ndigits = (n: number): number => String(n).length

describe('registration and coverage', () => {
  test('is idempotent', () => {
    const before = allTemplates.length
    registerWholeOps(); registerWholeOps(); registerAllTemplates()
    expect(WO.flatMap(s => templatesFor(s.id)).length).toBe(before)
  })
  test('every declared format has a template; every rung has every declared format', () => {
    for (const s of WO) {
      for (const f of s.formats) expect(templatesFor(s.id).some(t => t.format === f), `${s.id}/${f}`).toBe(true)
      for (const r of s.ladder ?? []) for (const f of s.formats) {
        expect(templatesFor(s.id, r.id).some(t => t.format === f), `${s.id}/${r.id}/${f}`).toBe(true)
      }
    }
  })
  test('templates only use declared formats', () => {
    for (const s of WO) for (const t of templatesFor(s.id)) expect(s.formats, t.id).toContain(t.format)
  })
})

describe.each(allTemplates.map(t => [t.id, t] as const))('template %s', (_id, t) => {
  test('solve agrees with the answer, wrong choices disagree (1000 seeds)', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const it = build(t, seed)
      expect(it.skillId).toBe(t.skillId)
      expect(it.format).toBe(t.format)
      expect(it.templateId).toBe(t.id)
      if (t.rungId) expect(it.rungId).toBe(t.rungId)
      expect(it.prompt.length).toBeGreaterThan(0)
      expect(it.speak.length).toBeGreaterThan(0)
      expect(it.prompt + it.speak).not.toMatch(/!/)
      expect(it.speak).not.toMatch(/[×÷−+=]/)
      expect(isCorrect(it, t.solve(it)), `${it.id}: ${it.prompt} ${JSON.stringify(it.visual)}`).toBe(true)
      if (it.choices) {
        const n = it.visual?.kind === 'worked' && it.format === 'spotMistake' ? it.visual.lines.length : (seed % 3) + 2 // spot-the-mistake offers every line
        expect(it.choices).toHaveLength(n)
        expect(new Set(it.choices.map(c => c.id)).size).toBe(n)
        expect(new Set(it.choices.map(c => c.label)).size).toBe(n)
        const wrong = it.choices.filter(c => !isCorrect(it, c.id))
        expect(wrong).toHaveLength(n - 1)
        for (const c of wrong) {
          expect(c.error, `${it.id} ${c.label}`).toBeDefined()
          const swapped: Item = { ...it, answer: { kind: 'choice', choiceId: c.id } }
          expect(isCorrect(swapped, t.solve(swapped)), `${it.id} wrong choice ${c.label}`).toBe(false)
        }
      } else {
        expect(it.answer.kind).toBe('number')
        const wrongItem: Item = { ...it, answer: { kind: 'number', value: (it.answer as { value: number }).value + 1 } }
        expect(isCorrect(wrongItem, t.solve(wrongItem))).toBe(false)
      }
    }
  })
  test('is deterministic per seed', () => {
    for (let seed = 1; seed <= 20; seed++) expect(build(t, seed)).toEqual(build(t, seed))
  })
})

describe('distractor functions', () => {
  test('noCarry(47, 38, "+") is 75', () => { expect(noCarry(47, 38, '+')).toBe(75) })
  test('noCarry for multiplication drops each carry', () => { expect(noCarry(47, 6, '×')).toBe(42) })
  test('shiftedPartial(23, 14) is 23*4 + 23*1 = 115', () => { expect(shiftedPartial(23, 14)).toBe(115) })
  test('factSlip is always different from the true answer', () => {
    for (const op of ['+', '-', '×', '÷'] as const) for (let a = 1; a <= 99; a += 7) for (let b = 1; b <= 12; b++) {
      const truth = op === '+' ? a + b : op === '-' ? a - b : op === '×' ? a * b : Math.floor(a / b)
      if (op === '-' && a < b) continue
      expect(factSlip(a, b, op), `${a}${op}${b}`).not.toBe(truth)
    }
  })
  test('factSlip is off by one in the lowest fact: 3 × 4 slips to 3 × 5, so 23 × 4 gives 95', () => { expect(factSlip(23, 4, '×')).toBe(95) })
  test('wrongOp uses another operation', () => {
    expect(wrongOp(6, 7, '×')).toBe(13)
    expect(wrongOp(6, 7, '+')).toBe(42)
    expect(wrongOp(9, 4, '-')).toBe(13)
    expect(wrongOp(6, 7)).toBe(42)
  })
  test('subtractSmallerFromLarger takes the smaller digit from the larger per column', () => {
    expect(subtractSmallerFromLarger(52, 28)).toBe(36)
    expect(subtractSmallerFromLarger(803, 475)).toBe(472)
  })
})

describe('facts', () => {
  const byId = (id: string) => allTemplates.find(t => t.id === id)!
  test('every fact key 0..12 x 0..12 is reachable', () => {
    const seen = new Set<string>()
    const t = [byId('add-facts.symbolic'), byId('mul-facts.symbolic')]
    for (let seed = 1; seed <= 6000; seed++) for (const x of t) seen.add(build(x, seed).factKey!)
    for (let a = 0; a <= 12; a++) for (let b = 0; b <= 12; b++) {
      expect(seen.has(`${a}+${b}`), `${a}+${b}`).toBe(true)
      expect(seen.has(`${a}×${b}`), `${a}×${b}`).toBe(true)
    }
  })
  test('subtraction and division facts cover their space', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 8000; seed++) for (const id of ['sub-facts.symbolic', 'div-facts.symbolic']) seen.add(build(byId(id), seed).factKey!)
    for (let a = 0; a <= 12; a++) for (let b = 0; b <= a; b++) expect(seen.has(`${a}-${b}`), `${a}-${b}`).toBe(true)
    for (let d = 1; d <= 12; d++) for (let q = 0; q <= 12; q++) expect(seen.has(`${d * q}÷${d}`), `${d * q}÷${d}`).toBe(true)
  })
  test('fact keys match the problem and use ASCII minus', () => {
    for (const s of WO.filter(x => x.factOp)) for (const t of templatesFor(s.id)) for (let seed = 1; seed <= 100; seed++) {
      const it = build(t, seed)
      expect(it.factKey, it.id).toMatch(/^\d+[+\-×÷]\d+$/)
      const [a, b] = it.factKey!.split(/[+\-×÷]/).map(Number)
      expect(a).toBeLessThanOrEqual(it.skillId === 'sub-facts' ? 18 : 144)
      if (it.skillId === 'add-facts' || it.skillId === 'mul-facts') { expect(a).toBeLessThanOrEqual(12); expect(b).toBeLessThanOrEqual(12) }
      expect(b).toBeLessThanOrEqual(12)
      if (it.format === 'symbolic') expect(it.prompt.replace(/\s/g, '').replace('−', '-')).toBe(`${it.factKey}=?`)
    }
  })
  test('symbolic facts are typed numbers', () => {
    for (const s of WO.filter(x => x.factOp)) expect(build(byId(`${s.id}.symbolic`), 3).answer.kind).toBe('number')
  })
  test('visual facts use arrays for multiply/divide and dots for add/subtract', () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const id of ['mul-facts.visual', 'div-facts.visual']) {
        const v = build(byId(id), seed).visual!
        if (v.kind !== 'array') throw new Error('expected array')
        expect(v.rows).toBeGreaterThanOrEqual(1); expect(v.rows).toBeLessThanOrEqual(12)
        expect(v.cols).toBeGreaterThanOrEqual(1); expect(v.cols).toBeLessThanOrEqual(12)
      }
      const a = build(byId('add-facts.visual'), seed).visual!
      if (a.kind !== 'dots') throw new Error('expected dots')
      expect(a.groups).toHaveLength(2)
      expect(a.groups[0] + a.groups[1]).toBeLessThanOrEqual(20)
      const s = build(byId('sub-facts.visual'), seed).visual!
      if (s.kind !== 'dots') throw new Error('expected dots')
      expect(s.groups).toHaveLength(1)
      expect(s.crossed!).toBeLessThan(s.groups[0])
    }
  })
})

describe('ladders', () => {
  for (const s of WO.filter(x => x.ladder)) for (const r of s.ladder!) {
    test(`rung ${r.id} operands have exactly ${r.digitsA} and ${r.digitsB} digits (${s.id})`, () => {
      for (const t of templatesFor(s.id, r.id)) {
        expect(t.rungId, t.id).toBe(r.id)
        for (let seed = 1; seed <= 200; seed++) {
          const it = build(t, seed)
          const [a, b] = nums(it.prompt)
          expect(ndigits(a), `${it.id} ${it.prompt}`).toBe(r.digitsA)
          expect(ndigits(b), `${it.id} ${it.prompt}`).toBe(r.digitsB)
          expect(it.rungId).toBe(r.id)
        }
      }
    })
  }
  test('subtraction never goes negative and long division has no remainder (typed answers)', () => {
    for (const s of ['sub-multidigit', 'sub-across-zeros', 'div-long']) for (const t of templatesFor(s)) for (let seed = 1; seed <= 200; seed++) {
      const it = build(t, seed)
      const [a, b] = nums(it.prompt)
      if (s === 'div-long') expect(a % b, it.prompt).toBe(0)
      else expect(a, it.prompt).toBeGreaterThan(b)
      if (it.answer.kind === 'number') expect(it.answer.value).toBeGreaterThanOrEqual(0)
    }
  })
  test('sub-across-zeros minuend always contains an internal 0 and needs borrowing', () => {
    for (const t of templatesFor('sub-across-zeros')) for (let seed = 1; seed <= 300; seed++) {
      const [a, b] = nums(build(t, seed).prompt)
      const s = String(a)
      expect(s.slice(1, -1), String(a)).toContain('0')
      expect(Number(s[s.length - 1])).toBeLessThan(b % 10)
    }
  })
  test('borrowing really crosses a zero (1000 seeds, every template)', () => {
    const crosses = (a: number, b: number): boolean => {
      const da = String(a).split('').reverse().map(Number), db = String(b).split('').reverse().map(Number)
      let borrow = 0
      for (let i = 0; i < da.length; i++) {
        if (borrow === 1 && da[i] === 0) return true
        borrow = da[i] - borrow < (db[i] ?? 0) ? 1 : 0
      }
      return false
    }
    expect(crosses(5073, 24)).toBe(false)
    expect(crosses(5003, 24)).toBe(true)
    for (const t of templatesFor('sub-across-zeros')) for (let seed = 1; seed <= 1000; seed++) {
      const [a, b] = nums(build(t, seed).prompt)
      expect(crosses(a, b), `${a} - ${b}`).toBe(true)
    }
  })
  test('long division avoids multiples of ten for divisor and quotient', () => {
    for (const t of templatesFor('div-long')) for (let seed = 1; seed <= 300; seed++) {
      const [a, b] = nums(build(t, seed).prompt)
      expect(b % 10).not.toBe(0); expect((a / b) % 10).not.toBe(0)
    }
  })
  test('symbolic multi-digit items are typed, with commas for thousands', () => {
    const it = build(templatesFor('mul-multidigit', '4x3').find(t => t.format === 'symbolic')!, 5)
    expect(it.answer.kind).toBe('number')
    expect(it.prompt).toMatch(/^[\d,]+ × [\d,]+ = \?$/)
    expect(it.choices).toBeUndefined()
    expect(it.visual).toBeUndefined()
  })
  test('speak reads the problem as words', () => {
    const it = build(templatesFor('mul-multidigit', '4x3').find(t => t.format === 'symbolic')!, 9)
    expect(it.speak).toMatch(/times/)
    expect(it.speak).not.toMatch(/\d/)
  })
})

describe('spot the mistake', () => {
  const spots = allTemplates.filter(t => t.format === 'spotMistake')
  test('worked lines, exactly one wrong, choices are lines, at least 4 lines', () => {
    for (const t of spots) for (let seed = 1; seed <= 200; seed++) {
      const it = build(t, seed)
      expect(it.visual?.kind, it.id).toBe('worked')
      expect((it.visual as { lines: string[] }).lines.length).toBeGreaterThanOrEqual(4)
      for (const c of it.choices!) expect(c.label).toMatch(/^Line \d+$/)
      expect(it.answer.kind).toBe('choice')
    }
  })
  test('the mistake can fall on different lines', () => {
    for (const t of spots.filter(x => ['order-of-ops.spotMistake', 'add-multidigit.spotMistake.3x3'].includes(x.id))) {
      const seen = new Set<string>()
      for (let seed = 1; seed <= 300; seed++) seen.add((build(t, seed).answer as { choiceId: string }).choiceId)
      expect(seen.size, t.id).toBeGreaterThan(2)
    }
  })
})

describe('order of operations', () => {
  test('symbolic answers follow precedence and parentheses', () => {
    const t = allTemplates.find(x => x.id === 'order-of-ops.symbolic')!
    let parens = 0, mixed = 0
    for (let seed = 1; seed <= 400; seed++) {
      const it = build(t, seed)
      if (it.prompt.includes('(')) parens++
      if (/[+−] .*[×÷]|[×÷] .*[+−]/.test(it.prompt)) mixed++
      expect((it.answer as { value: number }).value).toBeGreaterThanOrEqual(0)
    }
    expect(parens).toBeGreaterThan(40)
    expect(mixed).toBeGreaterThan(300)
  })
})
