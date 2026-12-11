import { describe, expect, test } from 'vitest'
import fc from 'fast-check'
import { isCorrect, parseDecimal, parseFraction } from '../../../src/domain/answers'
import { gcd } from '../../../src/domain/math'
import { wordsToDec } from '../../../src/domain/items/decimalBasics'
import { decEq, decNorm } from '../../../src/domain/decimals'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates, registerDecimals } from '../../../src/domain/items'
import { toWords } from '../../../src/domain/items/numberSense'
import {
  buildDecChoices, decChoiceId, ignorePoint, longerIsLarger, misalignedSum, placesWrong, shiftWrong,
} from '../../../src/domain/items/decimalCommon'
import type { Dec, Item, Op } from '../../../src/domain/types'

registerAllTemplates()

const d = (units: number, places: number): Dec => ({ units, places })
const skills = SKILLS.filter(s => s.strand === 'decimals')
const allTemplates: ItemTemplate[] = skills.flatMap(s => templatesFor(s.id))
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4 = ((seed % 3) + 2) as 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
const itemsOf = (skillId: string, seeds = 200): Item[] =>
  templatesFor(skillId).flatMap(t => Array.from({ length: seeds }, (_, i) => build(t, i + 1)))

// ---------- independent BigInt arithmetic ----------

/** "12.40" -> [1240n, 2] (places as written). */
function big(text: string): [bigint, number] {
  const [w, f = ''] = text.replace(/,/g, '').split('.')
  return [BigInt(w + f), f.length]
}
const scaled = ([u, p]: [bigint, number], to: number): bigint => u * 10n ** BigInt(to - p)
const fromDec = (x: Dec): [bigint, number] => [BigInt(x.units), x.places]
/** Is x == y (both [units, places])? */
const bigEq = (x: [bigint, number], y: [bigint, number]): boolean => { const p = Math.max(x[1], y[1]); return scaled(x, p) === scaled(y, p) }
const decWritten = (x: Dec): string => { const s = String(x.units).padStart(x.places + 1, '0'); return x.places ? `${s.slice(0, -x.places)}.${s.slice(-x.places)}` : s }

/** True when answer = a op b, checked in BigInt from the texts (for ÷, answer × b = a). */
function bigChecks(aText: string, op: Op, bText: string, ans: [bigint, number]): boolean {
  const a = big(aText), b = big(bText)
  const p = Math.max(a[1], b[1])
  switch (op) {
    case '+': return bigEq([scaled(a, p) + scaled(b, p), p], ans)
    case '-': return bigEq([scaled(a, p) - scaled(b, p), p], ans)
    case '×': return bigEq([a[0] * b[0], a[1] + b[1]], ans)
    case '÷': return bigEq([ans[0] * b[0], ans[1] + b[1]], a)
  }
}

/** The value an item marks correct, as a Dec (typed decimal, or the correct choice's label). Null for other kinds. */
function correctDec(item: Item): Dec | null {
  if (item.answer.kind === 'decimal') return d(item.answer.units, item.answer.places)
  if (item.answer.kind !== 'choice') return null
  const id = item.answer.choiceId
  const label = item.choices!.find(c => c.id === id)!.label.replace(/^about |^\$/, '')
  return parseDecimal(label)
}

// ---------- tests ----------

describe('registration and coverage', () => {
  test('every decimal skill has templates for every declared non-word format', () => {
    expect(skills).toHaveLength(7)
    for (const s of skills) {
      for (const fmt of s.formats.filter(x => x !== 'word')) expect(templatesFor(s.id).some(t => t.format === fmt), `${s.id}/${fmt}`).toBe(true)
      for (const t of templatesFor(s.id)) expect(s.formats, t.id).toContain(t.format)
    }
  })
  test('is idempotent', () => {
    const before = allTemplates.length
    registerDecimals(); registerAllTemplates()
    expect(skills.flatMap(s => templatesFor(s.id)).length).toBe(before)
  })
})

