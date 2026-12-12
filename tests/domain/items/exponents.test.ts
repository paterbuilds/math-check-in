import { describe, expect, test } from 'vitest'
import { speakMath } from '../../../src/domain/speakMath'
import { isCorrect } from '../../../src/domain/answers'
import { createRng } from '../../../src/domain/rng'
import { SKILLS } from '../../../src/domain/skillmap'
import { instantiate, templatesFor } from '../../../src/domain/items/generator'
import type { ItemTemplate } from '../../../src/domain/items/generator'
import { registerAllTemplates, registerExponents } from '../../../src/domain/items'
import { addFirstWrong, baseTimesExp, halvedRoot, powerFirstWrong, powerZeros, swappedPower } from '../../../src/domain/items/exponentCommon'
import { evalExpr, firstFalseLine } from '../../../src/domain/items/wholeOpsCommon'
import type { Item } from '../../../src/domain/types'
import { classifyError } from '../../../src/domain/errors/classify'
import { exponentSignIgnored, notNormalised, pointMovedWrong, sciText, standardText } from '../../../src/domain/items/sciNotation'
import { expectSpeakClean } from '../../helpers/speakClean'
import { cueBound, cueRates } from '../../helpers/cueBattery'

registerAllTemplates()

// sci-notation (Task 9) has its own checks below: its numbers are decimals and powers of ten, not whole-number powers.
const skills = SKILLS.filter(x => x.strand === 'exponents' && x.id !== 'sci-notation')
const expSkills = SKILLS.filter(x => x.strand === 'exponents')
const allTemplates: ItemTemplate[] = skills.flatMap(x => templatesFor(x.id))
const build = (t: ItemTemplate, seed: number, n: 2 | 3 | 4 = ((seed % 3) + 2) as 2 | 3 | 4): Item => instantiate(t, createRng(seed), seed, n)
const itemsOf = (skillId: string, seeds = 200, format?: string, n?: 2 | 3 | 4): Item[] =>
  templatesFor(skillId).filter(t => !format || t.format === format).flatMap(t => Array.from({ length: seeds }, (_, i) => build(t, i + 1, n)))

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const supNum = (s: string): number => Number([...s].map(c => SUP.indexOf(c)).join(''))
/** Every power written in a text: "3⁴" -> [3, 4]. */
const powersIn = (text: string): [number, number][] =>
  [...text.matchAll(/(\d[\d,]*)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g)].map(m => [Number(m[1].replace(/,/g, '')), supNum(m[2])])
const num = (label: string): number | null => (/^\d[\d,]*(?:\.\d+)?$/.test(label) ? Number(label.replace(/,/g, '')) : null)

/**
 * Independent evaluator for "2 + 3² × 4", "(7 − 2)²": returns every intermediate result (each power, ×, ÷, +, −), so a
 * test can check that every step is a whole number and not negative.
 */
function steps(src: string): { value: number; seen: number[] } {
  const toks = src.replace(/,/g, '').match(/\d+|[⁰¹²³⁴⁵⁶⁷⁸⁹]+|[+−×÷()]/g)!
  const seen: number[] = []
  let i = 0
  const atom = (): number => {
    const t = toks[i++]
    let v: number
    if (t === '(') { v = add(); expect(toks[i++]).toBe(')') }
    else v = Number(t)
    while (i < toks.length && /^[⁰¹²³⁴⁵⁶⁷⁸⁹]+$/.test(toks[i])) { v = v ** supNum(toks[i++]); seen.push(v) }
    return v
  }
  const mul = (): number => {
    let v = atom()
    while (toks[i] === '×' || toks[i] === '÷') { const o = toks[i++]; const r = atom(); v = o === '×' ? v * r : v / r; seen.push(v) }
    return v
  }
  const add = (): number => {
    let v = mul()
    while (toks[i] === '+' || toks[i] === '−') { const o = toks[i++]; const r = mul(); v = o === '+' ? v + r : v - r; seen.push(v) }
    return v
  }
  const value = add()
  expect(i, src).toBe(toks.length)
  return { value, seen }
}

describe('registration and coverage', () => {
  test('every Exponents skill has a template for every declared non-word format', () => {
    expect(expSkills).toHaveLength(5)
    for (const sk of expSkills) {
      for (const fmt of sk.formats.filter(f => f !== 'word')) expect(templatesFor(sk.id).some(t => t.format === fmt), `${sk.id}/${fmt}`).toBe(true)
      for (const t of templatesFor(sk.id)) expect(sk.formats, t.id).toContain(t.format)
    }
  })
  test('is idempotent (scientific notation too)', () => {
    const before = expSkills.flatMap(x => templatesFor(x.id)).length
    expect(sciTemplates().length).toBe(4)
    registerExponents(); registerAllTemplates()
    expect(expSkills.flatMap(x => templatesFor(x.id)).length).toBe(before)
    expect(sciTemplates().length).toBe(4)
  })
})

describe('tagged distractor builders (spec §10)', () => {
  test('baseTimesExp: 3⁴ -> 12, concept', () => expect(baseTimesExp(3, 4)).toEqual({ value: 12, error: 'concept' }))
  test('swappedPower: 3⁴ -> 64, concept', () => expect(swappedPower(3, 4)).toEqual({ value: 64, error: 'concept' }))
  test('halvedRoot: √49 -> 24.5, concept', () => expect(halvedRoot(49)).toEqual({ value: 24.5, error: 'concept' }))
  test('powerZeros: 10⁴ -> 1,000 or 100,000, placeValue', () => {
    expect(powerZeros(4)).toEqual([{ value: 1000, error: 'placeValue' }, { value: 100_000, error: 'placeValue' }])
  })
  test('powerFirstWrong: (2 + 3)² -> 13 (each number squared first), concept; null when not a real mistake', () => {
    expect(powerFirstWrong(2, '+', 3, 2)).toEqual({ value: 13, error: 'concept' })
    expect(powerFirstWrong(7, '-', 2, 2)).toEqual({ value: 45, error: 'concept' })
    expect(powerFirstWrong(2, '-', 3, 2)).toBeNull() // 2 − 3 is below zero: never a step in these items
  })
  test('addFirstWrong: 2 + 3² -> 25 (the + done before the power), concept', () => {
    expect(addFirstWrong(2, '+', 3, 2)).toEqual({ value: 25, error: 'concept' })
    expect(addFirstWrong(2, '×', 3, 2)).toEqual({ value: 36, error: 'concept' })
  })
})

