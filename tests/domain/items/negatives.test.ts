import { describe, expect, test } from 'vitest'
import fc from 'fast-check'
import { isCorrect } from '../../../src/domain/answers'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates, registerNegatives } from '../../../src/domain/items'
import {
  addedMagnitudes, buildSignedChoices, digitsCompare, factSlip, flippedSign, ignoredDoubleNegative, readSigned, sChoiceId,
  signedOpWrongs,
} from '../../../src/domain/items/negativeCommon'
import { sdec, sEq, sText } from '../../../src/domain/signedDec'
import type { SDec } from '../../../src/domain/signedDec'
import type { Item, Op } from '../../../src/domain/types'
import { expectSpeakClean } from '../../helpers/speakClean'
import { decNorm } from '../../../src/domain/decimals'

registerAllTemplates()

const s = sdec
const skills = SKILLS.filter(x => x.strand === 'negatives')
const allTemplates: ItemTemplate[] = skills.flatMap(x => templatesFor(x.id))
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4 = ((seed % 3) + 2) as 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
const itemsOf = (skillId: string, seeds = 200, format?: string): Item[] =>
  templatesFor(skillId).filter(t => !format || t.format === format).flatMap(t => Array.from({ length: seeds }, (_, i) => build(t, i + 1)))

// ---------- independent BigInt arithmetic ----------

type Big = [bigint, number]
const toBig = (x: SDec): Big => [(x.neg ? -1n : 1n) * BigInt(x.d.units), x.d.places]
const at = ([u, p]: Big, to: number): bigint => u * 10n ** BigInt(to - p)
const bigEq = (x: Big, y: Big): boolean => { const p = Math.max(x[1], y[1]); return at(x, p) === at(y, p) }

/** True when ans = a op b, worked in BigInt (for ÷: ans × b = a). */
function bigChecks(a: Big, op: Op, b: Big, ans: Big): boolean {
  const p = Math.max(a[1], b[1])
  switch (op) {
    case '+': return bigEq([at(a, p) + at(b, p), p], ans)
    case '-': return bigEq([at(a, p) - at(b, p), p], ans)
    case '×': return bigEq([a[0] * b[0], a[1] + b[1]], ans)
    case '÷': return bigEq([ans[0] * b[0], ans[1] + b[1]], a)
  }
}

/** The value an item marks correct: a typed answer, or the correct choice's label. Null for a non-value choice. */
function correctValue(item: Item): SDec | null {
  const a = item.answer
  switch (a.kind) {
    case 'number': return s(String(a.value))
    case 'decimal': return { neg: a.negative === true, d: { units: a.units, places: a.places } }
    case 'money': return { neg: a.negative === true, d: { units: a.cents, places: 2 } }
    case 'choice': {
      const label = item.choices!.find(c => c.id === a.choiceId)!.label
      return readSigned(label)
    }
    default: return null
  }
}

/** Every signed number written in a text: "−6", "(−4)", "−$42.50", "1,250.75". */
const signedIn = (text: string): SDec[] =>
  (text.match(/[−]?\$?\d[\d,]*(?:\.\d+)?/g) ?? []).map(x => readSigned(x)!)

const isNeg = (x: SDec): boolean => x.neg && x.d.units !== 0
const sizeOf = (x: SDec): number => x.d.units / 10 ** x.d.places

// ---------- tests ----------

describe('registration and coverage', () => {
  test('every Negatives skill has a template for every declared non-word format', () => {
    expect(skills).toHaveLength(7)
    for (const sk of skills) {
      for (const fmt of sk.formats.filter(f => f !== 'word')) expect(templatesFor(sk.id).some(t => t.format === fmt), `${sk.id}/${fmt}`).toBe(true)
      for (const t of templatesFor(sk.id)) expect(sk.formats, t.id).toContain(t.format)
    }
  })
  test('is idempotent', () => {
    const before = allTemplates.length
    registerNegatives(); registerAllTemplates()
    expect(skills.flatMap(x => templatesFor(x.id)).length).toBe(before)
  })
})