describe('distractor builders', () => {
  test('decChoiceId is normalised', () => {
    expect(decChoiceId(d(50, 2))).toBe('d5-1')
    expect(decChoiceId(d(375, 3))).toBe('d375-3')
    expect(decChoiceId(d(4000, 3))).toBe('d4-0')
  })
  test('misalignedSum lines up the right-hand digits: 2.5 + 1.25 -> 1.50', () => {
    expect(misalignedSum(d(25, 1), d(125, 2))).toEqual({ value: d(15, 1), error: 'placeValue' })
  })
  test('placesWrong places the point by the longer factor only: 0.3 × 0.2 -> 0.6', () => {
    expect(placesWrong(d(3, 1), d(2, 1))).toEqual({ value: d(6, 1), error: 'placeValue' })
    expect(placesWrong(d(125, 2), d(4, 1))).toEqual({ value: d(5, 0), error: 'placeValue' }) // 1.25 × 0.4: 500 with 2 places
  })
  test('shiftWrong is off by a power of ten', () => {
    expect(shiftWrong(d(45, 2), 1)).toEqual({ value: d(45, 1), error: 'placeValue' })
    expect(shiftWrong(d(45, 2), -1)).toEqual({ value: d(45, 3), error: 'placeValue' })
  })
  test('longerIsLarger takes the decimal with more digits as larger (a on a tie)', () => {
    expect(longerIsLarger(d(5, 1), d(45, 2))).toEqual({ value: d(45, 2), error: 'wholeNumberThinking' })
    expect(longerIsLarger(d(45, 2), d(38, 2))).toEqual({ value: d(45, 2), error: 'wholeNumberThinking' })
  })
  test('ignorePoint works with the digits as whole numbers', () => {
    expect(ignorePoint(d(3, 1), d(2, 1), '×')).toEqual({ value: d(6, 0), error: 'wholeNumberThinking' })
    expect(ignorePoint(d(124, 1), d(375, 2), '+')).toEqual({ value: d(499, 0), error: 'wholeNumberThinking' })
    expect(ignorePoint(d(75, 1), d(3, 0), '÷')).toEqual({ value: d(25, 0), error: 'wholeNumberThinking' })
    expect(ignorePoint(d(7, 1), d(3, 0), '÷')).toBeNull()
    expect(ignorePoint(d(5, 0), d(125, 2), '-')).toBeNull()
  })
})

describe('buildDecChoices', () => {
  const arbDec = fc.record({ units: fc.integer({ min: 0, max: 5000 }), places: fc.integer({ min: 0, max: 3 }) })
  test('exactly n choices, no two equal in value, correct present once and untagged', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 10_000 }), arbDec, fc.array(arbDec, { maxLength: 6 }), fc.constantFrom(2, 3, 4),
      (seed, correct, wrongs, n) => {
        const cs = buildDecChoices(createRng(seed), correct, wrongs.map(value => ({ value, error: 'concept' as const })), n as 2 | 3 | 4)
        expect(cs).toHaveLength(n)
        const values = cs.map(c => parseDecimal(c.label)!)
        for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) expect(decEq(values[i], values[j])).toBe(false)
        expect(new Set(cs.map(c => c.id)).size).toBe(n)
        const right = cs.filter(c => c.id === decChoiceId(correct))
        expect(right).toHaveLength(1)
        expect(right[0].error).toBeUndefined()
        for (const c of cs) if (c.id !== decChoiceId(correct)) expect(c.error).toBeDefined()
      }))
  })
  test('0.50 is never a wrong choice when 0.5 is correct', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const cs = buildDecChoices(createRng(seed), d(5, 1), [{ value: d(50, 2), error: 'concept' }, { value: d(5, 2), error: 'placeValue' }], 3)
      expect(cs.filter(c => decEq(parseDecimal(c.label)!, d(5, 1)))).toHaveLength(1)
    }
  })
})