describe('evalExpr and firstFalseLine read powers (order-of-ops helpers extended, not copied)', () => {
  test('powers bind to the number or bracket before them', () => {
    expect(evalExpr('2 + 3²')).toBe(11)
    expect(evalExpr('(2 + 3)²')).toBe(25)
    expect(evalExpr('2 × 3² + 1')).toBe(19)
    expect(evalExpr('10⁴')).toBe(10_000)
    expect(evalExpr('2¹⁰')).toBe(1024)
    expect(evalExpr('15² − 4 × 5')).toBe(205)
  })
  test('firstFalseLine finds a false power line', () => {
    expect(firstFalseLine(['1. 5² = 5 × 5', '2. 4³ = 4 × 3', '3. 2⁴ = 2 × 2 × 2 × 2'])).toBe('line2')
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
        // Wording: ≤ 40 words, no "!", sentence case, read-aloud is words only.
        expect(item.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
        expect(item.prompt, where).not.toMatch(/!/)
        expect(item.prompt, where).not.toMatch(/^[a-z]/)
        expectSpeakClean(item.speak)
        expect(item.speak, where).not.toMatch(/[0-9+−×÷=$%|√]/)
        expect(item.speak, where).toMatch(/^[A-Z]/)
        // Every item names its power (classification, Task 10); nothing here is signed.
        expect(item.expOperands, where).toBeDefined()
        expect(item.signed, where).toBeUndefined()
        if (item.answer.kind !== 'choice') expect(item.answer.kind, where).toBe('number')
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
            expect(item.choices.length, where).toBeGreaterThanOrEqual(2)
            // Number and expression choices: no wrong one is worth the right one's value (6³ vs "6 × 6 × 6").
            const right = item.answer.kind === 'choice' ? item.choices.find(c => c.id === (item.answer as { choiceId: string }).choiceId)! : null
            if (right && !/ and /.test(right.label)) {
              const val = (l: string): number => num(l) ?? evalExpr(l)
              for (const c of item.choices) if (c !== right) expect(val(c.label), `${where}: ${c.label} = ${right.label}`).not.toBe(val(right.label))
            }
          }
        }
        if (item.format === 'spotMistake') {
          const lines = item.visual?.kind === 'worked' ? item.visual.lines : []
          expect(item.visual?.kind, where).toBe('worked')
          expect(item.choices!.map(c => c.id), where).toEqual(lines.map((_, i) => `line${i + 1}`))
          expect(new Set(lines).size, where).toBe(lines.length)
          expect(lines.length, where).toBeGreaterThanOrEqual(3)
          expect(firstFalseLine(lines), where).toBe((item.answer as { choiceId: string }).choiceId)
          expect(lines.some(l => /[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(l)), where).toBe(true)
        }
      }
    }
  })
  test('make is deterministic for a seed', () => {
    for (const t of allTemplates) for (let seed = 1; seed <= 20; seed++) expect(build(t, seed)).toEqual(build(t, seed))
  })
  test('powers and roots are read in words', () => {
    const ev = itemsOf('exp-evaluate', 100, 'symbolic')
    expect(ev.some(i => /squared|cubed|to the \w+ power/.test(i.speak))).toBe(true)
    const rt = itemsOf('sqrt', 100, 'symbolic')
    expect(rt.every(i => /the square root of/.test(i.speak))).toBe(true)
  })
  test('the right line of a spot-the-mistake item moves around (not always the last or the first)', () => {
    for (const id of ['exp-meaning', 'exp-evaluate', 'exp-order-of-ops']) {
      const bad = new Set(itemsOf(id, 200, 'spotMistake').map(i => (i.answer as { choiceId: string }).choiceId))
      expect([id, bad.size >= 3], id).toEqual([id, true])
    }
  })
})

describe('ranges (spec §7.2)', () => {
  test('exp-evaluate: squares to 15², cubes to 5³ and 10³, powers of 2 to 2¹⁰, powers of 10 to 10⁶; each kind appears', () => {
    const items = itemsOf('exp-evaluate', 300)
    const kinds = new Set<string>()
    for (const i of items) {
      const o = i.expOperands as { base: number; exp: number }
      const { base: b, exp: e } = o
      const ok = (e === 2 && b >= 2 && b <= 15) || (e === 3 && ((b >= 2 && b <= 5) || b === 10)) || (b === 2 && e >= 2 && e <= 10) || (b === 10 && e >= 2 && e <= 6)
      expect(ok, `${i.prompt} ${b}^${e}`).toBe(true)
      kinds.add(b === 10 && e !== 3 ? 'ten' : b === 2 && e > 3 ? 'two' : e === 2 ? 'square' : 'cube')
      if (i.format === 'symbolic') {
        expect(powersIn(i.prompt), i.prompt).toEqual([[b, e]])
        if (i.answer.kind === 'number') expect(i.answer.value).toBe(b ** e)
      }
    }
    expect([...kinds].sort()).toEqual(['cube', 'square', 'ten', 'two'])
  })
  test('sqrt: perfect squares to 225 plus 400, 900, 2,500 and 10,000; estimates between whole numbers below 225', () => {
    const allowed = new Set([...Array.from({ length: 15 }, (_, k) => (k + 1) ** 2), 400, 900, 2500, 10_000])
    let estimates = 0
    let big = 0
    // Word stories (Task 10) state the area in words, with no root sign: wordProblems.test.ts checks their ranges.
    for (const i of itemsOf('sqrt', 300).filter(x => x.format !== 'word')) {
      const m = /√([\d,]+)/.exec(i.prompt)!
      const n = Number(m[1].replace(/,/g, ''))
      if (/between/.test(i.prompt)) {
        estimates++
        expect(allowed.has(n), i.prompt).toBe(false)
        expect(n, i.prompt).toBeLessThan(225)
        expect(n, i.prompt).toBeGreaterThan(4)
        for (const c of i.choices!) expect(c.label, i.prompt).toMatch(/^(\d+) and (\d+)$/)
        for (const c of i.choices!) { const [x, y] = c.label.split(' and ').map(Number); expect(y, c.label).toBe(x + 1) }
      } else {
        expect(allowed.has(n), i.prompt).toBe(true)
        if (n >= 400) big++
        expect(n, i.prompt).toBeGreaterThan(1)
      }
    }
    expect(estimates).toBeGreaterThan(20)
    expect(big).toBeGreaterThan(0)
  })
  test('exp-order-of-ops: every step a whole number ≥ 0, every expression has a power, answers ≤ 999', () => {
    const items = itemsOf('exp-order-of-ops', 400).filter(x => x.format !== 'word') // stories: wordProblems.test.ts
    for (const i of items) {
      const exprs = i.format === 'spotMistake'
        ? (i.visual as { lines: string[] }).lines.flatMap(l => /^\d+\. (.+) = (.+)$/.exec(l)!.slice(1, 3))
        : [/^(.+) = \?$/.exec(i.prompt)![1]]
      for (const e of exprs) {
        const { value, seen } = steps(e)
        for (const v of [value, ...seen]) { expect(Number.isInteger(v), `${e}: ${v}`).toBe(true); expect(v, e).toBeGreaterThanOrEqual(0) }
      }
      expect(exprs[0], i.prompt).toMatch(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/)
      if (i.format === 'symbolic') expect(steps(exprs[0]).value, i.prompt).toBeLessThanOrEqual(999)
    }
    // Both shapes from spec §7.2: a power inside a sum (2 + 3²) and a bracket raised to a power ((2 + 3)²).
    expect(items.some(i => /\)[²³]/.test(i.prompt))).toBe(true)
    expect(items.some(i => /[+−] \d+[²³]/.test(i.prompt))).toBe(true)
  })
})