describe('signed choice ids and tagged distractor builders', () => {
  test('sChoiceId is normalised', () => {
    expect(sChoiceId(s('-0.50'))).toBe('sm5-1')
    expect(sChoiceId({ neg: true, d: { units: 50, places: 2 } })).toBe('sm5-1')
    expect(sChoiceId(s('42'))).toBe('sp42-0')
    expect(sChoiceId(s('-0'))).toBe('sp0-0')
  })
  test('flippedSign: right size, wrong sign; none for 0', () => {
    expect(flippedSign(s('-8'))).toEqual({ value: s('8'), error: 'sign' })
    expect(flippedSign(s('0'))).toBeNull()
  })
  test('addedMagnitudes: −3 + 8 -> 11 or −11', () => {
    const w = addedMagnitudes(s('-3'), s('8'))
    expect(w.map(x => x.error)).toEqual(['concept', 'concept'])
    expect(w.some(x => sEq(x.value, s('11')))).toBe(true)
    expect(w.some(x => sEq(x.value, s('-11')))).toBe(true)
    expect(addedMagnitudes(s('-3'), s('-8'))).toEqual([])
  })
  test('ignoredDoubleNegative: 5 − (−3) -> 2', () => {
    const w = ignoredDoubleNegative(s('5'), s('-3'))!
    expect(w.error).toBe('concept')
    expect(sEq(w.value, s('2'))).toBe(true)
    expect(ignoredDoubleNegative(s('5'), s('3'))).toBeNull()
  })
  test('digitsCompare: −7 > −2 by the digits', () => {
    const w = digitsCompare(s('-7'), s('-2'))!
    expect(w.error).toBe('wholeNumberThinking')
    expect(sEq(w.value, s('-7'))).toBe(true)
    expect(sEq(digitsCompare(s('-7'), s('-2'), 'less')!.value, s('-2'))).toBe(true)
  })
  test('factSlip: −7 × 8 -> −54', () => {
    const w = factSlip(s('-7'), s('8'))!
    expect(w.error).toBe('fact')
    expect(sEq(w.value, s('-54'))).toBe(true)
  })
  test('signedOpWrongs never contains the answer and tags an exact negation as sign', () => {
    fc.assert(fc.property(
      fc.integer({ min: -99, max: 99 }).filter(x => x !== 0), fc.integer({ min: -99, max: 99 }).filter(x => x !== 0), fc.constantFrom<Op>('+', '-', '×'),
      (x, y, op) => {
        const a = s(String(x)), b = s(String(y))
        const right = s(String(op === '+' ? x + y : op === '-' ? x - y : x * y))
        const ws = signedOpWrongs(a, b, op)
        for (const w of ws) expect(sEq(w.value, right)).toBe(false)
        for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) expect(sEq(ws[i].value, ws[j].value)).toBe(false)
        for (const w of ws) if (right.d.units !== 0 && sEq(w.value, { neg: !right.neg, d: right.d })) expect(w.error).toBe('sign')
      }))
  })
  test('buildSignedChoices: n choices, distinct values, correct once and untagged, wrongs tagged', () => {
    const arb = fc.integer({ min: -9999, max: 9999 }).chain(u => fc.integer({ min: 0, max: 2 }).map(p => s((u / 10 ** p).toFixed(p))))
    fc.assert(fc.property(fc.integer({ min: 1, max: 10_000 }), arb, fc.array(arb, { maxLength: 6 }), fc.constantFrom(2, 3, 4), (seed, correct, wrongs, n) => {
      const cs = buildSignedChoices(createRng(seed), correct, wrongs.map(value => ({ value, error: 'concept' as const })), n as 2 | 3 | 4)
      expect(cs).toHaveLength(n)
      const values = cs.map(c => readSigned(c.label)!)
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(sEq(values[i], values[j])).toBe(false)
      const right = cs.filter(c => c.id === sChoiceId(correct))
      expect(right).toHaveLength(1)
      expect(right[0].error).toBeUndefined()
      for (const c of cs) if (c.id !== sChoiceId(correct)) expect(c.error).toBeDefined()
    }))
  })
})