describe('answer keys (every template × choice count 2–4 × 500 seeds)', () => {
  test.each(allTemplates.map(t => [t.id, t] as const))('%s', (_id, t) => {
    for (const n of [2, 3, 4] as const) {
      for (let seed = 1; seed <= 500; seed++) {
        const item = build(t, seed, n)
        const where = `${t.id} n=${n} seed=${seed}`
        expect(item.skillId, where).toBe(t.skillId)
        expect(item.format, where).toBe(t.format)
        expect(isCorrect(item, t.solve(item)), `${where}: ${item.prompt}`).toBe(true)
        // Wording: ≤ 40 words, no exclamation marks; speech is all words.
        expect(item.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
        expect(item.prompt, where).not.toMatch(/!/)
        expect(item.speak, `${where}: ${item.speak}`).not.toMatch(/\d\.\d/)
        expect(item.speak, `${where}: ${item.speak}`).not.toMatch(/[0-9+−×÷=/$%()]/)
        if (item.choices) {
          expect(new Set(item.choices.map(c => c.id)).size, where).toBe(item.choices.length)
          expect(new Set(item.choices.map(c => c.label)).size, where).toBe(item.choices.length)
          for (const c of item.choices) {
            if (item.answer.kind === 'choice' && c.id === item.answer.choiceId) { expect(c.error, where).toBeUndefined(); continue }
            expect(isCorrect(item, c.id), `${where}: wrong choice ${c.label} graded right`).toBe(false)
            expect(c.error, where).toBeDefined()
          }
          if (item.format !== 'spotMistake') expect(item.choices.length, where).toBeLessThanOrEqual(n === 2 ? 3 : n)
        }
        // Typed decimal answers have at most 3 places.
        if (item.answer.kind === 'decimal') expect(decNorm(d(item.answer.units, item.answer.places)).places, where).toBeLessThanOrEqual(3)
        // Operations: the key agrees with a BigInt recomputation from the prompt's numbers (word stories: wordProblems.test).
        if (item.decOperands && item.format !== 'word') {
          const m = /([\d,]+(?:\.\d+)?) ([+−×÷]) ([\d,]+(?:\.\d+)?)/.exec(item.prompt)
          expect(m, `${where}: ${item.prompt}`).not.toBeNull()
          const op = ({ '+': '+', '−': '-', '×': '×', '÷': '÷' } as const)[m![2] as '+']
          expect(op, where).toBe(item.decOperands.op)
          expect(bigEq(big(m![1]), fromDec(item.decOperands.a)), where).toBe(true)
          expect(bigEq(big(m![3]), fromDec(item.decOperands.b)), where).toBe(true)
          const ans = correctDec(item)
          expect(ans, where).not.toBeNull()
          expect(bigChecks(m![1], op, m![3], fromDec(ans!)), `${where}: ${item.prompt} -> ${decWritten(ans!)}`).toBe(true)
        }
      }
    }
  })
  test('make is deterministic for a seed', () => {
    for (const t of allTemplates) for (let seed = 1; seed <= 20; seed++) expect(build(t, seed)).toEqual(build(t, seed))
  })
})

/** The decimals written in a text, as written (trailing zeros kept). */
const writtenDecimals = (text: string): string[] => text.match(/\d+\.\d+/g) ?? []
const placesOf = (s: string): number => s.split('.')[1]?.length ?? 0

describe('dec-meaning', () => {
  test('pictures are 100-grids whose shaded cells match the answer', () => {
    for (const item of itemsOf('dec-meaning').filter(i => i.format === 'visual')) {
      expect(item.visual?.kind).toBe('grid100')
      if (item.visual?.kind !== 'grid100') continue
      expect(item.visual.shaded).toBeGreaterThan(0)
      expect(item.visual.shaded % 100).not.toBe(0)
      expect(item.visual.shaded).toBeLessThan(100 * (item.visual.grids ?? 1))
      expect(decEq(correctDec(item)!, d(item.visual.shaded, 2))).toBe(true)
    }
  })
  test('both directions appear: digits to words and words to digits', () => {
    const sym = itemsOf('dec-meaning').filter(i => i.format === 'symbolic')
    expect(sym.some(i => /^Which words/.test(i.prompt))).toBe(true)
    expect(sym.some(i => /hundredths|tenths|thousandths/.test(i.prompt) && !/^Which words/.test(i.prompt))).toBe(true)
  })
  test('a digits-to-words item never reads its answer aloud', () => {
    for (const item of itemsOf('dec-meaning', 500).filter(i => /^Which words/.test(i.prompt))) {
      const right = item.choices!.find(c => item.answer.kind === 'choice' && c.id === item.answer.choiceId)!
      expect(item.speak.toLowerCase(), item.speak).not.toContain(right.label.toLowerCase())
    }
  })
})

describe('dec-compare', () => {
  const sym = itemsOf('dec-compare').filter(i => i.format === 'symbolic')
  test('a longer-is-smaller pair (0.5 vs 0.45) appears within 200 seeds', () => {
    expect(sym.some(i => {
      const [a, b] = writtenDecimals(i.prompt)
      if (!a || !b) return false
      const [x, y] = placesOf(a) < placesOf(b) ? [a, b] : [b, a]
      return placesOf(x) < placesOf(y) && !bigEq(big(x), big(y)) && scaled(big(y), 3) < scaled(big(x), 3)
    })).toBe(true)
  })
  test('an equal-value pair (0.5 vs 0.50) appears, shown with its trailing zero', () => {
    expect(sym.some(i => { const [a, b] = writtenDecimals(i.prompt); return !!a && !!b && a !== b && bigEq(big(a), big(b)) })).toBe(true)
  })
  test('number-line pictures: the arrow sits inside the line', () => {
    const vis = itemsOf('dec-compare').filter(i => i.format === 'visual')
    expect(vis.length).toBeGreaterThan(0)
    for (const item of vis) {
      expect(item.visual?.kind).toBe('decimalLine')
      if (item.visual?.kind !== 'decimalLine') continue
      expect(item.visual.mark).toBeGreaterThan(0)
      expect(item.visual.mark).toBeLessThan(item.visual.ticks)
    }
  })
})

describe('dec-round', () => {
  test('includes rounding to the nearest cent, answered in money', () => {
    const items = itemsOf('dec-round').filter(i => /nearest cent/.test(i.prompt))
    expect(items.length).toBeGreaterThan(0)
    for (const i of items) {
      if (i.answer.kind === 'choice') expect(i.choices!.every(c => /^\$\d+\.\d{2}$/.test(c.label))).toBe(true)
      else expect(i.answer.kind).toBe('money')
    }
  })
  test('to a whole number, a tenth and a hundredth all appear', () => {
    const ps = itemsOf('dec-round').map(i => i.prompt)
    for (const w of ['whole number', 'tenth', 'hundredth']) expect(ps.some(p => p.includes(`nearest ${w}`)), w).toBe(true)
  })
})

describe('dec-add-sub', () => {
  const ops = itemsOf('dec-add-sub').filter(i => i.decOperands)
  test('a whole − decimal item (5 − 1.25) appears within 200 seeds', () => {
    expect(ops.some(i => i.decOperands!.op === '-' && decNorm(i.decOperands!.a).places === 0 && decNorm(i.decOperands!.b).places > 0)).toBe(true)
  })
  test('operands of different lengths (12.4 + 3.75) appear', () => {
    expect(ops.some(i => i.decOperands!.op === '+' && decNorm(i.decOperands!.a).places !== decNorm(i.decOperands!.b).places)).toBe(true)
  })
})

describe('dec-multiply and dec-divide', () => {
  test('× 10, 100 and 1000 appear', () => {
    const ps = itemsOf('dec-multiply').map(i => i.prompt)
    for (const k of ['10', '100', '1,000']) expect(ps.some(p => p.includes(`× ${k}?`)), k).toBe(true)
  })
  test('× 10/100/1000: the unchanged number (a zero "added" as with whole numbers) is whole-number thinking', () => {
    const items = itemsOf('dec-multiply', 500).filter(i => i.choices && i.decOperands && [10, 100, 1000].includes(decNorm(i.decOperands.b).units) && decNorm(i.decOperands.b).places === 0)
    const same = items.flatMap(i => i.choices!.filter(c => decEq(parseDecimal(c.label.replace(/^\$/, ''))!, i.decOperands!.a)))
    expect(same.length).toBeGreaterThan(0)
    for (const c of same) expect(c.error).toBe('wholeNumberThinking')
  })
  test('÷ a whole, ÷ a decimal and ÷ 10/100/1000 appear', () => {
    const ops = itemsOf('dec-divide').filter(i => i.decOperands).map(i => i.decOperands!)
    expect(ops.some(o => decNorm(o.b).places === 0 && ![10, 100, 1000].includes(o.b.units))).toBe(true)
    expect(ops.some(o => decNorm(o.b).places > 0)).toBe(true)
    expect(ops.some(o => decNorm(o.b).places === 0 && [10, 100, 1000].includes(decNorm(o.b).units))).toBe(true)
  })
})

describe('dec-frac-convert', () => {
  const items = itemsOf('dec-frac-convert', 500)
  test('typed fraction-to-decimal items use denominators 2, 4, 5, 8, 10, 20, 25, 100', () => {
    const typed = items.filter(i => i.answer.kind === 'decimal' && /\d\/\d/.test(i.prompt))
    expect(typed.length).toBeGreaterThan(0)
    for (const i of typed) expect([2, 4, 5, 8, 10, 20, 25, 100], i.prompt).toContain(Number(/\d+\/(\d+)/.exec(i.prompt)![1]))
  })
  test('n/100 is read "n hundredths", not "n one hundredths"', () => {
    const hundredths = items.filter(i => /\d+\/100\b/.test(i.prompt))
    expect(hundredths.length).toBeGreaterThan(0)
    for (const i of hundredths) expect(i.speak).toContain(`${toWords(Number(/(\d+)\/100\b/.exec(i.prompt)![1]))} hundredth`)
  })
  test('thirds appear only as choices labelled "about"', () => {
    const thirds = items.filter(i => /\b[12]\/3\b/.test(i.prompt))
    expect(thirds.length).toBeGreaterThan(0)
    for (const i of thirds) {
      expect(i.answer.kind).toBe('choice')
      expect(i.choices!.every(c => /^about \d/.test(c.label))).toBe(true)
      // "about" only on genuine approximations: each choice is some n/3 or n/6 that does not end, rounded to 2 places.
      for (const c of i.choices!) {
        const v = parseDecimal(c.label.replace(/^about /, ''))!
        const approx = [3, 6].some(den => Array.from({ length: 12 }, (_, k) => k + 1).some(n =>
          (n * 100) % den !== 0 && Math.round((n * 100) / den) === v.units * 10 ** (2 - v.places) && v.places === 2))
        expect([c.label, approx]).toEqual([c.label, true])
      }
      expect(i.choices!.find(c => i.answer.kind === 'choice' && c.id === i.answer.choiceId)!.label).toMatch(/^about 0\.(33|67)$/)
    }
  })
  test('both directions appear: fraction to decimal and decimal to fraction', () => {
    expect(items.some(i => i.answer.kind === 'fraction')).toBe(true)
    expect(items.some(i => i.answer.kind === 'decimal')).toBe(true)
  })
})

describe('spot-the-mistake', () => {
  test('every worked line is a choice, exactly one untagged, and it is the answer', () => {
    for (const t of allTemplates.filter(x => x.format === 'spotMistake')) {
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 200; seed++) {
          const item = build(t, seed, n)
          const where = `${t.id} n=${n} seed=${seed}`
          if (item.visual?.kind !== 'worked') throw new Error(`${where}: no worked lines`)
          const lines = item.visual.lines
          expect(new Set(lines).size, where).toBe(lines.length)
          expect(item.choices!.map(c => c.id), where).toEqual(lines.map((_, i) => `line${i + 1}`))
          const untagged = item.choices!.filter(c => c.error === undefined)
          expect(untagged, where).toHaveLength(1)
          expect(item.answer, where).toEqual({ kind: 'choice', choiceId: untagged[0].id })
          // A "Start:" line restates the question, so it is never the mistake.
          if (lines[0].startsWith('1. Start:')) expect(item.answer, where).not.toEqual({ kind: 'choice', choiceId: 'line1' })
        }
      }
    }
  })
  test('the mistake is not always on the same line', () => {
    for (const t of allTemplates.filter(x => x.format === 'spotMistake')) {
      const bad = new Set(Array.from({ length: 200 }, (_, i) => { const it = build(t, i + 1); return it.answer.kind === 'choice' ? it.answer.choiceId : '' }))
      expect(bad.size, t.id).toBeGreaterThanOrEqual(2)
    }
  })
})