describe('skill-specific items', () => {
  test('exp-meaning: a typed tile picture asks the missing factor or how many factors (never a tile count); slips tagged', () => {
    const typedVis = itemsOf('exp-meaning', 400, 'visual').filter(i => i.answer.kind !== 'choice')
    let missing = 0, howMany = 0
    for (const i of typedVis) {
      const v = i.visual as { side: number; cube?: true }
      const b = v.side, e = v.cube ? 3 : 2
      expect(b, i.prompt).not.toBe(e) // 3³: every number shown would be the answer
      if (/How many \d+s are multiplied together/.test(i.prompt)) {
        // Final review I2: answer the exponent; 1 (7² as 7 × 2, one 7) concept; the base copied or the value lostTrack.
        howMany++
        expect(i.prompt, i.prompt).toMatch(new RegExp(`How many ${b}s are multiplied together to make ${b}[²³]\\?$`))
        expect(i.answer, i.prompt).toEqual({ kind: 'number', value: e })
        expect(i.speak, i.prompt).not.toMatch(/sixs/)
        expect(classifyError(i, '1'), i.prompt).toBe('concept')
        expect(classifyError(i, String(b)), i.prompt).toBe('lostTrack')
        expect(classifyError(i, String(b ** e)), i.prompt).toBe('lostTrack')
        continue
      }
      missing++
      expect(i.prompt, i.prompt).not.toMatch(/how many/i)
      expect(i.prompt, i.prompt).toMatch(v.cube ? new RegExp(`= ${b} × ${b} × \\?$`) : new RegExp(`= ${b} × \\?$`))
      expect(i.answer, i.prompt).toEqual({ kind: 'number', value: b })
      expect(i.speak, i.prompt).toMatch(/times what number\?$/)
      // The exponent read as a factor (7² -> 7 × 2) and the base times the exponent are concept; the power's value is
      // lostTrack (Ruling T8, spec §10).
      expect(classifyError(i, String(e)), i.prompt).toBe('concept')
      expect(classifyError(i, String(b * e)), i.prompt).toBe('concept')
      expect(classifyError(i, String(b ** e)), i.prompt).toBe('lostTrack')
      expect(classifyError(i, String(b)), i.prompt).toBe('unknown')
    }
    expect(missing).toBeGreaterThan(20)
    expect(howMany).toBeGreaterThan(20)
  })
  test('exp-meaning: copying a number shown in a typed tile prompt is right at most half the time (final review I2)', () => {
    const typedVis = Array.from({ length: 1000 }, (_, s) => instantiate(templatesFor('exp-meaning').find(x => x.format === 'visual')!, createRng(s + 1), s + 1, 2))
      .filter(i => i.answer.kind === 'number')
    expect(typedVis.length).toBeGreaterThan(200)
    let anyShown = 0, base = 0, exponent = 0
    for (const i of typedVis) {
      const right = (i.answer as { value: number }).value
      const { base: b, exp: e } = i.expOperands as { base: number; exp: number }
      const shown = [...new Set([b, e])] // the digits printed, and the power's superscript
      anyShown += shown.filter(x => x === right).length / shown.length
      base += b === right ? 1 : 0
      exponent += e === right ? 1 : 0
    }
    expect(anyShown / typedVis.length).toBeLessThanOrEqual(0.5)
    // Always copying the base, or always the exponent, is right on one question form only (about half).
    expect(base / typedVis.length).toBeLessThanOrEqual(0.58)
    expect(exponent / typedVis.length).toBeLessThanOrEqual(0.58)
  })
  test('exp-meaning: square and cube tile pictures name the matching power; the side is the base', () => {
    const vis = itemsOf('exp-meaning', 300, 'visual')
    expect(vis.some(i => i.visual?.kind === 'tileSquare' && !i.visual.cube)).toBe(true)
    expect(vis.some(i => i.visual?.kind === 'tileSquare' && i.visual.cube)).toBe(true)
    for (const i of vis) {
      const v = i.visual!
      expect(v.kind).toBe('tileSquare')
      if (v.kind !== 'tileSquare') continue
      expect(powersIn(i.prompt)[0], i.prompt).toEqual([v.side, v.cube ? 3 : 2])
      expect(v.side).toBeGreaterThanOrEqual(2)
      expect(v.side).toBeLessThanOrEqual(v.cube ? 5 : 9)
      expect(i.prompt, i.prompt).toMatch(v.cube ? /cube/ : /square/)
    }
  })
  test('exp-meaning: "which means" items never read the answer aloud (no "times", "plus" in the speak)', () => {
    for (const i of [...itemsOf('exp-meaning', 200, 'visual'), ...itemsOf('exp-meaning', 200, 'symbolic')]) {
      if (/^Which means|Which means the same as \d/.test(i.prompt)) expect(i.speak, i.prompt).not.toMatch(/times|plus/)
    }
  })
  test('exp-meaning: the base-times-exponent (3 × 4) and swapped (4 × 4 × 4) choices both appear, tagged concept', () => {
    const cs = itemsOf('exp-meaning', 200, 'symbolic', 4).flatMap(i => i.choices!)
    expect(cs.some(c => /^\d+ × \d+$/.test(c.label) && c.error === 'concept')).toBe(true)
    expect(cs.some(c => /\+/.test(c.label) && c.error === 'concept')).toBe(true)
    expect(cs.some(c => /^[⁰¹²³⁴⁵⁶⁷⁸⁹\d]+$/.test(c.label))).toBe(true) // the other way round: "6 × 6 × 6" -> 6³
  })
  test('exp-evaluate: typed unless its slips can hide the key (T7 sweep); typed slips keep their tags', () => {
    // Ruling T7 sweep: bᵉ is almost always the largest of its slips (b × e, eᵇ, b^(e±1)), so the item is typed; only
    // powers of 10 have a fair pair (10⁵: 10,000 or 1,000,000, placeValue).
    const items = itemsOf('exp-evaluate', 300, 'symbolic', 4)
    expect(items.filter(i => i.answer.kind === 'number').length).toBeGreaterThan(270)
    for (const i of items.filter(i => i.choices)) for (const c of i.choices!) if (c.id !== (i.answer as { choiceId: string }).choiceId) expect(c.error, i.prompt).toBeDefined()
    let checked = 0
    for (const i of items.filter(i => i.answer.kind === 'number')) {
      const { base: b, exp: e } = i.expOperands as { base: number; exp: number }
      if (b === e || b === 10 || b * e === b ** e) continue
      expect(classifyError(i, String(b * e)), i.prompt).toBe('concept')
      checked++
    }
    expect(checked).toBeGreaterThan(50)
  })
  test('sqrt: the halved root (√49 -> 24.5) is a concept choice; the picture is a square of n tiles with side √n', () => {
    // Ruling T7 sweep: "What is √n?" is typed (√n is the smallest of its slips); a typed halved root is concept.
    const direct = itemsOf('sqrt', 300, 'symbolic', 4).filter(i => /^What is √/.test(i.prompt))
    expect(direct.every(i => i.answer.kind === 'number')).toBe(true)
    const i49 = direct.find(i => i.prompt === 'What is √49?')!
    expect(classifyError(i49, '24.5')).toBe('concept')
    for (const i of itemsOf('sqrt', 200, 'visual')) {
      expect(i.visual?.kind, i.prompt).toBe('tileSquare')
      if (i.visual?.kind !== 'tileSquare') continue
      expect(i.visual.cube).toBeUndefined()
      const n = Number(/√([\d,]+)/.exec(i.prompt)![1])
      expect(i.visual.side ** 2, i.prompt).toBe(n)
      expect(i.visual.side).toBeLessThanOrEqual(10)
    }
  })
  test('sqrt estimates: the right pair is not always in the middle of the listed pairs (R13: no giveaway by position)', () => {
    for (const n of [3, 4] as const) {
      const where = new Set<number>()
      for (const i of itemsOf('sqrt', 400, 'symbolic', n).filter(x => /between/.test(x.prompt))) {
        const sorted = [...i.choices!].sort((p, q) => Number(p.label.split(' ')[0]) - Number(q.label.split(' ')[0]))
        where.add(sorted.findIndex(c => c.id === (i.answer as { choiceId: string }).choiceId))
      }
      expect([n, where.size >= 3], `positions ${[...where]}`).toEqual([n, true])
    }
  })
  test('exp-order-of-ops: choice items offer the + before the power (2 + 3² -> 25), concept; a bare (2 + 3)² is typed and 13 classifies concept', () => {
    const items = itemsOf('exp-order-of-ops', 400, 'symbolic', 4).filter(i => i.choices)
    expect(items.length).toBeGreaterThan(50)
    let addFirst = 0
    for (const i of items) {
      const expr = /^(.+) = \?$/.exec(i.prompt)![1]
      let m = /^(\d+) ([+×]) (\d+)([²³])$/.exec(expr)
      if (m) {
        const w = addFirstWrong(Number(m[1]), m[2] as '+' | '×', Number(m[3]), supNum(m[4]))!
        if (i.choices!.some(c => num(c.label) === w.value && c.error === 'concept')) addFirst++
      }
    }
    expect(addFirst).toBeGreaterThan(0)
    // T7 sweep: a bare (a + b)² is typed (its slips sit on one side of the key), so the power-first slip is met typed.
    const bare = itemsOf('exp-order-of-ops', 400, 'symbolic', 4).filter(i => /^\(\d+ [+−] \d+\)[²³] = \?$/.test(i.prompt))
    expect(bare.length).toBeGreaterThan(0)
    let checked = 0
    for (const i of bare) {
      expect(i.answer.kind, i.prompt).not.toBe('choice')
      const m = /^\((\d+) ([+−]) (\d+)\)([²³])/.exec(i.prompt)!
      const w = powerFirstWrong(Number(m[1]), m[2] === '+' ? '+' : '-', Number(m[3]), supNum(m[4]))
      if (!w) continue
      expect(classifyError(i, String(w.value)), i.prompt).toBe('concept')
      checked++
    }
    expect(checked).toBeGreaterThan(0)
  })
})