describe('answer keys (every template × choice count 2–4 × 500 seeds)', () => {
  test.each(allTemplates.map(t => [t.id, t] as const))('%s', (_id, t) => {
    for (const n of [2, 3, 4] as const) {
      for (let seed = 1; seed <= 500; seed++) {
        const item = build(t, seed, n)
        const where = `${t.id} n=${n} seed=${seed}: ${item.prompt}`
        expect(item.skillId, where).toBe(t.skillId)
        expect(item.format, where).toBe(t.format)
        expect(isCorrect(item, t.solve(item)), where).toBe(true)
        // Wording: ≤ 40 words, no "!", read-aloud is words only; never "4(−3)" or "4 (−3)".
        expect(item.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
        expect(item.prompt, where).not.toMatch(/!/)
        expectSpeakClean(item.speak)
        expect(item.speak, where).not.toMatch(/[0-9+−×÷=$%()|]/)
        const lines = item.visual?.kind === 'worked' ? item.visual.lines : []
        for (const text of [item.prompt, ...lines]) expect(text, where).not.toMatch(/[\d)]\s?\(/)
        // Typed answers are signed.
        if (item.answer.kind !== 'choice') expect(item.signed, where).toBe(true)
        if (item.choices) {
          expect(new Set(item.choices.map(c => c.id)).size, where).toBe(item.choices.length)
          expect(new Set(item.choices.map(c => c.label)).size, where).toBe(item.choices.length)
          for (const c of item.choices) {
            if (item.answer.kind === 'choice' && c.id === item.answer.choiceId) { expect(c.error, where).toBeUndefined(); continue }
            expect(isCorrect(item, c.id), `${where}: wrong choice ${c.label} graded right`).toBe(false)
            expect(c.error, where).toBeDefined()
          }
          if (item.format !== 'spotMistake') {
            expect(item.choices.length, where).toBeLessThanOrEqual(n)
            // Value choices: no two worth the same.
            const vals = item.choices.map(c => readSigned(c.label)).filter((v): v is SDec => v !== null)
            for (let i = 0; i < vals.length; i++) for (let j = i + 1; j < vals.length; j++) expect(sEq(vals[i], vals[j]), where).toBe(false)
          }
        }
        // Spot-the-mistake: every worked line is a choice, none repeated.
        if (item.format === 'spotMistake') {
          expect(item.visual?.kind, where).toBe('worked')
          expect(item.choices!.map(c => c.id), where).toEqual(lines.map((_, i) => `line${i + 1}`))
          expect(new Set(lines).size, where).toBe(lines.length)
          expect(lines[0], where).toMatch(/−/)
        }
        // Operations: the key agrees with BigInt from signedOperands; a negative is in the numbers or the answer.
        if (item.signedOperands) {
          const { a, b, op } = item.signedOperands
          const ans = correctValue(item)
          expect(ans, where).not.toBeNull()
          expect(bigChecks(toBig(a), op, toBig(b), toBig(ans!)), where).toBe(true)
          // Ruling T8: "What is a − b?" may be all positive (10 − 3), so the shape "a − b" has both signs.
          if (!(op === '-' && item.format === 'symbolic')) expect(isNeg(a) || isNeg(b) || isNeg(ans!), where).toBe(true)
          // "What is a op b?" prompts show exactly those numbers.
          const m = /^What is (.+)\?$/.exec(item.prompt)
          if (m) {
            const nums = signedIn(m[1])
            expect(nums.length, where).toBe(2)
            expect(sEq(nums[0], a) && sEq(nums[1], b), where).toBe(true)
          }
        }
      }
    }
  })
  test('make is deterministic for a seed', () => {
    for (const t of allTemplates) for (let seed = 1; seed <= 20; seed++) expect(build(t, seed)).toEqual(build(t, seed))
  })
  test('a negative prompt is read "negative", not "minus"', () => {
    const item = itemsOf('neg-add', 50, 'symbolic').find(i => /^What is −/.test(i.prompt))!
    expect(item.speak).toMatch(/^What is negative /)
  })
})

describe('ranges (Global Constraints)', () => {
  const opsOf = (id: string): Item[] => itemsOf(id, 300).filter(i => i.signedOperands)
  const valuesOf = (i: Item): SDec[] => [i.signedOperands!.a, i.signedOperands!.b, correctValue(i)!]
  test('neg-add and neg-subtract: integers, every number and answer |n| ≤ 99', () => {
    for (const id of ['neg-add', 'neg-subtract']) {
      const items = opsOf(id)
      expect(items.length, id).toBeGreaterThan(100)
      for (const i of items) for (const v of valuesOf(i)) { expect(v.d.places, i.prompt).toBe(0); expect(v.d.units, i.prompt).toBeLessThanOrEqual(99); expect(v.d.units, i.prompt).toBeGreaterThan(0) }
    }
  })
  test('neg-mul-div: factors ≤ 12, whole quotients', () => {
    for (const i of opsOf('neg-mul-div')) {
      const { a, b, op } = i.signedOperands!
      const ans = correctValue(i)!
      const size = decNorm(ans.d) // a money answer (−$24.00) is checked by its value
      expect(size.places, i.prompt).toBe(0)
      if (op === '×') { expect(a.d.units).toBeLessThanOrEqual(12); expect(b.d.units).toBeLessThanOrEqual(12) }
      else { expect(op).toBe('÷'); expect(b.d.units).toBeLessThanOrEqual(12); expect(size.units).toBeLessThanOrEqual(12) }
    }
  })
  test('neg-dec-add-sub: ≤ 2 places, |n| < 1,000; money items show cents', () => {
    const items = opsOf('neg-dec-add-sub')
    expect(items.some(i => /\$/.test(i.prompt))).toBe(true)
    expect(items.some(i => !/\$/.test(i.prompt))).toBe(true)
    for (const i of items) {
      for (const v of valuesOf(i)) { expect(v.d.places, i.prompt).toBeLessThanOrEqual(2); expect(sizeOf(v), i.prompt).toBeLessThan(1000) }
      if (/\$/.test(i.prompt) && i.format === 'symbolic') expect(i.prompt, i.prompt).toMatch(/^What is −?\$[\d,]+\.\d\d [+−] \(?−?\$[\d,]+\.\d\d\)?\?$/)
      // Word stories: every amount shows dollars and cents ($60.00, −$42.50).
      for (const m of i.prompt.match(/\$[\d,]*(?:\.\d*)?/g) ?? []) expect(m, i.prompt).toMatch(/^\$[\d,]+\.\d\d$/)
    }
  })
  test('every sign combination appears in neg-add, neg-subtract, neg-mul-div and neg-dec-add-sub', () => {
    for (const id of ['neg-add', 'neg-subtract', 'neg-mul-div', 'neg-dec-add-sub']) {
      const combos = new Set(opsOf(id).map(i => `${isNeg(i.signedOperands!.a) ? '-' : '+'}${isNeg(i.signedOperands!.b) ? '-' : '+'}`))
      expect([id, [...combos].sort()], id).toEqual([id, ['+-', '-+', '--', ...(id === 'neg-subtract' || id === 'neg-dec-add-sub' ? ['++'] : [])].sort()])
    }
  })
})

describe('skill-specific coverage', () => {
  test('neg-add: a positive answer within 100 seeds, and at least one in four answers positive', () => {
    expect(itemsOf('neg-add', 100, 'symbolic').some(i => !isNeg(correctValue(i)!))).toBe(true)
    for (const id of ['neg-add', 'neg-subtract']) {
      const items = itemsOf(id, 400, 'symbolic')
      const pos = items.filter(i => !isNeg(correctValue(i)!)).length
      expect([id, pos / items.length >= 0.25], id).toEqual([id, true])
    }
  })
  test('neg-subtract: a subtract-a-negative item (5 − (−3)) within 200 seeds', () => {
    expect(itemsOf('neg-subtract', 200, 'symbolic').some(i => i.signedOperands!.op === '-' && isNeg(i.signedOperands!.b))).toBe(true)
  })
  test('neg-compare: a misleading-digits pair (−7 vs −2) within 200 seeds, and a negative vs a positive', () => {
    const items = itemsOf('neg-compare', 200)
    const valuesOfChoices = (i: Item): SDec[] => (i.choices ?? []).flatMap(c => (c.label.includes(',') ? signedIn(c.label) : [readSigned(c.label)!]))
    expect(items.some(i => i.choices!.some(c => c.error === 'wholeNumberThinking'))).toBe(true)
    expect(items.some(i => { const v = valuesOfChoices(i); return v.filter(isNeg).length >= 2 })).toBe(true)
    expect(items.some(i => { const v = valuesOfChoices(i); return v.some(isNeg) && v.some(x => !isNeg(x) && x.d.units > 0) })).toBe(true)
  })
  test('neg-compare: an ordering item lists −10, −3, 2 style numbers with the digits order as a wrong choice', () => {
    const t = templatesFor('neg-compare').find(x => x.format === 'symbolic')!
    let seen = 0
    for (const n of [3, 4] as const) {
      for (let seed = 1; seed <= 200; seed++) {
        const i = build(t, seed, n)
        if (!/in order/.test(i.prompt)) continue
        seen++
        expect(i.choices!.some(c => c.error === 'wholeNumberThinking'), i.prompt).toBe(true)
        // T7 sweep: no made-up swaps; when too few tagged orders exist the item shows 2 (the key and the digits order).
        expect(i.choices!.length, i.prompt).toBeGreaterThanOrEqual(2)
        expect(i.choices!.length, i.prompt).toBeLessThanOrEqual(n)
        expect(i.choices!.some(c => signedIn(c.label).some(v => !isNeg(v))), i.prompt).toBe(true)
      }
    }
    expect(seen).toBeGreaterThan(0)
  })
  test('factSlip stays inside the 12 × 12 table (8 × 12 is never 7 × 13 = 91)', () => {
    const table = new Set(Array.from({ length: 144 }, (_, k) => (Math.floor(k / 12) + 1) * ((k % 12) + 1)))
    for (let x = 2; x <= 12; x++) for (let y = 2; y <= 12; y++) {
      const w = factSlip(s(String(-x)), s(String(y)))!
      expect([x, y, table.has(w.value.d.units)]).toEqual([x, y, true])
      expect(w.value.d.units).not.toBe(x * y)
    }
  })
  test('neg-meaning: number-line and thermometer pictures, zero inside the line, the reading on a tick inside the scale', () => {
    const vis = itemsOf('neg-meaning', 400, 'visual')
    expect(vis.some(i => i.visual?.kind === 'numberLine')).toBe(true)
    expect(vis.some(i => i.visual?.kind === 'thermometer')).toBe(true)
    for (const i of vis) {
      const v = i.visual!
      if (v.kind === 'numberLine') {
        expect(v.min).toBeLessThan(0); expect(v.max).toBeGreaterThan(0)
        const step = (v.max - v.min) / 10
        expect(Number.isInteger(-v.min / step)).toBe(true)
        for (const m of v.marks) { expect(m).toBeGreaterThan(v.min); expect(m).toBeLessThan(v.max); expect(Number.isInteger((m - v.min) / step)).toBe(true) }
      } else {
        expect(v.kind).toBe('thermometer')
        if (v.kind !== 'thermometer') continue
        expect(v.min).toBeLessThan(0); expect(v.max).toBeGreaterThan(0)
        expect(v.value).toBeGreaterThan(v.min); expect(v.value).toBeLessThan(v.max)
        expect(Number.isInteger((v.value - v.min) / v.step)).toBe(true)
        expect(Number.isInteger(-v.min / v.labelEvery) && Number.isInteger((v.max - v.min) / v.labelEvery), i.prompt).toBe(true)
        expect(i.prompt).toMatch(v.unit === 'F' ? /Fahrenheit/ : /Celsius/)
      }
    }
  })
  test('neg-meaning: about one picture reading in four is zero or above, so the item tests reading the scale', () => {
    const vis = itemsOf('neg-meaning', 400, 'visual')
    const reading = (i: Item): number => {
      const v = i.visual!
      return v.kind === 'numberLine' ? v.marks[0] : v.kind === 'thermometer' ? v.value : NaN
    }
    for (const kind of ['numberLine', 'thermometer']) {
      const of = vis.filter(i => i.visual?.kind === kind)
      const share = of.filter(i => reading(i) >= 0).length / of.length
      expect([kind, share > 0.15 && share < 0.35], `${kind} ${share}`).toEqual([kind, true])
    }
  })
  test('neg-meaning: thermometers stay in everyday weather, °F −30 to 100 and °C −30 to 40', () => {
    const ts = itemsOf('neg-meaning', 400, 'visual').map(i => i.visual!).filter(v => v.kind === 'thermometer')
    expect(ts.some(v => v.kind === 'thermometer' && v.unit === 'F') && ts.some(v => v.kind === 'thermometer' && v.unit === 'C')).toBe(true)
    for (const v of ts) {
      if (v.kind !== 'thermometer') continue
      expect(v.min, JSON.stringify(v)).toBeGreaterThanOrEqual(-30)
      expect(v.max, JSON.stringify(v)).toBeLessThanOrEqual(v.unit === 'F' ? 100 : 40)
      // At most 40 ticks, so the picture fits a Chromebook screen beside the pad.
      expect((v.max - v.min) / v.step, JSON.stringify(v)).toBeLessThanOrEqual(40)
    }
    // Every step pair is drawn (step 1 included).
    expect(new Set(ts.map(v => (v.kind === 'thermometer' ? v.step : 0)))).toEqual(new Set([1, 2, 5]))
  })
  test('neg-compare: the picture is read, not the prompt: no arrow value in the words, every choice on an arrow, arrows on ticks', () => {
    const vis = itemsOf('neg-compare', 300, 'visual')
    expect(vis.length).toBeGreaterThan(0)
    for (const i of vis) {
      const v = i.visual!
      expect(v.kind).toBe('numberLine')
      if (v.kind !== 'numberLine') continue
      // Only the line's ends are written in the prompt.
      const words = i.prompt.replace(/^The number line has 10 equal steps from \S+ to \S+\. /, '')
      expect(words, i.prompt).not.toMatch(/\d/)
      const step = (v.max - v.min) / 10
      for (const m of v.marks) { expect(m).toBeGreaterThan(v.min); expect(m).toBeLessThan(v.max); expect(Number.isInteger((m - v.min) / step), i.prompt).toBe(true) }
      for (const c of i.choices!) expect(v.marks, `${i.prompt} ${c.label}`).toContain(Number(c.label.replace('−', '-')))
    }
  })
  test('abs-value: picture items mark two numbers on a line through zero; typed answers are not negative', () => {
    const vis = itemsOf('abs-value', 200, 'visual')
    expect(vis.length).toBeGreaterThan(0)
    for (const i of vis) {
      expect(i.visual?.kind).toBe('numberLine')
      if (i.visual?.kind !== 'numberLine') continue
      expect(i.visual.marks).toHaveLength(2)
      expect(i.visual.min).toBeLessThan(0)
    }
    for (const i of itemsOf('abs-value', 200)) if (i.answer.kind === 'number') expect(i.answer.value).toBeGreaterThanOrEqual(0)
  })
})

describe('checkpoint sample review regressions (Negatives)', () => {
  const at = (id: string, n: 2 | 3 | 4, seeds = 300): Item[] => {
    const t = allTemplates.find(x => x.id === id)!
    return Array.from({ length: seeds }, (_, i) => build(t, i + 1, n))
  }
  const valueOf = (i: Item): SDec => correctValue(i)!
  const all = (n: 2 | 3 | 4 = 4, seeds = 200): Item[] => allTemplates.flatMap(t => Array.from({ length: seeds }, (_, i) => build(t, i + 1, n)))

  test('spoken worked lines start with a capital ("Line three. Ninety-five has …", never "Line three. ninety-five")', () => {
    for (const i of all().filter(x => x.format === 'spotMistake')) expect(i.speak, i.speak).not.toMatch(/Line \w+\. [a-z]/)
  })

  test('neg-compare: two-choice items are sometimes a negative and a positive (−7 vs 3), mostly two negatives', () => {
    for (const t of allTemplates.filter(x => x.skillId === 'neg-compare')) {
      const val = (label: string): SDec | null => readSigned(label.replace(/°F$| feet$/, ''))
      const items = at(t.id, 2).filter(i => i.choices!.every(c => val(c.label) !== null))
      const mixed = items.filter(i => i.choices!.some(c => !isNeg(val(c.label)!))).length
      expect([t.id, mixed > items.length * 0.15, mixed < items.length * 0.5], `${t.id} ${mixed}/${items.length}`).toEqual([t.id, true, true])
    }
  })

  test('factSlip is a near fact: never further from the product than one row (3 × 8 -> 27, not 18)', () => {
    expect(factSlip(s('-3'), s('8'))!.value).toEqual(s('-27'))
    for (let x = 2; x <= 12; x++) for (let y = 2; y <= 12; y++) {
      const w = factSlip(s(String(x)), s(String(-y)))!
      expect([x, y, Math.abs(w.value.d.units - x * y) <= x], `${x} × ${y} -> ${w.value.d.units}`).toEqual([x, y, true])
    }
  })

  test('neg-compare accounts: at most two overdrawn balances, so four accounts are never all overdrawn', () => {
    for (const n of [2, 3, 4] as const) {
      for (const i of at('neg-compare.story.accounts', n)) expect(i.choices!.filter(c => /^−/.test(c.label)).length, i.prompt).toBeLessThanOrEqual(2)
    }
  })

  test('parking garages run from level −5 to level 6; the elevator goes down at least 2 levels', () => {
    for (const n of [2, 3, 4] as const) {
      for (const i of [...at('neg-add.story.garage', n), ...at('neg-subtract.story.garage', n)]) {
        for (const m of i.prompt.matchAll(/level (−?\d+)/g)) {
          const v = Number(m[1].replace('−', '-'))
          expect(v >= -5 && v <= 6, i.prompt).toBe(true)
        }
        if (i.templateId === 'neg-add.story.garage') { const v = Number(sText(valueOf(i))); expect(v >= -5 && v <= 6, i.prompt).toBe(true) }
        else expect(valueOf(i).d.units, i.prompt).toBeGreaterThanOrEqual(2)
      }
    }
  })

  test('temperatures stay everyday weather: readings −35°F or above, a change of at most 40 degrees, a day\'s range at most 45', () => {
    const temps = allTemplates.filter(t => t.format === 'word' && /temperature/.test(t.id) && t.skillId !== 'neg-dec-add-sub')
    for (const t of temps) {
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 200; seed++) {
          const i = build(t, seed, n)
          for (const m of i.prompt.matchAll(/(−?\d+)°F/g)) expect(Number(m[1].replace('−', '-')), i.prompt).toBeGreaterThanOrEqual(-35)
          for (const m of i.prompt.matchAll(/(?:up|down|changed by|changing by) (−?\d+) degrees|(\d+) degrees colder/g)) {
            expect(Number((m[1] ?? m[2]).replace('−', '')), i.prompt).toBeLessThanOrEqual(40)
          }
          const v = valueOf(i)
          expect(sizeOf(v), i.prompt).toBeLessThanOrEqual(45)
          // A reading asked for ("What was the temperature at dawn?") is −35°F or above too.
          if (/What was the temperature at/.test(i.prompt) && isNeg(v)) expect(sizeOf(v), i.prompt).toBeLessThanOrEqual(35)
        }
      }
    }
  })

  test('neg-add yards: a play loses at most 12 yards', () => {
    for (const i of at('neg-add.story.yards', 4, 400)) {
      for (const m of i.prompt.matchAll(/lost (\d+) yards|−(\d+) yards/g)) expect(Number(m[1] ?? m[2]), i.prompt).toBeLessThanOrEqual(12)
    }
  })

  test('neg-mul-div word stories never tell the sign and test every sign rule: −×+, −×−, −÷+, −÷− (positive answers too)', () => {
    const items = itemsOf('neg-mul-div', 300, 'word')
    for (const i of items) {
      expect(i.prompt, i.prompt).not.toMatch(/negative number|Use a/)
      expect(i.prompt, i.prompt).toMatch(/−/)
    }
    const shapes = new Set(items.map(i => { const o = i.signedOperands!; return `${isNeg(o.a) ? '-' : '+'}${o.op}${isNeg(o.b) ? '-' : '+'}` }))
    for (const k of ['-×+', '+×-', '-×-', '-÷+', '-÷-']) expect(shapes, k).toContain(k)
    expect(items.some(i => !isNeg(valueOf(i)))).toBe(true)
    // Story contexts from spec §4: temperatures, elevation, owing.
    expect(new Set(items.map(i => i.templateId))).toEqual(new Set(['neg-mul-div.story.temperature', 'neg-mul-div.story.diver', 'neg-mul-div.story.fees']))
  })

  test('cancelled fees can be read only one way: no "taken away"; the fees were already charged; only +$ is right', () => {
    for (const n of [2, 3, 4] as const) {
      for (const i of at('neg-mul-div.story.fees', n)) {
        expect(i.prompt, i.prompt).not.toMatch(/taken away/)
        if (/cancelled/.test(i.prompt)) {
          expect(i.prompt, i.prompt).toMatch(/charged you .* Then the bank cancelled .* gave the money back\. How does cancelling the fees change your balance\?$/)
          expect(isNeg(valueOf(i)), i.prompt).toBe(false)
        }
      }
    }
  })

  test('mul-div stories: a "how many" answer is at least 3; a monthly fee is at least $5', () => {
    for (const i of itemsOf('neg-mul-div', 300, 'word')) {
      if (/How many/.test(i.prompt)) expect(valueOf(i).d.units, i.prompt).toBeGreaterThanOrEqual(3)
      if (/each month\?$/.test(i.prompt)) expect(decNorm(valueOf(i).d).units, i.prompt).toBeGreaterThanOrEqual(5)
    }
  })

  test('whole-dollar money choices are a dollar apart, not a cent ($27.00, never $27.99)', () => {
    for (const i of at('neg-mul-div.story.fees', 4)) for (const c of i.choices ?? []) expect(c.label, i.prompt).toMatch(/\.00$/)
  })
})