describe('checkpoint sample review regressions', () => {
  const choiceItems = allTemplates.flatMap(t => [2, 3, 4].flatMap(n => Array.from({ length: 300 }, (_, i) => build(t, i + 1, n as 2 | 3 | 4))))
    .filter(i => i.choices && i.format !== 'spotMistake')
  const valueOf = (label: string): Dec | null => parseDecimal(label.replace(/^about |^\$/, '').replace(/,/g, ''))

  test('a repeated wrong value keeps its first tag, whatever the shuffle', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const cs = buildDecChoices(createRng(seed), d(5, 1), [{ value: d(5, 0), error: 'wholeNumberThinking' }, { value: d(5, 0), error: 'placeValue' }, { value: d(6, 1), error: 'concept' }], 3)
      expect(cs.find(c => c.label === '5')!.error).toBe('wholeNumberThinking')
    }
  })

  test('naming a decimal: the digits read as a whole number (0.7 -> seven) are always whole-number thinking', () => {
    const named = choiceItems.filter(i => i.skillId === 'dec-meaning' && i.format !== 'visual' && !/What is the \d worth/.test(i.prompt))
    const choiceValue = (label: string): Dec => valueOf(label) ?? wordsToDec(label.toLowerCase())
    let seen = 0
    for (const i of named) {
      const right = decNorm(choiceValue(i.choices!.find(c => i.answer.kind === 'choice' && c.id === i.answer.choiceId)!.label))
      if (right.places !== 1) continue
      for (const c of i.choices!) {
        if (decEq(choiceValue(c.label), d(right.units, 0))) { seen++; expect(c.error, `${i.id} ${c.label}`).toBe('wholeNumberThinking') }
      }
    }
    expect(seen).toBeGreaterThan(0)
  })

  test('money choices: a near-miss filler is a cent or a few cents away, never a dollar', () => {
    for (const i of choiceItems.filter(x => x.choices!.every(c => c.label.startsWith('$')))) {
      const right = correctDec(i)!
      for (const c of i.choices!.filter(x => x.error === 'unknown')) {
        const cents = (x: Dec): number => decNorm(x).units * 10 ** (2 - decNorm(x).places)
        const diff = Math.abs(cents(valueOf(c.label)!) - cents(right))
        expect(diff, `${i.id} ${c.label}`).toBeLessThanOrEqual(5)
      }
    }
  })

  test('money + and −: no "point lined up on the right" choice, since both amounts show 2 places', () => {
    const money = choiceItems.filter(i => i.decOperands && ['+', '-'].includes(i.decOperands.op) && i.choices!.every(c => c.label.startsWith('$')))
    expect(money.length).toBeGreaterThan(0)
    for (const i of money) expect(i.choices!.filter(c => c.error === 'placeValue').map(c => c.label), i.id).toEqual([])
  })

  test('fraction choices for a shaded grid are in lowest terms (digit misreadings aside) and fillers are less than 1', () => {
    const grids = choiceItems.filter(i => i.skillId === 'dec-frac-convert' && i.visual?.kind === 'grid100')
    expect(grids.length).toBeGreaterThan(0)
    for (const i of grids) {
      for (const c of i.choices!) {
        const f = parseFraction(c.label)!
        if (c.error === 'placeValue' || c.error === 'wholeNumberThinking') continue // the misreading as written: 0.86 -> 8/6, 86/10
        expect(gcd(f.num, f.den), `${i.id} ${c.label}`).toBe(1)
        if (c.error === 'unknown' || c.error === undefined) expect(f.num, `${i.id} ${c.label}`).toBeLessThan(f.den)
      }
    }
  })
})