describe('honest choices (Task 8 review fix round 1)', () => {
  /** The key flanked by both neighbours: x − 1 and x + 1 for numbers; bᵉ⁻¹ and bᵉ⁺¹ for powers of the same base. */
  function flanked(i: Item): boolean {
    const key = i.choices!.find(c => c.id === (i.answer as { choiceId: string }).choiceId)!.label
    const others = i.choices!.map(c => c.label).filter(l => l !== key)
    const k = num(key)
    if (k !== null) { const vs = others.map(num); return vs.includes(k - 1) && vs.includes(k + 1) }
    const p = /^(\d+)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(key)
    if (!p) return false
    const [b, e] = [Number(p[1]), supNum(p[2])]
    const ps = others.flatMap(l => powersIn(l)).filter(([x]) => x === b).map(([, y]) => y)
    return ps.includes(e - 1) && ps.includes(e + 1)
  }

  test.each(allTemplates.filter(t => t.format !== 'spotMistake').map(t => [t.id, t] as const))('%s: the key is not flanked by both neighbours (≤ 10% at 4 choices)', (_id, t) => {
    const items = Array.from({ length: 500 }, (_, s) => build(t, s + 1, 4)).filter(i => i.answer.kind === 'choice')
    const rate = items.filter(flanked).length / Math.max(1, items.length)
    expect([t.id, rate <= 0.1], `${t.id}: ${(rate * 100).toFixed(1)}% of ${items.length}`).toEqual([t.id, true])
  })

  test('every distractor has one stable tag: the same prompt and choice always carry the same error, whatever the seed', () => {
    for (const t of allTemplates) {
      const tags = new Map<string, string | undefined>()
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 500; seed++) {
          const i = build(t, seed, n)
          for (const c of i.choices ?? []) {
            if (i.format === 'spotMistake') continue
            const key = `${i.prompt} | ${c.label}`
            if (tags.has(key)) expect(c.error, `${t.id}: ${key}`).toBe(tags.get(key))
            else tags.set(key, c.error)
          }
        }
      }
    }
  })

  test('no two choices of an expression item are worth the same (never "7 × 2" with "7 + 7"); b × e is not offered when b = e', () => {
    for (const i of [...itemsOf('exp-meaning', 300, 'visual', 4), ...itemsOf('exp-meaning', 300, 'symbolic', 4)].filter(i => i.choices)) {
      const vals = i.choices!.map(c => evalExpr(c.label))
      expect(new Set(vals).size, i.prompt).toBe(vals.length)
      const { base, exp } = i.expOperands as { base: number; exp: number }
      if (base === exp) for (const c of i.choices!) expect(c.label, i.prompt).not.toBe(`${base} × ${exp}`)
    }
  })

  test('√400 -> 200 is halved (concept), never placeValue; √100 -> 100 is the number itself, not a zero slip', () => {
    // T7 sweep: these items are typed now, so the tags are checked on typed answers.
    const item = (n: number): Item => itemsOf('sqrt', 500, 'symbolic', 4).find(i => i.prompt === `What is √${n.toLocaleString('en-US')}?`)!
    expect(classifyError(item(400), '200')).toBe('concept')
    expect(classifyError(item(100), '100')).not.toBe('placeValue')
  })

  test('b(b + 1) fact wrongs only for squares up to 12², never 10²', () => {
    for (const i of itemsOf('exp-evaluate', 500, 'symbolic', 4)) {
      const { base, exp } = i.expOperands as { base: number; exp: number }
      if (exp === 2 && (base > 12 || base === 10)) expect(i.choices?.some(c => c.error === 'fact') ?? false, i.prompt).toBe(false)
    }
  })

  test('sqrt pictures do not hint at the side; a halved estimate pair never has v ÷ 2 as an end', () => {
    for (const i of itemsOf('sqrt', 200, 'visual')) expect(i.prompt, i.prompt).toMatch(/^This square is made of \d+ tiles\. What is √\d+\?$/)
    for (const i of itemsOf('sqrt', 500, 'symbolic', 4).filter(x => /between/.test(x.prompt))) {
      const v = Number(/√(\d+)/.exec(i.prompt)![1])
      for (const c of i.choices!.filter(x => x.error === 'concept')) {
        const [lo, hi] = c.label.split(' and ').map(Number)
        expect(lo < v / 2 && v / 2 < hi, `${i.prompt} ${c.label}`).toBe(true)
      }
    }
  })
})

// ---------- scientific notation (Task 9) ----------

/** Independent exact reader: "4.5 × 10⁶" -> { m: 45n, mPlaces: 1, exp: 6 }; null when the text is not m × 10ⁿ. */
function sci(label: string): { m: bigint; mPlaces: number; mText: string; exp: number } | null {
  const r = /^(\d+)(?:\.(\d+))? × 10(⁻?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(label)
  if (!r) return null
  return { m: BigInt(r[1] + (r[2] ?? '')), mPlaces: (r[2] ?? '').length, mText: r[2] ? `${r[1]}.${r[2]}` : r[1], exp: (r[3] ? -1 : 1) * supNum(r[4]) }
}
/** A value as an exact fraction units / 10^scale (scale may be negative). */
interface Exact { u: bigint; scale: number }
const sciExact = (label: string): Exact => { const s = sci(label)!; return { u: s.m, scale: s.mPlaces - s.exp } }
const stdExact = (text: string): Exact => { const [w, f = ''] = text.replace(/,/g, '').split('.'); return { u: BigInt(w + f), scale: f.length } }
/** Compares two exact values. */
function cmpExact(a: Exact, b: Exact): number {
  const s = Math.max(a.scale, b.scale)
  const x = a.u * 10n ** BigInt(s - a.scale), y = b.u * 10n ** BigInt(s - b.scale)
  return x < y ? -1 : x > y ? 1 : 0
}
const SCI_IN = /\d+(?:\.\d+)? × 10⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g
const sciTemplates = (): ItemTemplate[] => templatesFor('sci-notation').filter(t => t.format !== 'word')
const sciItems = (id: string, seeds = 500, n: 2 | 3 | 4 = 4): Item[] => {
  const t = sciTemplates().find(x => x.id === `sci-notation.${id}`)!
  return Array.from({ length: seeds }, (_, s) => build(t, s + 1, n))
}
const keyOf = (i: Item): string => i.choices!.find(c => c.id === (i.answer as { choiceId: string }).choiceId)!.label

describe('scientific notation: templates and answer keys (Task 9)', () => {
  test('four templates: standard -> scientific, scientific -> standard, compare (symbolic) and spot the mistake', () => {
    expect(sciTemplates().map(t => t.id).sort()).toEqual(['sci-notation.compare', 'sci-notation.spotMistake', 'sci-notation.toScientific', 'sci-notation.toStandard'])
  })

  test.each(['toScientific', 'toStandard', 'compare', 'spotMistake'])('%s: answer key, wording and read-aloud over 500 seeds × 2–4 choices', id => {
    const t = sciTemplates().find(x => x.id === `sci-notation.${id}`)!
    for (const n of [2, 3, 4] as const) {
      for (let seed = 1; seed <= 500; seed++) {
        const item = build(t, seed, n)
        const where = `${t.id} n=${n} seed=${seed}: ${item.prompt}`
        expect(item.skillId, where).toBe('sci-notation')
        expect(item.format, where).toBe(t.format)
        expect(isCorrect(item, t.solve(item)), where).toBe(true)
        expect(item.prompt.split(/\s+/).length, where).toBeLessThanOrEqual(40)
        expect(item.prompt, where).not.toMatch(/!/)
        expect(item.prompt, where).toMatch(/^[A-Z]/)
        expectSpeakClean(item.speak) // Ruling P1
        expect(item.speak, where).not.toMatch(/[0-9+−×÷=$%|√]/)
        expect(item.speak, where).toMatch(/^[A-Z]/)
        expect(item.speak, where).not.toMatch(/ten (squared|cubed)/)
        const ops = item.expOperands as { mantissa: { units: number; places: number }; exp: number }
        expect(ops.mantissa, where).toBeDefined()
        expect(item.signed, where).toBeUndefined()
        if (item.choices) {
          expect(new Set(item.choices.map(c => c.id)).size, where).toBe(item.choices.length)
          expect(new Set(item.choices.map(c => c.label)).size, where).toBe(item.choices.length)
          for (const c of item.choices) {
            if (item.answer.kind === 'choice' && c.id === item.answer.choiceId) { expect(c.error, where).toBeUndefined(); continue }
            expect(isCorrect(item, c.id), `${where}: wrong choice ${c.label} graded right`).toBe(false)
            expect(c.error, where).toBeDefined()
          }
          if (item.format !== 'spotMistake') { expect(item.choices.length, where).toBeLessThanOrEqual(n); expect(item.choices.length, where).toBeGreaterThanOrEqual(2) }
        }
      }
    }
  }, 60_000)

  test('scientific -> standard: the typed answer is the exact value; large on the whole-number pad, small on the decimal pad with 6 places', () => {
    let large = 0, small = 0
    for (const i of sciItems('toStandard')) {
      const label = i.prompt.match(SCI_IN)![0]
      const s = sci(label)!
      if (s.exp > 0) {
        large++
        expect(i.answer.kind, i.prompt).toBe('number')
        expect(i.padPlaces, i.prompt).toBeUndefined()
        expect(cmpExact(stdExact(String((i.answer as { value: number }).value)), sciExact(label)), i.prompt).toBe(0)
      } else {
        small++
        expect(i.answer.kind, i.prompt).toBe('decimal')
        expect(i.padPlaces, i.prompt).toBe(6)
        const a = i.answer as { units: number; places: number }
        expect(cmpExact({ u: BigInt(a.units), scale: a.places }, sciExact(label)), i.prompt).toBe(0)
      }
    }
    expect(large).toBeGreaterThan(150)
    expect(small).toBeGreaterThan(150)
  })

  test('standard -> scientific: every choice is written as m × 10ⁿ and exactly one is normalised and right', () => {
    for (const n of [2, 3, 4] as const) {
      for (const i of sciItems('toScientific', 500, n)) {
        const std = /^Write ([\d,.]+) in scientific notation\.$/.exec(i.prompt)![1]
        const right = i.choices!.filter(c => {
          const s = sci(c.label)
          expect(s, `${i.prompt} ${c.label}`).not.toBeNull()
          const whole = s!.m / 10n ** BigInt(s!.mPlaces)
          return whole >= 1n && whole < 10n && cmpExact(sciExact(c.label), stdExact(std)) === 0
        })
        expect(right.map(c => c.id), i.prompt).toEqual([(i.answer as { choiceId: string }).choiceId])
      }
    }
  })

  test('compare: the key really is the larger (smaller) one; mostly the wrong one has the tempting front number (concept)', () => {
    let agree = 0
    for (const i of sciItems('compare')) {
      const [x, y] = i.prompt.match(SCI_IN)!
      const larger = /^Which is larger/.test(i.prompt)
      const key = keyOf(i)
      const other = key === x ? y : x
      expect(cmpExact(sciExact(key), sciExact(other)) * (larger ? 1 : -1), i.prompt).toBe(1)
      const front = (l: string): Exact => ({ u: sci(l)!.m, scale: sci(l)!.mPlaces })
      // A trap: the front numbers point the wrong way (concept). Otherwise they agree with the powers: unknown for large
      // numbers, but concept for small ones, where reading 10⁻² as more than 10⁻¹ picks the wrong one (Task 9 re-review).
      const trap = cmpExact(front(other), front(key)) * (larger ? 1 : -1) === 1
      if (!trap) agree++
      const small = sci(key)!.exp < 0
      expect(i.choices!.find(c => c.label === other)!.error, i.prompt).toBe(trap || small ? 'concept' : 'unknown')
    }
    // About a third agree, so "pick the other front number" is not a rule that works (Task 9 review).
    expect(agree / 500).toBeGreaterThan(0.25)
    expect(agree / 500).toBeLessThan(0.42)
    const items = sciItems('compare')
    expect(items.some(i => /larger/.test(i.prompt)) && items.some(i => /smaller/.test(i.prompt))).toBe(true)
    expect(items.some(i => i.prompt.match(SCI_IN)![0] === keyOf(i)) && items.some(i => i.prompt.match(SCI_IN)![1] === keyOf(i))).toBe(true)
  })

  test('spot the mistake: lines are "k. standard = m × 10ⁿ"; exactly one does not hold (checked exactly) and it is the key', () => {
    const bads = new Set<string>()
    for (const i of sciItems('spotMistake')) {
      const lines = (i.visual as { lines: string[] }).lines
      expect(lines).toHaveLength(3)
      const holds = lines.map(l => { const m = /^\d+\. ([\d,.]+) = (.+)$/.exec(l)!; return cmpExact(stdExact(m[1]), sciExact(m[2])) === 0 })
      expect(holds.filter(h => !h), lines.join(' | ')).toHaveLength(1)
      const key = `line${holds.indexOf(false) + 1}`
      expect((i.answer as { choiceId: string }).choiceId).toBe(key)
      bads.add(key)
    }
    expect(bads.size).toBe(3)
  })
})

describe('scientific notation: ranges (spec §7.2)', () => {
  /** The numbers an item asks about: in the prompt and the key (wrong choices may step outside). */
  const asked = (i: Item): string[] => [
    ...(i.prompt.match(SCI_IN) ?? []),
    ...(i.answer.kind === 'choice' && i.format !== 'spotMistake' ? [keyOf(i)] : []),
  ]
  test('exponents 3–8 or −1 to −5; 1 ≤ mantissa < 10; places + |exponent| ≤ 6 for small numbers; every value ≤ 999,999,999', () => {
    const exps = new Set<number>()
    for (const t of sciTemplates()) {
      for (let seed = 1; seed <= 500; seed++) {
        const i = build(t, seed, 4)
        const lines = i.visual?.kind === 'worked' ? i.visual.lines : []
        // In spot-the-mistake items, the line with the mistake is allowed out of range; the true lines are checked.
        const trueLines = lines.filter(l => { const m = /^\d+\. ([\d,.]+) = (.+)$/.exec(l)!; return cmpExact(stdExact(m[1]), sciExact(m[2])) === 0 })
        const labels = i.format === 'spotMistake' ? trueLines.map(l => /= (.+)$/.exec(l)![1]) : asked(i)
        expect(labels.length, i.prompt).toBeGreaterThan(0)
        for (const l of labels) {
          const s = sci(l)!
          exps.add(s.exp)
          expect(s.exp >= 3 && s.exp <= 8 || s.exp >= -5 && s.exp <= -1, `${t.id}: ${l}`).toBe(true)
          const whole = s.m / 10n ** BigInt(s.mPlaces)
          expect(whole >= 1n && whole < 10n, `${t.id}: ${l}`).toBe(true)
          if (s.exp < 0) expect(s.mPlaces - s.exp, `${t.id}: ${l}`).toBeLessThanOrEqual(6)
          expect(cmpExact(sciExact(l), { u: 999_999_999n, scale: 0 }), `${t.id}: ${l}`).toBeLessThanOrEqual(0)
        }
        // Standard numbers shown (prompts and lines): ≤ 999,999,999 and ≤ 6 places.
        for (const std of [...(/^Write ([\d,.]+) in/.exec(i.prompt)?.slice(1) ?? []), ...lines.map(l => /^\d+\. ([\d,.]+) =/.exec(l)![1])]) {
          const e = stdExact(std)
          expect(e.scale, std).toBeLessThanOrEqual(6)
          expect(cmpExact(e, { u: 999_999_999n, scale: 0 }), std).toBeLessThanOrEqual(0)
        }
      }
    }
    expect([...exps].sort((a, b) => a - b)).toEqual([-5, -4, -3, -2, -1, 3, 4, 5, 6, 7, 8])
  })
})

describe('scientific notation: tagged builders and honest choices (spec §10)', () => {
  test('exponentSignIgnored: 3.2 × 10⁻⁴ read as 32,000 (concept)', () => {
    const w = exponentSignIgnored({ mantissa: { units: 32, places: 1 }, exp: -4 })
    expect(w).toEqual({ mantissa: { units: 32, places: 1 }, exp: 4, error: 'concept' })
    expect(standardText(w)).toBe('32,000')
  })
  test('pointMovedWrong: 4.5 × 10⁶ -> 450,000 or 45,000,000 (placeValue)', () => {
    const ws = pointMovedWrong({ mantissa: { units: 45, places: 1 }, exp: 6 })
    expect(ws.map(standardText)).toEqual(['450,000', '45,000,000'])
    expect(ws.map(w => w.error)).toEqual(['placeValue', 'placeValue'])
  })
  test('notNormalised: 4,500,000 offered as 45 × 10⁵ or 0.45 × 10⁷ (concept), same value', () => {
    const s = { mantissa: { units: 45, places: 1 }, exp: 6 }
    expect(sciText(notNormalised(s, -1))).toBe('45 × 10⁵')
    expect(sciText(notNormalised(s, 1))).toBe('0.45 × 10⁷')
    expect(notNormalised(s, 1).error).toBe('concept')
    expect(standardText(notNormalised(s, -1))).toBe('4,500,000')
  })
  test('sciText and standardText: 3.2 × 10⁻⁴ = 0.00032; 3.2 × 10⁻⁵ = 0.000032', () => {
    expect(sciText({ mantissa: { units: 32, places: 1 }, exp: -4 })).toBe('3.2 × 10⁻⁴')
    expect(standardText({ mantissa: { units: 32, places: 1 }, exp: -5 })).toBe('0.000032')
  })

  test('standard -> scientific choices carry their tags: point moved (placeValue), not normalised and sign flipped (concept)', () => {
    const tags = new Map<string, Set<string>>()
    for (const i of sciItems('toScientific')) {
      const k = sci(keyOf(i))!
      for (const c of i.choices!) {
        if (c.label === keyOf(i)) continue
        const s = sci(c.label)!
        const kind = s.m === k.m && s.mPlaces === k.mPlaces
          ? (Math.sign(s.exp) !== Math.sign(k.exp) ? 'sign' : [1, 2, 3].includes(Math.abs(s.exp - k.exp)) ? 'moved' : 'other')
          : 'notNormalised'
        if (!tags.has(kind)) tags.set(kind, new Set())
        tags.get(kind)!.add(c.error!)
      }
    }
    expect(Object.fromEntries([...tags].map(([k, v]) => [k, [...v]]))).toEqual({ sign: ['concept'], moved: ['placeValue'], notNormalised: ['concept'] })
  })

  test('every distractor has one stable tag: the same prompt and choice always carry the same error, whatever the seed', () => {
    for (const t of sciTemplates().filter(x => x.format !== 'spotMistake')) {
      const tags = new Map<string, string | undefined>()
      for (const n of [2, 3, 4] as const) {
        for (let seed = 1; seed <= 500; seed++) {
          const i = build(t, seed, n)
          for (const c of i.choices ?? []) {
            const key = `${i.prompt} | ${c.label}`
            if (tags.has(key)) expect(c.error, `${t.id}: ${key}`).toBe(tags.get(key))
            else tags.set(key, c.error)
          }
        }
      }
    }
  })

  /**
   * Test-wise guessing on standard -> scientific (Task 9 review): the chance a strategy finds the key, averaged over 500
   * seeds (a strategy left with k candidates, the key among them, scores 1/k).
   * - signOdd (the reviewer's): the right sign of exponent (positive for numbers of 1 or more), a mantissa from 1 to 9.99,
   *   then the exponent no other choice repeats;
   * - signPair: the right sign and mantissa, then the one whose exponent's negative is also shown;
   * - pair: no knowledge, the members of a ±pair of exponents;
   * - middle: no knowledge, an exponent strictly between the smallest and the largest shown.
   */
  function guessRates(n: 3 | 4): Record<'signOdd' | 'signPair' | 'pair' | 'middle' | 'repeated', number> {
    const acc = { signOdd: 0, signPair: 0, pair: 0, middle: 0, repeated: 0 }
    const items = sciItems('toScientific', 500, n)
    for (const i of items) {
      const large = !/^Write 0\./.test(i.prompt)
      const cs = i.choices!.map(c => ({ label: c.label, ...sci(c.label)! }))
      const key = cs.find(c => c.label === keyOf(i))!
      const es = cs.map(c => c.exp)
      const score = (set: typeof cs): number => (set.includes(key) ? 1 / set.length : 0)
      const normal = (c: (typeof cs)[number]): boolean => { const w = c.m / 10n ** BigInt(c.mPlaces); return w >= 1n && w < 10n }
      const right = cs.filter(c => (c.exp > 0) === large && normal(c))
      const odd = right.filter(c => es.filter(x => x === c.exp).length === 1)
      acc.signOdd += score(odd.length ? odd : right)
      const paired = right.filter(c => es.includes(-c.exp))
      acc.signPair += score(paired.length ? paired : right)
      const anyPair = cs.filter(c => es.includes(-c.exp))
      acc.pair += score(anyPair.length ? anyPair : cs)
      const mid = cs.filter(c => c.exp > Math.min(...es) && c.exp < Math.max(...es))
      acc.middle += score(mid.length ? mid : cs)
      if (new Set(es).size < es.length) acc.repeated++
    }
    return Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v / items.length])) as ReturnType<typeof guessRates>
  }

  test('standard -> scientific: no choice repeats an exponent, so the key is never the odd one out; guessing stays near 1/n', () => {
    // Measured (fix round 2): n=4 signOdd 31.4%, signPair 44.7%, pair 26.6%, middle 24.1%; n=3 41.8%, 49.2%, 34.6%, 32.8%.
    // At n=3, knowing only the sign rule rules out a sign-flipped choice, which leaves two: that is knowledge, not a giveaway.
    const four = guessRates(4), three = guessRates(3)
    expect(four.repeated).toBe(0)
    expect(three.repeated).toBe(0)
    expect(four.signOdd).toBeLessThanOrEqual(0.4)
    expect(four.signPair).toBeLessThanOrEqual(0.45)
    expect(four.pair).toBeLessThanOrEqual(0.35)
    expect(four.middle).toBeLessThanOrEqual(0.3)
    expect(three.signOdd).toBeLessThanOrEqual(0.55)
    expect(three.signPair).toBeLessThanOrEqual(0.55)
    expect(three.pair).toBeLessThanOrEqual(0.4)
    expect(three.middle).toBeLessThanOrEqual(0.4)
  })

  test('standard -> scientific: the key is never between 10ᵉ⁻¹ and 10ᵉ⁺¹ (every choice, normalised or not), nor always the largest or smallest exponent', () => {
    for (const n of [3, 4] as const) {
      let flanked = 0, max = 0, min = 0
      const items = sciItems('toScientific', 500, n)
      for (const i of items) {
        const k = sci(keyOf(i))!.exp
        const all = i.choices!.map(c => sci(c.label)!)
        const es = all.map(c => c.exp)
        if (es.includes(k - 1) && es.includes(k + 1)) flanked++
        if (k === Math.max(...es)) max++
        if (k === Math.min(...es)) min++
      }
      expect({ n, flanked }).toEqual({ n, flanked: 0 })
      expect(max / items.length, `n=${n} key is the largest exponent`).toBeLessThanOrEqual(0.6)
      expect(min / items.length, `n=${n} key is the smallest exponent`).toBeLessThanOrEqual(0.6)
    }
  })

  test('spot the mistake: the wrong line stays in range too (exponents 3–8 or −1 to −5; never 10⁰ or 10⁹)', () => {
    for (const i of sciItems('spotMistake')) {
      for (const l of (i.visual as { lines: string[] }).lines) {
        const e = sci(/= (.+)$/.exec(l)![1])!.exp
        expect(e >= 3 && e <= 8 || e >= -5 && e <= -1, l).toBe(true)
      }
    }
  })
})