describe('read-aloud: a fraction of a unit is spoken "of a" (three fourths of a pound, not three fourths pound)', () => {
  const FRACTION = '(?:half|halves|thirds?|fourths?|fifths?|sixths?|eighths?|tenths?|twelfths?|hundredths?|sixteenths?)'
  const UNIT = '(?:pound|inch|cup|hour|gallon|foot|yard|mile|ounce|pint|quart)'
  const bare = new RegExp(`\\b${FRACTION} ${UNIT}\\b`, 'i')
  const stage3 = SKILLS.filter(s => s.strand === 'decimals' || s.strand === 'ratiosPercent').flatMap(s => templatesFor(s.id))
  test.each(stage3.map(t => [t.id, t] as const))('%s', (_id, t) => {
    for (let seed = 1; seed <= 200; seed++) {
      const item = build(t, seed)
      expect(item.speak, `${t.id} seed=${seed}`).not.toMatch(bare)
    }
  })
  test('deli and drill conversions say "of a pound" and "of an inch"', () => {
    const deli = templatesFor('dec-frac-convert').find(t => t.id.endsWith('.story.deli'))!
    const drill = templatesFor('dec-frac-convert').find(t => t.id.endsWith('.story.drill'))!
    for (let seed = 1; seed <= 50; seed++) {
      expect(build(deli, seed).speak).toMatch(/ of a pound of ham\./)
      expect(build(drill, seed).speak).toMatch(/ of an inch\./)
    }
  })
})