describe('scientific notation: read-aloud (spec §8.4)', () => {
  test('powers of ten are read in words: "four point five times ten to the sixth power", "ten to the negative third power"', () => {
    const all = sciTemplates().flatMap(t => Array.from({ length: 300 }, (_, s) => build(t, s + 1)))
    const toStd = all.filter(i => i.templateId === 'sci-notation.toStandard')
    expect(toStd.some(i => /^Write \w+ point \w+ times ten to the \w+ power as a regular number\.$/.test(i.speak))).toBe(true)
    expect(all.some(i => /times ten to the negative third power/.test(i.speak))).toBe(true)
    expect(all.some(i => /times ten to the third power/.test(i.speak))).toBe(true)
    // Every one-place mantissa with 10⁶ reads exactly so (and there are some).
    const DIGIT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
    const sixth = toStd.filter(i => /^Write \d\.\d × 10⁶ /.test(i.prompt))
    expect(sixth.length).toBeGreaterThan(0)
    for (const i of sixth) {
      const [a, b] = [Number(i.prompt[6]), Number(i.prompt[8])]
      expect(i.speak).toBe(`Write ${DIGIT[a]} point ${DIGIT[b]} times ten to the sixth power as a regular number.`)
    }
  })
  test('choices and worked lines, as a screen reader hears them (speakMath), read every power of ten the same way: never "ten squared" or "ten cubed"', () => {
    let squaredOrCubed = 0
    for (const t of templatesFor('sci-notation')) {
      for (let seed = 1; seed <= 600; seed++) {
        const i = build(t, seed)
        const texts = [...(i.choices ?? []).map(c => c.label), ...((i.visual as { lines?: string[] } | undefined)?.lines ?? [])].filter(x => /× 10/.test(x))
        for (const x of texts) {
          if (/× 10[²³](?![⁰¹²³⁴⁵⁶⁷⁸⁹])/.test(x)) squaredOrCubed++
          expect(speakMath(x), x).not.toMatch(/ten (squared|cubed)/)
        }
        expect(i.speak, i.prompt).not.toMatch(/ten (squared|cubed)/)
      }
    }
    expect(squaredOrCubed).toBeGreaterThan(0)
    // A power of ten on its own (exp-evaluate: "What is 10³?") is still "ten cubed".
    expect(speakMath('What is 10³?')).toBe('What is ten cubed?')
  })
  test('standard -> scientific never reads out the answer (no "times ten" in its read-aloud)', () => {
    for (const i of sciItems('toScientific', 300)) expect(i.speak, i.prompt).not.toMatch(/times|power/)
  })
  test('only small scientific-notation items set padPlaces', () => {
    for (const sk of SKILLS) {
      for (const t of templatesFor(sk.id)) {
        for (let seed = 1; seed <= 30; seed++) {
          const i = build(t, seed)
          if (i.padPlaces !== undefined) expect([t.skillId, i.answer.kind]).toEqual(['sci-notation', 'decimal'])
        }
      }
    }
  })
})

describe('Ruling T7 cue battery on the Task 9 scientific notation choice items', () => {
  // Every other Stage 4 choice template is in the battery too: tests/domain/items/cueBatteryStage4.test.ts (T7 sweep).
  test('no single-rule guess beats chance + 15 points at n = 2, 3, 4 (1000 seeds)', () => {
    const bad: string[] = []
    for (const t of templatesFor('sci-notation').filter(x => x.format !== 'word')) {
      for (const n of [2, 3, 4] as const) {
        const its = Array.from({ length: 1000 }, (_, i) => instantiate(t, createRng(i + 1), i + 1, n)).filter(i => i.choices)
        for (const size of [2, 3, 4]) {
          for (const [rule, v] of Object.entries(cueRates(its.filter(i => i.choices!.length === size)))) {
            if (v > cueBound(size) + 1e-9) bad.push(`${t.id} n=${n}: ${rule} ${(100 * v).toFixed(0)}%`)
          }
        }
      }
    }
    expect(bad).toEqual([])
  })
})
